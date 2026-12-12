// 통합 시연 관문(index.html)의 빌드 결과(dist, 상대 경로 base './')가 BASE_URL 에서 깨지지 않는지 보는 수동 스크립트.
// 하위 폴더 배포를 보려면 BASE_URL=http://127.0.0.1:4173/하위폴더/ 처럼 주소를 바꿔 실행합니다.
// 사용: npm run build && npm run preview -- --port 4173 한 뒤 node tests/static-smoke.mjs
// 확인: h1 이 보이고, 새로 고침해도 같고, 런타임 오류와 (시연 파일·서버 확인 요청을 뺀) HTTP 오류가 0건.
import { chromium } from '@playwright/test';

const browser = await chromium.launch({
  headless: true,
  channel: 'chromium',
  args: ['--disable-gpu'],
});
const context = await browser.newContext();
const page = await context.newPage();
const failures = [];
page.on('pageerror', (e) => failures.push(e.message));
page.on('response', (r) => {
  const url = r.url();
  // 시연 파일이나 서버가 없을 수 있는 것은 관문이 안내 문구로 처리하는 정상 상황입니다.
  if (r.status() >= 400 && !url.includes('/demo-session.json') && !url.includes('/api/public/')) failures.push(`${r.status()} ${url}`);
});
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173/';
for (const query of ['', '?code=ABC123']) {
  await page.goto(base + query);
  await page.locator('h1').first().waitFor();
  await page.getByRole('link', { name: '교사 앱 열기 (teacher.html)' }).waitFor();
  await page.getByRole('link', { name: '학생 태블릿 앱 열기 (student.html)' }).waitFor();
  await page.reload();
  await page.locator('h1').first().waitFor();
  console.log('static portal + reload:', query || 'home');
}
await browser.close();
if (failures.length) {
  console.error(failures);
  process.exit(1);
}
console.log('Static portal passed; no runtime or unexpected HTTP errors.');
