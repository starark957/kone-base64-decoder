// 링크 카드가 화면에 들어오면 만료 여부를 서비스 워커에 묻고 카드에 표시한다.
(function (root) {
  'use strict';

  const { api, linkCheck, replacer } = root.B64D;

  /** 이미 지켜보거나 확인한 카드 */
  let seen = new WeakSet();
  let observer = null;

  async function ask(card) {
    let state;
    try {
      state = await api.sendMessage({ type: 'link-state', url: card.dataset.b64dDecoded.trim() });
    } catch {
      // 서비스 워커가 도중에 끝났으면 다음 처리 때 다시 묻는다. 확장이 갱신되어 끊긴 페이지면 그만둔다.
      if (api.isConnected()) seen.delete(card);
      return;
    }
    // 기다리는 동안 설정이 꺼졌거나 화면이 바뀌었으면 쓰지 않는다
    if (seen.has(card) && card.isConnected && (state === 'alive' || state === 'dead')) replacer.setLinkState(card, state);
  }

  function onIntersect(entries) {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      observer.unobserve(e.target);
      ask(e.target);
    }
  }

  /** 새로 생긴 링크 카드를 지켜본다. 가려진 댓글처럼 보이지 않는 카드는 묻지 않는다. */
  function watch() {
    for (const card of document.querySelectorAll('.b64d-card')) {
      if (seen.has(card)) continue;
      seen.add(card);
      if (!linkCheck.parse(card.dataset.b64dDecoded.trim())) continue;
      observer ??= new IntersectionObserver(onIntersect);
      observer.observe(card);
    }
  }

  function clear() {
    observer?.disconnect();
    observer = null;
    seen = new WeakSet();
  }

  root.B64D = Object.assign(root.B64D || {}, { linkStatus: { watch, clear } });
})(globalThis);
