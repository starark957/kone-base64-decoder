// 화면에 나온 사용자(게시물 작성자, 댓글, 글 목록)를 찾는다. 차단·메모·우클릭 메뉴가 함께 쓴다.
(function (root) {
  'use strict';

  const { selectors, userEntries } = root.B64D;
  const { comment: COMMENT, userLink: USER_LINK, postAuthor: POST_AUTHOR, listAuthor: LIST_AUTHOR } = selectors.user;

  /** 댓글 블록 자신의 닉네임 링크. 프로필 사진 링크(글자 없음)와 안쪽 답글의 링크는 고르지 않는다. */
  function nameLink(comment) {
    for (const a of comment.querySelectorAll(USER_LINK)) {
      if (a.textContent.trim() && a.closest(COMMENT) === comment) return a;
    }
    return null;
  }

  /**
   * 닉네임 요소를 사용자로 읽는다. 글 목록에는 ID가 없어서 id가 null이다.
   * @returns {{ el: Element, id: string | null, nick: string, comment: Element | null } | null}
   */
  function read(el, comment = null) {
    const nick = el.textContent.trim();
    const isLink = el.matches(USER_LINK);
    const id = isLink ? userEntries.userIdFromHref(el.getAttribute('href')) : null;
    return nick && (id || !isLink) ? { el, id, nick, comment } : null;
  }

  /** 지금 화면의 모든 사용자 */
  function findAll() {
    const out = [...document.querySelectorAll(LIST_AUTHOR), ...document.querySelectorAll(POST_AUTHOR)].map((el) => read(el));
    for (const comment of document.querySelectorAll(COMMENT)) {
      const link = nameLink(comment);
      if (link) out.push(read(link, comment));
    }
    return out.filter(Boolean);
  }

  /** target이 닉네임 위이면 그 사용자, 아니면 null. 댓글 내용 속의 프로필 링크나 사진 링크는 닉네임이 아니다. */
  function at(target) {
    const author = target.closest(LIST_AUTHOR);
    if (author) return read(author);
    const link = target.closest(USER_LINK);
    const comment = link?.closest(COMMENT) ?? null;
    if (!link || (comment ? nameLink(comment) !== link : !link.matches(POST_AUTHOR))) return null;
    return read(link, comment);
  }

  root.B64D = Object.assign(root.B64D || {}, { users: { findAll, at } });
})(globalThis);
