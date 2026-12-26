// 메모를 닉네임 옆에 보여 준다. 속성만 붙이고 글자는 CSS의 ::after로 그려서, 페이지의 노드와 글자를 바꾸지 않는다
// (닉네임을 textContent로 읽는 곳에 메모가 섞이지 않는다).
(function (root) {
  'use strict';

  const { memos } = root.B64D;

  const MEMO_ATTR = 'data-b64d-memo';

  /** 요소에 메모 색을 정한다. null이면 content.css의 기본 색이다. */
  function setColor(el, color) {
    if (color) {
      el.style.setProperty('--b64d-memo-bg', color);
      el.style.setProperty('--b64d-memo-fg', memos.textColor(color));
    } else if (el.style.getPropertyValue('--b64d-memo-bg')) {
      el.style.removeProperty('--b64d-memo-bg');
      el.style.removeProperty('--b64d-memo-fg');
      if (!el.getAttribute('style')) el.removeAttribute('style');
    }
  }

  /** 줄여 보이는 메모도 마우스를 올리면 다 읽을 수 있게 title에도 넣는다. 페이지가 단 title은 건드리지 않는다. */
  function show(el, { text, color }) {
    const title = el.getAttribute('title');
    if (title === null || title === el.getAttribute(MEMO_ATTR)) el.setAttribute('title', text);
    el.setAttribute(MEMO_ATTR, text);
    setColor(el, color);
  }

  function hide(el) {
    if (el.getAttribute('title') === el.getAttribute(MEMO_ATTR)) el.removeAttribute('title');
    el.removeAttribute(MEMO_ATTR);
    setColor(el, null);
  }

  /** 화면의 사용자들(users.findAll)에 메모를 붙인다. 행이 재사용돼 다른 사람이 된 곳의 메모는 뗀다. */
  function apply(users, list) {
    const shown = new Map();
    if (list.length > 0) {
      for (const user of users) {
        const memo = memos.find(list, user);
        if (memo) shown.set(user.el, memo);
      }
    }
    for (const el of document.querySelectorAll(`[${MEMO_ATTR}]`)) if (!shown.has(el)) hide(el);
    for (const [el, memo] of shown) show(el, memo);
  }

  function clear() {
    for (const el of document.querySelectorAll(`[${MEMO_ATTR}]`)) hide(el);
  }

  root.B64D = Object.assign(root.B64D || {}, { memoView: { apply, clear, setColor } });
})(globalThis);
