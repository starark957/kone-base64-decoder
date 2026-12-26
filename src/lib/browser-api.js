// chrome.* 와 browser.* (Firefox) 차이를 감추는 얇은 래퍼.
// 확장 전체에서 브라우저 API는 이 파일을 통해서만 부른다.
(function (root) {
  'use strict';

  const ext = root.browser ?? root.chrome;

  const api = {
    /** 저장된 설정을 읽는다. 없는 키는 defaults 값으로 채워진다. */
    storageGet(defaults) {
      return ext.storage.sync.get(defaults);
    },

    storageSet(values) {
      return ext.storage.sync.set(values);
    },

    storageRemove(key) {
      return ext.storage.sync.remove(key);
    },

    /** sync 영역이 바뀌면 cb(changes)를 부른다. 해제 함수를 돌려준다. */
    onStorageChanged(cb) {
      const listener = (changes, area) => {
        if (area === 'sync') cb(changes);
      };
      ext.storage.onChanged.addListener(listener);
      return () => ext.storage.onChanged.removeListener(listener);
    },

    /**
     * 이 스크립트가 아직 확장과 연결돼 있는지. 확장이 갱신되거나 꺼지면 이미 열려 있던 페이지의 스크립트는
     * 화면에 남아 동작하지만 저장소를 쓸 수 없고, runtime.id가 사라진다.
     */
    isConnected() {
      try {
        return Boolean(ext.runtime?.id);
      } catch {
        return false;
      }
    },

    /** storageSet의 오류가 저장 공간(항목 수·용량)이 차서 난 것인지. 짧은 시간에 너무 자주 저장한 경우는 아니다. */
    isStorageFull(error) {
      return /MaxItems|MAX_ITEMS|QuotaBytes|QUOTA_BYTES/.test(String(error?.message ?? error));
    },

    /** 확장 버전 (manifest.json의 version) */
    version() {
      return ext.runtime.getManifest().version;
    },
  };

  root.B64D = Object.assign(root.B64D || {}, { api });
})(globalThis);
