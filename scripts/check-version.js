// main 대상 PR(release/*, hotfix/*)의 버전을 검사한다. CI가 실행한다: node scripts/check-version.js
// - SemVer `주.부.수` 형식이고 manifest.json·package.json·package-lock.json이 같은 값인지
// - 이미 쓴 태그(v<버전>)나 다시 쓸 수 없는 버전이 아닌지, 기존 태그보다 높은지
// - 브랜치 이름(release/<버전>, hotfix/<버전>)과 같은지
// - RELEASE_NOTES.md의 첫 줄이 `# <버전>`이고 그 아래 노트가 있는지(초안 Release의 노트가 된다)
// 외부 패키지 없이 Node 기본 모듈과 git만 쓴다.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// 불변 릴리스에 묶였다가 지워져, 태그는 없지만 GitHub가 다시 쓰지 못하게 막아 둔 버전.
const RETIRED = ['1.0.2'];

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parse(v) {
  const m = SEMVER.exec(v);
  return m ? m.slice(1).map(Number) : null;
}

function compare(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** `git ls-remote --tags` 출력에서 vX.Y.Z 태그의 버전만 뽑는다. */
function tagsFromLsRemote(text) {
  const out = new Set();
  for (const line of text.split('\n')) {
    const m = /\trefs\/tags\/v([^\s^]+)(?:\^\{\})?$/.exec(line);
    if (m && parse(m[1])) out.add(m[1]);
  }
  return [...out];
}

/**
 * 릴리스 노트 파일 검사. 첫 줄은 `# <버전>`, 그 아래에 빈 줄이 아닌 내용이 있어야 한다.
 * @param {string | null} notes RELEASE_NOTES.md 내용(없으면 null)
 * @returns {string[]} 오류 목록(비면 통과)
 */
function checkNotes(notes, version) {
  if (notes === null) return ['RELEASE_NOTES.md가 없습니다. 이번 버전의 릴리스 노트를 쓰세요.'];
  const [first = '', ...rest] = notes.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (first.trim() !== `# ${version}`) {
    return [`RELEASE_NOTES.md 첫 줄이 "# ${version}"이 아닙니다(지금: "${first.trim()}"). 이번 버전의 노트로 바꾸세요.`];
  }
  if (!rest.some((l) => l.trim())) return ['RELEASE_NOTES.md에 노트 내용이 없습니다.'];
  return [];
}

/**
 * @param {{manifest: string, pkg: string, lock: string, tags: string[], headRef?: string, retired?: string[], notes?: string | null}} o
 *   notes를 넘기지 않으면(undefined) 릴리스 노트는 보지 않는다.
 * @returns {string[]} 오류 목록(비면 통과)
 */
function checkVersion({ manifest, pkg, lock, tags, headRef = '', retired = RETIRED, notes }) {
  const errors = [];
  const version = manifest;
  if (!parse(version)) {
    errors.push(`버전 ${version}이 SemVer 주.부.수 형식이 아닙니다.`);
    return errors;
  }
  if (pkg !== version) errors.push(`package.json 버전(${pkg})이 manifest.json(${version})과 다릅니다.`);
  if (lock !== version) errors.push(`package-lock.json 버전(${lock})이 manifest.json(${version})과 다릅니다.`);
  if (tags.includes(version)) errors.push(`v${version} 태그가 이미 있습니다. 버전을 올리세요.`);
  if (retired.includes(version)) errors.push(`${version}은 다시 쓸 수 없는 버전입니다(불변 릴리스로 막힘). 버전을 올리세요.`);
  const latest = tags.map(parse).sort(compare).at(-1);
  if (latest && compare(parse(version), latest) <= 0) {
    errors.push(`버전 ${version}이 최신 태그 v${latest.join('.')}보다 높지 않습니다.`);
  }
  const m = /^(?:release|hotfix)\/(.+)$/.exec(headRef);
  if (m && m[1] !== version) errors.push(`브랜치 ${headRef}와 버전 ${version}이 다릅니다.`);
  if (notes !== undefined) errors.push(...checkNotes(notes, version));
  return errors;
}

function main() {
  const root = path.join(__dirname, '..');
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
  const lockJson = read('package-lock.json');
  const notesPath = path.join(root, 'RELEASE_NOTES.md');
  const repo = process.env.GITHUB_REPOSITORY || 'starark957/kone-base64-decoder';
  const lsRemote = execFileSync('git', ['ls-remote', '--tags', `https://github.com/${repo}.git`], { encoding: 'utf8' });
  const input = {
    manifest: read('manifest.json').version,
    pkg: read('package.json').version,
    lock: lockJson.packages?.['']?.version ?? lockJson.version,
    tags: tagsFromLsRemote(lsRemote),
    headRef: process.env.GITHUB_HEAD_REF || '',
    notes: fs.existsSync(notesPath) ? fs.readFileSync(notesPath, 'utf8') : null,
  };
  const errors = checkVersion(input);
  console.log(`버전 ${input.manifest}, 기존 태그: ${input.tags.map((t) => `v${t}`).join(', ') || '없음'}`);
  for (const e of errors) console.log(`::error::${e}`);
  if (errors.length) process.exit(1);
  console.log('버전 검사 통과');
}

if (require.main === module) main();

module.exports = { checkVersion, checkNotes, tagsFromLsRemote, RETIRED };
