// 차단한 사용자의 댓글과 글 목록의 글을 안내 문구로 가리거나 자리까지 없앤다.
// 페이지 노드는 지우거나 옮기지 않고 속성만 붙여 CSS로 숨긴다. 프레임워크가 행을 재사용해도 맞도록 매번 다시 판단한다.
(function (root) {
  'use strict';

  const { blocklist, selectors } = root.B64D;

  const BLOCKED_ATTR = 'data-b64d-blocked';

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

  /** 화면의 사용자들(users.findAll)에 차단 목록을 적용한다. noTrace면 안내 문구도 남기지 않는다. */
  function apply(users, index, noTrace) {
    /** 숨길 요소 → BLOCKED_ATTR의 값 */
    const hide = new Map();
    for (const { el, id, nick, comment } of users) {
      if (comment) {
        if (!blocklist.isBlockedUser(index, id, nick)) continue;
        const { row, aside } = ownParts(comment, el);
        hide.set(row, noTrace ? GONE : 'comment');
        for (const part of aside) hide.set(part, noTrace ? GONE : 'blank');
      } else if (id === null && blocklist.isBlockedInList(index, nick)) {
        hidePost(hide, el.closest('a'), noTrace);
      }
    }
    for (const el of document.querySelectorAll(`[${BLOCKED_ATTR}]`)) if (!hide.has(el)) el.removeAttribute(BLOCKED_ATTR);
    for (const [el, kind] of hide) el.setAttribute(BLOCKED_ATTR, kind);
  }

  function clear() {
    for (const el of document.querySelectorAll(`[${BLOCKED_ATTR}]`)) el.removeAttribute(BLOCKED_ATTR);
  }

  root.B64D = Object.assign(root.B64D || {}, { blocker: { apply, clear } });
})(globalThis);
