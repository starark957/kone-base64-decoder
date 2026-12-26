(function (root) {
  'use strict';

  const { api, settings, blocklist, memos } = root.B64D;
  const enabled = document.getElementById('enabled');
  const options = document.getElementById('options');
  /** 켜기·끄기 옵션: data-key가 설정 이름 */
  const switches = [...document.querySelectorAll('input[data-key]')];
  const colors = [...document.querySelectorAll('input[name="color"]')];
  const noTrace = document.querySelector('input[data-key="blockNoTrace"]');

  function render(s) {
    enabled.checked = s.enabled;
    options.disabled = !s.enabled; // 꺼져 있으면 나머지 옵션은 흐리게 막는다
    for (const input of switches) input.checked = s[input.dataset.key];
    noTrace.disabled = !s.blockUsers;
    for (const input of colors) input.checked = input.value === s.color;
  }

  /**
   * 사용자 목록(메모, 차단)을 그린다. 닉네임은 페이지에서 온 글자이므로 textContent로만 넣는다.
   * describe: 항목 → 작은 글씨, action: 버튼 글자, remove: 버튼을 눌렀을 때 지우는 함수
   */
  function renderUsers(name, list, { describe, action, remove }) {
    const ul = document.getElementById(name);
    document.getElementById(`${name}-empty`).hidden = list.length > 0;
    ul.hidden = list.length === 0;
    ul.replaceChildren(
      ...list.map((user) => {
        const span = (className, content) => {
          const node = document.createElement('span');
          node.className = className;
          node.append(...content);
          return node;
        };
        const label = user.nick || user.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = action;
        btn.setAttribute('aria-label', `${label} ${action}`);
        btn.addEventListener('click', () => trySave(() => remove(user.key)));
        const li = document.createElement('li');
        const desc = span('desc', [describe(user)]);
        if (user.color) { // 색을 고른 메모는 글 앞에 그 색을 보인다
          const dot = span('dot', []);
          dot.style.background = user.color;
          desc.prepend(dot);
        }
        li.append(span('text', [span('title', [label]), desc]), btn);
        return li;
      }),
    );
  }

  const renderBlocked = (list) =>
    renderUsers('blocked', list, { describe: (u) => u.id ?? '닉네임으로 차단', action: '해제', remove: blocklist.remove });
  const renderMemos = (list) => renderUsers('memos', list, { describe: (u) => u.text, action: '삭제', remove: memos.remove });

  /** 저장하지 못하면 까닭을 알린다. */
  async function trySave(save) {
    try {
      await save();
    } catch (error) {
      root.alert(
        api.isStorageFull(error)
          ? '저장 공간이 가득 차서 저장하지 못했습니다. 쓰지 않는 차단이나 메모를 지우고 다시 해 보세요.'
          : `저장하지 못했습니다. 잠시 뒤에 다시 해 보세요.\n(${error?.message ?? error})`,
      );
    }
  }

  async function update(patch) {
    await trySave(() => settings.save(patch));
    render(await settings.load()); // 저장하지 못했으면 스위치가 원래대로 돌아간다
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
    renderMemos(await memos.load());
    memos.onChange(renderMemos);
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
