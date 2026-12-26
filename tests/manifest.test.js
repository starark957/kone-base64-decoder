const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const linkCheck = require('../src/lib/link-check.js');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

test('Manifest V3, 꼭 필요한 권한은 storage뿐이고 kio.ac는 사용자가 허용할 때만', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  // 필수 호스트 권한을 더하면 갱신할 때 사용자가 수락할 때까지 확장이 꺼진다
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_permissions, undefined);
  assert.deepEqual(manifest.optional_host_permissions, ['https://kio.ac/*']);
  assert.deepEqual(manifest.optional_host_permissions, linkCheck.ORIGINS);
  assert.deepEqual(manifest.background, { service_worker: 'src/background.js' });
});

test('서비스 워커가 불러오는 파일이 모두 있다', () => {
  const file = path.join(root, manifest.background.service_worker);
  const imports = [...fs.readFileSync(file, 'utf8').match(/importScripts\(([^)]*)\)/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(imports.length > 0);
  for (const f of imports) assert.ok(fs.existsSync(path.join(path.dirname(file), f)), `없는 파일: ${f}`);
});

test('콘텐츠 스크립트는 kone.gg에만 주입', () => {
  for (const cs of manifest.content_scripts) {
    assert.deepEqual(cs.matches, ['https://kone.gg/*']);
  }
});

test('manifest가 가리키는 파일이 모두 있다', () => {
  const files = [
    ...manifest.content_scripts.flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]),
    manifest.action.default_popup,
    manifest.background.service_worker,
    ...(manifest.options_ui ? [manifest.options_ui.page] : []),
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action.default_icon || {}),
  ];
  for (const f of files) {
    assert.ok(fs.existsSync(path.join(root, f)), `없는 파일: ${f}`);
  }
});

test('테스트 페이지와 스토어 이미지 페이지는 콘텐츠 스크립트를 manifest와 같은 순서로 모두 불러온다', () => {
  const expected = manifest.content_scripts.flatMap((cs) => cs.js);
  for (const name of ['tests/fixtures/kone-post.html', 'tests/fixtures/kone-list.html', 'tests/fixtures/stress.html', 'store/shots.html']) {
    const html = fs.readFileSync(path.join(root, name), 'utf8');
    const loaded = [...html.matchAll(/<script src="(?:\.\.\/)+([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(loaded, expected, name);
  }
});

test('아이콘: 16·32·48·128px PNG가 실제 그 크기다', () => {
  assert.deepEqual(Object.keys(manifest.icons).sort(), ['128', '16', '32', '48']);
  for (const [size, file] of Object.entries(manifest.icons)) {
    const png = fs.readFileSync(path.join(root, file));
    assert.equal(png.subarray(1, 4).toString(), 'PNG', file);
    assert.equal(png.readUInt32BE(16), Number(size), `${file} 너비`);
    assert.equal(png.readUInt32BE(20), Number(size), `${file} 높이`);
  }
});

test('manifest와 package.json의 버전이 같다', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(manifest.version, pkg.version);
});

test('팝업과 우클릭 메뉴의 이름이 manifest의 이름과 같다', () => {
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const popup = read('src/popup/popup.html');
  assert.equal(manifest.action.default_title, manifest.name);
  assert.equal(popup.match(/<title>(.*?)<\/title>/)[1], manifest.name);
  assert.equal(popup.match(/<h1>(.*?)<\/h1>/)[1], manifest.name);
  assert.equal(read('src/content/user-menu.js').match(/el\('div', 'head', '(.*?)'\)/)[1], manifest.name);
});

test('browser-api.js가 콘텐츠 스크립트 중 가장 먼저 로드된다', () => {
  for (const cs of manifest.content_scripts) {
    assert.equal(cs.js[0], 'src/lib/browser-api.js');
    assert.equal(cs.js[cs.js.length - 1], 'src/content/content.js');
  }
});
