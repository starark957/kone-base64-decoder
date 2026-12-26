// 차단한 사용자의 댓글과 글 목록의 글을 안내 문구로 가리거나 자리까지 없앤다. 차단은 닉네임(게시물 작성자, 댓글, 글 목록)을 우클릭해 나오는 메뉴에서 한다.
// 페이지 노드는 지우거나 옮기지 않고 속성만 붙여 CSS로 숨긴다. 프레임워크가 행을 재사용해도 맞도록 매번 다시 판단한다.
(function (root) {
  'use strict';

  const { selectors, blocklist, replacer } = root.B64D;

  const BLOCKED_ATTR = 'data-b64d-blocked';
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
   * BLOCKED_ATTR의 값. 문구와 모양은 content.css에 있다.
   * - row, title: 글 목록의 행은 자리를 그대로 두고 안 보이게만 하고, 제목 자리에 "차단한 사용자의 글"을 보인다
   * - post, comment: 내용을 모두 없애고 그 자리에 "차단한 사용자의 글/댓글"만 보인다(post는 제목을 못 찾은 행)
   * - blank: 보이지 않지만 자리는 남는다(프로필 사진 칸. 없애면 문구와 답글의 줄이 어긋난다)
   * - gone: 자리까지 없앤다
   */
  const GONE = 'gone';

  /**
   * 댓글 하나에서 숨길 요소. 답글이 댓글 블록 안쪽에 들어 있어서 블록을 통째로 숨기면 다른 사람의 답글까지 사라진다.
   * 닉네임이 든 줄(row)과 그 옆의 프로필 사진 칸(aside)만 숨기고 답글은 남긴다.
   */
  function ownParts(comment, link) {
    const path = [];
    for (let el = link; el !== comment; el = el.parentElement) path.push(el);
    const column = path.at(-1); // 댓글 블록 바로 아래 칸(닉네임 줄·내용과 답글들이 들어 있다)
    const row = path.at(-2) ?? column;
    return { row, aside: [...comment.children].filter((el) => el !== column) };
  }

  /** 글 목록의 행 하나를 숨길 요소에 더한다. 데스크톱·모바일 제목이 한 행에 함께 있어 모두 표시한다. */
  function hidePost(hide, row, noTrace) {
    const titles = noTrace ? [] : row.querySelectorAll(selectors.listTitle);
    hide.set(row, noTrace ? GONE : titles.length > 0 ? 'row' : 'post');
    for (const title of titles) hide.set(title, 'title');
  }

  /** 지금 화면에 차단 목록을 적용한다. noTrace면 안내 문구도 남기지 않는다. */
  function apply(index, noTrace) {
    active = true;
    /** 숨길 요소 → BLOCKED_ATTR의 값 */
    const hide = new Map();
    for (const comment of document.querySelectorAll(COMMENT)) {
      const link = nameLink(comment);
      if (!link) continue;
      const id = blocklist.userIdFromHref(link.getAttribute('href'));
      if (blocklist.isBlockedUser(index, id, link.textContent.trim())) {
        const { row, aside } = ownParts(comment, link);
        hide.set(row, noTrace ? GONE : 'comment');
        for (const el of aside) hide.set(el, noTrace ? GONE : 'blank');
      }
    }
    if (index.nicks.size > 0) {
      for (const author of document.querySelectorAll(selectors.block.listAuthor)) {
        if (blocklist.isBlockedInList(index, author.textContent.trim())) hidePost(hide, author.closest('a'), noTrace);
      }
    }
    for (const el of document.querySelectorAll(`[${BLOCKED_ATTR}]`)) if (!hide.has(el)) el.removeAttribute(BLOCKED_ATTR);
    for (const [el, kind] of hide) el.setAttribute(BLOCKED_ATTR, kind);
  }

  /** 숨긴 것을 되돌리고 우클릭을 가로채지 않는다. */
  function clear() {
    active = false;
    closeMenu();
    for (const el of document.querySelectorAll(`[${BLOCKED_ATTR}]`)) el.removeAttribute(BLOCKED_ATTR);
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

  /**
   * 우클릭한 곳의 사용자. 닉네임 위가 아니면 null.
   * 글 목록에는 ID가 없어서 id가 null이고, 닉네임으로 차단한다.
   */
  function userAt(target) {
    const author = target.closest(selectors.block.listAuthor);
    if (author) return { id: null, nick: author.textContent.trim() };
    const link = target.closest(USER_LINK);
    if (!link) return null;
    // 댓글 내용 속의 프로필 링크나 사진 링크는 닉네임이 아니다
    const comment = link.closest(COMMENT);
    if (comment ? nameLink(comment) !== link : !link.matches(selectors.block.postAuthor)) return null;
    const id = blocklist.userIdFromHref(link.getAttribute('href'));
    return id && { id, nick: link.textContent.trim() };
  }

  function openMenu({ id, nick }, x, y) {
    closeMenu();
    const el = (tag, name, text) => {
      const node = document.createElement(tag);
      node.className = `${MENU_CLASS}-${name}`;
      if (text) node.textContent = text;
      return node;
    };
    menu = document.createElement('div');
    menu.className = MENU_CLASS;
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', '사용자 메뉴');

    // 목록에서 차단하면 닉네임이 같은 다른 사람도 숨겨지므로 이름과 설명으로 구별한다
    const btn = el('button', 'item');
    btn.type = 'button';
    btn.title = '해제는 확장 팝업에서 합니다';
    const label = el('span', 'label', id === null ? '닉네임 차단' : '사용자 차단');
    if (id === null) label.append(el('span', 'note', '닉네임이 같은 사람도 함께 가립니다'));
    btn.append(replacer.icon('ban'), label);
    btn.addEventListener('click', () => {
      closeMenu();
      save(id, nick);
    });

    menu.append(el('div', 'head', '코네 Base64 디코더'), el('div', 'name', nick), btn);
    document.body.append(menu);
    // 화면 밖으로 나가지 않게 커서 옆에 둔다
    menu.style.left = `${Math.max(8, Math.min(x, root.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, root.innerHeight - menu.offsetHeight - 8))}px`;
    btn.focus({ preventScroll: true });
  }

  /** 닉네임 위의 우클릭만 가로챈다. Shift를 누르면 브라우저 메뉴가 그대로 나온다. */
  function onContextMenu(e) {
    const target = e.target instanceof Element ? e.target : null;
    if (menu && target && menu.contains(target)) return;
    closeMenu();
    if (!active || e.shiftKey) return;
    const user = target && userAt(target);
    if (!user?.nick) return;
    e.preventDefault();
    e.stopPropagation();
    openMenu(user, e.clientX, e.clientY);
  }

  function installMenuHandlers() {
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('pointerdown', (e) => {
      if (menu && !menu.contains(e.target)) closeMenu();
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenu();
    }, true);
    // 스크롤로는 닫지 않는다. 스크롤 직후에 우클릭하면 늦게 온 scroll 이벤트가 방금 연 메뉴를 닫는다.
    root.addEventListener('blur', closeMenu);
  }

  root.B64D = Object.assign(root.B64D || {}, { blocker: { apply, clear, installMenuHandlers } });
})(globalThis);
