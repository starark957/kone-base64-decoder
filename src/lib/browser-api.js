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

    /** 브라우저를 닫으면 지워지는 저장소. 서비스 워커에서만 쓸 수 있다. */
    sessionGet(key) {
      return ext.storage.session.get(key);
    },

    sessionSet(values) {
      return ext.storage.session.set(values);
    },

    /** 서비스 워커에 묻고 답을 기다린다. */
    sendMessage(message) {
      return ext.runtime.sendMessage(message);
    },

    /** 이 확장의 다른 스크립트가 보낸 메시지를 받는다. cb가 돌려준 Promise의 값으로 답한다(undefined면 답하지 않음). */
    onMessage(cb) {
      ext.runtime.onMessage.addListener((message, sender, reply) => {
        const answer = cb(message, sender);
        if (answer === undefined) return false;
        answer.then(reply, () => reply(undefined));
        return true; // 나중에 답한다
      });
    },

    /** 사용자가 이 사이트들의 접근을 허용했는지 */
    async hasOrigins(origins) {
      return Boolean(await ext.permissions?.contains({ origins: [...origins] }));
    },

    /** 사이트 접근을 허용해 달라고 묻는다. 버튼을 누른 처리 안에서 바로 불러야 한다. */
    async requestOrigins(origins) {
      return Boolean(await ext.permissions?.request({ origins: [...origins] }));
    },

    onOriginsAdded(cb) {
      ext.permissions?.onAdded.addListener((added) => cb(added.origins ?? []));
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
