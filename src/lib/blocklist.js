// 차단한 사용자 목록. 설정과 같은 chrome.storage.sync에 두되, 사용자마다 키 하나로 저장한다.
// - `block:<ID>`: 댓글처럼 프로필 링크가 있는 곳에서 차단한 사용자
// - `blocknick:<닉네임>`: ID를 알 수 없는 글 목록에서 차단한 닉네임
// 목록을 한 키에 모으면 두 탭에서 겹쳐 차단할 때 서로 덮고, 항목당 8KB 제한에도 걸린다.
(function (root) {
  'use strict';

  const ID_PREFIX = 'block:';
  const NICK_PREFIX = 'blocknick:';

  /** 프로필 주소(/u/<ID>)에서 사용자 ID를 뽑는다. 프로필 주소가 아니면 null. */
  function userIdFromHref(href) {
    if (!href) return null;
    try {
      const m = /^\/u\/([^/]+)/.exec(new URL(href, 'https://kone.gg').pathname);
      return m ? decodeURIComponent(m[1]) : null;
    } catch {
      return null;
    }
  }

  /** 저장소 전체 값에서 차단 항목만 골라 최근에 차단한 순서로 만든다. 닉네임으로 차단한 항목은 id가 null이다. */
  function parse(raw) {
    const list = [];
    for (const [key, v] of Object.entries(raw || {})) {
      if (!v || typeof v !== 'object') continue;
      const at = Number(v.at) || 0;
      if (key.startsWith(ID_PREFIX) && key.length > ID_PREFIX.length) {
        list.push({ at, key, id: key.slice(ID_PREFIX.length), nick: typeof v.nick === 'string' ? v.nick : '' });
      } else if (key.startsWith(NICK_PREFIX) && key.length > NICK_PREFIX.length) {
        list.push({ at, key, id: null, nick: key.slice(NICK_PREFIX.length) });
      }
    }
    return list.sort((a, b) => b.at - a.at).map(({ key, id, nick }) => ({ key, id, nick }));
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

  /** 차단한다. ID를 모르면(null) 닉네임으로 저장한다. 저장 한도(약 500명)를 넘으면 저장소가 던지는 오류를 그대로 넘긴다. */
  async function add(id, nick) {
    const name = nick.trim();
    const at = Date.now();
    await root.B64D.api.storageSet(id === null ? { [NICK_PREFIX + name]: { at } } : { [ID_PREFIX + id]: { nick: name, at } });
  }

  /** 해제한다. key는 parse가 돌려준 항목의 key. */
  async function remove(key) {
    await root.B64D.api.storageRemove(key);
  }

  /** 차단 목록이 바뀔 때마다 새 목록으로 cb를 부른다. */
  function onChange(cb) {
    return root.B64D.api.onStorageChanged((changes) => {
      if (Object.keys(changes).some((k) => k.startsWith(ID_PREFIX) || k.startsWith(NICK_PREFIX))) load().then(cb);
    });
  }

  const blocklist = { userIdFromHref, parse, toIndex, isBlockedInList, isBlockedUser, load, add, remove, onChange };

  if (typeof module === 'object' && module.exports) module.exports = blocklist;
  else root.B64D = Object.assign(root.B64D || {}, { blocklist });
})(globalThis);
