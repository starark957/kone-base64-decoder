(function (root) {
  'use strict';

  const { api, settings, blocklist } = root.B64D;
  const enabled = document.getElementById('enabled');
  const options = document.getElementById('options');
  /** 켜기·끄기 옵션: data-key가 설정 이름 */
  const switches = [...document.querySelectorAll('input[data-key]')];
  const colors = [...document.querySelectorAll('input[name="color"]')];
  const noTrace = document.querySelector('input[data-key="blockNoTrace"]');

  const blocked = document.getElementById('blocked');
  const blockedEmpty = document.getElementById('blocked-empty');

  function render(s) {
    enabled.checked = s.enabled;
    options.disabled = !s.enabled; // 꺼져 있으면 나머지 옵션은 흐리게 막는다
    for (const input of switches) input.checked = s[input.dataset.key];
    noTrace.disabled = !s.blockUsers;
    for (const input of colors) input.checked = input.value === s.color;
  }

  /** 차단한 사용자 목록. 닉네임은 페이지에서 온 글자이므로 textContent로만 넣는다. */
  function renderBlocked(list) {
    blockedEmpty.hidden = list.length > 0;
    blocked.hidden = list.length === 0;
    blocked.replaceChildren(
      ...list.map(({ key, id, nick }) => {
        const li = document.createElement('li');
        const text = document.createElement('span');
        text.className = 'text';
        const title = document.createElement('span');
        title.className = 'title';
        title.textContent = nick || id;
        const desc = document.createElement('span');
        desc.className = 'desc';
        desc.textContent = id ?? '닉네임으로 차단';
        text.append(title, desc);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '해제';
        btn.setAttribute('aria-label', `${nick || id} 차단 해제`);
        btn.addEventListener('click', () => blocklist.remove(key));
        li.append(text, btn);
        return li;
      }),
    );
  }

  async function update(patch) {
    render(await settings.save(patch));
  }

  async function init() {
    try {
      document.getElementById('version').textContent = `v${api.version()}`;
    } catch {
      // 버전을 못 읽어도 팝업은 동작해야 한다
    }
    render(await settings.load());
    renderBlocked(await blocklist.load());
    blocklist.onChange(renderBlocked);
    enabled.addEventListener('change', () => update({ enabled: enabled.checked }));
    for (const input of switches) {
      input.addEventListener('change', () => update({ [input.dataset.key]: input.checked }));
    }
    for (const input of colors) {
      input.addEventListener('change', () => {
        if (input.checked) update({ color: input.value });
      });
    }
  }

  init();
})(globalThis);
