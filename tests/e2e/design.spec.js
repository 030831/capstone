import { test, expect } from '@playwright/test';

// 2026-12-10(S3): index.html 이 '늘봄 통합 시연 관문'(src/portal/)으로 바뀌어, 옛 소개 사이트의 #/design 화면
// (2026-11 활동자료 설계 슬라이스, 폐기된 옛 방향)은 이 브랜치의 어떤 진입 화면에서도 열리지 않습니다.
// 코드(src/design/)와 단위 테스트(tests/reducer·rules.test.mjs)는 보존하고, 화면 시험은 main 브랜치에서만 의미가 있어 건너뜁니다.
test.skip(true, '옛 소개 사이트(#/design)는 index.html 에서 내려졌습니다. main 브랜치에서 실행합니다.');

test('teacher can design a variant, see a review note, record it, and preview', async ({
  page,
}) => {
  await page.goto('/#/design');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('label.dp-pill', { hasText: '평가' }).click();
  await page.getByRole('button', { name: /다음: 구성 예시/ }).click();
  await page.getByRole('button', { name: '이 구성을 공통 설정으로' }).nth(1).click();
  await page.getByRole('button', { name: /다음: 조절/ }).click();
  await page
    .getByRole('button', { name: /공통 설정에서 변형 만들기/ })
    .last()
    .click();
  await page.locator('label.dp-pill', { hasText: '수 범위 1–10' }).last().click();
  await expect(page.getByText(/공통과 다른 항목: 수 범위/)).toBeVisible();
  await page.getByRole('button', { name: /다음: 검토 안내/ }).click();
  await expect(
    page.getByText(/목표의 내용 범위\(수 범위 1–5\)와 자료의 수 범위\(수 범위 1–10\)/),
  ).toBeVisible();
  await page.getByRole('button', { name: '의도한 변경으로 기록' }).last().click();
  await page.getByLabel('의도한 이유 (선택)').fill('범위 확장 연습');
  await page.getByRole('button', { name: '기록하기' }).click();
  await expect(page.getByText(/의도한 변경: 범위 확장 연습/)).toBeVisible();
  await page.getByRole('button', { name: /다음: 미리보기/ }).click();
  await expect(page.locator('.ws-sheet')).toBeVisible();
  await page.getByRole('button', { name: '학생 ㄷ용' }).click();
  await expect(page.locator('.dp-compare td.differs')).toHaveCount(1);
});
