// DOM 치환·복원. 디코딩 결과는 항상 textContent로만 넣는다(HTML로 해석하지 않음).
(function (root) {
  'use strict';

  const { base64 } = root.B64D;

  const CLS = 'b64d';
  const SKIP_INSIDE = `.${CLS}`;
  const CODE_INSIDE = 'code, pre, kbd, samp';

  /**
   * 치환한 원래 텍스트 노드(앞부분으로 남김) → { prefix, parts }.
   * 프레임워크가 그 노드의 내용만 바꾸면(prefix와 달라지면) 확장이 붙인 뒷부분(parts)이
   * 예전 내용으로 남으므로, 다음 처리 때 걷어내고 다시 처리한다.
   */
  const tracked = new Map();

  /**
   * 이미 검사한 텍스트 노드 → 검사할 때의 내용. 내용이 그대로면 다시 검사하지 않는다
   * (화면이 조금 바뀔 때마다 긴 본문 전체에 정규식을 다시 돌리지 않게).
   */
  let checked = new WeakMap();

  /**
   * 여러 노드에 나뉜 Base64 묶음(이슈 #26). 프레임워크(Svelte·tiptap)가 들고 있는 노드는 지우거나 옮기지 않고
   * 내용(data)만 바꾸며, <p>에는 숨김 속성만 단다. 되돌릴 수 있게 묶음마다 다음을 기록한다.
   * - result: 첫 Base64 줄 자리에 넣은 결과 요소(.b64d)
   * - entries: [{ node, before, after }] 내용을 바꾼 텍스트 노드와 바꾸기 전·후 내용
   * - hidden: 숨김 속성을 단 <p>
   */
  const bundles = new Set();
  /** 묶음에 든 텍스트 노드 → 묶음. 이 노드들은 decorateTextNode로 따로 풀지 않는다. */
  const bundled = new Map();

  /** 비게 된 본문 <p>에 다는 숨김 속성(content.css에서 display: none) */
  const HIDDEN_ATTR = 'data-b64d-hidden';
  /**
   * 넓은 줄 후보: Base64 글자로만 된 MIN_WRAP_WIDTH자 이상 줄을 가진 노드.
   * 영역의 새 노드 중 후보가 MIN_WIDE_NODES개 이상일 때만 이어 붙인 문자열을 만든다(보통 글에서는 추가 비용이 거의 없게).
   * 1개로 둔다: "64자 이상 줄 하나 + 짧은 마지막 줄"인 2줄짜리 Base64(한글 약 20~37자 문장)는 넓은 줄이 하나뿐이다.
   */
  const WIDE_LINE = new RegExp(`[A-Za-z0-9+/_-]{${base64.MIN_WRAP_WIDTH}}`);
  const MIN_WIDE_NODES = 1;
  /** 잇는 데 필요한 최소 노드 수. 새로 검사하는 노드가 이보다 적으면 잇지 않는다. */
  const MIN_JOIN_NODES = 2;

  /** 처리해도 되는 텍스트 노드만 모은다. */
  function collectTextNodes(scope, skipSelector) {
    const out = [];
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (bundled.has(node)) return NodeFilter.FILTER_REJECT;
        if (checked.get(node) === node.data) return NodeFilter.FILTER_REJECT;
        if (!node.data || node.data.trim().length < 2) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest(SKIP_INSIDE) || parent.closest(skipSelector)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n;
    while ((n = walker.nextNode())) out.push(n);
    return out;
  }

  function tooltip(m, clickable) {
    if (clickable) return '클릭하면 Base64 원문 보기';
    let t = `원문: ${m.original}`;
    if (m.depth > 1) t += ` · ${m.depth}단계 디코딩`;
    return t;
  }

  function depthNote(span) {
    const depth = Number(span.dataset.b64dDepth);
    return depth > 1 ? ` · ${depth}단계 디코딩` : '';
  }

  /** 아이콘(선 24×24). 고정된 경로만 쓰고 페이지 내용은 넣지 않는다. */
  const ICON_PATHS = {
    link: [
      'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71',
      'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
    ],
    unlink: [
      'M18.84 12.25l1.72-1.71a5 5 0 0 0-7.07-7.07l-1.72 1.71',
      'M5.17 11.75l-1.71 1.71a5 5 0 0 0 7.07 7.07l1.71-1.71',
      'M8 2v3',
      'M2 8h3',
      'M16 19v3',
      'M19 16h3',
    ],
    code: ['M8 7l-5 5 5 5', 'M16 7l5 5-5 5'],
    copy: [
      'M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z',
      'M5 15H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h9a1 1 0 0 1 1 1v1',
    ],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
    memo: ['M4 4h16v12H9l-5 4z', 'M8 8.5h8', 'M8 12h5'],
    ban: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M5.7 5.7l12.6 12.6'],
    dropOff: ['M8.5 8.2L12 3.5c3 3.8 5.5 7 5.5 10.2l-.1 1.2', 'M6.9 10.8a6.6 6.6 0 0 0-.4 2.9 5.5 5.5 0 0 0 9.4 3.9', 'M4 4l16 16'],
    revert: ['M3 12a9 9 0 1 0 3-6.7', 'M3 3v6h6'],
  };
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function icon(name) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', `${CLS}-ico`);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of ICON_PATHS[name]) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, iconName) {
    const btn = el('button', `${CLS}-btn ${className}`);
    btn.type = 'button';
    btn.append(icon(iconName));
    return btn;
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  /** 코네 안 주소인지 (kone.gg와 그 하위 도메인) */
  function isKoneUrl(url) {
    const host = hostOf(url);
    return host === 'kone.gg' || host.endsWith('.kone.gg');
  }

  /**
   * 주소로 풀린 결과: 한 줄을 따로 차지하는 카드.
   * [링크 표시] 주소·도메인 [복사][원문/결과 전환]
   * 기본은 새 탭에서 열고, 설정(koneSameTab)이 켜져 있으면 코네 안 주소는 지금 탭에서 연다.
   */
  function makeLinkCard(span, m, { koneSameTab = false } = {}) {
    const url = m.text.trim();
    span.classList.add(`${CLS}-card`);
    span.dataset.b64dHost = hostOf(url);

    const badge = el('span', `${CLS}-badge`);
    badge.append(icon('link'));

    const body = el('span', `${CLS}-body`);
    const a = el('a', `${CLS}-url`, url);
    a.href = url;
    if (!(koneSameTab && isKoneUrl(url))) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    a.title = url;
    const raw = el('span', `${CLS}-raw`, m.original);
    raw.hidden = true;
    raw.title = m.original;
    body.append(a, raw, el('span', `${CLS}-sub`));

    span.append(badge, body, button(`${CLS}-copy`, 'copy'), button(`${CLS}-toggle`, 'revert'));
    renderCard(span);
    return span;
  }

  /** 다운로드 링크의 상태별 표시(link-status.js). 확인하지 못했으면 아무 표시도 하지 않는다. */
  const LINK_STATES = {
    alive: { icon: 'link', mark: 'check', label: '유효', title: '파일이 사이트에 남아 있습니다' },
    dead: { icon: 'unlink', label: '만료됨', title: '만료되었거나 삭제된 링크입니다' },
  };

  /** 카드에 링크 상태를 표시한다. state: 'alive' | 'dead' */
  function setLinkState(span, state) {
    span.dataset.b64dLink = state;
    renderCard(span);
  }

  /** 카드의 원문/결과 표시에 맞춰 아이콘·보조 문구·버튼 이름을 맞춘다. */
  function renderCard(span) {
    const original = span.dataset.b64dShowing === 'original';
    span.querySelector(`.${CLS}-url`).hidden = original;
    span.querySelector(`.${CLS}-raw`).hidden = !original;
    const state = original ? null : LINK_STATES[span.dataset.b64dLink];

    const badge = [icon(original ? 'code' : (state?.icon ?? 'link'))];
    const sub = [original ? `Base64 원문${depthNote(span)}` : span.dataset.b64dHost];
    if (state) {
      const label = el('span', `${CLS}-state`, state.label);
      label.title = state.title;
      sub.push(' · ', label);
      if (state.mark) {
        const mark = el('span', `${CLS}-mark`);
        mark.append(icon(state.mark));
        badge.push(mark);
      }
    }
    span.querySelector(`.${CLS}-badge`).replaceChildren(...badge);
    span.querySelector(`.${CLS}-sub`).replaceChildren(...sub);

    const labels = [
      [`.${CLS}-copy`, original ? '원문 복사' : '주소 복사'],
      [`.${CLS}-toggle`, original ? '결과 보기' : '원문 보기'],
    ];
    for (const [sel, label] of labels) {
      const btn = span.querySelector(sel);
      btn.title = label;
      btn.setAttribute('aria-label', label);
    }
  }

  /**
   * 디코딩 결과 요소를 만든다.
   * - 주소 결과(본문, linkify): 카드
   * - 텍스트 결과: 클릭으로 원문/결과 전환. 링크 안에 있으면 클릭 전환 없이 툴팁만.
   */
  function makeDecoded(m, { linkify, inLink, koneSameTab }) {
    const span = document.createElement('span');
    span.className = CLS;
    span.dataset.b64dOriginal = m.original;
    span.dataset.b64dDecoded = m.text;
    span.dataset.b64dDepth = String(m.depth);
    span.dataset.b64dShowing = 'decoded';

    if (linkify && !inLink && base64.isHttpUrl(m.text)) return makeLinkCard(span, m, { koneSameTab });

    span.classList.add(`${CLS}-text`);
    if (/[\r\n]/.test(m.text)) span.classList.add(`${CLS}-multiline`);

    const clickable = !inLink;
    if (clickable) {
      span.dataset.b64dClickable = '';
      span.setAttribute('aria-haspopup', 'dialog');
      span.setAttribute('aria-expanded', 'false');
    }
    span.title = tooltip(m, clickable);
    span.textContent = m.text;
    return span;
  }

  /**
   * 텍스트 노드 하나를 치환한다. 원래 노드는 앞부분으로 남겨 두어(splitText)
   * 페이지 프레임워크가 들고 있는 참조가 끊기지 않게 한다.
   * @returns {number} 치환한 개수
   */
  function decorateTextNode(node, opts, display) {
    let matches = base64.findMatches(node.data, opts);
    // 코드 블록 안의 `abc=` 같은 짧은 덩어리는 코드일 가능성이 높아 그대로 둔다(긴 것은 푼다).
    if (matches.length > 0 && node.parentElement.closest(CODE_INSIDE)) {
      matches = matches.filter((m) => !base64.isShort(m.original));
    }
    if (matches.length === 0) {
      checked.set(node, node.data);
      return 0;
    }
    const inLink = !!node.parentElement.closest('a');
    const parts = [];
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      if (m.end < node.length) {
        const tail = node.splitText(m.end);
        checked.set(tail, tail.data);
        parts.push(tail);
      }
      const mid = node.splitText(m.start);
      const decorated = makeDecoded(m, { linkify: display.linkify, koneSameTab: display.koneSameTab, inLink });
      if (display.isolateClicks) decorated.addEventListener('click', onIsolatedClick);
      mid.replaceWith(decorated);
      parts.push(decorated);
    }
    checked.set(node, node.data);
    tracked.set(node, { prefix: node.data, parts });
    return matches.length;
  }

  /** 본문의 줄 단위: 텍스트(와 주석)만 담은 <p> */
  function isTextParagraph(node) {
    if (node.nodeType !== Node.ELEMENT_NODE || node.tagName !== 'P') return false;
    for (const c of node.childNodes) {
      if (c.nodeType !== Node.TEXT_NODE && c.nodeType !== Node.COMMENT_NODE) return false;
    }
    return true;
  }

  /** 형제 <p> 사이에 있어도 묶음을 끊지 않는 노드: 주석, 공백뿐인 텍스트 */
  function isGap(node) {
    return node.nodeType === Node.COMMENT_NODE || (node.nodeType === Node.TEXT_NODE && node.data.trim() === '');
  }

  /** p가 든 이어진 형제 <p>들. 다른 요소(목록·코드 블록·제목 등, 링크가 든 <p>, <br>이 든 <p>)를 만나면 끊긴다. */
  function paragraphRun(p) {
    let first = p;
    for (let n = p.previousSibling; n; n = n.previousSibling) {
      if (isGap(n)) continue;
      if (!isTextParagraph(n)) break;
      first = n;
    }
    const run = [];
    for (let n = first; n; n = n.nextSibling) {
      if (isGap(n)) continue;
      if (!isTextParagraph(n)) break;
      run.push(n);
    }
    return run;
  }

  /**
   * 이어 붙인 가상 문자열과, 문자열 위치를 (노드, 노드 안 위치)로 되찾는 조각 목록.
   * 본문: <p> 경계는 "\n". 댓글: 텍스트 노드 내용을 그대로 잇는다("\n" 텍스트 노드가 이미 줄바꿈이다).
   * @returns {{ text: string, pieces: Array<{ node: Text, start: number, end: number, block: Element | null }> }}
   */
  function joinText(units) {
    const pieces = [];
    let text = '';
    units.forEach((unit, i) => {
      const nodes = unit.nodeType === Node.TEXT_NODE ? [unit] : [...unit.childNodes];
      const block = unit.nodeType === Node.TEXT_NODE ? null : unit;
      if (block && i > 0) text += '\n';
      for (const node of nodes) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        pieces.push({ node, start: text.length, end: text.length + node.data.length, block });
        text += node.data;
      }
    });
    return { text, pieces };
  }

  /** 댓글 내용 div 바로 아래의 이어진 텍스트 노드들. 주석은 건너뛰고, 다른 요소(링크 등)를 만나면 끊긴다. */
  function lineRuns(scope) {
    const runs = [];
    let run = [];
    for (const c of scope.childNodes) {
      if (c.nodeType === Node.TEXT_NODE) run.push(c);
      else if (c.nodeType !== Node.COMMENT_NODE) {
        if (run.length > 1) runs.push(run);
        run = [];
      }
    }
    if (run.length > 1) runs.push(run);
    return runs;
  }

  /**
   * 묶음 하나를 만든다. 첫 노드는 Base64 앞부분만 남기고(앞 글이 없으면 ''), 마지막 노드는 뒷부분만 남기고,
   * 그 사이 노드는 비운다. 결과 요소는 첫 노드 바로 뒤에 넣는다. 비게 된 <p>(첫 <p> 제외)에는 숨김 속성을 단다.
   */
  function makeBundle(m, covered, display) {
    const first = covered[0];
    const last = covered[covered.length - 1];
    const entries = covered.map((pc) => {
      const before = pc.node.data;
      let after = '';
      if (pc === first) after += before.slice(0, Math.max(0, m.start - pc.start));
      if (pc === last) after += before.slice(Math.min(before.length, m.end - pc.start));
      return { node: pc.node, before, after };
    });
    const inLink = !!first.node.parentElement.closest('a');
    const result = makeDecoded(m, { linkify: display.linkify, koneSameTab: display.koneSameTab, inLink });
    if (display.isolateClicks) result.addEventListener('click', onIsolatedClick);

    for (const e of entries) {
      if (e.node.data !== e.after) e.node.data = e.after;
    }
    first.node.after(result);

    const hidden = [];
    for (const block of new Set(covered.map((pc) => pc.block))) {
      if (!block || block === first.block) continue;
      const empty = [...block.childNodes].every((c) => c.nodeType !== Node.TEXT_NODE || c.data === '');
      if (empty && !block.hasAttribute(HIDDEN_ATTR)) {
        block.setAttribute(HIDDEN_ATTR, '');
        hidden.push(block);
      }
    }

    const bundle = { result, entries, hidden };
    bundles.add(bundle);
    for (const e of entries) {
      bundled.set(e.node, bundle);
      checked.set(e.node, e.node.data);
    }
  }

  /**
   * 이어 붙인 문자열에서 여러 노드에 걸친 Base64를 찾아 묶는다.
   * 노드 하나 안에서 끝나는 것은 건너뛴다(decorateTextNode가 처리).
   * @returns {number} 만든 묶음 수
   */
  function joinRun(joined, opts, display) {
    let count = 0;
    for (const m of base64.findJoined(joined.text, opts)) {
      const covered = joined.pieces.filter((pc) => pc.start < m.end && pc.end > m.start);
      const lines = covered.filter(
        (pc) => joined.text.slice(Math.max(pc.start, m.start), Math.min(pc.end, m.end)).trim() !== '',
      );
      if (lines.length < 2) continue;
      if (covered.some((pc) => bundled.has(pc.node) || !pc.node.isConnected)) continue;
      makeBundle(m, covered, display);
      count++;
    }
    return count;
  }

  /**
   * 영역 안에서 여러 노드에 나뉜 Base64를 이어 붙여 푼다(display.join: 'paragraph' 본문, 'line' 댓글).
   * nodes는 이번에 새로 검사하는 텍스트 노드들이다. 그중 넓은 줄 후보가 MIN_WIDE_NODES개(1개) 이상일 때만 잇는다.
   * @returns {number} 만든 묶음 수
   */
  function joinArea(scope, nodes, opts, display) {
    let wide = 0;
    for (const n of nodes) {
      if (WIDE_LINE.test(n.data) && ++wide >= MIN_WIDE_NODES) break;
    }
    if (wide < MIN_WIDE_NODES) return 0;

    let count = 0;
    if (display.join === 'paragraph') {
      const seen = new Set();
      for (const n of nodes) {
        const p = n.parentElement;
        if (!WIDE_LINE.test(n.data) || seen.has(p) || p === scope || !isTextParagraph(p)) continue;
        const run = paragraphRun(p);
        for (const q of run) seen.add(q);
        if (run.length > 1) count += joinRun(joinText(run), opts, display);
      }
    } else if (display.join === 'line') {
      for (const run of lineRuns(scope)) {
        if (run.some((n) => WIDE_LINE.test(n.data))) count += joinRun(joinText(run), opts, display);
      }
    }
    return count;
  }

  /**
   * 묶음을 되돌린다: 결과 요소를 빼고, 기록한 노드의 내용을 되돌리고, 숨김 속성을 뗀다.
   * 내용이 바꾼 내용과 달라진 노드(프레임워크가 다시 그림)는 덮어쓰지 않는다.
   */
  function revertBundle(bundle) {
    if (pop && pop.anchor === bundle.result) closePopover();
    bundle.result.remove();
    for (const e of bundle.entries) {
      if (e.node.data === e.after && e.after !== e.before) e.node.data = e.before;
      bundled.delete(e.node);
      checked.delete(e.node); // 다음 처리에서 다시 검사한다
    }
    for (const el of bundle.hidden) el.removeAttribute(HIDDEN_ATTR);
    bundles.delete(bundle);
  }

  /** 묶음의 노드 중 하나라도 문서에서 떨어졌거나 내용이 달라졌으면(프레임워크가 다시 그림) true */
  function isBroken(bundle) {
    if (!bundle.result.isConnected) return true;
    return bundle.entries.some((e) => !e.node.isConnected || e.node.data !== e.after);
  }

  /**
   * 프레임워크가 내용을 바꾼 원래 노드의 예전 뒷부분을 걷어낸다. 걷어낸 개수를 돌려준다.
   * 묶음은 노드 하나라도 바뀌었으면 묶음 전체를 되돌린다.
   */
  function reconcile() {
    // 화면이 바뀌어 원래 글자가 사라졌거나, 차단해서 가려졌으면 닫는다
    if (pop && (!pop.anchor.isConnected || pop.anchor.closest('[data-b64d-blocked]'))) closePopover();
    let removed = 0;
    for (const bundle of [...bundles]) {
      if (isBroken(bundle)) {
        revertBundle(bundle);
        removed++;
      }
    }
    for (const [node, rec] of tracked) {
      if (!node.isConnected) {
        tracked.delete(node);
      } else if (node.data !== rec.prefix) {
        for (const part of rec.parts) {
          if (part.isConnected) {
            part.remove();
            removed++;
          }
        }
        tracked.delete(node);
      }
    }
    return removed;
  }

  /** 한 영역(요소) 안을 모두 처리한다. */
  function decorateArea(scope, opts, display, skipSelector) {
    const nodes = collectTextNodes(scope, skipSelector);
    let count = 0;
    // 여러 노드에 나뉜 Base64를 먼저 묶는다. 묶음에 든 줄은 혼자 풀리더라도 따로 풀지 않는다.
    if (display.join && nodes.length >= MIN_JOIN_NODES) count += joinArea(scope, nodes, opts, display);
    for (const node of nodes) {
      if (bundled.has(node)) continue;
      count += decorateTextNode(node, opts, display);
    }
    return count;
  }

  /** 치환한 요소를 모두 원문 텍스트로 되돌린다. */
  function restoreAll(scope = document) {
    closePopover();
    // 묶음은 여러 줄 원문을 한 텍스트 노드로 넣지 않고, 기록한 노드의 내용을 되돌린다.
    for (const bundle of [...bundles]) revertBundle(bundle);
    bundled.clear();
    for (const el of scope.querySelectorAll(`.${CLS}`)) {
      el.replaceWith(document.createTextNode(el.dataset.b64dOriginal || ''));
    }
    tracked.clear();
    checked = new WeakMap(); // 설정(최소 길이 등)이 바뀌었을 수 있으니 처음부터 다시 검사
  }

  function countAll(scope = document) {
    return scope.querySelectorAll(`.${CLS}`).length;
  }

  const FADE_MS = 180;

  /** 카드의 전환 버튼: 아이콘을 한 바퀴 돌리고, 내용을 잠깐 흐리게 했다가 바꾼다. */
  function toggleCard(btn) {
    const span = btn.closest(`.${CLS}-card`);
    btn.classList.remove('is-spinning');
    void btn.offsetWidth; // 연속으로 눌러도 매번 다시 돌게
    btn.classList.add('is-spinning');
    const body = span.querySelector(`.${CLS}-body`);
    body.classList.add('is-fading');
    setTimeout(() => {
      span.dataset.b64dShowing = span.dataset.b64dShowing === 'original' ? 'decoded' : 'original';
      renderCard(span);
      body.classList.remove('is-fading');
    }, FADE_MS);
  }

  async function writeClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 클립보드 API를 못 쓰는 환경이면 예전 방식으로 복사한다
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      document.body.append(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
      return ok;
    }
  }

  /** 복사 버튼: text를 복사하고 잠깐 체크 표시를 띄운다. */
  async function copyWithFeedback(btn, text) {
    if (!(await writeClipboard(text))) return;
    btn.replaceChildren(icon('check'));
    btn.classList.add('is-done');
    clearTimeout(btn._b64dTimer);
    btn._b64dTimer = setTimeout(() => {
      btn.replaceChildren(icon('copy'));
      btn.classList.remove('is-done');
    }, 1200);
  }

  /** 카드의 복사 버튼: 지금 보이는 쪽(주소 또는 원문)을 복사한다. */
  function copyCard(btn) {
    const span = btn.closest(`.${CLS}-card`);
    const original = span.dataset.b64dShowing === 'original';
    copyWithFeedback(btn, original ? span.dataset.b64dOriginal : span.dataset.b64dDecoded.trim());
  }

  /**
   * 글자 결과의 원문 말풍선. 글자 자체를 원문으로 바꾸면 길이가 달라져 주변 글이 밀리므로,
   * 원문은 글자 아래(자리가 없으면 위)에 띄운다. 한 번에 하나만 열린다.
   * 말풍선은 처리 대상 영역 밖(body 끝)에 붙여서 화면 감시에 걸리지 않게 한다.
   */
  let pop = null; // { el, anchor }

  function openPopover(anchor) {
    closePopover();
    const box = el('div', `${CLS}-pop`);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Base64 원문');

    const text = el('div', `${CLS}-pop-text`);
    text.append(
      el('span', `${CLS}-pop-label`, `Base64 원문${depthNote(anchor)}`),
      el('span', `${CLS}-pop-raw`, anchor.dataset.b64dOriginal),
    );
    const copy = button(`${CLS}-pop-copy`, 'copy');
    copy.title = '원문 복사';
    copy.setAttribute('aria-label', '원문 복사');
    box.append(text, copy);

    document.body.append(box);
    pop = { el: box, anchor };
    anchor.classList.add('is-open');
    anchor.setAttribute('aria-expanded', 'true');
    placePopover();
  }

  function closePopover() {
    if (!pop) return;
    pop.el.remove();
    pop.anchor.classList.remove('is-open');
    pop.anchor.setAttribute('aria-expanded', 'false');
    pop = null;
  }

  function placePopover() {
    if (!pop) return;
    const GAP = 6;
    const MARGIN = 8;
    // 여러 줄로 나뉜 글자면 처음 눌린 줄이 아니라 첫 줄을 기준으로 한다
    const r = pop.anchor.getClientRects()[0] || pop.anchor.getBoundingClientRect();
    const w = pop.el.offsetWidth;
    const h = pop.el.offsetHeight;
    const left = Math.max(MARGIN, Math.min(r.left, innerWidth - w - MARGIN));
    const below = r.bottom + GAP;
    const top = below + h > innerHeight - MARGIN && r.top - GAP - h > MARGIN ? r.top - GAP - h : below;
    pop.el.style.left = `${left + scrollX}px`;
    pop.el.style.top = `${top + scrollY}px`;
  }

  /** 클릭 처리(원문 보기, 복사, 말풍선 닫기). 문서 전체 처리와 클릭을 가두는 요소가 함께 쓴다. */
  function handleClick(e, doc = document) {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const btn = target.closest(`.${CLS}-card .${CLS}-btn`);
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      if (btn.classList.contains(`${CLS}-toggle`)) toggleCard(btn);
      else copyCard(btn);
      return;
    }

    if (pop && pop.el.contains(target)) {
      const copy = target.closest(`.${CLS}-pop-copy`);
      if (copy) {
        e.preventDefault();
        copyWithFeedback(copy, pop.anchor.dataset.b64dOriginal);
      }
      return; // 말풍선 안을 누른 것(글자 고르기 등)은 닫지 않는다
    }

    const span = target.closest(`.${CLS}[data-b64d-clickable]`);
    if (!span) {
      closePopover();
      return;
    }
    const sel = doc.getSelection && doc.getSelection();
    if (sel && !sel.isCollapsed) return; // 글자를 드래그해 고르는 중이면 열지 않는다
    if (pop && pop.anchor === span) closePopover();
    else openPopover(span);
  }

  /**
   * 클릭을 가두는 영역(댓글)의 디코딩 요소에 다는 처리.
   * 문서 전체 처리는 버블 단계 끝(document)에서 받아 댓글 행의 클릭 처리보다 늦으므로,
   * 요소 자체에서 처리하고 바깥으로 퍼지지 않게 막는다. 링크의 기본 동작(주소 열기)은 막지 않는다.
   */
  function onIsolatedClick(e) {
    handleClick(e);
    e.stopPropagation();
  }

  /** 문서 전체에 한 번만 다는 처리(원문 보기, 복사, 말풍선 닫기). */
  function installClickHandler(doc = document) {
    doc.addEventListener('click', (e) => handleClick(e, doc));

    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closePopover();
    });
    root.addEventListener('resize', placePopover);
  }

  const replacer = { decorateArea, decorateTextNode, reconcile, restoreAll, countAll, installClickHandler, setLinkState, icon };
  root.B64D = Object.assign(root.B64D || {}, { replacer });
})(globalThis);
