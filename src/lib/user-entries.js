// 사용자마다 하나씩 저장하는 항목(차단, 메모)의 읽기·쓰기. 설정과 같은 chrome.storage.sync에 둔다.
// - `<이름>:<ID>`: 프로필 링크가 있는 곳(게시물 작성자, 댓글)에서 저장한 것
// - `<이름>nick:<닉네임>`: ID를 알 수 없는 글 목록에서 저장한 것
// 목록을 한 키에 모으면 두 탭에서 겹쳐 저장할 때 서로 덮고, 항목당 8KB 제한에도 걸린다.
(function (root) {
  'use strict';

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

  function create(name) {
    const ID_PREFIX = `${name}:`;
    const NICK_PREFIX = `${name}nick:`;

    /**
     * 저장소 전체 값에서 이 종류의 항목만 골라 최근에 저장한 순서로 만든다. 닉네임으로 저장한 항목은 id가 null이다.
     * @returns {Array<{ key: string, id: string | null, nick: string, value: object }>}
     */
    function parse(raw) {
      const list = [];
      for (const [key, value] of Object.entries(raw || {})) {
        if (!value || typeof value !== 'object') continue;
        if (key.startsWith(ID_PREFIX) && key.length > ID_PREFIX.length) {
          list.push({ key, id: key.slice(ID_PREFIX.length), nick: typeof value.nick === 'string' ? value.nick : '', value });
        } else if (key.startsWith(NICK_PREFIX) && key.length > NICK_PREFIX.length) {
          list.push({ key, id: null, nick: key.slice(NICK_PREFIX.length), value });
        }
      }
      return list.sort((a, b) => (Number(b.value.at) || 0) - (Number(a.value.at) || 0));
    }

    /** 저장한다. key를 주면 그 항목을 고친다. 저장 한도를 넘으면 저장소가 던지는 오류를 그대로 넘긴다. */
    async function set({ id, nick }, data = {}, key = id === null ? NICK_PREFIX + nick.trim() : ID_PREFIX + id) {
      const value = { ...data, at: Date.now() };
      if (key.startsWith(ID_PREFIX)) value.nick = nick.trim();
      await root.B64D.api.storageSet({ [key]: value });
    }

    /** 지운다. key는 parse가 돌려준 항목의 key. */
    async function remove(key) {
      await root.B64D.api.storageRemove(key);
    }

    /** 이 종류의 항목이 바뀔 때마다 cb를 부른다. */
    function onChange(cb) {
      return root.B64D.api.onStorageChanged((changes) => {
        if (Object.keys(changes).some((k) => k.startsWith(ID_PREFIX) || k.startsWith(NICK_PREFIX))) cb();
      });
    }

    return { parse, set, remove, onChange };
  }

  const userEntries = { userIdFromHref, create };

  if (typeof module === 'object' && module.exports) module.exports = userEntries;
  else root.B64D = Object.assign(root.B64D || {}, { userEntries });
})(globalThis);
