// 차단한 사용자 목록 (저장 방식은 user-entries.js)
(function (root) {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const entries = (isNode ? require('./user-entries.js') : root.B64D.userEntries).create('block');

  function parse(raw) {
    return entries.parse(raw).map(({ key, id, nick }) => ({ key, id, nick }));
  }

  /** 화면을 처리할 때 쓰는 색인 */
  function toIndex(list) {
    return {
      ids: new Set(list.filter((u) => u.id !== null).map((u) => u.id)),
      nicks: new Set(list.map((u) => u.nick).filter(Boolean)),
      nickOnly: new Set(list.filter((u) => u.id === null).map((u) => u.nick)),
    };
  }

  /** 글 목록의 작성자: ID가 없어서 닉네임으로만 판단한다. */
  function isBlockedInList(index, nick) {
    return index.nicks.has(nick);
  }

  /** ID를 아는 곳(댓글): ID로 판단한다. 닉네임은 닉네임으로 차단한 항목에만 쓴다(닉네임이 같은 다른 사람을 지키려고). */
  function isBlockedUser(index, id, nick) {
    return index.ids.has(id) || index.nickOnly.has(nick);
  }

  async function load() {
    return parse(await root.B64D.api.storageGet(null));
  }

  /** 차단한다. ID를 모르면(null) 닉네임으로 저장한다. */
  function add(id, nick) {
    return entries.set({ id, nick });
  }

  /** 차단 목록이 바뀔 때마다 새 목록으로 cb를 부른다. */
  function onChange(cb) {
    return entries.onChange(() => load().then(cb));
  }

  const blocklist = { parse, toIndex, isBlockedInList, isBlockedUser, load, add, remove: entries.remove, onChange };

  if (isNode) module.exports = blocklist;
  else root.B64D = Object.assign(root.B64D || {}, { blocklist });
})(globalThis);
