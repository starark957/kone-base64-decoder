// 차단한 사용자 목록. 설정과 같은 chrome.storage.sync에 두되, 사용자마다 키 하나(`block:<ID>`)로 저장한다.
// 목록을 한 키에 모으면 두 탭에서 겹쳐 차단할 때 서로 덮고, 항목당 8KB 제한에도 걸린다.
(function (root) {
  'use strict';

  const PREFIX = 'block:';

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

  /** 저장소 전체 값에서 차단 항목만 골라 최근에 차단한 순서로 만든다. 잘못된 값은 버린다. */
  function parse(raw) {
    return Object.entries(raw || {})
      .filter(([k, v]) => k.startsWith(PREFIX) && k.length > PREFIX.length && v && typeof v === 'object')
      .sort(([, a], [, b]) => (Number(b.at) || 0) - (Number(a.at) || 0))
      .map(([k, v]) => ({ id: k.slice(PREFIX.length), nick: typeof v.nick === 'string' ? v.nick : '' }));
  }

  /** 화면을 처리할 때 쓰는 색인. 글 목록에는 ID가 없어서 닉네임으로도 찾는다. */
  function toIndex(list) {
    return {
      ids: new Set(list.map((u) => u.id)),
      nicks: new Set(list.map((u) => u.nick).filter(Boolean)),
    };
  }

  async function load() {
    return parse(await root.B64D.api.storageGet(null));
  }

  /** 차단한다. 저장 한도(약 500명)를 넘으면 저장소가 던지는 오류를 그대로 넘긴다. */
  async function add(id, nick) {
    await root.B64D.api.storageSet({ [PREFIX + id]: { nick: nick.trim(), at: Date.now() } });
  }

  async function remove(id) {
    await root.B64D.api.storageRemove(PREFIX + id);
  }

  /** 차단 목록이 바뀔 때마다 새 목록으로 cb를 부른다. */
  function onChange(cb) {
    return root.B64D.api.onStorageChanged((changes) => {
      if (Object.keys(changes).some((k) => k.startsWith(PREFIX))) load().then(cb);
    });
  }

  const blocklist = { userIdFromHref, parse, toIndex, load, add, remove, onChange };

  if (typeof module === 'object' && module.exports) module.exports = blocklist;
  else root.B64D = Object.assign(root.B64D || {}, { blocklist });
})(globalThis);
