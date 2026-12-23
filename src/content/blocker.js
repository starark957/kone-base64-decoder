// 차단한 사용자의 댓글과 글 목록의 글을 숨긴다. 차단은 댓글 닉네임 옆의 '차단' 버튼이나, 글 목록 작성자 이름의 우클릭으로 한다.
// 페이지 노드는 지우거나 옮기지 않고 속성만 붙여 CSS로 숨긴다. 프레임워크가 행을 재사용해도 맞도록 매번 다시 판단한다.
(function (root) {
  'use strict';

  const { selectors, blocklist } = root.B64D;

  const BLOCKED_ATTR = 'data-b64d-blocked';
  const BUTTON_CLASS = 'b64d-block-btn';
  const MENU_CLASS = 'b64d-menu';
  const { comment: COMMENT, userLink: USER_LINK } = selectors.block;

  /** 사용자 차단이 켜져 있는지 (꺼져 있으면 우클릭을 가로채지 않는다) */
  let active = false;
  /** 열려 있는 우클릭 메뉴 */
  let menu = null;

  /** 댓글 블록 자신의 닉네임 링크. 프로필 사진 링크(글자 없음)와 안쪽 답글의 링크는 고르지 않는다. */
  function nameLink(comment) {
    for (const a of comment.querySelectorAll(USER_LINK)) {
      if (a.textContent.trim() && a.closest(COMMENT) === comment) return a;
    }
    return null;
  }

  /**
   * 댓글 하나에서 숨길 요소. 답글이 댓글 블록 안쪽에 들어 있어서 블록을 통째로 숨기면 다른 사람의 답글까지 사라진다.
   * 닉네임이 든 줄(row)과 그 옆의 프로필 사진 칸만 숨기고 답글은 남긴다.
   */
  function ownParts(comment, link) {
    const path = [];
    for (let el = link; el !== comment; el = el.parentElement) path.push(el);
    const column = path.at(-1); // 댓글 블록 바로 아래 칸(닉네임 줄·내용과 답글들이 들어 있다)
    const row = path.at(-2) ?? column;
    return [row, ...[...comment.children].filter((el) => el !== column)];
  }

  function addButton(link) {
    const holder = link.parentElement;
    if (holder.querySelector(`:scope > .${BUTTON_CLASS}`)) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = BUTTON_CLASS;
    btn.textContent = '차단';
    btn.title = '이 사용자의 댓글과 글 숨기기';
    holder.append(btn);
  }

  /** 지금 화면에 차단 목록을 적용한다. */
  function apply(index) {
    active = true;
    const hide = new Set();
    for (const comment of document.querySelectorAll(COMMENT)) {
      const link = nameLink(comment);
      if (!link) continue;
      addButton(link);
      const id = blocklist.userIdFromHref(link.getAttribute('href'));
      if (blocklist.isBlockedUser(index, id, link.textContent.trim())) {
        for (const el of ownParts(comment, link)) hide.add(el);
      }
    }
    for (const link of document.querySelectorAll(selectors.block.postAuthor)) {
      if (link.textContent.trim()) {
        addButton(link);
        break;
      }
    }
    if (index.nicks.size > 0) {
      for (const author of document.querySelectorAll(selectors.block.listAuthor)) {
        if (blocklist.isBlockedInList(index, author.textContent.trim())) hide.add(author.closest('a'));
      }
    }
    for (const el of document.querySelectorAll(`[${BLOCKED_ATTR}]`)) if (!hide.has(el)) el.removeAttribute(BLOCKED_ATTR);
    for (const el of hide) el.setAttribute(BLOCKED_ATTR, '');
  }

  /** 숨긴 것을 되돌리고 버튼을 없앤다. */
  function clear() {
    active = false;
    closeMenu();
    for (const el of document.querySelectorAll(`[${BLOCKED_ATTR}]`)) el.removeAttribute(BLOCKED_ATTR);
    for (const btn of document.querySelectorAll(`.${BUTTON_CLASS}`)) btn.remove();
  }

  async function block(btn) {
    const link = btn.parentElement.querySelector(USER_LINK);
    const id = blocklist.userIdFromHref(link?.getAttribute('href'));
    if (!id) return;
    const nick = link.textContent.trim();
    const ok = root.confirm(
      `'${nick}' 님을 차단할까요?\n\n이 사용자의 댓글과 글 목록의 글이 보이지 않게 됩니다. 확장 아이콘을 누르면 나오는 창에서 해제할 수 있습니다.`,
    );
    if (ok) await save(id, nick);
  }

  async function save(id, nick) {
    try {
      await blocklist.add(id, nick);
    } catch {
      root.alert('차단하지 못했습니다. 페이지를 새로고침하고 다시 해 보세요. 차단한 사용자가 아주 많으면(약 500명) 더 저장할 수 없습니다.');
    }
  }

  function closeMenu() {
    menu?.remove();
    menu = null;
  }

  /** 글 목록 작성자 이름의 우클릭 메뉴. 목록에는 ID가 없으므로 닉네임으로 차단한다. */
  function openMenu(nick, x, y) {
    closeMenu();
    menu = document.createElement('div');
    menu.className = MENU_CLASS;
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', '사용자 차단');
    const name = document.createElement('div');
    name.className = `${MENU_CLASS}-name`;
    name.textContent = nick;
    const note = document.createElement('div');
    note.className = `${MENU_CLASS}-note`;
    note.textContent = '닉네임이 같은 글과 댓글을 모두 숨깁니다. 해제는 확장 팝업에서 합니다.';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '차단';
    btn.addEventListener('click', () => {
      closeMenu();
      save(null, nick);
    });
    menu.append(name, note, btn);
    document.body.append(menu);
    // 화면 밖으로 나가지 않게 커서 옆에 둔다
    menu.style.left = `${Math.max(8, Math.min(x, root.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, root.innerHeight - menu.offsetHeight - 8))}px`;
    btn.focus({ preventScroll: true });
  }

  /** 작성자 이름 위의 우클릭만 가로챈다. Shift를 누르면 브라우저 메뉴가 그대로 나온다. */
  function onContextMenu(e) {
    const target = e.target instanceof Element ? e.target : null;
    if (menu && target && menu.contains(target)) return;
    closeMenu();
    if (!active || e.shiftKey) return;
    const nick = target?.closest(selectors.block.listAuthor)?.textContent.trim();
    if (!nick) return;
    e.preventDefault();
    e.stopPropagation();
    openMenu(nick, e.clientX, e.clientY);
  }

  function installMenuHandlers() {
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('pointerdown', (e) => {
      if (menu && !menu.contains(e.target)) closeMenu();
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenu();
    }, true);
    document.addEventListener('scroll', closeMenu, { capture: true, passive: true });
    root.addEventListener('blur', closeMenu);
  }

  /** 댓글 행의 클릭 처리보다 먼저 받도록 문서의 캡처 단계에서 한 번만 단다. */
  function installClickHandler() {
    document.addEventListener(
      'click',
      (e) => {
        const btn = e.target instanceof Element ? e.target.closest(`.${BUTTON_CLASS}`) : null;
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        block(btn);
      },
      true,
    );
  }

  root.B64D = Object.assign(root.B64D || {}, { blocker: { apply, clear, installClickHandler, installMenuHandlers } });
})(globalThis);
