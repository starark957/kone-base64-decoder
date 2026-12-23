// 코네 화면 구조에 의존하는 선택자. 코네가 구조를 바꾸면 이 파일만 고친다.
// 2026-11-26 확인 기준(댓글은 2026-12-14 확인, 답글 구조는 2026-12-15 확인).
(function (root) {
  'use strict';

  const selectors = Object.freeze({
    /** 게시물 본문 (읽기 전용 tiptap 렌더링) */
    postBody: '#post-article .article-prose',
    /** 게시물 제목 (링크 아님) */
    postTitle: '#post-article header h1',
    /**
     * 글 목록 제목.
     * - 게시판·검색 목록: 행 전체가 <a>이고 한 행에 데스크톱·모바일 레이아웃이 함께 있다.
     *   같은 클래스의 span이 작성자 칸에도 쓰이므로 위치로 고른다.
     * - 홈 화면의 서브별 미리보기 목록: <a> 바로 아래 한 줄짜리 제목 span (2026-11-27 확인)
     * - 프로필의 게시글 탭: 두 줄짜리 굵은 제목 span. 댓글 탭의 글 제목(font-medium)은 고르지 않는다.
     */
    listTitle: [
      'a[href*="/s/"] div[title] > div.min-w-0 > div.flex > span.text-ellipsis',
      'a[href*="/s/"] .md\\:hidden div.flex-col > div.flex.overflow-hidden > span.text-ellipsis',
      'a[href*="/s/"] > span.line-clamp-1',
      'a[href*="/s/"] span.line-clamp-2.font-semibold',
    ].join(', '),
    /**
     * 게시물 댓글 내용(2026-12-14 확인).
     * 댓글 하나가 [id^="comment-"] 블록이고, 내용은 .max-w-full 바로 아래 whitespace-pre-wrap div의 글자다.
     * 닉네임·시간·(수정됨)·버튼은 다른 줄에 있어 고르지 않고, 코네콘 댓글은 이 div가 없다(이미지 블록).
     * 답글(대댓글)도 같은 [id^="comment-"] 블록이 부모 댓글 블록 안쪽에 들어가므로 깊이를 제한하지 않는다(2026-12-15 확인).
     */
    comment: '#post-comment [id^="comment-"] .max-w-full > div.whitespace-pre-wrap',
    /** 사용자 차단에 쓰는 선택자 */
    block: Object.freeze({
      /** 댓글 블록. 답글도 같은 블록이 부모 블록 안쪽에 들어간다. */
      comment: '#post-comment [id^="comment-"]:not(#comment-list, #comment-input)',
      /** 프로필 링크. 댓글마다 사진 링크와 닉네임 링크가 하나씩 있다. */
      userLink: 'a[href^="/u/"]',
      /** 게시물 작성자의 프로필 링크. 실제 코네에서 확인하지 못한 추정이다. 맞지 않으면 버튼이 안 붙을 뿐이다. */
      postAuthor: '#post-article header a[href^="/u/"]',
      /**
       * 게시판·검색 목록의 작성자 닉네임(데스크톱·모바일). 목록에는 프로필 링크가 없어 ID를 알 수 없다.
       * 홈 화면 미리보기와 프로필의 목록에는 작성자가 표시되지 않는다.
       */
      listAuthor: [
        'a[href*="/s/"] div[title] > div.flex.min-w-0 span.align-middle',
        'a[href*="/s/"] .md\\:hidden div.justify-between span.align-middle',
      ].join(', '),
    }),
    /** 처리하지 않을 요소 */
    skip: 'script, style, noscript, textarea, input, [contenteditable="true"]',
  });

  root.B64D = Object.assign(root.B64D || {}, { selectors });
})(globalThis);
