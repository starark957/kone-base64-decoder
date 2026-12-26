// 사용자 메모 (저장 방식은 user-entries.js)
(function (root) {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const entries = (isNode ? require('./user-entries.js') : root.B64D.userEntries).create('memo');

  /** 메모 최대 글자 수. 닉네임 옆에 보이는 한 줄짜리이고, 동기화 저장소 전체 용량(100KB)도 아낀다. */
  const MAX_LENGTH = 100;

  /** 색상 코드를 '#rrggbb'로 맞춘다. '#'은 없어도 되고 세 자리도 받는다. 색상 코드가 아니면 null(기본 색). */
  function normalizeColor(value) {
    const m = typeof value === 'string' ? /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim()) : null;
    if (!m) return null;
    const hex = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return `#${hex.toLowerCase()}`;
  }

  /** 배경색('#rrggbb') 위에서 더 잘 읽히는 글자색. 검정과 흰색 중 명암비(WCAG)가 큰 쪽이다. */
  function textColor(background) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(background.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff';
  }

  /** @returns {Array<{ key: string, id: string | null, nick: string, text: string, color: string | null }>} */
  function parse(raw) {
    return entries
      .parse(raw)
      .filter(({ value }) => typeof value.text === 'string' && value.text)
      .map(({ key, id, nick, value }) => ({ key, id, nick, text: value.text, color: normalizeColor(value.color) }));
  }

  /**
   * 사용자의 메모. 없으면 null.
   * - ID를 알면: 그 ID의 메모, 없으면 닉네임으로 저장한 메모. 닉네임만 같은 다른 ID의 메모는 쓰지 않는다.
   * - ID를 모르면(글 목록): 닉네임이 같은 메모 중 가장 최근 것
   */
  function find(list, { id, nick }) {
    if (id === null) return list.find((m) => m.nick !== '' && m.nick === nick) ?? null;
    return list.find((m) => m.id === id) ?? list.find((m) => m.id === null && m.nick === nick) ?? null;
  }

  async function load() {
    return parse(await root.B64D.api.storageGet(null));
  }

  /** 메모를 저장한다. current는 지금 보이는 메모(find의 결과)이고, 있으면 그 항목을 고친다. 비우면 지운다. color가 null이면 기본 색이다. */
  async function save(current, user, text, color = null) {
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, MAX_LENGTH);
    if (clean) await entries.set(user, color ? { text: clean, color } : { text: clean }, current?.key);
    else if (current) await entries.remove(current.key);
  }

  /** 메모가 바뀔 때마다 새 목록으로 cb를 부른다. */
  function onChange(cb) {
    return entries.onChange(() => load().then(cb));
  }

  const memos = { MAX_LENGTH, normalizeColor, textColor, parse, find, load, save, remove: entries.remove, onChange };

  if (isNode) module.exports = memos;
  else root.B64D = Object.assign(root.B64D || {}, { memos });
})(globalThis);
