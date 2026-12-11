// E2E 스모크 테스트 설정: npm run test:e2e (Linux 헤드 없는 환경이면 xvfb-run -a npm run test:e2e)
// 확장 프로그램은 헤드 모드 Chromium에서만 로드되므로 테스트가 직접 launchPersistentContext로 띄운다.
'use strict';

const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
});
