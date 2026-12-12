// E2E 스모크 테스트: 저장소 루트를 압축 해제된 확장으로 로드한 실제 Chromium에서
// 확장이 뜨는지, 콘텐츠 스크립트가 게시물의 Base64 문장을 풀어 보여 주는지 확인한다.
//
// - 확장은 헤드 모드에서만 로드되므로 headless: false. 화면이 없는 Linux에서는 xvfb-run -a로 실행한다.
// - 외부 사이트에는 접속하지 않는다. 콘텐츠 스크립트가 https://kone.gg/* 에만 주입되므로
//   그 주소의 요청을 가로채 tests/fixtures/kone-post.html 내용으로 응답하고, 나머지 요청은 모두 막는다.
//   DNS도 127.0.0.1 외에는 풀리지 않게 해서 가로채기에서 빠진 요청이 있어도 밖으로 나가지 않는다.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { test, expect, chromium } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '..', '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const POST_URL = 'https://kone.gg/s/e2e/smoke-post';

/**
 * fixture 게시물 페이지에서 가짜 chrome API·콘텐츠 스크립트를 직접 불러오는 부분을 뺀다.
 * 이 테스트에서는 실제 확장이 콘텐츠 스크립트와 CSS를 주입한다.
 */
function postFixtureHtml() {
  const html = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'kone-post.html'), 'utf8');
  return html
    .replace(/<script\b[\s\S]*?<\/script>/g, '')
    .replace(/<link rel="stylesheet"[^>]*>/g, '');
}

/** @type {import('@playwright/test').BrowserContext} */
let context;
let extensionId;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${ROOT}`,
      `--load-extension=${ROOT}`,
      '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
    ],
  });

  const fixture = postFixtureHtml();
  // 웹 요청만 가로챈다. chrome-extension:// 등 브라우저 내부 주소(팝업의 스크립트·CSS)는 그대로 둔다.
  await context.route((url) => /^(https?|wss?):$/.test(url.protocol), (route) => {
    if (route.request().url() === POST_URL) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixture });
    }
    return route.abort('blockedbyclient');
  });
});

test.afterAll(async () => {
  await context?.close();
});

test('확장이 로드되고 확장 ID로 팝업이 열린다', async () => {
  // manifest에 서비스 워커가 없으므로 chrome://extensions의 developerPrivate API로 확장 ID를 찾는다.
  const page = await context.newPage();
  await page.goto('chrome://extensions/');
  const extensions = await page.evaluate(() => chrome.developerPrivate.getExtensionsInfo());
  const ours = extensions.find((e) => e.location === 'UNPACKED' && e.name === MANIFEST.name);
  expect(ours, `로드된 확장: ${extensions.map((e) => e.name).join(', ')}`).toBeTruthy();
  expect(ours.state).toBe('ENABLED');
  expect(ours.version).toBe(MANIFEST.version);
  expect(ours.id).toMatch(/^[a-p]{32}$/);
  extensionId = ours.id;

  // 팝업 페이지가 확장 API로 manifest 버전을 읽어 표시한다.
  await page.goto(`chrome-extension://${extensionId}/${MANIFEST.action.default_popup}`);
  await expect(page.locator('#version')).toHaveText(`v${MANIFEST.version}`);
  await expect(page.locator('#enabled')).toBeChecked();
  await page.close();
});

test('게시물의 Base64 문장이 디코딩되어 보인다', async () => {
  const page = await context.newPage();
  await page.goto(POST_URL);

  // 한글 문장
  const ko = page.locator('#p-ko .b64d');
  await expect(ko).toHaveAttribute('data-b64d-decoded', '안녕하세요');
  await expect(page.locator('#p-ko')).toContainText('안녕하세요');

  // https:// 주소는 카드로
  await expect(page.locator('#p-url .b64d-card')).toHaveAttribute('data-b64d-host', 'example.com');

  // 두 번 인코딩된 문장도 끝까지
  const dbl = page.locator('#p-dbl .b64d');
  await expect(dbl).toHaveAttribute('data-b64d-decoded', 'https://example.com/nested');
  await expect(dbl).toHaveAttribute('data-b64d-depth', '2');

  // 제목: 짧은 Base64와 패딩(=)을 뗀 11자, 작품 코드는 그대로
  const title = page.locator('#post-article header h1');
  await expect(title.locator('.b64d')).toHaveCount(2);
  await expect(title.locator('.b64d').nth(0)).toHaveAttribute('data-b64d-decoded', 'C');
  await expect(title.locator('.b64d').nth(1)).toHaveAttribute('data-b64d-decoded', 'RedgectX');
  await expect(title).toContainText('RJ071591');

  // /로 붙은 Base64는 그 조각만, 주소 경로는 그대로
  const slash = page.locator('#p-slash .b64d');
  await expect(slash).toHaveCount(1);
  await expect(slash).toHaveAttribute('data-b64d-decoded', 'RadRoachHD');
  await expect(page.locator('#p-slash')).toContainText('[후타/');
  await expect(page.locator('#p-slash')).toContainText('https://example.com/UmFkUm9hY2hIRA==');

  // 확장 CSS(content.css)가 주입돼 강조선(inset box-shadow)이 그려진다
  await expect(ko).not.toHaveCSS('box-shadow', 'none');

  // 일반 글과 댓글은 그대로
  await expect(page.locator('#p-none .b64d')).toHaveCount(0);
  await expect(page.locator('#c1 .b64d')).toHaveCount(0);
  await expect(page.locator('#c1')).toHaveText('댓글: 7JWI64WV7ZWY7IS47JqU');

  // 패딩을 뗀 짧은 작가 이름은 풀고, Base64가 아닌 이름은 그대로
  const names = page.locator('#p-names .b64d');
  await expect(names).toHaveCount(3);
  await expect(names.nth(0)).toHaveAttribute('data-b64d-decoded', 'MOMO');
  await expect(names.nth(1)).toHaveAttribute('data-b64d-decoded', 'Vast3D');
  await expect(names.nth(2)).toHaveAttribute('data-b64d-decoded', 'CANずめ');
  await expect(page.locator('#p-names')).toContainText('Blendy, Kaotaro12');

  await page.close();
});
