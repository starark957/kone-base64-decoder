// 차단한 사용자의 댓글과 글 목록의 글을 숨긴다.
// 페이지 노드는 지우거나 옮기지 않고 속성만 붙여 CSS로 숨긴다. 프레임워크가 행을 재사용해도 맞도록 매번 다시 판단한다.
(function (root) {
  'use strict';

  const { blocklist } = root.B64D;

  const BLOCKED_ATTR = 'data-b64d-blocked';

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

  /** 화면의 사용자들(users.findAll)에 차단 목록을 적용한다. */
  function apply(users, index) {
    const hide = new Set();
    for (const { el, id, nick, comment } of users) {
      if (comment) {
        if (blocklist.isBlockedUser(index, id, nick)) for (const part of ownParts(comment, el)) hide.add(part);
      } else if (id === null && blocklist.isBlockedInList(index, nick)) {
        hide.add(el.closest('a'));
      }
    }
    for (const el of document.querySelectorAll(`[${BLOCKED_ATTR}]`)) if (!hide.has(el)) el.removeAttribute(BLOCKED_ATTR);
    for (const el of hide) el.setAttribute(BLOCKED_ATTR, '');
  }

  function clear() {
    for (const el of document.querySelectorAll(`[${BLOCKED_ATTR}]`)) el.removeAttribute(BLOCKED_ATTR);
  }

  root.B64D = Object.assign(root.B64D || {}, { blocker: { apply, clear } });
})(globalThis);
