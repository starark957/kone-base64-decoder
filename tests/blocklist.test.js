const test = require('node:test');
const assert = require('node:assert/strict');
const blocklist = require('../src/lib/blocklist.js');

test('프로필 주소에서 사용자 ID를 뽑는다', () => {
  assert.equal(blocklist.userIdFromHref('/u/fake_user_01'), 'fake_user_01');
  assert.equal(blocklist.userIdFromHref('https://kone.gg/u/fake_user_01?tab=comments#x'), 'fake_user_01');
  assert.equal(blocklist.userIdFromHref('/u/%ED%95%9C%EA%B8%80'), '한글');
  for (const href of ['/s/somisoft/r1', '/u/', '/u', '', null, undefined, '/u/%E0%A4%A', 'http://[']) {
    assert.equal(blocklist.userIdFromHref(href), null, String(href));
  }
});

test('저장소 값에서 차단 항목만 골라 최근에 차단한 순서로 돌려준다', () => {
  const list = blocklist.parse({
    enabled: true,
    color: 'blue',
    'block:old': { nick: '예전', at: 1 },
    'block:new': { nick: '최근', at: 2 },
    'block:broken': 'x',
    'block:': { nick: '아이디 없음', at: 3 },
    'block:nonick': { at: 0 },
  });
  assert.deepEqual(list, [
    { id: 'new', nick: '최근' },
    { id: 'old', nick: '예전' },
    { id: 'nonick', nick: '' },
  ]);
  assert.deepEqual(blocklist.parse(undefined), []);
});

test('색인: ID와 닉네임으로 찾고, 빈 닉네임은 넣지 않는다', () => {
  const index = blocklist.toIndex([{ id: 'a', nick: '가' }, { id: 'b', nick: '' }]);
  assert.deepEqual([...index.ids], ['a', 'b']);
  assert.deepEqual([...index.nicks], ['가']);
});

test.describe('저장', () => {
  let store;
  let listeners;
  test.beforeEach(() => {
    store = { color: 'pink' };
    listeners = [];
    globalThis.B64D = {
      api: {
        storageGet: async () => ({ ...store }),
        storageSet: async (values) => void Object.assign(store, values),
        storageRemove: async (key) => void delete store[key],
        onStorageChanged: (cb) => listeners.push(cb),
      },
    };
  });
  test.afterEach(() => {
    delete globalThis.B64D;
  });

  test('사용자마다 키 하나로 저장하고, 해제하면 그 키만 지운다', async () => {
    // 탭 두 개에서 겹쳐 차단해도 서로 덮지 않아야 한다
    await Promise.all([blocklist.add('a', ' 가 '), blocklist.add('b', '나')]);
    assert.equal(store['block:a'].nick, '가');
    assert.deepEqual((await blocklist.load()).map((u) => u.id).sort(), ['a', 'b']);
    await blocklist.remove('a');
    assert.deepEqual((await blocklist.load()).map((u) => u.id), ['b']);
    assert.equal(store.color, 'pink');
  });

  test('차단 항목이 바뀔 때만 알린다', async () => {
    const seen = [];
    blocklist.onChange((list) => seen.push(list.map((u) => u.id)));
    await blocklist.add('a', '가');
    listeners[0]({ color: { newValue: 'blue' } });
    listeners[0]({ 'block:a': { newValue: store['block:a'] } });
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(seen, [['a']]);
  });
});
