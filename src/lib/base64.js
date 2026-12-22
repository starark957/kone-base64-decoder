// Base64 감지·디코딩 순수 함수. DOM과 브라우저 API에 의존하지 않는다(단위 테스트 대상).
// 후보는 넓게 찾고, "디코딩했을 때 정상적인 UTF-8 문장이 나오는가"로 엄격하게 거른다.
(function (root) {
  'use strict';

  /**
   * 앞뒤가 Base64 문자가 아닌 덩어리. `Qw==`처럼 패딩 앞이 2자뿐인 경우도 잡도록 본체는 2자부터 받고,
   * 패딩을 포함한 전체 길이 기준(영역별 최소 길이)은 isCandidate에서 본다.
   * 패딩 바로 뒤의 `/`는 구분자로 본다(`UmFk...==/후타`, `Qw==/Mg==`). 뒤쪽 덩어리는 `/`부터 잡히고
   * findMatches에서 `/`로 나눠 다시 본다.
   */
  const CANDIDATE = /(?:(?<![A-Za-z0-9+/=_-])|(?<==)(?=\/))[A-Za-z0-9+/_-]{2,}(?:={1,2}(?=\/)|={0,2}(?![A-Za-z0-9+/=_-]))/g;

  /**
   * 영역별 기준. 본문·제목 모두 4자부터 본다. 16자 미만의 짧은 덩어리는 더 엄격하게 본다(isCandidate, tryDecode):
   * - 패딩(=)이 있으면: 정규형이고 결과에 글자나 숫자가 있을 때
   * - 패딩이 없으면: 8자 이상(패딩을 뗀 10·11·14·15자 포함)이고, 정규형이며, 결과가 자연스러운 글(looksNatural)일 때
   * 제목은 결과를 한 줄로 만든다(tidy).
   * 설정에서 짧은 덩어리를 끄면 `{ ...AREA.body, allowShort: false }`처럼 넘겨 16자 이상만 본다.
   */
  const AREA = Object.freeze({
    body: Object.freeze({ minLength: 4, shortNeedsPadding: true }),
    title: Object.freeze({ minLength: 4, shortNeedsPadding: true, singleLine: true }),
  });

  const MAX_DEPTH = 10;
  /** 이보다 긴 덩어리는 이미지 등 바이너리일 가능성이 높아 시도하지 않는다. */
  const MAX_TOKEN_LENGTH = 100000;
  /** 이 길이 미만은 "짧은 덩어리": 추가 검사를 받는다. */
  const PADDING_FREE_LENGTH = 16;
  /**
   * 패딩 없는 짧은 덩어리의 최소 길이. 8·12자는 원래 패딩이 붙지 않는 길이이고,
   * 6·7·10·11·14·15자는 패딩(=)을 떼어 낸 것이다(`Wmhhbw==` → `Wmhhbw`, `UmVkZ2VjdFg=` → `UmVkZ2VjdFg`).
   * 4자(3바이트)는 우연히 맞는 낱말이 많아 받지 않는다.
   */
  const BARE_SHORT_MIN_LENGTH = 6;

  const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
  /** 글자나 숫자가 하나라도 있는지 (`!`처럼 기호만 나오는 짧은 결과를 거른다) */
  const MEANINGFUL = /[\p{L}\p{N}]/u;
  const WHOLE_TOKEN = /^[A-Za-z0-9+/_-]+={0,2}$/;

  const utf8 = new TextDecoder('utf-8', { fatal: true });

  /** 짧은 덩어리인지 (패딩 포함 길이 기준) */
  function isShort(token) {
    return token.length < PADDING_FREE_LENGTH;
  }

  /** 패딩 없는 짧은 덩어리인지 */
  function isBareShort(token) {
    return isShort(token) && !token.endsWith('=');
  }

  /**
   * 흔히 쓰는 한글(KS X 1001 완성형 2350자)과 한자(JIS X 0208 6355자, GB2312 6763자) 집합.
   * 옛 인코딩 표를 디코딩해 만들고, 처음 필요할 때 한 번만 만든다. 만들 수 없는 환경이면 빈 집합.
   */
  let commonChars = null;
  function common() {
    if (commonChars) return commonChars;
    const table = (encoding, leads, trails) => {
      const bytes = [];
      for (const hi of leads) for (const lo of trails) bytes.push(hi, lo);
      try {
        return new Set(new TextDecoder(encoding).decode(new Uint8Array(bytes)));
      } catch {
        return new Set();
      }
    };
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    commonChars = {
      hangul: table('euc-kr', range(0xb0, 0xc8), range(0xa1, 0xfe)),
      kanji: table('shift_jis', [...range(0x88, 0x9f), ...range(0xe0, 0xea)], range(0x40, 0xfc).filter((b) => b !== 0x7f)),
      /** 중국어 간체 한자(GB2312 6763자). 깨진 글자 검사(isNoisy)에서만 kanji와 함께 쓴다. */
      hanzi: table('gbk', range(0xb0, 0xf7), range(0xa1, 0xfe)),
    };
    return commonChars;
  }

  const HANGUL_TEXT = /^[가-힣]+(?: [가-힣]+)*[.!?~]?$/;
  /** 가나(U+3040–30FF)와 한자(U+4E00–9FFF), 끝에 문장부호 하나 */
  const JAPANESE_TEXT = /^[\u{3040}-\u{30ff}\u{4e00}-\u{9fff}]+[\u{3002}\u{ff01}\u{ff1f}!?]?$/u;
  const HAN = /[\u{4e00}-\u{9fff}]/u;
  /**
   * 라틴 글자 덩어리 (숫자·밑줄 사이의 글자만):
   * - Word, word, WORD
   * - 대문자로 이어 붙인 이름: YouTube, iPhone, darkBleed, RedgectX (끝에 대문자 하나까지)
   * `NrWIBn`, `SoLE`처럼 대문자가 낱자로 흩어지거나 끝에 몰린 모양은 받지 않는다.
   */
  const LATIN_RUN = /^(?:[A-Z]+|[A-Z]?[a-z]+(?:[A-Z][a-z]+)*[A-Z]?)$/;
  /** 영숫자 낱말. 밑줄은 영숫자 사이에 하나씩만 (Tir_Al) */
  const ALNUM_WORD = /^[A-Za-z0-9]+(?:_[A-Za-z0-9]+)*$/;
  /** 가나와 한자 덩어리 */
  const JAPANESE_RUN = /[\u{3040}-\u{30ff}\u{4e00}-\u{9fff}]+/u;

  /**
   * 소문자 낱말 앞·사이·뒤에 대문자 약어가 하나 낀 모양 (RDreamer, GeulimYKUN, RedRainSFM, taKOIyaki).
   * 덩어리를 약어(대문자만)와 낱말(대문자 하나까지 + 소문자)로 나눠 본다:
   * - 7자 이상(5~6자는 무작위 ID와 구별되지 않는다: `ZMtoi`, `XNoan`)
   * - 약어는 정확히 하나, 4자 이상인 낱말이 하나는 있어야 한다(`noJUr`, `joUAfk`는 받지 않음)
   * - 낱말은 모두 2자 이상이고 모음이 있으며 자음이 3개 이어지지 않는다(y도 자음으로 센다. `XYOgqk`, `OypmRD`는 받지 않음)
   */
  function isAcronymRun(run) {
    const segs = run.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+/g);
    if (run.length < 7 || !segs || segs.join('') !== run) return false;
    const acronyms = segs.filter((s) => /^[A-Z]+$/.test(s));
    const words = segs.filter((s) => /[a-z]/.test(s));
    if (acronyms.length !== 1 || words.length === 0) return false;
    if (!words.some((w) => w.length >= 4)) return false;
    return words.every((w) => w.length >= 2 && /[aeiou]/i.test(w) && !/[^aeiou]{3}/i.test(w));
  }

  /**
   * 대문자 경계로 나눈 조각마다 모음이 있고 자음이 4개 이상 이어지지 않는지. 대문자뿐이면 약어로 본다.
   * LATIN_RUN 모양이 아니면 대문자 약어가 하나 낀 이름인지 본다(isAcronymRun).
   */
  function isLatinRun(run) {
    if (!LATIN_RUN.test(run)) return isAcronymRun(run);
    if (run === run.toUpperCase()) return true; // 약어·대문자 이름 (ROIROIMMD, LMSK)
    return run
      .split(/(?=[A-Z])/)
      .every((seg) => seg.length === 1 || (/[aeiou]/i.test(seg) && !/[^aeiouy]{4}/i.test(seg)));
  }

  /**
   * 영어 낱말 모양 (숫자·밑줄 포함): Hello, MOMO22, Vast3D, 3Dessjit, 0zmann, Tir_Al.
   * - 글자 덩어리는 모두 isLatinRun을 통과하고, 2자 이상인 덩어리가 하나는 있어야 한다.
   * - 한 글자 덩어리는 숫자 바로 뒤의 대문자만 받는다(3D).
   * - 글자 뒤에 숫자만 붙은 모양은 예전(1.0.2)처럼 받는다(june2015, a27627142, MOMO22).
   * - 그 밖의 모양은 숫자 덩어리 하나까지, 숫자는 글자보다 적어야 한다(`9NuP0`, `Zi0C8`, `85rY`는 받지 않음).
   * - 숫자가 글자 사이에 끼면 뒤는 대문자 한 글자만(Vast3D, Tinjogo3D. `re02XL`은 받지 않음).
   */
  const LETTERS_THEN_DIGITS = /^(?:[A-Z][a-z]+|[a-z]+|[A-Z]+)[0-9]*$/;
  function isLatinWord(word) {
    if (!ALNUM_WORD.test(word)) return false;
    if (LETTERS_THEN_DIGITS.test(word)) return word.length >= 2 && isLatinRun(word.replace(/[0-9]+$/, ''));
    const runs = [...word.matchAll(/[A-Za-z]+/g)];
    const letters = runs.reduce((n, r) => n + r[0].length, 0);
    const digitRuns = word.match(/[0-9]+/g) || [];
    const digits = digitRuns.join('').length;
    if (letters < 2 || digits >= letters || digitRuns.length > 1) return false;
    const middle = word.match(/[A-Za-z][0-9]+([A-Za-z]+)/);
    if (middle && !/^[A-Z]$/.test(middle[1])) return false;
    if (!runs.some((r) => r[0].length >= 2)) return false;
    return runs.every((r) =>
      r[0].length === 1 ? /[A-Z]/.test(r[0]) && /[0-9]/.test(word[r.index - 1] || '') : isLatinRun(r[0]),
    );
  }

  /** 흔히 쓰는 한자만 든 가나·한자 덩어리인지 */
  function isCommonJapanese(run) {
    return [...run].every((c) => !HAN.test(c) || common().kanji.has(c));
  }

  /**
   * 띄어쓰기로 나눈 낱말 하나 (끝 문장부호 하나 허용). 영어 낱말이거나,
   * 영어 낱말과 가나·한자 덩어리를 한 번 이어 붙인 것(CANずめ, ずめCAN)까지 받는다.
   */
  function isNaturalWord(word) {
    const w = word.replace(/[.,!?]$/, '');
    const m = w.match(JAPANESE_RUN);
    if (!m) return isLatinWord(w);
    const before = w.slice(0, m.index);
    const after = w.slice(m.index + m[0].length);
    if (before && after) return false;
    const latin = before || after;
    return latin !== '' && isLatinWord(latin) && isCommonJapanese(m[0]);
  }

  /**
   * 패딩 없는 짧은 덩어리의 결과가 자연스러운 글인지. 우연히 Base64 모양이 된 ID·코드는
   * 풀어도 깨진 글자 조합이 나오므로, 흔한 글자로 된 낱말 모양의 결과만 받는다.
   * - 한글: 흔히 쓰는 음절로만 된 낱말 (안녕, 번역본)
   * - 일본어·한자: 가나와 흔히 쓰는 한자 (ヒカリ, 古い, 東京)
   * - 영어: 낱말 모양 (Hello!, Osanai, ROIROIMMD, Vast3D, Tir_Al), 일본어를 붙인 이름 (CANずめ),
   *   대문자 약어가 하나 낀 이름 (RDreamer, GeulimYKUN, taKOIyaki. `noJUr`, `XYOgqk`, 7자 미만 `ZMtoi`는 받지 않음)
   * 낱말은 띄어쓰기와, 뒤에 글자가 오는 전각 쌍점 `：`으로 나눈다(Re：IA).
   * 반각 쌍점 `:`은 나누지 않는다(나누면 무작위 ID `clM6ZlQ`가 `rS:fT`로 풀린다).
   */
  function looksNatural(text) {
    if (/^\s|[\t\r]/.test(text)) return false; // 앞 공백·탭·CR (끝 줄바꿈은 echo | base64라 받는다)
    const t = text.trim();
    if (HANGUL_TEXT.test(t)) return [...t].every((c) => !/[가-힣]/.test(c) || common().hangul.has(c));
    if (JAPANESE_TEXT.test(t)) return isCommonJapanese(t);
    return t.split(/ |：(?=\S)/).every(isNaturalWord);
  }

  /** 디코딩 전 1차 필터: 길이, 패딩, 문자 종류. */
  function isCandidate(token, opts = AREA.body) {
    const { minLength, shortNeedsPadding = false, allowShort = true } = opts;
    if (token.length < minLength || token.length > MAX_TOKEN_LENGTH) return false;
    if (!allowShort && isShort(token)) return false;
    if (shortNeedsPadding && isBareShort(token) && token.length < BARE_SHORT_MIN_LENGTH) return false;

    const body = token.replace(/=+$/, '');
    if (body.length % 4 === 1) return false; // 유효한 Base64가 될 수 없는 길이
    if (/[+/]/.test(body) && /[-_]/.test(body)) return false; // 표준·URL-safe 문자가 섞임 (URL 경로 등)
    if (/^[0-9a-fA-F]+$/.test(body)) return false; // Hex 해시·코드

    const kinds = [/[A-Z]/, /[a-z]/, /[0-9]/].filter((re) => re.test(body)).length;
    return kinds >= 2; // 긴 영단어 제외
  }

  /**
   * 이 길이 미만의 덩어리는 결과에 깨진 글자가 섞였는지 본다(isNoisy). 무작위 영숫자가 우연히 UTF-8로 맞아떨어지는 건
   * 거의 다 16~23자이고(무작위 16자의 약 0.01%), 24자 이상은 그럴 확률이 사실상 없다.
   */
  const NOISE_CHECK_MAX_LENGTH = 24;
  /**
   * 코네 글에 거의 나오지 않는 글자. 우연히 UTF-8이 된 무작위 바이트에서 주로 나온다.
   * C1 제어문자, 라틴 확장·IPA·결합 부호(U+0100–036F), 키릴·아르메니아·히브리·아랍 등(U+0400–1FFF, 한글 자모 포함),
   * 글라골·콥트·조지아 등(U+2C00–2DFF), 한자 부수(U+2E80–2FDF), 확장 한자 A(U+3400–4DBF)·B 이후(U+20000~),
   * 이(Yi) 문자 등(U+A000–ABFF), 한글 자모 확장 B(U+D7B0–D7FF), 호환 한자(U+F900–FAFF), 이모지 앞의 보조 평면 문자,
   * 사용자 정의·미할당 문자, 서식 문자(ZWJ 제외), 보통 글에 쓰지 않는 기호 `` ` { } | \ `` (`~`·`^`는 한국어 글에 흔해서 받는다).
   */
  const RARE_CHAR =
    /[\u0080-\u009FĀ-ͯЀ-῿Ⰰ-ⷿ⺀-⿟㐀-䶿ꀀ-꯿ힰ-퟿豈-﫿\u{10000}-\u{1EFFF}\u{20000}-\u{10FFFF}\p{Co}\p{Cn}`{}|\\]|(?!‍)\p{Cf}/u;

  /**
   * 결과에 깨진 글자가 섞였는지: 앞 공백, 탭·CR, 드문 글자(RARE_CHAR), 잘 안 쓰는 한글 음절,
   * 일본(JIS X 0208)·중국(GB2312) 어느 쪽에도 없는 한자(小木凳子의 凳은 GB2312에만 있다).
   * 그리스 문자(HΔL)와 라틴-1 글자(é)는 받는다.
   */
  function isNoisy(text) {
    const t = text.trimEnd();
    if (/^\s|[\t\r]/.test(t)) return true;
    const { hangul, kanji, hanzi } = common();
    const checkHan = kanji.size > 0 && hanzi.size > 0; // 표를 못 만든 환경에서는 한글·한자 검사를 건너뛴다
    for (const c of t) {
      if (RARE_CHAR.test(c)) return true;
      if (hangul.size > 0 && /[가-힣]/.test(c) && !hangul.has(c)) return true;
      if (checkHan && HAN.test(c) && !kanji.has(c) && !hanzi.has(c)) return true;
    }
    return false;
  }

  /**
   * 한 단계 디코딩. 정상적인 UTF-8 텍스트가 아니면 null.
   * 짧은 덩어리는 더 엄격하게 본다:
   * - 정규형: 풀린 바이트를 다시 Base64로 만들었을 때 똑같아야 한다. 실제 인코더는 `!`를 항상
   *   `IQ==`로 만들므로, 우연히 Base64 모양이 된 `Ia==` 같은 글자는 여기서 걸러진다.
   * - 의미 있는 결과: 글자나 숫자가 하나는 있어야 한다.
   * - 패딩이 없으면 결과가 자연스러운 글이어야 한다(looksNatural).
   * 24자 미만이면 결과에 깨진 글자가 없어야 한다(isNoisy).
   */
  function tryDecode(token) {
    let s = token.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    if (s.length % 4 === 1) return null;
    s += '='.repeat((4 - (s.length % 4)) % 4);
    const short = isShort(token);
    let text;
    try {
      const binary = atob(s);
      if (short && btoa(binary) !== s) return null;
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      text = utf8.decode(bytes);
    } catch {
      return null;
    }
    if (text.trim() === '' || CONTROL_CHARS.test(text)) return null;
    if (short && !MEANINGFUL.test(text)) return null;
    if (isBareShort(token) && !looksNatural(text)) return null;
    if (token.length < NOISE_CHECK_MAX_LENGTH && isNoisy(text)) return null;
    return text;
  }

  /**
   * 여러 번 인코딩된 문장을 끝까지 푼다. 각 단계는 같은 영역 기준을 통과해야 한다.
   * @returns {{ text: string, depth: number } | null}
   */
  function decodeDeep(token, opts = AREA.body, maxDepth = MAX_DEPTH) {
    if (!isCandidate(token, opts)) return null;
    let text = tryDecode(token);
    if (text === null) return null;
    let depth = 1;
    while (depth < maxDepth) {
      const t = text.trim();
      if (!WHOLE_TOKEN.test(t) || !isCandidate(t, opts)) break;
      const next = tryDecode(t);
      if (next === null) break;
      text = next;
      depth++;
    }
    return { text, depth };
  }

  /**
   * 화면에 넣을 모양으로 다듬는다. `echo 이름 | base64`처럼 만든 글은 끝에 줄바꿈이 붙어 있어
   * 앞뒤 공백·줄바꿈을 걷어 낸다. 한 줄 영역(제목)은 안쪽 줄바꿈도 띄어쓰기로 바꾼다.
   */
  function tidy(text, opts = AREA.body) {
    const t = text.trim();
    return opts.singleLine ? t.replace(/\s*[\r\n]+\s*/g, ' ') : t;
  }

  /**
   * 줄바꿈으로 나뉜 Base64로 보는 최소 줄 너비. 실제 인코더의 너비만 받는다
   * (`base64` 명령·MIME은 76자, PEM·openssl은 64자). 이보다 짧은 줄은 줄마다 따로 쓴 Base64로 본다.
   */
  const MIN_WRAP_WIDTH = 64;

  /**
   * 줄바꿈으로 나뉜 긴 Base64.
   * 앞뒤가 Base64 글자가 아니고, MIN_WRAP_WIDTH자 이상인 줄 뒤에 줄바꿈이 오는 덩어리가 두 줄 이상 이어진 모양.
   * 줄 너비 검사(wrappedLines)는 findWrapped에서 한다.
   */
  const WRAPPED = new RegExp(
    `(?<![A-Za-z0-9+/=_-])(?:[A-Za-z0-9+/_-]{${MIN_WRAP_WIDTH},}[ \\t]*\\r?\\n[ \\t]*)+[A-Za-z0-9+/_-]+={0,2}(?![A-Za-z0-9+/=_-])`,
    'g',
  );

  /**
   * 여러 줄 덩어리의 줄들. 마지막 줄을 뺀 줄이 모두 같은 너비(4의 배수, MIN_WRAP_WIDTH자 이상)이고
   * 마지막 줄이 그보다 길지 않을 때만 받는다. 실제 인코더가 줄을 바꾸는 모양이라, 우연히 이어진 낱말은 걸러진다.
   * @returns {string[] | null}
   */
  function wrappedLines(block) {
    const lines = block.trim().split(/[ \t]*\r?\n[ \t]*/);
    const width = lines[0].length;
    if (lines.length < 2 || width < MIN_WRAP_WIDTH || width % 4 !== 0) return null;
    const last = lines[lines.length - 1];
    if (!lines.slice(0, -1).every((l) => l.length === width) || last.length > width) return null;
    return lines;
  }

  const ASCII = /^[\u0000-\u007F]+$/;
  const HTTP_SCHEME = /^https?:\/\//i;

  /**
   * 모든 줄이 각자 풀려도 표준 너비(64·76)로 줄바꿈된 긴 ASCII 주소인지 본다.
   * 둘째 줄부터 새 주소가 시작하거나 마지막 줄이 짧으면(주소 다음 줄에 비밀번호를 따로 인코딩해 쓴 글과
   * 구별하기 위함) 잇지 않는다.
   */
  function isWrappedAsciiUrl(lines, decoded, each) {
    const width = lines[0].length;
    if (width !== 64 && width !== 76) return false;
    if (!ASCII.test(decoded.text) || !isHttpUrl(decoded.text)) return false;
    if (each.slice(1).some((d) => HTTP_SCHEME.test(d.text.trimStart()))) return false;
    return !isShort(lines[lines.length - 1]);
  }

  /**
   * 마지막 줄이 Base64가 아니라 본문의 낱말로 보이는지 (`PW: 1234`의 PW, `by 작가명`의 by, `file: ...`의 file).
   * 실제 인코더의 마지막 줄은 패딩을 포함해 4의 배수다. 길이가 우연히 맞아도 한 종류의 글자뿐이면 낱말로 본다.
   */
  function isPlainTail(line) {
    return isBareShort(line) && (line.length % 4 !== 0 || /^(?:[a-z]+|[A-Z]+|[0-9]+)$/.test(line));
  }

  /** 여러 줄 덩어리에서 마지막 줄과 그 앞 줄바꿈·공백을 뗀다. */
  function stripLastLine(block) {
    return block.slice(0, block.lastIndexOf('\n')).trimEnd();
  }

  /**
   * 줄바꿈으로 나뉜 Base64 후보 한 덩어리를 판정해 디코딩한다.
   * - 마지막 줄까지 이으면 풀리지 않거나, 앞줄만 이어도 같은 깊이 이상으로 풀리고 마지막 줄이 낱말로 보이면
   *   (isPlainTail) 마지막 줄을 본문의 글로 보고 뗀다.
   *   뗀 뒤 한 줄만 남으면 단일 토큰 처리(CANDIDATE)에 넘기고 여기서는 돌려주지 않는다.
   * - 줄마다 각자 풀리면(allowShort 설정과 무관하게 판정) 따로 쓴 문장으로 보고 잇지 않는다.
   *   다만 이어 붙여야 더 깊이 풀리거나(중첩 인코딩), 표준 너비로 줄바꿈된 긴 ASCII 주소는 잇는다.
   * @returns {{ original: string, decoded: { text: string, depth: number } } | null}
   */
  function decodeWrapped(block, opts) {
    let original = block;
    let lines = wrappedLines(original);
    if (!lines) return null;

    let decoded = decodeDeep(lines.join(''), opts);
    const last = lines[lines.length - 1];
    if (!decoded) {
      if (lines.length <= 2) return null;
      lines = lines.slice(0, -1);
      original = stripLastLine(original);
      decoded = decodeDeep(lines.join(''), opts);
      if (!decoded) return null;
    } else if (isPlainTail(last)) {
      const prefix = decodeDeep(lines.slice(0, -1).join(''), opts);
      if (prefix && prefix.depth >= decoded.depth) {
        if (lines.length <= 2) return null;
        lines = lines.slice(0, -1);
        original = stripLastLine(original);
        decoded = prefix;
      }
    }

    const lineOpts = { ...opts, allowShort: true };
    const each = lines.map((l) => decodeDeep(l, lineOpts));
    if (each.every((d) => d && d.depth >= decoded.depth) && !isWrappedAsciiUrl(lines, decoded, each)) {
      return null;
    }
    return { original, decoded };
  }

  /**
   * 줄바꿈으로 나뉜 Base64 구간을 찾아 통째로 디코딩한다.
   * 마지막 줄이 본문의 일반 낱말이면 떼어 앞줄만 보고(한 줄만 남으면 제외), 모든 줄이 각자 풀리면
   * 중첩 인코딩이거나 표준 너비(64·76)로 줄바꿈된 긴 ASCII 주소일 때만 잇는다.
   * @returns {Array<{ start: number, end: number, original: string, decoded: { text: string, depth: number } }>}
   */
  function findWrapped(text, opts = AREA.body) {
    const out = [];
    if (!/\n/.test(text)) return out;
    WRAPPED.lastIndex = 0;
    let m;
    while ((m = WRAPPED.exec(text)) !== null) {
      const r = decodeWrapped(m[0], opts);
      if (!r) continue;
      out.push({ start: m.index, end: m.index + r.original.length, original: r.original, decoded: r.decoded });
    }
    return out;
  }

  /**
   * 여러 노드에 나뉜 줄을 이어 붙인 문자열에서 줄바꿈으로 나뉜 Base64 구간만 찾는다(이슈 #26).
   * 규칙은 findWrapped를 그대로 쓴다: 줄 너비 MIN_WRAP_WIDTH자 이상·4의 배수, 마지막 줄을 뺀 줄은 같은 너비,
   * 마지막 줄이 일반 낱말로 보이면 떼고 앞줄만 판정(두 줄 이상 남을 때만), 모든 줄이 각자 풀리면
   * allowShort 설정과 무관하게 잇지 않되 중첩 인코딩이거나 표준 너비(64·76)로 줄바꿈된 긴 ASCII 주소는 잇는다.
   * 빈 줄이 끼면 끊기며 첫 줄 앞·마지막 줄 뒤의 글은 허용한다.
   * 줄 목록(문자열 배열)을 주면 "\n"으로 이어 붙여 본다. 구간 위치는 이어 붙인 문자열 기준이다.
   * @param {string | string[]} textOrLines
   * @returns {Array<{ start: number, end: number, original: string, text: string, depth: number }>}
   */
  function findJoined(textOrLines, opts = AREA.body) {
    const text = Array.isArray(textOrLines) ? textOrLines.join('\n') : textOrLines;
    if (!text) return [];
    return findWrapped(text, opts).map((w) => ({
      start: w.start,
      end: w.end,
      original: w.original,
      text: tidy(w.decoded.text, opts),
      depth: w.decoded.depth,
    }));
  }

  /**
   * 텍스트 안의 Base64 구간을 모두 찾아 디코딩한다. 결과 글자는 tidy로 다듬은 것이다.
   * 줄바꿈으로 나뉜 긴 Base64(findWrapped)는 줄마다 따로 보지 않고 한 구간으로 돌려준다.
   * 구간은 앞에서부터 차례대로이고 겹치지 않는다.
   * @returns {Array<{ start: number, end: number, original: string, text: string, depth: number }>}
   */
  function findMatches(text, opts = AREA.body) {
    const out = [];
    if (!text || text.length < opts.minLength) return out;
    const push = (start, original, decoded) =>
      out.push({ start, end: start + original.length, original, text: tidy(decoded.text, opts), depth: decoded.depth });
    const wrapped = findWrapped(text, opts);
    for (const w of wrapped) push(w.start, w.original, w.decoded);
    const inWrapped = (start, end) => wrapped.some((w) => start < w.end && end > w.start);
    CANDIDATE.lastIndex = 0;
    let m;
    while ((m = CANDIDATE.exec(text)) !== null) {
      const original = m[0];
      if (inWrapped(m.index, m.index + original.length)) continue;
      const decoded = decodeDeep(original, opts);
      if (decoded) {
        push(m.index, original, decoded);
        continue;
      }
      // `/`는 Base64 글자이기도 해서 `후타/UmFk...==`처럼 구분자로 붙으면 한 덩어리로 잡힌다.
      // 통째로 풀리지 않을 때만 `/`로 나눠 조각마다 다시 본다. 주소의 경로는 나누지 않는다.
      // 긴 Base64 덩어리(바이너리 등)를 나누면 짧은 조각이 우연히 풀릴 수 있어서, 조각은 패딩(=)이 있거나
      // SPLIT_PART_MIN_LENGTH자 이상일 때만 본다.
      if (original.includes('/') && !inUrl(text, m.index)) {
        let start = m.index;
        for (const part of original.split('/')) {
          const d = part.endsWith('=') || part.length >= SPLIT_PART_MIN_LENGTH ? decodeDeep(part, opts) : null;
          if (d) push(start, part, d);
          start += part.length + 1;
        }
      }
    }
    if (wrapped.length > 0) out.sort((a, b) => a.start - b.start);
    return out;
  }

  /** `/`로 나눈 조각 중 패딩 없는 것은 이 길이부터 본다(findMatches). */
  const SPLIT_PART_MIN_LENGTH = 8;

  /**
   * text의 index 위치에서 시작하는 덩어리가 주소의 일부인지:
   * 바로 앞이 `.`·`:`이거나(`example.com/...`, `https://...`), 같은 낱말 안에 `://`·`www.`가 있을 때.
   */
  function inUrl(text, index) {
    const before = text.slice(0, index);
    if (/[.:]$/.test(before)) return true;
    const word = before.slice(before.search(/\S*$/));
    return /:\/\/|(?:^|[^A-Za-z0-9])www\./i.test(word);
  }

  /** 링크로 만들어도 되는 http·https URL인지. */
  function isHttpUrl(text) {
    const t = text.trim();
    if (!/^https?:\/\/\S+$/i.test(t)) return false;
    try {
      const u = new URL(t);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }

  const base64 = {
    CANDIDATE,
    AREA,
    MAX_DEPTH,
    MIN_WRAP_WIDTH,
    isShort,
    looksNatural,
    isCandidate,
    tryDecode,
    decodeDeep,
    tidy,
    findMatches,
    findJoined,
    isHttpUrl,
  };

  if (typeof module === 'object' && module.exports) module.exports = base64;
  else root.B64D = Object.assign(root.B64D || {}, { base64 });
})(globalThis);
