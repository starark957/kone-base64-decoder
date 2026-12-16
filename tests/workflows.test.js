// .github/workflows/*.yml 자체 검사. release·store 워크플로는 main 반영과 Release 게시 때만 돌아
// PR CI에서 실행되지 않으므로, 여기서 규칙과 run 스크립트를 미리 확인한다.
// - 규칙: actions/* 액션만 40자 SHA로 고정, 최상위 권한 최소, 금지 트리거·secret 없음, run 안에 ${{ }} 없음
// - 문법: YAML 파싱(python3 yaml이 있을 때), run 스크립트 bash -n
// - 리허설: 가짜 gh·curl·npx로 run 스크립트를 실제로 돌려 결과를 확인
// CI는 REQUIRE_WORKFLOW_CHECKS=1로 실행해, 도구(python3 yaml, jq)가 없어 건너뛰는 일이 없게 한다.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const DIR = path.join(__dirname, '..', '.github', 'workflows');
const FILES = fs.readdirSync(DIR).filter((f) => f.endsWith('.yml')).sort();
const REQUIRE = process.env.REQUIRE_WORKFLOW_CHECKS === '1';

const has = (cmd, args) => spawnSync(cmd, args, { stdio: 'ignore' }).status === 0;
const HAS_PY_YAML = has('python3', ['-c', 'import yaml']);
const HAS_JQ = has('jq', ['--version']);

function needs(t, ok, what) {
  if (ok) return true;
  if (REQUIRE) assert.fail(`${what}이(가) 없어 검사할 수 없습니다.`);
  t.skip(`${what} 없음`);
  return false;
}

/** 워크플로의 run 스크립트를 {job, name, script}로 뽑는다(이 저장소의 들여쓰기 형식 기준). */
function runSteps(file) {
  const lines = fs.readFileSync(path.join(DIR, file), 'utf8').split('\n');
  const out = [];
  let inJobs = false;
  let job = null;
  let name = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    let m;
    if (/^jobs:\s*$/.test(l)) inJobs = true;
    else if (inJobs && (m = /^ {2}([\w-]+):\s*$/.exec(l))) job = m[1];
    if ((m = /^\s*- name:\s*(.+)$/.exec(l))) name = m[1].trim();
    else if (/^\s*- (?:uses|run):/.test(l)) name = null;
    m = /^(\s*)(- )?run:\s*(\|)?\s*(.*)$/.exec(l);
    if (!m) continue;
    const keyIndent = m[1].length + (m[2] ? 2 : 0);
    if (!m[3]) {
      out.push({ job, name: name ?? m[4], script: `${m[4]}\n` });
      continue;
    }
    const body = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const x = lines[j];
      if (x.trim() && x.length - x.trimStart().length <= keyIndent) break;
      body.push(x);
    }
    const first = body.find((x) => x.trim());
    const indent = first.length - first.trimStart().length;
    out.push({ job, name, script: `${body.map((x) => x.slice(indent)).join('\n').trimEnd()}\n` });
    i = j - 1;
  }
  return out;
}

function step(file, job, name) {
  const s = runSteps(file).find((x) => x.job === job && x.name === name);
  assert.ok(s, `${file}의 ${job} / ${name} 단계를 찾지 못했습니다.`);
  return s.script;
}

/** 가짜 명령이 든 임시 폴더를 만들고 스크립트를 GitHub와 같은 bash -e로 실행한다. */
function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-'));
  const bin = path.join(root, 'bin');
  const work = path.join(root, 'work');
  fs.mkdirSync(bin);
  fs.mkdirSync(work);
  const log = path.join(root, 'calls.log');
  const fake = (cmd, body) => fs.writeFileSync(path.join(bin, cmd), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
  fake('sleep', 'exit 0');
  fake('npx', [
    'n=$(( $(cat "$FAKE_DIR/npx.count" 2>/dev/null || echo 0) + 1 ))',
    'echo "$n" > "$FAKE_DIR/npx.count"',
    '[ "$n" -ge "${FAKE_NPX_OK_AT:-1}" ]',
  ].join('\n'));
  fake('gh', [
    // RELEASE_NOTES.md 내용 요청: FAKE_NOTES가 있으면 그 내용, 없으면 404처럼 실패
    'case "$*" in *contents/RELEASE_NOTES.md*) [ -n "${FAKE_NOTES+x}" ] || exit 1; printf "%s" "$FAKE_NOTES"; exit 0 ;; esac',
    'case "$1 $2" in',
    '  "api "*) [ -n "${FAKE_STATES:-}" ] && printf "%s\\n" "$FAKE_STATES"; exit 0 ;;',
    '  "release view") printf "%s" "${FAKE_BODY:-}"; exit 0 ;;',
    'esac',
    'echo "gh $*" >> "$FAKE_LOG"',
  ].join('\n'));
  fake('curl', [
    'out=""; url=""; prev=""',
    'for a in "$@"; do [ "$prev" = -o ] && out="$a"; prev="$a"; url="$a"; done',
    'echo "curl $url" >> "$FAKE_LOG"',
    'case "$url" in',
    '  *idtoken*) echo \'{"value":"oidc-tok"}\' > "$out"; echo 200 ;;',
    '  *sts.googleapis.com*) echo \'{"access_token":"fed-tok"}\' > "$out"; echo 200 ;;',
    '  *:generateAccessToken) echo \'{"accessToken":"cws-tok"}\' > "$out"; echo 200 ;;',
    '  *:upload) echo "{\\"uploadState\\":\\"${FAKE_UPLOAD:-SUCCEEDED}\\"}" > "$out"; echo "${FAKE_UPLOAD_CODE:-200}" ;;',
    '  *:fetchStatus) echo \'{"lastAsyncUploadState":"SUCCEEDED"}\' > "$out"; echo 200 ;;',
    '  *:publish) echo "{\\"state\\":\\"${FAKE_PUBLISH:-PENDING_REVIEW}\\"}" > "$out"; echo 200 ;;',
    'esac',
  ].join('\n'));

  const run = (script, env = {}) => {
    fs.rmSync(log, { force: true });
    fs.rmSync(path.join(root, 'npx.count'), { force: true });
    const file = path.join(root, 'step.sh');
    fs.writeFileSync(file, script);
    const r = spawnSync('bash', ['-e', file], {
      cwd: work,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        FAKE_DIR: root,
        FAKE_LOG: log,
        GITHUB_OUTPUT: path.join(root, 'output'),
        GITHUB_STEP_SUMMARY: path.join(root, 'summary'),
        GITHUB_SHA: 'abc123',
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_RUN_ID: '42',
        ...env,
      },
    });
    const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
    const npx = Number(fs.existsSync(path.join(root, 'npx.count')) ? fs.readFileSync(path.join(root, 'npx.count'), 'utf8') : 0);
    return { code: r.status, out: r.stdout + r.stderr, calls, npx };
  };
  const zip = (name, content = 'zip') => {
    fs.rmSync(path.join(work, 'dist'), { recursive: true, force: true });
    fs.mkdirSync(path.join(work, 'dist'));
    const p = path.join(work, 'dist', name);
    fs.writeFileSync(p, content);
    return crypto.createHash('sha256').update(content).digest('hex');
  };
  const output = () => fs.readFileSync(path.join(root, 'output'), 'utf8');
  const cleanup = () => fs.rmSync(root, { recursive: true, force: true });
  return { run, zip, output, cleanup };
}

// ---------------------------------------------------------------- 규칙

test('액션은 actions/*만, 40자 SHA와 버전 주석으로 고정', () => {
  for (const f of FILES) {
    for (const l of fs.readFileSync(path.join(DIR, f), 'utf8').split('\n')) {
      const m = /^\s*(?:- )?uses:\s*(\S+)(.*)$/.exec(l);
      if (!m) continue;
      assert.match(m[1], /^actions\/[\w.-]+@[0-9a-f]{40}$/, `${f}: ${l.trim()}`);
      assert.match(m[2], /#\s*v\d+\.\d+\.\d+/, `${f}: 버전 주석 없음`);
    }
  }
});

test('최상위 권한은 {} 또는 contents: read', () => {
  for (const f of FILES) {
    const lines = fs.readFileSync(path.join(DIR, f), 'utf8').split('\n');
    const i = lines.findIndex((l) => /^permissions:/.test(l));
    assert.ok(i >= 0, `${f}: 최상위 permissions 없음`);
    if (/^permissions:\s*\{\}\s*$/.test(lines[i])) continue;
    const body = [];
    for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j]); j++) body.push(lines[j].trim());
    assert.deepEqual(body, ['contents: read'], f);
  }
});

test('금지된 트리거·secret·셀프 호스팅 러너를 쓰지 않음', () => {
  for (const f of FILES) {
    const code = fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
    assert.doesNotMatch(code, /pull_request_target|workflow_run|workflow_dispatch|self-hosted|secrets\./, f);
  }
});

test('run 스크립트 안에 ${{ }} 식을 직접 넣지 않음', () => {
  for (const f of FILES) {
    for (const s of runSteps(f)) assert.ok(!s.script.includes('${{'), `${f} / ${s.name}`);
  }
});

test('ci.yml의 필수 검사 작업 이름은 test', () => {
  const ci = fs.readFileSync(path.join(DIR, 'ci.yml'), 'utf8');
  assert.match(ci, /^ {2}test:\n {4}name: test$/m);
});

// ---------------------------------------------------------------- 문법

test('YAML 파싱', (t) => {
  if (!needs(t, HAS_PY_YAML, 'python3 yaml')) return;
  for (const f of FILES) {
    const r = spawnSync('python3', ['-c', 'import sys,yaml; yaml.safe_load(open(sys.argv[1]))', path.join(DIR, f)], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});

test('run 스크립트 bash 문법', () => {
  for (const f of FILES) {
    for (const s of runSteps(f)) {
      const r = spawnSync('bash', ['-n'], { input: s.script, encoding: 'utf8' });
      assert.equal(r.status, 0, `${f} / ${s.name}: ${r.stderr}`);
    }
  }
});

// ---------------------------------------------------------------- 리허설

test('Playwright 설치는 3번까지 다시 시도하고, 세 워크플로가 같은 스크립트를 쓴다', () => {
  const scripts = FILES.map((f) => runSteps(f).find((s) => s.name === 'Playwright Chromium 설치')?.script);
  assert.ok(scripts.every((s) => s === scripts[0]), '워크플로마다 설치 스크립트가 다릅니다.');
  const sb = sandbox();
  try {
    assert.deepEqual(pick(sb.run(scripts[0], { FAKE_NPX_OK_AT: '1' })), { code: 0, npx: 1 });
    assert.deepEqual(pick(sb.run(scripts[0], { FAKE_NPX_OK_AT: '3' })), { code: 0, npx: 3 });
    assert.deepEqual(pick(sb.run(scripts[0], { FAKE_NPX_OK_AT: '99' })), { code: 1, npx: 3 });
  } finally {
    sb.cleanup();
  }
  function pick(r) {
    return { code: r.code, npx: r.npx };
  }
});

test('release: zip 이름에서 버전과 해시를 읽는다', () => {
  const script = step('release.yml', 'build', 'zip 이름·해시 읽기');
  const sb = sandbox();
  try {
    const sha = sb.zip('kone-base64-decoder-1.2.3.zip');
    assert.equal(sb.run(script).code, 0);
    assert.match(sb.output(), new RegExp(`^version=1\\.2\\.3\\nsha256=${sha}\\n$`));
    sb.zip('kone-base64-decoder-abc.zip');
    assert.equal(sb.run(script).code, 1);
  } finally {
    sb.cleanup();
  }
});

test('store: 태그와 zip 버전이 다르면 멈춘다', () => {
  const script = step('store.yml', 'build', 'zip 이름·해시 읽기, 태그와 버전 대조');
  const sb = sandbox();
  try {
    sb.zip('kone-base64-decoder-1.2.3.zip');
    assert.equal(sb.run(script, { GITHUB_REF: 'refs/tags/v1.2.3' }).code, 0);
    const r = sb.run(script, { GITHUB_REF: 'refs/tags/v1.2.4' });
    assert.equal(r.code, 1);
    assert.match(r.out, /태그\(refs\/tags\/v1\.2\.4\)와 확장 버전\(1\.2\.3\)이 다릅니다/);
  } finally {
    sb.cleanup();
  }
});

test('release: 초안을 zip 없이 만들고, 사용자가 쓴 노트는 덮어쓰지 않는다', () => {
  const script = step('release.yml', 'draft-release', '초안 Release 만들기·갱신');
  const sb = sandbox();
  const env = { GH_REPO: 'o/r', VERSION: '1.2.3', SHA256: 'f00' };
  const auto = '- 커밋: old\n- 스토어용 zip: Actions 실행 https://x/runs/1 의 artifact (SHA256 `f00`)\n';
  try {
    let r = sb.run(script, { ...env, FAKE_STATES: '' });
    assert.equal(r.code, 0, r.out);
    assert.equal(r.calls.length, 1);
    assert.match(r.calls[0], /^gh release create v1\.2\.3 --draft --target abc123 --title 1\.2\.3 --notes-file /);
    assert.doesNotMatch(r.calls[0], /\.zip/);

    r = sb.run(script, { ...env, FAKE_STATES: 'draft', FAKE_BODY: auto });
    assert.equal(r.code, 0, r.out);
    assert.match(r.calls.join('\n'), /^gh release edit v1\.2\.3 --target abc123 --notes-file /);

    r = sb.run(script, { ...env, FAKE_STATES: 'draft', FAKE_BODY: `## 변경 사항\n- 새 기능\n${auto}` });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.calls, ['gh release edit v1.2.3 --target abc123']);

    r = sb.run(script, { ...env, FAKE_STATES: 'published' });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.calls, []);

    r = sb.run(script, { ...env, VERSION: '' });
    assert.equal(r.code, 1);
  } finally {
    sb.cleanup();
  }
});

test('release: 초안 노트는 RELEASE_NOTES.md에서 가져오고 자동 줄을 아래에 붙인다', () => {
  const script = step('release.yml', 'draft-release', '초안 Release 만들기·갱신');
  const sb = sandbox();
  const env = { GH_REPO: 'o/r', VERSION: '1.2.3', SHA256: 'f00', FAKE_STATES: '' };
  /** gh release create에 넘긴 노트 파일 내용 */
  const notesOf = (r) => fs.readFileSync(/--notes-file (\S+)/.exec(r.calls[0])[1], 'utf8');
  try {
    let r = sb.run(script, { ...env, FAKE_NOTES: '# 1.2.3\r\n\r\n## 변경 사항\r\n- 고침\r\n' });
    assert.equal(r.code, 0, r.out);
    assert.equal(
      notesOf(r),
      '## 변경 사항\n- 고침\n\n- 커밋: abc123\n' +
        '- 스토어용 zip: Actions 실행 https://github.com/o/r/actions/runs/42 의 artifact (SHA256 `f00`)\n',
    );

    // 다른 버전의 노트, 파일 없음: 경고하고 자동 줄만
    for (const extra of [{ FAKE_NOTES: '# 1.2.2\n- 지난 노트\n' }, {}]) {
      r = sb.run(script, { ...env, ...extra });
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /::warning::RELEASE_NOTES\.md/);
      assert.match(notesOf(r), /^- 커밋: abc123\n- 스토어용 zip: /);
    }

    // 자동 줄뿐인 초안은 노트를 넣어 새로 쓴다
    r = sb.run(script, { ...env, FAKE_STATES: 'draft', FAKE_BODY: '- 커밋: old\n', FAKE_NOTES: '# 1.2.3\n- 고침\n' });
    assert.equal(r.code, 0, r.out);
    assert.match(r.calls[0], /^gh release edit v1\.2\.3 --target abc123 --notes-file /);
    assert.match(notesOf(r), /^- 고침\n\n- 커밋: abc123\n/);
  } finally {
    sb.cleanup();
  }
});

test('store: 인증 → 업로드 → 심사 제출 흐름과 실패 처리', (t) => {
  if (!needs(t, HAS_JQ, 'jq')) return;
  const script = step('store.yml', 'publish', 'Chrome 웹 스토어에 올리고 심사 제출');
  const sb = sandbox();
  try {
    const sha = sb.zip('kone-base64-decoder-1.2.3.zip');
    const env = {
      VERSION: '1.2.3',
      SHA256: sha,
      EXTENSION_ID: 'ext',
      PUBLISHER_ID: 'pub',
      GCP_PROJECT_NUMBER: '1',
      WIF_POOL: 'pool',
      WIF_PROVIDER: 'prov',
      SERVICE_ACCOUNT: 'sa@x',
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: 't',
      ACTIONS_ID_TOKEN_REQUEST_URL: 'https://example/idtoken?api-version=2.0',
    };
    const api = 'https://chromewebstore.googleapis.com';

    let r = sb.run(script, env);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.calls, [
      'curl https://example/idtoken?api-version=2.0',
      'curl https://sts.googleapis.com/v1/token',
      'curl https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/sa@x:generateAccessToken',
      `curl ${api}/upload/v2/publishers/pub/items/ext:upload`,
      `curl ${api}/v2/publishers/pub/items/ext:publish`,
    ]);
    for (const tok of ['oidc-tok', 'fed-tok', 'cws-tok']) assert.match(r.out, new RegExp(`::add-mask::${tok}`));

    r = sb.run(script, { ...env, FAKE_UPLOAD: 'IN_PROGRESS' });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.calls.includes(`curl ${api}/v2/publishers/pub/items/ext:fetchStatus`));

    const fails = [
      [{ FAKE_UPLOAD: 'FAILED' }, /업로드가 끝나지 않았습니다\(상태: FAILED\)/],
      [{ FAKE_UPLOAD_CODE: '400' }, /zip 업로드 실패 \(HTTP 400\)/],
      [{ FAKE_PUBLISH: 'REJECTED' }, /심사 제출 결과가 예상과 다릅니다: REJECTED/],
      [{ SHA256: '00' }, /받은 zip이 build 작업에서 만든 것과 다릅니다/],
      [{ PUBLISHER_ID: '__PUBLISHER_ID__' }, /PUBLISHER_ID 값이 아직 채워지지 않았습니다/],
    ];
    for (const [extra, msg] of fails) {
      r = sb.run(script, { ...env, ...extra });
      assert.equal(r.code, 1, JSON.stringify(extra));
      assert.match(r.out, msg);
      assert.ok(!r.calls.some((c) => c.endsWith(':publish')) || extra.FAKE_PUBLISH, '실패 뒤 심사 제출을 부르면 안 됩니다.');
    }
  } finally {
    sb.cleanup();
  }
});
