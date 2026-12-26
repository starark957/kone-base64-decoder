// 코네 페이지에 주입되는 콘텐츠 스크립트.
// 설정을 읽어 게시물 본문·제목, 글 목록 제목과 댓글을 디코딩하고, 차단한 사용자를 숨기고, 메모를 보여 준다. 화면이 다시 그려지면 재처리한다.
(function (root) {
  'use strict';

  const { settings, selectors, base64, replacer, blocklist, memos, users, blocker, memoView, userMenu, linkStatus } = root.B64D;

  /** 처리가 무거울 때(긴 글 등) 다음 처리까지 기다리는 시간 */
  const THROTTLE_MS = 200;
  /** 마지막 처리가 이보다 빨랐으면 기다리지 않고 바로 처리한다(화면에 원문이 한 번도 안 보이게) */
  const CHEAP_SCAN_MS = 8;

  let current = settings.normalize(undefined);
  /** 차단한 사용자 색인 */
  let blocked = blocklist.toIndex([]);
  /** 사용자 메모 목록 */
  let memoList = [];
  let observer = null;
  let timer = 0;

  /**
   * 처리할 수 있는 영역 목록. 본문·댓글은 풀린 주소를 링크로 만들고,
   * 제목은 텍스트로만 바꾼다(목록 제목은 링크 안이라 클릭 전환 없이 원문 툴팁만 붙는다).
   * key는 영역별 켜기·끄기 설정 이름이다.
   * isolateClicks: 디코딩한 요소를 누른 클릭이 바깥(댓글 행의 클릭 처리)으로 퍼지지 않게 한다.
   * 목록 제목은 <a> 안이라 막으면 페이지 라우터가 클릭을 못 받으므로 댓글에만 쓴다.
   * join: 여러 노드에 나뉜 Base64를 이어 붙여 푸는 방식(이슈 #26). 본문은 줄마다 <p>('paragraph'),
   * 댓글은 줄마다 텍스트 노드('line')로 그려진다. 제목·목록 제목은 한 줄 영역이라 잇지 않는다.
   */
  const ALL_AREAS = Object.freeze([
    { key: 'areaBody', selector: selectors.postBody, opts: base64.AREA.body, linkify: true, join: 'paragraph' },
    { key: 'areaTitle', selector: selectors.postTitle, opts: base64.AREA.title, linkify: false },
    { key: 'areaList', selector: selectors.listTitle, opts: base64.AREA.title, linkify: false },
    {
      key: 'areaComment',
      selector: selectors.comment,
      opts: base64.AREA.body,
      linkify: true,
      isolateClicks: true,
      join: 'line',
    },
  ]);

  /** 사용자 차단이나 메모가 켜져 있을 때 바뀌는지 볼 곳 */
  const USER_WATCH = [
    `${selectors.user.comment} ${selectors.user.userLink}`,
    selectors.user.postAuthor,
    selectors.user.listAuthor,
    // 가린 곳 안에서 닉네임이나 제목이 없어지거나 새로 그려지면 다시 가리거나 풀어야 한다
    '[data-b64d-blocked]',
  ];

  /** 지금 설정으로 디코딩할 영역들(꺼져 있으면 빈 배열)과, 바뀌면 다시 처리할 곳의 선택자 합집합 */
  let areas = [];
  let watchUnion = '';

  /** 설정에 맞춰 영역별 기준·표시 방식을 만든다. */
  function buildAreas(s) {
    areas = ALL_AREAS.filter((a) => s.enabled && s[a.key]).map((a) => ({
      selector: a.selector,
      opts: s.shortTokens ? a.opts : { ...a.opts, allowShort: false },
      display: { linkify: a.linkify, koneSameTab: s.koneSameTab, isolateClicks: !!a.isolateClicks, join: a.join || null },
    }));
    watchUnion = [...areas.map((a) => a.selector), ...(s.blockUsers || s.userMemo ? USER_WATCH : [])].join(', ');
  }

  /** 확장이 DOM을 바꾸는 동안에는 감시를 멈춰 자기 변경에 다시 반응하지 않게 한다. */
  function withoutObserver(fn) {
    if (observer) observer.disconnect();
    try {
      fn();
    } finally {
      // href: 프레임워크가 댓글을 재사용하면서 닉네임 글자는 그대로 두고 프로필 주소의 ID만 바꿀 수 있다
      if (observer) observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributeFilter: ['href'] });
    }
  }

  function scan() {
    if (timer) clearTimeout(timer);
    timer = 0;
    if (!watchUnion) return;
    const t0 = performance.now();
    withoutObserver(() => {
      if (current.blockUsers || current.userMemo) {
        const found = users.findAll();
        if (current.blockUsers) blocker.apply(found, blocked, current.blockNoTrace);
        if (current.userMemo) memoView.apply(found, memoList);
      }
      if (areas.length === 0) return;
      replacer.reconcile();
      for (const area of areas) {
        for (const el of document.querySelectorAll(area.selector)) {
          replacer.decorateArea(el, area.opts, area.display, selectors.skip);
        }
      }
    });
    if (current.linkCheck) linkStatus.watch();
    document.documentElement.dataset.b64dCount = String(replacer.countAll());
    debug.scans++;
    debug.lastScanMs = performance.now() - t0;
  }

  /** 테스트용 계측값 (처리 횟수, 마지막 처리 시간) */
  const debug = { scans: 0, lastScanMs: 0 };
  root.B64D.debug = debug;

  /** 바뀐 곳이 처리 대상 영역과 관련 있는지. 시계·조회수 같은 다른 곳의 변경은 무시한다. */
  function isRelevant(records) {
    const union = watchUnion;
    if (!union) return false;
    for (const r of records) {
      const el = r.target.nodeType === Node.ELEMENT_NODE ? r.target : r.target.parentElement;
      if (!el) continue;
      if (el.closest(union)) return true;
      if (r.type === 'childList') {
        for (const n of r.addedNodes) {
          if (n.nodeType === Node.ELEMENT_NODE && (n.matches(union) || n.querySelector(union))) return true;
        }
      }
    }
    return false;
  }

  /**
   * 관련 변경이 생기면 처리한다.
   * - 처리가 가벼우면(지난번 CHEAP_SCAN_MS 미만) 바로 처리한다. 화면 감시 콜백은 브라우저가
   *   화면을 그리기 전에 실행되므로, 글 이동·뒤로·앞으로 가기에서 원문이 깜빡 보이지 않는다.
   * - 무거우면 THROTTLE_MS 뒤에 한 번 처리한다. 이미 예약돼 있으면 미루지 않는다
   *   (변경이 계속 이어져도 처리가 무한히 밀리지 않게).
   */
  function onMutations(records) {
    if (timer || !isRelevant(records)) return;
    if (debug.lastScanMs < CHEAP_SCAN_MS) scan();
    else timer = setTimeout(scan, THROTTLE_MS);
  }

  function updateMenu() {
    userMenu.update({ block: current.blockUsers, memo: current.userMemo, memoList });
  }

  function applySettings(next) {
    current = next;
    buildAreas(next);
    document.documentElement.dataset.b64d = next.enabled ? 'on' : 'off';
    document.documentElement.dataset.b64dColor = next.color;
    linkStatus.clear();
    // 설정이 바뀌면 모두 원문으로 되돌리고 새 설정으로 처음부터 다시 처리한다.
    withoutObserver(() => {
      replacer.restoreAll();
      blocker.clear();
      memoView.clear();
    });
    userMenu.close();
    updateMenu();
    scan();
  }

  replacer.installClickHandler();
  userMenu.install();
  observer = new MutationObserver(onMutations);

  function start() {
    Promise.all([settings.load(), blocklist.load(), memos.load()]).then(([s, list, memoEntries]) => {
      blocked = blocklist.toIndex(list);
      memoList = memoEntries;
      applySettings(s);
      settings.onChange(applySettings);
      blocklist.onChange((next) => {
        blocked = blocklist.toIndex(next);
        scan();
      });
      memos.onChange((next) => {
        memoList = next;
        updateMenu();
        scan();
      });
    });
  }

  // 페이지 프레임워크(SvelteKit)의 하이드레이션이 끝난 뒤 시작한다.
  if (document.readyState === 'complete') start();
  else root.addEventListener('load', start, { once: true });
})(globalThis);
