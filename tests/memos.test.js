const test = require('node:test');
const assert = require('node:assert/strict');
const memos = require('../src/lib/memos.js');

test('메모 항목만 골라 최근 순서로 돌려주고, 내용이 없는 것은 버린다', () => {
  const list = memos.parse({
    color: 'blue',
    'block:a': { nick: '가', at: 9 },
    'memo:a': { nick: '가', text: '예전', color: '#ff6900', at: 1 },
    'memonick:나': { text: '최근', color: 'red; x', at: 2 },
    'memo:b': { nick: '다', at: 3 },
    'memo:c': { nick: '라', text: 5, at: 3 },
  });
  assert.deepEqual(list, [
    { key: 'memonick:나', id: null, nick: '나', text: '최근', color: null },
    { key: 'memo:a', id: 'a', nick: '가', text: '예전', color: '#ff6900' },
  ]);
});

test('찾기: ID를 알면 ID가 먼저이고, 닉네임만 같은 다른 ID의 메모는 쓰지 않는다', () => {
  const byId = { key: 'memo:a', id: 'a', nick: '가', text: '1' };
  const byNick = { key: 'memonick:나', id: null, nick: '나', text: '2' };
  const list = [byNick, byId];
  assert.equal(memos.find(list, { id: 'a', nick: '나' }), byId);
  assert.equal(memos.find(list, { id: 'z', nick: '가' }), null);
  assert.equal(memos.find(list, { id: 'z', nick: '나' }), byNick);
  // 글 목록(ID 없음)은 닉네임으로 찾는다
  assert.equal(memos.find(list, { id: null, nick: '가' }), byId);
  assert.equal(memos.find(list, { id: null, nick: '없음' }), null);
});

test('색상 코드를 여섯 자리로 맞추고, 아닌 값은 기본 색(null)으로 본다', () => {
  assert.equal(memos.normalizeColor('FF6900'), '#ff6900');
  assert.equal(memos.normalizeColor(' #0f3 '), '#00ff33');
  for (const bad of ['', '#', 'ff69', '#ff69000', 'red', 'url(x)', null, 5]) assert.equal(memos.normalizeColor(bad), null, String(bad));
});

test('글자색: 어떤 배경색에서도 명암비가 4.5 이상이다', () => {
  assert.equal(memos.textColor('#fcb900'), '#000000');
  assert.equal(memos.textColor('#9900ef'), '#ffffff');
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const steps = ['00', '33', '66', '77', '99', 'cc', 'ff'];
  for (const r of steps) for (const g of steps) for (const b of steps) {
    const bg = `#${r}${g}${b}`;
    const [hi, lo] = [luminance(bg), luminance(memos.textColor(bg))].sort((x, y) => y - x);
    assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, bg);
  }
});

test.describe('저장', () => {
  let store;
  test.beforeEach(() => {
    store = {};
    globalThis.B64D = {
      api: {
        storageGet: async () => ({ ...store }),
        storageSet: async (values) => void Object.assign(store, values),
        storageRemove: async (key) => void delete store[key],
      },
    };
  });
  test.afterEach(() => {
    delete globalThis.B64D;
  });

  test('ID나 닉네임으로 저장하고, 공백·줄바꿈을 다듬고 길이를 제한한다', async () => {
    await memos.save(null, { id: 'a', nick: '가' }, '  번역\n잘함  ');
    await memos.save(null, { id: null, nick: '나' }, 'x'.repeat(500));
    assert.equal(store['memo:a'].text, '번역 잘함');
    assert.equal(store['memo:a'].nick, '가');
    assert.equal(store['memonick:나'].text.length, memos.MAX_LENGTH);
  });

  test('있던 메모를 고치면 같은 항목을 바꾼다 (목록에서 고쳐도 항목이 둘로 늘지 않는다)', async () => {
    await memos.save(null, { id: 'a', nick: '가' }, '처음');
    const user = { id: null, nick: '가' };
    await memos.save(memos.find(await memos.load(), user), user, '고침');
    assert.deepEqual(Object.keys(store), ['memo:a']);
    assert.equal(store['memo:a'].text, '고침');
    assert.equal(store['memo:a'].nick, '가');
  });

  test('색을 고르면 함께 저장하고, 기본 색이면 저장하지 않는다', async () => {
    const user = { id: 'a', nick: '가' };
    await memos.save(null, user, '처음', '#ff6900');
    assert.equal(store['memo:a'].color, '#ff6900');
    await memos.save((await memos.load())[0], user, '처음', null);
    assert.equal('color' in store['memo:a'], false);
  });

  test('비워서 저장하면 지우고, 없던 메모를 비워 저장하면 아무것도 하지 않는다', async () => {
    const user = { id: 'a', nick: '가' };
    await memos.save(null, user, '처음');
    await memos.save((await memos.load())[0], user, '   ');
    assert.deepEqual(store, {});
    await memos.save(null, user, '');
    assert.deepEqual(store, {});
  });
});
