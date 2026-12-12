import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e',
  // Playwright 는 실행할 때마다 outputDir 을 비웁니다. 기본값(test-results)이면 각 스펙이 test-results/<이름>/ 에
  // 저장한 화면 캡처까지 다른 스펙을 돌릴 때 지워지므로, 실패 기록용 폴더를 따로 둡니다.
  outputDir: 'test-results/.playwright',
  timeout: 45000,
  expect: { timeout: 7000 },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    headless: true,
    channel: 'chromium',
    launchOptions: { args: ['--disable-gpu'] },
  },
  webServer: {
    command: 'npm run dev -- --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 30000,
  },
  reporter: 'list',
});
