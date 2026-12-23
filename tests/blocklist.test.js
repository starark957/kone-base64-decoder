const test = require('node:test');
const assert = require('node:assert/strict');
const blocklist = require('../src/lib/blocklist.js');
const { userIdFromHref } = require('../src/lib/user-entries.js');

test('프로필 주소에서 사용자 ID를 뽑는다', () => {
  assert.equal(userIdFromHref('/u/fake_user_01'), 'fake_user_01');
  assert.equal(userIdFromHref('https://kone.gg/u/fake_user_01?tab=comments#x'), 'fake_user_01');
  assert.equal(userIdFromHref('/u/%ED%95%9C%EA%B8%80'), '한글');
  for (const href of ['/s/somisoft/r1', '/u/', '/u', '', null, undefined, '/u/%E0%A4%A', 'http://[']) {
    assert.equal(userIdFromHref(href), null, String(href));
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
    'blocknick:목록에서': { at: 5 },
    'blocknick:': { at: 6 },
  });
  assert.deepEqual(list, [
    { key: 'blocknick:목록에서', id: null, nick: '목록에서' },
    { key: 'block:new', id: 'new', nick: '최근' },
    { key: 'block:old', id: 'old', nick: '예전' },
    { key: 'block:nonick', id: 'nonick', nick: '' },
  ]);
  assert.deepEqual(blocklist.parse(undefined), []);
});

test('목록의 글은 닉네임으로, 댓글은 ID로 판단하고 닉네임으로 차단한 항목만 댓글에도 닉네임을 쓴다', () => {
  const index = blocklist.toIndex([{ id: 'a', nick: '가' }, { id: 'b', nick: '' }, { id: null, nick: '나' }]);
  assert.equal(blocklist.isBlockedInList(index, '가'), true);
  assert.equal(blocklist.isBlockedInList(index, '나'), true);
  assert.equal(blocklist.isBlockedInList(index, ''), false);
  assert.equal(blocklist.isBlockedUser(index, 'a', '바뀐 이름'), true);
  assert.equal(blocklist.isBlockedUser(index, 'z', '가'), false); // 닉네임만 같은 다른 사람
  assert.equal(blocklist.isBlockedUser(index, 'z', '나'), true);
  assert.equal(blocklist.isBlockedUser(index, null, ''), false);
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
    await blocklist.remove('block:a');
    assert.deepEqual((await blocklist.load()).map((u) => u.id), ['b']);
    assert.equal(store.color, 'pink');
  });

  test('ID를 모르면 닉네임으로 저장하고, 같은 글자의 ID 항목과 섞이지 않는다', async () => {
    await blocklist.add(null, ' 가 ');
    await blocklist.add('가', '나');
    assert.deepEqual(Object.keys(store).sort(), ['block:가', 'blocknick:가', 'color']);
    await blocklist.remove('blocknick:가');
    assert.deepEqual((await blocklist.load()).map((u) => u.id), ['가']);
  });

  test('차단 항목이 바뀔 때만 알린다', async () => {
    const seen = [];
    blocklist.onChange((list) => seen.push(list.map((u) => u.id)));
    await blocklist.add('a', '가');
    listeners[0]({ color: { newValue: 'blue' } });
    listeners[0]({ 'block:a': { newValue: store['block:a'] } });
    listeners[0]({ 'blocknick:x': { newValue: { at: 1 } } });
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(seen, [['a'], ['a']]);
  });
});
