// CI 실패 확인용 테스트. 일부러 실패한다. 이 브랜치(test/ci-fail-probe)는 병합하지 않는다.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('CI 실패 확인용: 일부러 실패한다 (병합 금지)', () => {
  assert.equal(1 + 1, 3, 'ci 워크플로의 test 검사가 실패로 보고되는지 확인하기 위한 의도된 실패');
});
