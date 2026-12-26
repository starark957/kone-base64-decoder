const test = require('node:test');
const assert = require('node:assert/strict');
const settings = require('../src/lib/settings.js');

const DEFAULTS = {
  enabled: true,
  areaTitle: true,
  areaBody: true,
  areaList: true,
  areaComment: true,
  shortTokens: true,
  color: 'blue',
  koneSameTab: false,
  blockUsers: true,
  blockNoTrace: false,
  userMemo: true,
  linkCheck: false,
};

test('빈 값이면 기본값 (1.0.0과 같은 동작)', () => {
  assert.deepEqual(settings.normalize(undefined), DEFAULTS);
  assert.deepEqual(settings.DEFAULTS, DEFAULTS);
});

test('1.0.0이 저장한 값({ enabled })은 그대로 이어받고 나머지는 기본값', () => {
  assert.deepEqual(settings.normalize({ enabled: false }), { ...DEFAULTS, enabled: false });
});

test('저장된 값이 기본값보다 우선', () => {
  const saved = {
    enabled: false,
    areaTitle: false,
    areaBody: false,
    areaList: false,
    areaComment: false,
    shortTokens: false,
    color: 'pink',
    koneSameTab: true,
    blockUsers: false,
    blockNoTrace: true,
    userMemo: false,
    linkCheck: true,
  };
  assert.deepEqual(settings.normalize(saved), saved);
});

test('댓글(areaComment)은 기본 켜짐: 저장된 값이 없는 기존 사용자도 댓글이 풀린다', () => {
  assert.equal(settings.normalize(undefined).areaComment, true);
  assert.equal(settings.normalize({ enabled: true, areaBody: false }).areaComment, true);
  assert.equal(settings.normalize({ areaComment: false }).areaComment, false);
});

test('예전 개발판의 includeComments만 저장돼 있어도 새 키(areaComment)로 이어받지 않는다', () => {
  assert.deepEqual(settings.normalize({ includeComments: true }), DEFAULTS);
  assert.deepEqual(settings.normalize({ includeComments: false }), DEFAULTS);
});

test('잘못된 값은 기본값으로', () => {
  assert.deepEqual(settings.normalize({ enabled: 'yes', areaBody: 0, color: 'red', koneSameTab: 'true' }), DEFAULTS);
});

test('색상은 정해진 이름만', () => {
  for (const c of settings.COLORS) assert.equal(settings.normalize({ color: c }).color, c);
  assert.equal(settings.normalize({ color: '#ff0000' }).color, 'blue');
});

test('예전 개발판이 저장한 키(decodeTitles, linkify, minLength 등)는 버린다', () => {
  const s = settings.normalize({
    enabled: false,
    decodeTitles: false,
    linkify: false,
    display: 'both',
    minLength: { body: 20 },
    includeComments: true,
  });
  assert.deepEqual(s, { ...DEFAULTS, enabled: false });
});

test('설정과 관계없는 키(차단 목록)만 바뀌면 설정 변경으로 알리지 않는다', async () => {
  let listener;
  globalThis.B64D = { api: { storageGet: async () => ({}), onStorageChanged: (cb) => (listener = cb) } };
  let calls = 0;
  settings.onChange(() => calls++);
  listener({ 'block:a': { newValue: { nick: '가', at: 1 } } });
  listener({ color: { newValue: 'pink' } });
  await new Promise((r) => setTimeout(r, 5));
  delete globalThis.B64D;
  assert.equal(calls, 1);
});

test.describe('save', () => {
  /** 읽기·쓰기가 조금 늦게 끝나는 가짜 저장소 */
  function fakeStorage() {
    const store = {};
    const writes = [];
    const later = () => new Promise((r) => setTimeout(r, 5));
    globalThis.B64D = {
      api: {
        async storageGet() {
          await later();
          return { ...store };
        },
        async storageSet(values) {
          writes.push(values);
          await later();
          Object.assign(store, values);
        },
        onStorageChanged() {},
      },
    };
    return { store, writes };
  }

  test.afterEach(() => {
    delete globalThis.B64D;
  });

  test('바꾼 키만 저장하고 저장 뒤의 설정 전체를 돌려준다', async () => {
    const { writes } = fakeStorage();
    const next = await settings.save({ color: 'pink' });
    assert.deepEqual(writes, [{ color: 'pink' }]);
    assert.deepEqual(next, { ...DEFAULTS, color: 'pink' });
  });

  test('저장이 겹쳐도 먼저 바꾼 값이 덮이지 않는다', async () => {
    fakeStorage();
    await Promise.all([settings.save({ areaTitle: false }), settings.save({ areaList: false })]);
    const s = await settings.load();
    assert.equal(s.areaTitle, false);
    assert.equal(s.areaList, false);
  });

  test('areaComment: false를 저장하면 읽을 때 false', async () => {
    fakeStorage();
    const next = await settings.save({ areaComment: false });
    assert.equal(next.areaComment, false);
    assert.equal((await settings.load()).areaComment, false);
  });

  test('areaComment 저장이 다른 키를 덮지 않는다', async () => {
    const { store, writes } = fakeStorage();
    Object.assign(store, { areaTitle: false, color: 'pink', koneSameTab: true });
    const next = await settings.save({ areaComment: false });
    assert.deepEqual(writes, [{ areaComment: false }]);
    assert.deepEqual(next, { ...DEFAULTS, areaTitle: false, color: 'pink', koneSameTab: true, areaComment: false });
  });

  test('잘못된 값은 기본값으로, 모르는 키는 저장하지 않는다', async () => {
    const { writes } = fakeStorage();
    await settings.save({ color: 'red', minLength: 20 });
    assert.deepEqual(writes, [{ color: 'blue' }]);
  });
});
