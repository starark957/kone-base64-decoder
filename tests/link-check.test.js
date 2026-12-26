const test = require('node:test');
const assert = require('node:assert/strict');
const linkCheck = require('../src/lib/link-check.js');

const KIO_ID = 'aaaaaaaaaaaaaaaaaaaaaa';
const { parse, judge, check } = linkCheck;

/** kio.ac 페이지가 서버에서 부른 API의 응답을 담아 두는 부분을 본뜬 HTML */
function kioHtml(status, body) {
  const json = JSON.stringify({ status, statusText: '', headers: {}, body: Buffer.from(body, 'latin1').toString('base64') });
  return `<!doctype html><title>x</title><script type="application/json" data-sveltekit-fetched data-url="https://api.kio.ac/v0/collection/get" data-b64 data-hash="1">${json}</script>`;
}
const kioError = (code) => `\xa2dcode${String.fromCharCode(0x60 + Math.min(code.length, 23))}${code}gmessagex`;

test('지원하는 주소에서 사이트·종류·ID만 뽑는다', () => {
  const cases = {
    [`https://kio.ac/c/${KIO_ID}`]: ['kio', 'collection', KIO_ID],
    [`https://kio.ac/collection/${KIO_ID}/list?x=1`]: ['kio', 'collection', KIO_ID],
    'https://mega.nz/file/AbCdEfGh#secret-key': ['mega', 'file', 'AbCdEfGh'],
    'https://mega.nz/folder/AbCdEfGh#secret-key/file/ZyXwVuTs': ['mega', 'folder', 'AbCdEfGh'],
    'https://mega.nz/#!AbCdEfGh!secret-key': ['mega', 'file', 'AbCdEfGh'],
    'https://mega.co.nz/#F!AbCdEfGh!secret-key': ['mega', 'folder', 'AbCdEfGh'],
    'https://pixeldrain.com/u/abcd1234': ['pixeldrain', 'file', 'abcd1234'],
    'https://pixeldrain.com/l/abcd1234': ['pixeldrain', 'list', 'abcd1234'],
    'https://www.mediafire.com/file/abcdefghijk1234/name.zip/file': ['mediafire', 'file', 'abcdefghijk1234'],
    'https://www.mediafire.com/folder/abcdefghijk12/name': ['mediafire', 'folder', 'abcdefghijk12'],
    'https://drive.google.com/file/d/1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW/view?usp=sharing': ['drive', 'file', '1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW'],
    'https://drive.google.com/uc?export=download&id=1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW': ['drive', 'file', '1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW'],
  };
  for (const [url, [site, kind, id]] of Object.entries(cases)) assert.deepEqual(parse(url), { site, kind, id }, url);
});

test('지원하지 않는 주소는 null', () => {
  for (const url of [
    'https://example.com/a',
    'https://kio.ac/',
    'https://kio.ac/upload',
    'https://kio.ac/c/short',
    `https://kio.ac.example.com/c/${KIO_ID}`,
    `https://evil.example/https://kio.ac/c/${KIO_ID}`,
    `https://user@evil.example/c/${KIO_ID}`,
    `ftp://kio.ac/c/${KIO_ID}`,
    'https://mega.nz/',
    'https://drive.google.com/drive/folders/1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW',
    'https://drive.google.com/open?id=1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW',
    'https://drive.google.com/file/d/1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW/view?resourcekey=0-abc',
    'https://pixeldrain.com/u/../api/user',
    'not a url',
    '',
    undefined,
  ]) assert.equal(parse(url), null, String(url));
});

test('요청은 정해진 주소로만 가고, 쿠키·참조 주소와 MEGA의 복호화 키를 보내지 않는다', () => {
  const urls = [
    `https://kio.ac/c/${KIO_ID}#frag`,
    'https://mega.nz/file/AbCdEfGh#secret-key',
    'https://mega.nz/#F!AbCdEfGh!secret-key',
    'https://pixeldrain.com/u/abcd1234?secret-key',
    'https://www.mediafire.com/file/abcdefghijk1234/secret-key.zip',
    'https://drive.google.com/file/d/1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW/view?secret-key',
  ];
  const hosts = ['kio.ac', 'g.api.mega.co.nz', 'g.api.mega.co.nz', 'pixeldrain.com', 'www.mediafire.com', 'drive.google.com'];
  urls.forEach((url, i) => {
    const req = linkCheck.request(parse(url));
    assert.equal(new URL(req.url).protocol, 'https:');
    assert.equal(new URL(req.url).hostname, hosts[i]);
    assert.doesNotMatch(JSON.stringify(req), /secret-key|frag/);
    assert.equal(req.init.credentials, 'omit');
    assert.equal(req.init.referrerPolicy, 'no-referrer');
  });
});

test('kio.ac: 페이지에 담긴 API 응답으로 판단한다', () => {
  const t = parse(`https://kio.ac/c/${KIO_ID}`);
  assert.equal(judge(t, 200, kioHtml(200, '\xa1dnamedtest')), 'alive');
  assert.equal(judge(t, 200, kioHtml(418, kioError('collection:not_found'))), 'dead');
  assert.equal(judge(t, 200, kioHtml(418, kioError('collection:deactivated'))), 'dead');
  // 비밀번호를 물어보는 것은 남아 있다는 뜻이다
  assert.equal(judge(t, 200, kioHtml(418, kioError('collection:protector_not_provided'))), 'alive');
  // 모르는 응답은 판단하지 않는다
  assert.equal(judge(t, 200, kioHtml(418, kioError('api_error'))), 'unknown');
  assert.equal(judge(t, 200, kioHtml(500, '')), 'unknown');
  assert.equal(judge(t, 200, '<title>Collection Not Found</title>'), 'unknown');
  assert.equal(judge(t, 200, kioHtml(200, 'x').replace(/>\{.*\}</, '>{broken<')), 'unknown');
  assert.equal(judge(t, 403, '<title>Just a moment...</title>'), 'unknown');
  assert.equal(judge(t, 503, ''), 'unknown');
});

test('MEGA: 오류 번호 -9(없음)·-16(차단)만 만료로 본다', () => {
  const file = parse('https://mega.nz/file/AbCdEfGh');
  const folder = parse('https://mega.nz/folder/AbCdEfGh');
  assert.equal(judge(file, 200, '[{"s":123,"at":"x","msd":1}]'), 'alive');
  assert.equal(judge(folder, 200, '[{"f":[{"h":"x"}]}]'), 'alive');
  for (const body of ['[-9]', '-9', '[-16]', '-16']) {
    assert.equal(judge(file, 200, body), 'dead', body);
    assert.equal(judge(folder, 200, body), 'dead', body);
  }
  for (const body of ['[-3]', '-18', '[]', 'null', '', '<html>', '[{"e":-9}]']) assert.equal(judge(file, 200, body), 'unknown', body);
  assert.equal(judge(file, 402, ''), 'unknown');
});

test('Pixeldrain·MediaFire·Google Drive', () => {
  const pd = parse('https://pixeldrain.com/u/abcd1234');
  assert.equal(judge(pd, 200, '{"id":"abcd1234","name":"a"}'), 'alive');
  assert.equal(judge(pd, 404, '{"success":false,"value":"not_found"}'), 'dead');
  assert.equal(judge(pd, 404, '<html>'), 'unknown');
  assert.equal(judge(pd, 429, '{"success":false,"value":"rate_limited"}'), 'unknown');

  const mf = parse('https://www.mediafire.com/file/abcdefghijk1234/a.zip');
  assert.equal(judge(mf, 200, '{"response":{"result":"Success","file_info":{}}}'), 'alive');
  assert.equal(judge(mf, 404, '{"response":{"result":"Error","error":110}}'), 'dead');
  assert.equal(judge(mf, 404, '{"response":{"result":"Error","error":112}}'), 'dead');
  assert.equal(judge(mf, 403, '{"response":{"result":"Error","error":114}}'), 'unknown');

  const gd = parse('https://drive.google.com/file/d/1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW/view');
  assert.equal(judge(gd, 200, ''), 'alive');
  assert.equal(judge(gd, 404, ''), 'dead');
  assert.equal(judge(gd, 403, ''), 'unknown');
  assert.equal(judge(gd, 429, ''), 'unknown');
});

test('연결 실패·시간 초과·다른 사이트로 넘어간 응답은 unknown', async () => {
  const target = parse('https://drive.google.com/file/d/1aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW/view');
  const reply = (over) => async (url) => ({ status: 200, url, text: async () => '', ...over });
  assert.equal(await check(target, reply({})), 'alive');
  assert.equal(await check(target, reply({ url: 'https://accounts.google.com/v3/signin' })), 'unknown');
  assert.equal(await check(target, async () => { throw new TypeError('Failed to fetch'); }), 'unknown');
  const hang = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  assert.equal(await check(target, hang, 20), 'unknown');
});
