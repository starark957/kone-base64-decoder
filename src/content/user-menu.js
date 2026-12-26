// 닉네임(게시물 작성자, 댓글, 글 목록)을 우클릭하면 나오는 메뉴: 메모, 차단
(function (root) {
  'use strict';

  const { api, users, blocklist, memos, memoView, replacer } = root.B64D;

  const CLASS = 'b64d-menu';

  /** 메모 색 견본. 이 밖의 색은 색상 코드로 적는다. */
  const MEMO_COLORS = Object.freeze([
    ['주황', '#ff6900'],
    ['노랑', '#fcb900'],
    ['민트', '#7bdcb5'],
    ['초록', '#00d084'],
    ['하늘', '#8ed1fc'],
    ['파랑', '#0693e3'],
    ['회색', '#abb8c3'],
    ['빨강', '#eb144c'],
    ['분홍', '#f78da7'],
    ['보라', '#9900ef'],
  ]);

  /** 켜진 기능과 지금 메모. 둘 다 꺼져 있으면 우클릭을 가로채지 않는다. */
  let state = { block: false, memo: false, memoList: [] };
  /** 열려 있는 메뉴 { box, user(우클릭한 사용자), editing } */
  let menu = null;
  /** 메뉴가 열린 채 오른쪽 버튼을 눌러 닫은 메뉴 { user, inside(메뉴 위에서 눌렀는지) }. 이어지는 contextmenu에서 쓴다. */
  let rightPressed = null;

  function el(tag, name, text) {
    const node = document.createElement(tag);
    node.className = `${CLASS}-${name}`;
    if (text) node.textContent = text;
    return node;
  }

  function button(name, text) {
    const btn = el('button', name, text);
    btn.type = 'button';
    return btn;
  }

  /** 메뉴 항목: 아이콘 + 이름 + 작은 설명 */
  function item(action, iconName, text, note, onClick) {
    const btn = button('item');
    btn.dataset.action = action;
    const label = el('span', 'label', text);
    if (note) label.append(el('span', 'note', note));
    btn.append(replacer.icon(iconName), label);
    btn.addEventListener('click', onClick);
    return btn;
  }

  /** 저장하지 못한 까닭과 사용자가 할 일 */
  function saveErrorText(error) {
    if (!api.isConnected()) return '확장 프로그램이 업데이트되어 저장하지 못했습니다. 페이지를 새로고침하고 다시 해 보세요.';
    if (api.isStorageFull(error)) {
      return '저장 공간이 가득 차서 저장하지 못했습니다. 확장 팝업에서 쓰지 않는 차단이나 메모를 지우고 다시 해 보세요.';
    }
    return `저장하지 못했습니다. 잠시 뒤에 다시 해 보세요.\n(${error?.message ?? error})`;
  }

  /** 저장하고 성공했는지 돌려준다. 실패하면 까닭을 알린다. */
  async function trySave(save) {
    try {
      await save();
      return true;
    } catch (error) {
      root.alert(saveErrorText(error));
      return false;
    }
  }

  function close() {
    menu?.box.remove();
    menu = null;
  }

  /** 화면 밖으로 나가지 않게 커서 옆에 둔다. */
  function place(box, x, y) {
    box.style.left = `${Math.max(8, Math.min(x, root.innerWidth - box.offsetWidth - 8))}px`;
    box.style.top = `${Math.max(8, Math.min(y, root.innerHeight - box.offsetHeight - 8))}px`;
  }

  /**
   * 메모 색을 고르는 칸: 견본, 색상 코드, 기본 색으로 되돌리는 버튼.
   * onChange는 색이 바뀔 때마다 '#rrggbb'나 null(기본 색)을 받는다.
   */
  function colorPicker(initial, onChange) {
    let color = initial;
    const palette = el('div', 'palette');
    palette.setAttribute('role', 'group');
    palette.setAttribute('aria-label', '메모 색');
    const swatches = MEMO_COLORS.map(([name, value]) => {
      const btn = button('swatch');
      btn.style.setProperty('--c', value);
      btn.dataset.color = value;
      btn.title = name;
      btn.setAttribute('aria-label', name);
      btn.addEventListener('click', () => pick(value));
      return btn;
    });
    const code = el('label', 'code', '#');
    const hex = el('input', 'hex');
    hex.type = 'text';
    hex.maxLength = 7;
    hex.spellcheck = false;
    hex.autocomplete = 'off';
    hex.setAttribute('aria-label', '색상 코드');
    code.append(hex);
    palette.append(...swatches, code);
    const reset = button('btn');
    reset.classList.add(`${CLASS}-reset`);
    reset.title = '기본 색으로';
    reset.setAttribute('aria-label', '기본 색으로');
    reset.append(replacer.icon('dropOff'));
    reset.addEventListener('click', () => pick(null));

    function update(next) {
      color = next;
      for (const btn of swatches) btn.setAttribute('aria-pressed', String(btn.dataset.color === color));
      onChange(color);
    }
    function pick(next) {
      hex.value = next ? next.slice(1) : '';
      hex.setCustomValidity('');
      update(next);
    }
    hex.addEventListener('input', () => {
      const next = memos.normalizeColor(hex.value);
      // 잘못 적은 코드는 저장할 때 브라우저가 이 문구로 알리고 저장을 막는다
      hex.setCustomValidity(next || !hex.value.trim() ? '' : 'ff6900처럼 0~9, a~f로 된 여섯 자리나 세 자리 코드를 적어 주세요.');
      update(next);
    });
    pick(initial);
    return { palette, reset, value: () => color };
  }

  /** 메뉴 자리에 메모 입력 칸을 연다. */
  function openEditor(user, x, y) {
    const current = memos.find(state.memoList, user);
    const form = el('form', 'form');
    const input = el('input', 'input');
    input.type = 'text';
    input.maxLength = memos.MAX_LENGTH;
    input.value = current?.text ?? '';
    input.setAttribute('aria-label', '메모');
    // 고른 색으로 보일 모습을 닉네임 옆에 미리 보여 준다
    const preview = el('span', 'preview');
    const showText = () => {
      preview.textContent = input.value.trim();
      preview.hidden = !preview.textContent;
    };
    input.addEventListener('input', showText);
    showText();
    const picker = colorPicker(current?.color ?? null, (color) => memoView.setColor(preview, color));
    const cancel = button('btn', '취소');
    cancel.addEventListener('click', close);
    const submit = button('btn', '저장');
    submit.type = 'submit';
    const buttons = el('div', 'buttons');
    buttons.append(picker.reset, cancel, submit);
    // ID 없이 새로 적거나 닉네임으로 저장된 메모를 고칠 때
    const byNick = current ? current.id === null : user.id === null;
    const note = byNick ? '닉네임이 같은 사람에게도 보입니다. ' : '';
    form.append(input, picker.palette, el('div', 'note', `${note}비우고 저장하면 지워집니다.`), buttons);
    const { box } = menu;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value;
      // 적는 동안 다른 탭에서 이 사람의 메모가 생겼으면 새로 만들지 않고 그 메모를 고친다
      const target = current ?? (text.trim() ? memos.find(state.memoList, user) : null);
      submit.disabled = true; // 저장하는 동안 다시 누르지 못하게 한다(Enter로도 제출되지 않는다)
      const saved = await trySave(() => memos.save(target, user, text, picker.value()));
      submit.disabled = false;
      // 저장하지 못하면 적은 글을 복사하거나 다시 저장할 수 있게 열어 둔다
      if (saved && menu?.box === box) close();
    });
    menu.editing = true;
    menu.box.querySelectorAll(`.${CLASS}-item`).forEach((node) => node.remove());
    menu.box.querySelector(`.${CLASS}-name`).append(preview);
    menu.box.append(form);
    place(menu.box, x, y);
    input.focus({ preventScroll: true });
    input.select();
  }

  function open(user, x, y) {
    close();
    const box = document.createElement('div');
    box.className = CLASS;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', '사용자 메뉴');
    box.append(el('div', 'head', 'Kone Helper'), el('div', 'name', user.nick));
    if (state.memo) {
      box.append(item('memo', 'memo', '메모', memos.find(state.memoList, user)?.text, () => openEditor(user, x, y)));
    }
    if (state.block) {
      // 목록에서 차단하면 닉네임이 같은 다른 사람도 숨겨지므로 이름과 설명으로 구별한다
      const [text, note] = user.id === null ? ['닉네임 차단', '닉네임이 같은 사람도 함께 가립니다'] : ['사용자 차단', ''];
      const btn = item('block', 'ban', text, note, () => {
        close();
        trySave(() => blocklist.add(user.id, user.nick));
      });
      btn.title = '해제는 확장 팝업에서 합니다';
      box.append(btn);
    }
    // 메모를 적을 때 페이지의 단축키가 눌리지 않게 한다
    for (const type of ['keydown', 'keypress', 'keyup']) box.addEventListener(type, (e) => e.stopPropagation());
    document.body.append(box);
    menu = { box, user, editing: false };
    place(box, x, y);
    box.querySelector('button').focus({ preventScroll: true });
  }

  /**
   * 메뉴 밖을 누르면 닫는다. 오른쪽 버튼은 메뉴 위에서 눌러도 닫는다. 메뉴가 커서 자리에 열려 닉네임을 덮으므로,
   * contextmenu 전에 치워야 브라우저 메뉴가 밑에 있는 닉네임 링크의 것으로 나온다.
   * 메모를 적는 중에는 입력 칸의 붙여넣기 메뉴를 써야 하므로 그대로 둔다.
   */
  function onPointerDown(e) {
    rightPressed = null;
    if (!menu) return;
    const inside = menu.box.contains(e.target);
    if (e.button === 2 && !menu.editing) rightPressed = { user: menu.user, inside };
    if (!inside || rightPressed) close();
  }

  /** 같은 닉네임인지. 메뉴가 열린 동안 페이지가 요소를 새로 만들거나 다른 사람에게 다시 쓸 수 있어 사용자도 비교한다. */
  function isSameName(a, b) {
    return a.id === b.id && a.nick === b.nick && (a.el === b.el || !a.el.isConnected);
  }

  /**
   * 닉네임 위의 우클릭만 가로챈다. 메뉴가 열린 채 같은 닉네임이나 메뉴를 한 번 더 우클릭하거나,
   * Shift를 누르고 우클릭하면 브라우저 메뉴가 그대로 나온다.
   */
  function onContextMenu(e) {
    const target = e.target instanceof Element ? e.target : null;
    if (menu?.editing && target && menu.box.contains(target)) return;
    // 키보드로 열면 pointerdown이 없어 앞의 메뉴가 아직 열려 있다
    const previous = rightPressed ?? menu;
    rightPressed = null;
    close();
    if (!(state.block || state.memo) || e.shiftKey) return;
    const user = target && users.at(target);
    if (!user) return;
    if (previous && (previous.inside || isSameName(previous.user, user))) return;
    e.preventDefault();
    e.stopPropagation();
    open(user, e.clientX, e.clientY);
  }

  /** 켜진 기능과 메모 목록을 넘겨받는다. */
  function update(next) {
    state = next;
  }

  function install() {
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', (e) => {
      rightPressed = null; // 누른 채 창 밖에서 놓아 contextmenu가 오지 않은 우클릭은 잊는다
      if (e.key === 'Escape' && !e.isComposing) close();
    }, true);
    root.addEventListener('popstate', close); // 뒤로·앞으로 가면 메뉴의 닉네임이 화면에서 사라진다
    // 스크롤로는 닫지 않는다. 스크롤 직후에 우클릭하면 늦게 온 scroll 이벤트가 방금 연 메뉴를 닫는다.
    root.addEventListener('blur', () => {
      if (menu && !menu.editing) close(); // 메모를 적다가 다른 창을 봐도 쓰던 글이 남게 한다
    });
  }

  root.B64D = Object.assign(root.B64D || {}, { userMenu: { install, update, close } });
})(globalThis);
