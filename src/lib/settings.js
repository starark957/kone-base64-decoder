// 설정 기본값과 읽기·쓰기. 저장소는 chrome.storage.sync.
// 사용자가 팝업에서 바꾸는 값만 여기에 둔다. 디코딩 기준(최소 길이, 오탐 규칙 등)은 코드(base64.js)에 둔다.
(function (root) {
  'use strict';

  /** 강조 색상 이름. 실제 색은 content.css의 [data-b64d-color]에 있다. */
  const COLORS = Object.freeze(['blue', 'green', 'purple', 'orange', 'pink', 'gray']);

  const DEFAULTS = Object.freeze({
    /** 자동 디코딩 전체 켜기·끄기 */
    enabled: true,
    /** 게시물 제목 */
    areaTitle: true,
    /** 게시물 본문 */
    areaBody: true,
    /** 글 목록 제목 (게시판·검색·홈·프로필) */
    areaList: true,
    /** 게시물 아래 댓글 내용 */
    areaComment: true,
    /** 16자 미만의 짧은 Base64 (Qw==, 7ZWc6riA 등) */
    shortTokens: true,
    /** 칩·카드의 강조 색상 */
    color: 'blue',
    /** 풀린 주소가 kone.gg면 새 탭 대신 지금 탭에서 열기 */
    koneSameTab: false,
    /** 차단한 사용자 숨기기와 우클릭 메뉴의 차단 (목록은 blocklist.js). 자동 디코딩을 꺼도 동작한다. */
    blockUsers: true,
    /** 차단한 사용자의 글·댓글 자리에 안내 문구도 남기지 않고 없애기 (꺼져 있으면 문구로 가린다) */
    blockNoTrace: false,
    /** 닉네임 옆에 메모 보이기와 우클릭 메뉴의 메모 (목록은 memos.js). 자동 디코딩을 꺼도 동작한다. */
    userMemo: true,
    /**
     * 풀린 다운로드 링크의 만료 여부 표시. 링크의 사이트에 접속하므로 기본은 꺼짐이고,
     * kio.ac 접근을 허용한 브라우저에서만 동작한다(background.js).
     */
    linkCheck: false,
  });

  const BOOLEAN_KEYS = Object.keys(DEFAULTS).filter((k) => typeof DEFAULTS[k] === 'boolean');

  /** 저장된 값(일부만 있을 수 있음)을 기본값과 합쳐 완전한 설정으로 만든다. 모르는 키와 잘못된 값은 버린다. */
  function normalize(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    for (const k of BOOLEAN_KEYS) out[k] = typeof src[k] === 'boolean' ? src[k] : DEFAULTS[k];
    out.color = COLORS.includes(src.color) ? src.color : DEFAULTS.color;
    return out;
  }

  async function load() {
    const raw = await root.B64D.api.storageGet(null);
    return normalize(raw);
  }

  /**
   * patch에 든 설정만 저장하고, 저장한 뒤의 설정 전체를 돌려준다.
   * 전체를 다시 쓰면 저장 두 번이 겹칠 때(팝업에서 스위치를 빠르게 연달아 누를 때)
   * 먼저 바꾼 값이 예전 값으로 덮이므로, 바뀐 키만 쓴다.
   */
  async function save(patch) {
    const src = patch && typeof patch === 'object' ? patch : {};
    const valid = normalize(src);
    const changed = {};
    for (const k of Object.keys(DEFAULTS)) if (Object.hasOwn(src, k)) changed[k] = valid[k];
    if (Object.keys(changed).length > 0) await root.B64D.api.storageSet(changed);
    return load();
  }

  /** 설정이 바뀔 때마다 새 설정 전체로 cb를 부른다. */
  function onChange(cb) {
    return root.B64D.api.onStorageChanged((changes) => {
      // 차단 목록과 메모도 같은 저장소에 있다. 그것만 바뀌었을 때 디코딩을 처음부터 다시 하지 않게 한다.
      if (Object.keys(changes).some((k) => Object.hasOwn(DEFAULTS, k))) load().then(cb);
    });
  }

  const settings = { COLORS, DEFAULTS, normalize, load, save, onChange };

  if (typeof module === 'object' && module.exports) module.exports = settings;
  else root.B64D = Object.assign(root.B64D || {}, { settings });
})(globalThis);
