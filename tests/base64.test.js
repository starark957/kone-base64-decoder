const test = require('node:test');
const assert = require('node:assert/strict');
const { AREA, MAX_DEPTH, isCandidate, tryDecode, decodeDeep, findMatches, findJoined, isHttpUrl } = require('../src/lib/base64.js');

const enc = (s) => Buffer.from(s, 'utf8').toString('base64');
const encUrl = (s) => Buffer.from(s, 'utf8').toString('base64url');
const only = (text, opts) => {
  const ms = findMatches(text, opts);
  assert.equal(ms.length, 1, `한 개를 기대했지만 ${ms.length}개: ${JSON.stringify(ms)}`);
  return ms[0];
};

test.describe('바꿔야 하는 문자열', () => {
  test('한글 UTF-8', () => {
    const m = only('7JWI64WV7ZWY7IS47JqU');
    assert.equal(m.text, '안녕하세요');
    assert.equal(m.depth, 1);
  });

  test('패딩(=)이 빠진 Base64', () => {
    const padded = enc('코네 디코더 테스트');
    assert.ok(padded.endsWith('='));
    assert.equal(only(padded.replace(/=+$/, '')).text, '코네 디코더 테스트');
  });

  test('URL-safe Base64 (-, _ 포함)', () => {
    const src = '<<???>> 물음표와 꺾쇠 <<???>>';
    const token = encUrl(src);
    assert.match(token, /[-_]/);
    assert.equal(only(token).text, src);
  });

  test('문장 중간에 끼어 있는 Base64는 그 구간만', () => {
    const token = enc('https://example.com/abc');
    const text = `링크: ${token} 입니다`;
    const m = only(text);
    assert.equal(text.slice(m.start, m.end), token);
    assert.equal(m.text, 'https://example.com/abc');
  });

  test('코네 실제 형태: 52자 URL', () => {
    const token = enc('https://example.com/some/long/path?x=1');
    const m = only(`링크: ${token}`);
    assert.ok(isHttpUrl(m.text));
  });

  test('두 번 인코딩된 URL은 끝까지 풀린다', () => {
    const m = only(enc(enc('https://example.com/nested')));
    assert.equal(m.text, 'https://example.com/nested');
    assert.equal(m.depth, 2);
  });

  test('중첩은 최대 10단계에서 멈춘다', () => {
    let s = '안전장치 확인용 문장입니다';
    for (let i = 0; i < 12; i++) s = enc(s);
    const r = decodeDeep(s);
    assert.equal(r.depth, MAX_DEPTH);
  });

  test('한 텍스트에 여러 개', () => {
    const ms = findMatches(`${enc('첫 번째 문장입니다')} 그리고 ${enc('두 번째 문장입니다')}`);
    assert.deepEqual(ms.map((m) => m.text), ['첫 번째 문장입니다', '두 번째 문장입니다']);
  });

  test('끝에 줄바꿈이 붙은 결과(echo | base64)는 걷어 낸다', () => {
    assert.equal(only('[번역] T3NhbmFpCg==', AREA.title).text, 'Osanai');
    assert.equal(only(enc('  본문 속 문장입니다\n\n')).text, '본문 속 문장입니다');
  });

  test('제목은 안쪽 줄바꿈도 한 줄로, 본문은 줄바꿈 유지', () => {
    assert.equal(only(enc('첫 줄\r\n  둘째 줄'), AREA.title).text, '첫 줄 둘째 줄');
    assert.equal(only(enc('첫 줄입니다\n둘째 줄입니다')).text, '첫 줄입니다\n둘째 줄입니다');
  });

  test('제목 속 Qw== → C', () => {
    assert.equal(only('[번역] Qw==', AREA.title).text, 'C');
  });

  test('본문에서도 짧은 Base64 (제목과 같은 기준)', () => {
    assert.equal(only('판매처: Qw==').text, 'C');
    assert.equal(only('| Mg== |').text, '2');
    assert.equal(enc('한!'), '7ZWcIQ==');
    assert.equal(only('메모 7ZWcIQ==').text, '한!');
  });

  test('패딩 없는 8·12자: 결과가 자연스러운 글이면 푼다', () => {
    const cases = { '7ZWc6riA': '한글', '67KI7Jet67O4': '번역본', '44OS44Kr44Oq': 'ヒカリ', '5Y+k44GE': '古い', '5p2x5Lqs': '東京',
      SGVsbG8h: 'Hello!', T3NhbmFp: 'Osanai', Uk9JUk9JTU1E: 'ROIROIMMD', TU9NTzIy: 'MOMO22', SGVsbG8gS29u: 'Hello Kon' };
    for (const [token, text] of Object.entries(cases)) {
      assert.equal(enc(text), token);
      assert.equal(only(`글 ${token} 끝`).text, text, token);
      assert.equal(only(token, AREA.title).text, text, token);
    }
    assert.equal(only('SGVsbG8K').text, 'Hello'); // echo Hello | base64 (끝 줄바꿈)
  });

  test('패딩(=)을 뗀 10·11·14·15자도 결과가 자연스러운 글이면 푼다', () => {
    const cases = { WW91VHViZQ: 'YouTube', UmVkZ2VjdFg: 'RedgectX', SGVsbG8gS29uZQ: 'Hello Kone', TWFjQm9vayBQcm8: 'MacBook Pro' };
    for (const [token, text] of Object.entries(cases)) {
      assert.equal(enc(text).replace(/=+$/, ''), token);
      assert.equal(only(`글 ${token} 끝`).text, text, token);
      assert.equal(only(token, AREA.title).text, text, token);
    }
  });

  test('코네 실제 제목: UmVkZ2VjdFg 영상 몇개 → RedgectX', () => {
    const text = 'UmVkZ2VjdFg 영상 몇개';
    const m = only(text, AREA.title);
    assert.equal(text.slice(m.start, m.end), 'UmVkZ2VjdFg');
    assert.equal(m.text, 'RedgectX');
  });

  test('/로 붙은 Base64는 그 조각만 (코네 실제 제목: [후타/UmFkUm9hY2hIRA==])', () => {
    const text = '[후타/UmFkUm9hY2hIRA==] 틴 타이탄 - 레이븐과 스타파이어';
    const m = only(text, AREA.title);
    assert.equal(text.slice(m.start, m.end), 'UmFkUm9hY2hIRA==');
    assert.equal(m.text, 'RadRoachHD');
    assert.equal(only('[MMD/UmFkUm9hY2hIRA==]', AREA.title).text, 'RadRoachHD');
    assert.equal(only(`후타/${enc('안녕하세요')}/번역`).text, '안녕하세요');
  });

  test('패딩(=) 뒤에 /가 붙어도 (UmFk...==/후타, Qw==/Mg==)', () => {
    const text = '[UmFkUm9hY2hIRA==/후타]';
    const m = only(text, AREA.title);
    assert.equal(text.slice(m.start, m.end), 'UmFkUm9hY2hIRA==');
    assert.equal(m.text, 'RadRoachHD');
    const two = 'Qw==/Mg==';
    const ms = findMatches(two, AREA.title);
    assert.deepEqual(ms.map((x) => [two.slice(x.start, x.end), x.text]), [['Qw==', 'C'], ['Mg==', '2']]);
  });

  test('대문자로 이어 붙인 영어 이름 (iPhone)', () => {
    assert.equal(only('aVBob25l', AREA.title).text, 'iPhone');
  });

  // 코네 실제 게시물 "돋거 왕창 모음"(작가 이름 목록)에서 가져온 것
  const REAL_NAMES = {
    Wmhhbw: 'Zhao', TU9NTw: 'MOMO', TE1TSw: 'LMSK', // 패딩을 뗀 6자
    bmFqYXI: 'najar', bmVOZUc: 'neNeG', // 패딩을 뗀 7자
    MHptYW5u: '0zmann', VmFzdDNE: 'Vast3D', VGlyX0Fs: 'Tir_Al', // 8자: 숫자·밑줄이 낀 이름
    M0Rlc3NqaXQ: '3Dessjit', VGluam9nbzNE: 'Tinjogo3D', ZGFya0JsZWVk: 'darkBleed', Q0FO44Ga44KB: 'CANずめ',
  };

  test('코네 실제 작가 이름: 패딩을 뗀 6·7자, 숫자·밑줄, 영어+일본어', () => {
    for (const [token, text] of Object.entries(REAL_NAMES)) {
      assert.equal(enc(text).replace(/=+$/, ''), token);
      assert.equal(only(`${token} 후타`).text, text, token);
      assert.equal(only(token, AREA.title).text, text, token);
    }
    assert.equal(only('a29uZQ 입니다').text, 'kone'); // kone에서 패딩을 뗀 6자
  });

  // 같은 게시물에서 1.2.0이 풀지 못한 것(이슈 #31)
  const ACRONYM_NAMES = {
    R2V1bGltWUtVTg: 'GeulimYKUN', UmVkUmFpblNGTQ: 'RedRainSFM', // 끝에 대문자 약어
    UkRyZWFtZXI: 'RDreamer', // 앞에 대문자 약어
    dGFLT0l5YWtp: 'taKOIyaki', // 가운데 대문자 약어
    UmXvvJpJQQ: 'Re：IA', // 전각 쌍점(U+FF1A)으로 낱말 구분
  };

  test('코네 실제 작가 이름: 대문자 약어·전각 쌍점', () => {
    for (const [token, text] of Object.entries(ACRONYM_NAMES)) {
      assert.equal(enc(text).replace(/=+$/, ''), token);
      assert.equal(only(`글 ${token} 끝`).text, text, token);
      assert.equal(only(token, AREA.title).text, text, token);
    }
  });

  test('글자 뒤에 숫자만 붙은 이름은 숫자가 많아도 (예전처럼)', () => {
    assert.equal(only('YTI3NjI3MTQy', AREA.title).text, 'a27627142');
    assert.equal(only('anVuZTIwMTU 작품', AREA.title).text, 'june2015'); // 패딩을 뗀 11자
  });

  test('제목 속 16자 이상은 패딩 없이도', () => {
    const token = enc('제목 속 긴 문장').replace(/=+$/, '');
    assert.ok(token.length >= 16);
    assert.equal(only(`공지 ${token}`, AREA.title).text, '제목 속 긴 문장');
  });

  test('XSS 문자열도 텍스트로 디코딩된다 (DOM에는 textContent로만 넣음)', () => {
    const m = only(enc('<img src=x onerror=alert(1)>'));
    assert.equal(m.text, '<img src=x onerror=alert(1)>');
    assert.equal(isHttpUrl(m.text), false);
  });
});

test.describe('그대로 둬야 하는 문자열', () => {
  const none = (text, opts) => assert.deepEqual(findMatches(text, opts), []);

  test('긴 영단어', () => none('internationalization'));
  test('SHA-256 Hex 해시', () => none('9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08'));
  test('패딩 없는 짧은 덩어리: 6자 미만이면 그대로', () => {
    none('SEFM 모음'); // HAL (4자)
    none('a29u', AREA.title); // kon (4자)
  });
  test('코네 실제 작가 이름 중 Base64가 아닌 것은 그대로', () => {
    for (const s of [
      'AidenHet', 'Amplected', 'Ass Depik', 'Blendy', 'BlobCG', 'bubukuin', 'Buckethead Ero', 'Cameel', 'ceo neet',
      'chaosheartt', 'chekibrek', 'Dakkokujiro', 'Dominica9', 'DragonBreath', 'Floraxis', 'Henkawa', 'Juanpi',
      'Kaotaro12', 'Kiramekuhoshi', 'Maiden Masher', 'MujitaX', 'MusiiX', 'Nyakumi', 'Pantsushi', 'QuencyyArt',
      'Reinamation', 'sandtiage', 'SeventyFive', 'Shaggy SUSU', 'Shiina Ecchigawa', 'StarryMomoko', 'Suoiresnu',
      'Totonito', 'Totoyuri', 'TwiistedLewds',
    ]) {
      none(s);
      none(s, AREA.title);
    }
  });
  test('패딩 없는 6~8자: 결과가 이름 같지 않으면 그대로', () => {
    for (const s of [
      'OU51UDA', // 9NuP0: 숫자 덩어리 둘
      'WmkwQzg', // Zi0C8
      'ODVyWQ', // 85rY: 앞 숫자가 글자만큼
      'cmUwMlhM', // re02XL: 숫자 뒤에 글자 둘
      'U29MRQ', // SoLE: 끝에 대문자 둘
      'eUNEMQ', // yCD1
      'DQl0T2E', // \r\ttOa: 앞에 공백 문자
    ]) {
      none(`글 ${s} 끝`);
      none(s, AREA.title);
    }
  });
  test('패딩 없는 짧은 덩어리: 대문자 약어가 낀 모양이라도 이름 같지 않으면 그대로', () => {
    for (const s of [
      'bm9KVXI', // noJUr: 4자 이상 낱말 없음
      'am9VQWZr', // joUAfk: 4자 이상 낱말 없음
      'WFlPZ3Fr', // XYOgqk: 자음 3개 연속
      'T3lwbVJE', // OypmRD: 자음 3개 연속(y 포함)
      'Vnh1Vk9r', // VxuVOk: 4자 이상 낱말 없음
      'Wk10b2k', // ZMtoi: 7자 미만
      'WE5vYW4', // XNoan: 7자 미만
      'UU5leGk', // QNexi: 7자 미만
      'TFZtYW0', // LVmam: 7자 미만
      'clM6ZlQ', // rS:fT: 반각 쌍점은 나누지 않음
    ]) {
      none(`글 ${s} 끝`);
      none(s, AREA.title);
    }
  });
  test('패딩 없는 10~15자 코드·낱말은 그대로', () => {
    for (const s of [
      'RJ01234567', 'HelloWorld', 'Chapter123', // 10자
      'ABCDEFGHIJK', 'iPhone15Pro', 'KoneDecoder', '2024Season1', // 11자
      'Season2024ab', 'userName1234', 'PlayStation5', 'MinecraftMod', // 12자
      'GalaxyS24Ultra', // 14자
    ]) {
      none(`글 ${s} 끝`);
      none(s, AREA.title);
    }
  });
  test('패딩 없는 8·12자: 결과가 깨진 글자 조합이면 그대로', () => {
    for (const s of [
      'RJ071591', 'ID806421', 'abc12345', 'Season12', 'userName', 'BJ123456', // 흔한 코드·단어 (UTF-8이 아님)
      'TnJXSUJu', // NrWIBn: 대소문자가 뒤섞인 낱말
      'S2F3Z3Ru', // Kawgtn: 자음이 4개 이어짐
      'OSDtloQx', // "9 햄1": 한글에 숫자가 섞임
      '7JKs66ml', // 쒬멥: 잘 안 쓰는 음절
      '5ZeO6Lmo', // 嗎蹨: 잘 안 쓰는 한자
      'dW1pIHl6', // "umi yz"
    ]) {
      none(`글 ${s} 끝`);
      none(s, AREA.title);
    }
  });
  test('짧은 덩어리: 정규형이 아님 (Ia==도 !로 풀리지만 실제 인코더는 IQ==를 만든다)', () => {
    none('Ia==');
    none('Ia==', AREA.title);
    none('CSa= 표');
  });
  test('짧은 덩어리: 기호만 나오는 결과 (IQ== → !)', () => none('IQ== 그리고 Ig=='));
  test('본문에 흔한 = 표현', () => {
    for (const s of ['HP=100', 'x2=y+1', 'page=2&sort=new', 'E=mc2', 'Lv3= 달성', 'Test=', 'OK==', 'ATK+=5']) none(s);
  });
  test('제목 속 RJ071591 (16자 미만, 패딩 없음)', () => none('RJ071591 작품 번역', AREA.title));
  test('제목 속 짧은 일반 단어', () => none('Test 2024 Re0', AREA.title));
  test('이미지 등 바이너리 Base64', () =>
    none('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='));
  test('코네 게시물 ID (22자)', () => none('c2ArRWdThcQlvW0oQ56j0b'));
  test('코네 목록 링크 경로', () => none('/s/somisoft/aiMym-yWvpQkf91CO9Ekeb'));
  test('제어문자가 나오는 디코딩', () => none(enc('\u0001\u0002 제어문자 포함 문장')));
  test('일반 URL', () => none('https://kone.gg/s/somisoft?p=2'));
  test('주소 경로 속 Base64 모양 조각은 /로 나누지 않는다', () => {
    for (const s of [
      'https://example.com/UmFkUm9hY2hIRA==', 'https://example.com/a/UmFkUm9hY2hIRA', 'example.com/UmFkUm9hY2hIRA==',
      'www.example.com/UmFkUm9hY2hIRA==', 'https://e.com/?q=YWJj==/x',
    ]) none(s);
  });
  test('긴 Base64 덩어리를 /로 나눈 패딩 없는 짧은 조각은 보지 않는다', () => {
    for (const s of [
      'TnphWg/i/CzAz3T/h7BR6xX+X/aQ+dxqd9p4xocrZVFbesEJcqQWrlrhF3rp7sl+', // TnphWg: NzaZ로 풀릴 수 있는 6자 조각
      'U2isygHGaWADkkZFxYW7HXyMWtCEWwuU2yz/a1nmu4U', // a1nmu4U (7자)
      'TGNpYg/wmqqQ4qfHLxYuL0Mf+wzbTqfb7G29MOVaP0e', // TGNpYg (6자)
    ]) none(s);
  });
  test('/로 이은 일반 낱말·수식', () => {
    for (const s of ['말딸/MMD', '[후원/말딸/MMD]', 'HP=100/200', 'x==/y', 'a=b/c', 'Season12/RJ01235295']) {
      none(s);
      none(s, AREA.title);
    }
  });
  test('빈 문자열', () => none(''));
});

test.describe('짧은 Base64 끄기 (allowShort: false)', () => {
  const noShort = { ...AREA.body, allowShort: false };
  test('16자 미만은 패딩이 있어도 없어도 그대로', () => {
    assert.deepEqual(findMatches('판매처 Qw== 메모 7ZWcIQ== 7ZWc6riA', noShort), []);
    assert.deepEqual(findMatches('[번역] Qw==', { ...AREA.title, allowShort: false }), []);
  });
  test('16자 이상은 그대로 푼다', () => {
    assert.equal(only('7JWI64WV7ZWY7IS47JqU', noShort).text, '안녕하세요');
  });
});

test.describe('부분 함수', () => {
  test('isCandidate: 길이 % 4 === 1 은 제외', () => {
    assert.equal(isCandidate('ABCDEabcde12345678901'), false); // 21자
  });

  test('tryDecode: 공백뿐인 결과는 null', () => {
    assert.equal(tryDecode(enc('     ')), null);
  });

  test('isHttpUrl', () => {
    assert.equal(isHttpUrl('https://example.com'), true);
    assert.equal(isHttpUrl('http://example.com/a b'), false);
    assert.equal(isHttpUrl('javascript:alert(1)'), false);
    assert.equal(isHttpUrl('ftp://example.com'), false);
    assert.equal(isHttpUrl('see https://example.com'), false);
  });

  test('디코딩 결과가 javascript: 스킴이면 링크 아님', () => {
    const m = only(enc('javascript:alert(1)'));
    assert.equal(isHttpUrl(m.text), false);
  });
});

test.describe('16~23자 덩어리의 깨진 글자 결과 (isNoisy)', () => {
  const none = (text, opts) => assert.deepEqual(findMatches(text, opts), []);

  test('무작위 영숫자가 우연히 UTF-8이 된 결과는 그대로', () => {
    for (const s of [
      'RV5bQlnEv9Sfe2FV', // E^[BYĿԟ{aU: 라틴 확장·키릴
      'TCBOQ2400pc9DTV1', // 가운데 CR
      'cm3VuCnYgAozW0hP', // 아르메니아·아랍 서식 문자
      'bUZvS1ErzIdtQzYw', // 결합 부호
      'VitrRSRcX1DRpDTthLNd', // 20자: 키릴과 잘 안 쓰는 한글 음절(턳)
      'KlNzOVw0Q3h3Ykl7', // *Ss9\4CxwbI{: 보통 글에 없는 기호
      'YHRSRG9hN2zPpSRJ', // 백틱
      'V05FK+OXulxNKCNJ', // 확장 한자 A(㗺)
    ]) {
      none(`글 ${s} 끝`);
      none(s, AREA.title);
    }
  });

  test('정상 글은 계속 푼다: 한자(GB2312에만 있는 凳), 이모지, 라틴-1, 원문자, 물결표', () => {
    for (const text of ['小木凳子', '😀 이모지', 'café au lait', '①② 링크', '감사해요~']) {
      const token = enc(text);
      assert.ok(token.length >= 16 && token.length < 24, `${text}: ${token.length}자`);
      assert.equal(only(`글 ${token} 끝`).text, text);
    }
  });

  test('24자 이상은 검사하지 않는다 (키릴 문장도 푼다)', () => {
    const token = enc('Привет мир');
    assert.ok(token.length >= 24);
    assert.equal(only(token).text, 'Привет мир');
  });
});

test.describe('줄바꿈으로 나뉜 긴 Base64', () => {
  const SENTENCE = '오늘은 날씨가 좋아서 공원에 산책을 다녀왔습니다. 정말 즐거운 하루였어요!';
  const wrap = (token, width, sep = '\n') => token.match(new RegExp(`.{1,${width}}`, 'g')).join(sep);

  test('76자마다 줄을 바꾼 문장(base64 명령의 기본 모양)을 통째로 푼다', () => {
    const token = enc(SENTENCE);
    const text = wrap(token, 76);
    const m = only(text);
    assert.equal(m.text, SENTENCE);
    assert.equal(m.original, text);
    assert.equal(m.start, 0);
    assert.equal(m.end, text.length);
  });

  test('64자 줄(PEM 모양), 끝 줄바꿈, CRLF, 앞뒤 글도 받는다', () => {
    const token = enc(SENTENCE);
    assert.equal(only(`${wrap(token, 64)}\n`).text, SENTENCE);
    assert.equal(only(wrap(token, 64, '\r\n')).text, SENTENCE);
    const text = `원문:\n${wrap(token, 76)}\n끝`;
    const m = only(text);
    assert.equal(m.text, SENTENCE);
    assert.equal(text.slice(m.start, m.end), wrap(token, 76));
  });

  test('여러 번 인코딩한 것도 끝까지 푼다', () => {
    const m = only(wrap(enc(enc(SENTENCE)), 76));
    assert.equal(m.text, SENTENCE);
    assert.equal(m.depth, 2);
  });

  test('앞뒤의 다른 Base64 문장과 순서대로 나온다', () => {
    const text = `${enc('첫 번째 문장입니다')}\n\n${wrap(enc(SENTENCE), 76)}\n\n${enc('마지막 문장입니다')}`;
    const ms = findMatches(text);
    assert.deepEqual(
      ms.map((m) => m.text),
      ['첫 번째 문장입니다', SENTENCE, '마지막 문장입니다'],
    );
    for (const m of ms) assert.equal(text.slice(m.start, m.end), m.original);
  });

  test('줄 너비가 고르지 않으면 이어 붙이지 않는다', () => {
    const token = enc(SENTENCE);
    const uneven = `${token.slice(0, 60)}\n${token.slice(60, 136)}\n${token.slice(136)}`;
    assert.deepEqual(findMatches(uneven), []);
  });

  test('띄어쓰기로만 나뉜 덩어리는 이어 붙이지 않는다', () => {
    assert.deepEqual(findMatches(wrap(enc(SENTENCE), 76, ' ')), []);
  });

  // PR #23 검토: 16자 이상·4의 배수 줄을 받으면 줄마다 따로 쓴 문장이 한 덩어리로 합쳐졌다.
  test('줄마다 따로 쓴 Base64 문장은 합치지 않는다', () => {
    const cases = [
      ['aHR0cHM6Ly9rb25lLmdnL3MvYWJj\n66eB7YGs', ['https://kone.gg/s/abc', '링크']],
      ['6rCA64KY64uk652866eI67CU\n7IKs7JWE7J6Q', ['가나다라마바', '사아자']],
    ];
    for (const [text, expected] of cases) {
      const ms = findMatches(text);
      assert.deepEqual(ms.map((m) => m.text), expected, text);
      for (const m of ms) assert.equal(text.slice(m.start, m.end), m.original);
    }
  });

  test('64자보다 좁은 줄은 너비가 같아도 이어 붙이지 않는다', () => {
    // 60자 줄: 4의 배수이고 너비도 고르지만 실제 인코더의 너비가 아니다.
    // (패딩이 붙은 마지막 줄처럼 줄 하나가 따로 풀리는 것은 상관없다.)
    const ms = findMatches(wrap(enc(SENTENCE), 60));
    assert.ok(ms.every((m) => !m.original.includes('\n') && m.text !== SENTENCE));
  });

  test('64자 이상이어도 모든 줄이 각자 풀리면 줄마다 따로 푼다', () => {
    // 한글 16자 = 48바이트 = 64자. 줄마다 따로 인코딩해 같은 너비로 맞춘 경우.
    const a = '가나다라마바사아자차카타파하가나';
    const b = '하파타카차자아사바마라다나가하파';
    const text = `${enc(a)}\n${enc(b)}`;
    assert.equal(enc(a).length, 64);
    assert.deepEqual(findMatches(text).map((m) => m.text), [a, b]);
  });
});

// 이슈 #26: 코네는 여러 줄 Base64를 줄마다 다른 노드(본문 <p>, 댓글 텍스트 노드)로 그린다.
// DOM 없이 "줄 목록 → 이어 붙인 결과 구간" 단계를 본다. 규칙은 findWrapped(PR #23)와 같다.
test.describe('여러 노드에 나뉜 줄 잇기 (findJoined)', () => {
  /** 76자 줄 4개. 첫 줄과 마지막 줄만 혼자 풀리고 가운데 두 줄은 혼자 풀리지 않는다. */
  const EXAMPLE = [
    '7J20IOuMk+q4gOydgCDspITrsJTqv4jrkJwg6ri0IEJhc2U2NCDtmZXsnbjsmqnsnoXri4jri6Qu',
    'IOyXrOufrCDspITroZwg64KY64mcIOuNqeyWtOumrOulvCDtlZjrgpjroZwg7J207Ja0IOu2meyX',
    'rCDtkoAg7IiYIOyeiOuKlOyngCDrtIXri4jri6QuIOqwgOyatOuNsCDspITsnYAg7Zi87J6Q7ISc',
    'IO2SgOumrOyngCDslYrsirXri4jri6QuIOyEseqzteyeheuLiOuLpC4=',
  ];
  const EXAMPLE_TEXT =
    '이 댓글은 줄바꿈된 긴 Base64 확인용입니다. 여러 줄로 나뉜 덩어리를 하나로 이어 붙여 풀 수 있는지 봅니다. 가운데 줄은 혼자서 풀리지 않습니다. 성공입니다.';
  /** 기존 fixture #c-multi의 원문. 76자 줄이 한글 글자 중간에서 끊겨 어느 줄도 혼자 풀리지 않는다. */
  const MULTI = [
    '7J20IOuMk+q4gOydgCDspITrsJTqv4jrkJwg6ri0IEJhc2U2NCDsmIjsi5zsnoXri4jri6QuIOuM',
    'k+q4gCDsubjsl5Ag67aZ7JesIOuEo+ycvOuptCDsnbztnZTsl6zshK8g6riA7J6Q66eI64ukIOyk',
    'hOydtCDrsJTrgIzslrQg7Jes65+sIOykhOuhnCDrs7TsnoXri4jri6Qu',
  ];
  const MULTI_TEXT =
    '이 댓글은 줄바꿈된 긴 Base64 예시입니다. 댓글 칸에 붙여 넣으면 일흔여섯 글자마다 줄이 바뀌어 여러 줄로 보입니다.';
  const SENTENCE = '오늘은 날씨가 좋아서 공원에 산책을 다녀왔습니다. 정말 즐거운 하루였어요!';
  const lines = (token, width) => token.match(new RegExp(`.{1,${width}}`, 'g'));
  const one = (input) => {
    const ms = findJoined(input);
    assert.equal(ms.length, 1, `한 구간을 기대했지만 ${ms.length}개: ${JSON.stringify(ms)}`);
    return ms[0];
  };

  test('예시 원문(76자 줄 4개, 첫 줄·마지막 줄만 혼자 풀림)을 한 구간으로 푼다', () => {
    // 전제: 첫 줄과 마지막 줄만 혼자 풀린다
    assert.deepEqual(
      EXAMPLE.map((l) => decodeDeep(l) !== null),
      [true, false, false, true],
    );
    const m = one(EXAMPLE);
    const joined = EXAMPLE.join('\n');
    assert.equal(m.text, EXAMPLE_TEXT);
    assert.equal(m.depth, 1);
    assert.equal(m.original, joined);
    assert.equal(m.start, 0);
    assert.equal(m.end, joined.length);
  });

  test('아무 줄도 혼자 풀리지 않는 76자 줄(#c-multi 원문)도 한 구간으로 푼다', () => {
    assert.ok(MULTI.every((l) => decodeDeep(l) === null));
    assert.equal(one(MULTI).text, MULTI_TEXT);
  });

  test('2줄짜리(76자 + 40자, 두 줄 모두 혼자서는 안 풀림)도 한 구간으로 푼다', () => {
    // 넓은 줄이 하나뿐인 경우. 예시 문장을 Base64로 만들어 76자마다 나눈 것이다.
    const TWO_TEXT = '두 줄로 나뉘는 조금 짧은 문장입니다. 이 정도 길이는 흔합니다.';
    const TWO = [
      '65GQIOykhOuhnCDrgpjriZjripQg7KGw6riIIOynp+ydgCDrrLjsnqXsnoXri4jri6QuIOydtCDs',
      'oJXrj4Qg6ri47J2064qUIO2dlO2VqeuLiOuLpC4=',
    ];
    assert.deepEqual(TWO, lines(enc(TWO_TEXT), 76));
    assert.deepEqual(TWO.map((l) => l.length), [76, 40]);
    assert.ok(TWO.every((l) => decodeDeep(l) === null));
    const m = one(TWO);
    const joined = TWO.join('\n');
    assert.equal(m.text, TWO_TEXT);
    assert.equal(m.depth, 1);
    assert.equal(m.original, joined);
    assert.equal(m.start, 0);
    assert.equal(m.end, joined.length);
  });

  test('64자 줄도 한 구간으로 푼다', () => {
    const ls = lines(enc(SENTENCE), 64);
    assert.equal(ls[0].length, 64);
    const m = one(ls);
    assert.equal(m.text, SENTENCE);
    assert.equal(m.original, ls.join('\n'));
  });

  test('첫 줄 앞의 글, 마지막 줄 뒤의 글은 구간 밖으로 둔다', () => {
    const before = ['원문: ' + EXAMPLE[0], ...EXAMPLE.slice(1)];
    const m1 = one(before);
    assert.equal(m1.text, EXAMPLE_TEXT);
    assert.equal(m1.start, '원문: '.length);
    assert.equal(before.join('\n').slice(m1.start, m1.end), EXAMPLE.join('\n'));

    const after = [...EXAMPLE.slice(0, -1), EXAMPLE[3] + ' 끝'];
    const m2 = one(after);
    assert.equal(m2.text, EXAMPLE_TEXT);
    assert.equal(after.join('\n').slice(m2.start, m2.end), EXAMPLE.join('\n'));

    // 댓글처럼 앞뒤 글이 다른 줄(노드)이어도 같다
    const around = ['긴 글 올립니다', ...EXAMPLE, '끝'];
    const m3 = one(around);
    assert.equal(m3.text, EXAMPLE_TEXT);
    assert.equal(around.join('\n').slice(m3.start, m3.end), EXAMPLE.join('\n'));
  });

  test('여러 번 인코딩한 것을 이으면 끝까지 푼다', () => {
    const m = one(lines(enc(enc(SENTENCE)), 76));
    assert.equal(m.text, SENTENCE);
    assert.equal(m.depth, 2);
  });

  test('줄마다 따로 쓴 Base64 문장(각자 풀림)은 잇지 않는다', () => {
    const a = '가나다라마바사아자차카타파하가나';
    const b = '하파타카차자아사바마라다나가하파';
    assert.deepEqual(findJoined([enc(a), enc(b)]), []);
    assert.deepEqual(findJoined([enc(a), enc(b), enc(a)]), []);
  });

  test('64자보다 좁은 줄은 잇지 않는다', () => {
    assert.deepEqual(findJoined(lines(enc(SENTENCE), 60)), []);
    assert.deepEqual(findJoined(lines(enc(SENTENCE), 48)), []);
  });

  test('너비가 고르지 않은 줄은 잇지 않는다', () => {
    const token = EXAMPLE.join('');
    assert.deepEqual(findJoined([token.slice(0, 76), token.slice(76, 148), token.slice(148)]), []);
    assert.deepEqual(findJoined([token.slice(0, 64), token.slice(64, 140), token.slice(140)]), []);
  });

  test('빈 줄이 끼면 끊긴다', () => {
    const ms = findJoined([EXAMPLE[0], EXAMPLE[1], '', EXAMPLE[2], EXAMPLE[3]]);
    assert.ok(ms.every((m) => m.text !== EXAMPLE_TEXT && !m.original.includes('\n\n')), JSON.stringify(ms));
    assert.deepEqual(findJoined([MULTI[0], '', MULTI[1], MULTI[2]]), []);
  });

  test('줄바꿈이 없거나 빈 입력은 빈 목록', () => {
    assert.deepEqual(findJoined([]), []);
    assert.deepEqual(findJoined(''), []);
    assert.deepEqual(findJoined([EXAMPLE.join('')]), []);
  });
});

// v1.2.1까지: 패딩 없이 끝난 긴 Base64 바로 다음 줄의 낱말(PW, by, OK)이 마지막 줄로 붙어 링크가 망가졌고,
// 76자마다 줄을 바꾼 영문 주소는 줄마다 따로 풀려 앞부분만 링크가 됐다.
test.describe('줄바꿈된 Base64의 마지막 줄 판정과 긴 주소', () => {
  const wrap = (token, width) => token.match(new RegExp(`.{1,${width}}`, 'g')).join('\n');
  const texts = (text, opts) => findMatches(text, opts).map((m) => m.text);
  /** 48바이트 = 64자, 57바이트 = 76자(패딩 없음) */
  const URL48 = 'https://files.example/d/AbCdEfGhIjKlMnOpQrStUvWx';
  const URL57 = 'https://files.example/d/AbCdEfGhIjKlMnOpQrStUvWxYz0123456';
  const URL60 = 'https://files.example/d/AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';
  const LONG_URL = 'https://files.example/archive/2026/some-very-long-resource-name/download?token=abcdef123456';
  /** 114바이트 = 76자 두 줄(패딩 없음). 첫 줄만으로는 한글이 중간에서 끊긴다. */
  const FULL = '오늘은 날씨가 좋아서 공원에 산책을 다녀왔습니다! 정말 즐거운 하루였어요! 산책길!';

  test('전제: 시험 문장의 길이', () => {
    assert.deepEqual([URL48, URL57, URL60].map((u) => enc(u).length), [64, 76, 80]);
    assert.deepEqual(wrap(enc(FULL), 76).split('\n').map((l) => l.length), [76, 76]);
    assert.ok(LONG_URL.length > 57);
  });

  test('다음 줄의 낱말을 링크에 붙이지 않고 본문에 남긴다', () => {
    for (const url of [URL48, URL57, URL60]) {
      for (const tail of ['PW: 1234', 'by 작가명', 'by me', 'ID: abc', 'KEY: x', 'file: a.zip', 'OK', 'Thanks']) {
        const text = `${enc(url)}\n${tail}`;
        const m = only(text);
        assert.equal(m.text, url, tail);
        assert.equal(text.slice(m.end), `\n${tail}`);
        assert.deepEqual(findJoined([enc(url), tail]), [], `findJoined ${tail}`);
      }
    }
  });

  test('줄바꿈된 Base64 뒤의 낱말은 떼고 앞의 줄만 잇는다', () => {
    const wrapped = wrap(enc(FULL), 76);
    for (const tail of ['PW: 1234', 'by me', 'file: a.zip', 'OK', 'Done']) {
      const text = `${wrapped}\n${tail}`;
      const m = only(text);
      assert.equal(m.text, FULL, tail);
      assert.equal(m.original, wrapped);
      assert.deepEqual(findJoined(text).map((j) => j.original), [wrapped], `findJoined ${tail}`);
    }
  });

  test('짧은 토큰을 꺼도 다음 줄에 따로 쓴 짧은 Base64를 링크에 붙이지 않는다', () => {
    const text = `${enc(URL48)}\n${enc('번역본')}`;
    assert.deepEqual(texts(text), [URL48, '번역본']);
    assert.deepEqual(texts(text, { ...AREA.body, allowShort: false }), [URL48]);
  });

  test('76자·64자마다 줄을 바꾼 긴 영문 주소를 한 주소로 푼다', () => {
    for (const width of [76, 64]) {
      const text = wrap(enc(LONG_URL), width);
      const m = only(text);
      assert.equal(m.text, LONG_URL);
      assert.equal(m.original, text);
      assert.ok(isHttpUrl(m.text));
      assert.equal(findJoined(text.split('\n')).length, 1);
      assert.equal(only(`${text}\nPW: 1234`).text, LONG_URL);
    }
  });

  test('주소 다음 줄에 따로 쓴 Base64는 주소에 붙이지 않는다', () => {
    const other = 'https://mirror.example/f/1234567890';
    for (const url of [URL48, URL57]) {
      for (const next of [other, '비밀번호는 코네입니다', '1234', 'password1', 'pass word is here ok']) {
        assert.deepEqual(texts(`${enc(url)}\n${enc(next)}`), [url, next], next);
      }
    }
  });

  test('줄바꿈된 영문의 짧은 마지막 줄은 계속 잇는다', () => {
    // 마지막 줄 4자(3바이트)는 혼자서는 풀리지 않지만 실제 인코더가 만든 모양이다
    const text = `${'Plain English text that is wrapped by the base64 tool ok '.slice(0, 57)}end`;
    const token = wrap(enc(text), 76);
    assert.equal(token.split('\n')[1].length, 4);
    assert.equal(only(token).text, text);
  });
});
