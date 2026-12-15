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

/** 로드된 확장의 ID. manifest에 서비스 워커가 없으므로 chrome://extensions의 developerPrivate API로 찾는다. */
async function findExtension() {
  const page = await context.newPage();
  await page.goto('chrome://extensions/');
  const extensions = await page.evaluate(() => chrome.developerPrivate.getExtensionsInfo());
  await page.close();
  const ours = extensions.find((e) => e.location === 'UNPACKED' && e.name === MANIFEST.name);
  return { ours, names: extensions.map((e) => e.name) };
}

async function getExtensionId() {
  if (!extensionId) extensionId = (await findExtension()).ours.id;
  return extensionId;
}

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
  const { ours, names } = await findExtension();
  expect(ours, `로드된 확장: ${names.join(', ')}`).toBeTruthy();
  expect(ours.state).toBe('ENABLED');
  expect(ours.version).toBe(MANIFEST.version);
  expect(ours.id).toMatch(/^[a-p]{32}$/);
  extensionId = ours.id;

  // 팝업 페이지가 확장 API로 manifest 버전을 읽어 표시한다.
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/${MANIFEST.action.default_popup}`);
  await expect(page.locator('#version')).toHaveText(`v${MANIFEST.version}`);
  await expect(page.locator('#enabled')).toBeChecked();
  // 디코딩 범위에 "댓글" 스위치가 있고 기본으로 켜져 있다
  await expect(page.locator('label.row', { hasText: '게시물 아래 댓글' }).locator('.title')).toHaveText('댓글');
  await expect(page.locator('input[data-key="areaComment"]')).toBeChecked();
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

  // 일반 글은 그대로
  await expect(page.locator('#p-none .b64d')).toHaveCount(0);

  // 패딩을 뗀 짧은 작가 이름은 풀고, Base64가 아닌 이름은 그대로
  const names = page.locator('#p-names .b64d');
  await expect(names).toHaveCount(3);
  await expect(names.nth(0)).toHaveAttribute('data-b64d-decoded', 'MOMO');
  await expect(names.nth(1)).toHaveAttribute('data-b64d-decoded', 'Vast3D');
  await expect(names.nth(2)).toHaveAttribute('data-b64d-decoded', 'CANずめ');
  await expect(page.locator('#p-names')).toContainText('Blendy, Kaotaro12');

  await page.close();
});

test.describe('댓글', () => {
  /** @type {import('@playwright/test').Page} */
  let page;

  test.beforeEach(async () => {
    page = await context.newPage();
    await page.goto(POST_URL);
    await expect(page.locator('#c-text .b64d')).toHaveCount(1);
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('기본 설정에서 댓글 문장·주소·답글이 풀리고, 여러 줄 Base64는 줄마다 텍스트 노드로 나뉘어 한 덩어리로 풀리지 않는다(현재 한계)', async () => {
    await expect(page.locator('#c-text .b64d')).toHaveAttribute('data-b64d-decoded', '안녕하세요');
    await expect(page.locator('#c-text')).toContainText('좋은 글 감사합니다');

    const card = page.locator('#c-url .b64d-card');
    await expect(card).toHaveAttribute('data-b64d-host', 'example.com');
    await expect(card.locator('.b64d-url')).toHaveAttribute('href', 'https://example.com/comment');

    // 여러 줄 댓글: 실제 코네처럼 줄마다 별도 텍스트 노드(사이에 주석 노드와 "\n" 텍스트 노드)로 그려진다.
    // 줄마다 텍스트 노드로 나뉘어 한 덩어리로 풀리지 않는 것이 현재 한계다(여러 노드를 이어 푸는 것은 다음 기능).
    // 이 fixture의 76자 줄은 한글 글자 중간에서 끊겨 어느 줄도 혼자서는 풀리지 않으므로 세 줄 모두 원문 그대로다.
    const multiNodes = await page.locator('#c-multi').evaluate((div) =>
      [...div.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.data.trim()).length);
    expect(multiNodes).toBe(5);
    await expect(page.locator('#c-multi .b64d')).toHaveCount(0);
    for (const line of [
      '7J20IOuMk+q4gOydgCDspITrsJTqv4jrkJwg6ri0IEJhc2U2NCDsmIjsi5zsnoXri4jri6QuIOuM',
      'k+q4gCDsubjsl5Ag67aZ7JesIOuEo+ycvOuptCDsnbztnZTsl6zshK8g6riA7J6Q66eI64ukIOyk',
      'hOydtCDrsJTrgIzslrQg7Jes65+sIOykhOuhnCDrs7TsnoXri4jri6Qu',
    ]) {
      await expect(page.locator('#c-multi')).toContainText(line);
    }
    await expect(page.locator('#c-multi')).toContainText('긴 글 올립니다');
    await expect(page.locator('#c-multi')).toContainText('끝');

    await expect(page.locator('#c-reply .b64d')).toHaveAttribute('data-b64d-decoded', '답글입니다');
    await expect(page.locator('#c-edited .b64d')).toHaveAttribute('data-b64d-decoded', '고마워요');
  });

  test('닉네임·시간·수정됨·버튼·코네콘·입력창은 그대로', async () => {
    // 댓글 내용 네 개(문장, 주소, 답글, 수정한 댓글)만 풀린다. 여러 줄 댓글은 줄마다 노드가 나뉘어 풀리지 않는다(현재 한계).
    await expect(page.locator('#post-comment .b64d')).toHaveCount(4);
    await expect(page.locator('#nick-b64')).toHaveText('TU9NTw');
    await expect(page.locator('#comment-90002 a[aria-label="TU9NTw"]')).toHaveCount(1);
    await expect(page.locator('#time-text')).toHaveText('59분 전');
    await expect(page.locator('#edited-mark')).toHaveText('(3분 전 수정됨)');
    for (const sel of ['#post-comment button', '#c-kcon', '#comment-input', '#comment-90002 .flex.min-h-6']) {
      await expect(page.locator(`${sel} .b64d`)).toHaveCount(0);
    }
    await expect(page.locator('#comment-input')).toHaveValue('7JWI64WV7ZWY7IS47JqU');
    await expect(page.locator('#post-comment button', { hasText: '댓글 쓰기' })).toHaveText('댓글 쓰기');
  });

  test('디코딩한 글자·카드 버튼을 눌러도 댓글 행의 클릭 처리로 퍼지지 않는다', async () => {
    const row = page.locator('#row-text');
    const rowUrl = page.locator('#row-url');
    const rowReply = page.locator('#row-reply');

    // 행의 다른 곳을 누르면 횟수가 는다(흉내 처리가 동작하는지 확인)
    await page.locator('#time-text').click();
    await expect(row).toHaveAttribute('data-row-clicks', '1');

    // 디코딩한 글자를 누르면 원문 말풍선이 열리고, 행 횟수는 그대로
    await page.locator('#c-text .b64d').click();
    await expect(page.locator('.b64d-pop')).toBeVisible();
    await expect(page.locator('.b64d-pop-raw')).toHaveText('7JWI64WV7ZWY7IS47JqU');
    await expect(row).toHaveAttribute('data-row-clicks', '1');

    // 다시 누르면 닫힌다
    await page.locator('#c-text .b64d').click();
    await expect(page.locator('.b64d-pop')).toHaveCount(0);
    await expect(row).toHaveAttribute('data-row-clicks', '1');

    // 답글도 같다
    await page.locator('#c-reply .b64d').click();
    await expect(page.locator('.b64d-pop')).toBeVisible();
    await expect(rowReply).toHaveAttribute('data-row-clicks', '0');
    await expect(row).toHaveAttribute('data-row-clicks', '1');

    // 카드의 원문 보기·복사 버튼
    const card = page.locator('#c-url .b64d-card');
    await card.locator('.b64d-toggle').click();
    await expect(card).toHaveAttribute('data-b64d-showing', 'original');
    await card.locator('.b64d-copy').click();
    await expect(rowUrl).toHaveAttribute('data-row-clicks', '0');

    // 카드 링크: 행으로 퍼지지 않고, 링크의 기본 동작(열기)은 막지 않는다.
    // 밖으로 나가지 않게 주소를 페이지 안 앵커로 바꾸고 클릭 이벤트를 직접 보낸다.
    await card.locator('.b64d-toggle').click();
    await expect(card).toHaveAttribute('data-b64d-showing', 'decoded');
    const notPrevented = await card.locator('.b64d-url').evaluate((a) => {
      a.removeAttribute('target');
      a.setAttribute('href', '#card-link');
      return a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(notPrevented).toBe(true);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#card-link');
    await expect(rowUrl).toHaveAttribute('data-row-clicks', '0');
  });

  test('댓글 더 불러오기처럼 새로 그려진 댓글도 풀린다', async () => {
    await page.evaluate(() => {
      const c = document.getElementById('comment-90005').cloneNode(true);
      c.id = 'comment-90007';
      c.querySelector('#edited-mark').remove();
      const body = c.querySelector('#c-edited');
      body.id = 'c-late';
      body.textContent = '나중에: 7IOI66GcIOuLrOumsCDrjJPquIDsnoXri4jri6Q=';
      document.getElementById('comment-list').append(c);
    });
    await expect(page.locator('#c-late .b64d')).toHaveAttribute('data-b64d-decoded', '새로 달린 댓글입니다');
  });

  test('팝업에서 "댓글"을 끄면 열린 게시물의 댓글이 원문으로 돌아오고 본문은 그대로 풀려 있다', async () => {
    const id = await getExtensionId();
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${id}/${MANIFEST.action.default_popup}`);
    const toggle = popup.locator('input[data-key="areaComment"]');
    await expect(toggle).toBeChecked();

    try {
      await popup.locator('label.row', { hasText: '게시물 아래 댓글' }).click();
      await expect(toggle).not.toBeChecked();

      await expect(page.locator('#post-comment .b64d')).toHaveCount(0);
      await expect(page.locator('#c-text')).toHaveText('좋은 글 감사합니다 7JWI64WV7ZWY7IS47JqU');
      await expect(page.locator('#c-url')).toHaveText('링크 aHR0cHM6Ly9leGFtcGxlLmNvbS9jb21tZW50');
      await expect(page.locator('#p-ko .b64d')).toHaveAttribute('data-b64d-decoded', '안녕하세요');
      await expect(page.locator('#post-article header h1 .b64d')).toHaveCount(2);
    } finally {
      // 다음 테스트를 위해 다시 켠다
      if (!(await toggle.isChecked())) await popup.locator('label.row', { hasText: '게시물 아래 댓글' }).click();
    }
    await expect(toggle).toBeChecked();
    await expect(page.locator('#c-text .b64d')).toHaveAttribute('data-b64d-decoded', '안녕하세요');
    await popup.close();
  });
});
