const test = require('node:test');
const assert = require('node:assert/strict');
const memos = require('../src/lib/memos.js');

test('메모 항목만 골라 최근 순서로 돌려주고, 내용이 없는 것은 버린다', () => {
  const list = memos.parse({
    color: 'blue',
    'block:a': { nick: '가', at: 9 },
    'memo:a': { nick: '가', text: '예전', at: 1 },
    'memonick:나': { text: '최근', at: 2 },
    'memo:b': { nick: '다', at: 3 },
    'memo:c': { nick: '라', text: 5, at: 3 },
  });
  assert.deepEqual(list, [
    { key: 'memonick:나', id: null, nick: '나', text: '최근' },
    { key: 'memo:a', id: 'a', nick: '가', text: '예전' },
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

  test('비워서 저장하면 지우고, 없던 메모를 비워 저장하면 아무것도 하지 않는다', async () => {
    const user = { id: 'a', nick: '가' };
    await memos.save(null, user, '처음');
    await memos.save((await memos.load())[0], user, '   ');
    assert.deepEqual(store, {});
    await memos.save(null, user, '');
    assert.deepEqual(store, {});
  });
});
