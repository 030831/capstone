import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const browser = await chromium.launch({
  headless: true,
  channel: 'chromium',
  args: ['--disable-gpu'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const results = [];
// 2026-12-10(S3): index.html 이 통합 시연 관문으로 바뀌어 옛 #/design, #/about 화면은 없습니다. 관문 첫 화면만 봅니다.
// 사용: 4173 에 화면 서버를 띄운 뒤 node tests/accessibility.mjs (관문 E2E npm run test:e2e:portal 이 더 자세히 봅니다)
for (const route of ['']) {
  await page.goto('http://127.0.0.1:4173/' + route);
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  const summary = result.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
  }));
  results.push({ route: route || 'home', violations: summary });
  console.log(route || 'home', JSON.stringify(summary));
}
await browser.close();
if (results.some((r) => r.violations.length)) process.exit(1);
