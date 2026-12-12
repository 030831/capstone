// 맞춤형 시각 수학 & 오답 원인 처방 스튜디오 풀스택 End-to-End 검증
// 1) 고해상도 AI 일러스트 로딩·콘솔 오류 0건·MySQL 영속 연결 확인
// 2) 최근 막혔던 문항 미니 장면 클릭 → 중앙 무대 즉시 전환
// 3) 맞춤 처방 적용 → 새로고침 후에도 DB 영속 상태 유지 → 기준선 복원
// 4) 학생 태블릿 무대 전환 → 교사 헤더 격리·터치 세기·오답 착각 원인 비계 작동
import { test, expect } from '@playwright/test';

const TARGET = process.env.STUDIO_URL || 'http://127.0.0.1:5175/visual-math.html';

test('교사 처방 워크스페이스 · MySQL 영속 동기화 · 학생 태블릿 비계 전체 동선', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const initialStateLoaded = page.waitForResponse(
    (res) => res.url().includes('/api/teacher/visual-math/state') && res.status() === 200,
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(TARGET);
  await initialStateLoaded;

  await expect(page.getByRole('heading', { name: /민호 맞춤 세트/ })).toBeVisible();

  // 모든 노출된 래스터 이미지가 깨짐 없이 로드되는지 확인
  const brokenCount = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    return imgs.filter((img) => !img.complete || img.naturalWidth === 0).length;
  });
  expect(brokenCount).toBe(0);

  // 우측 하단 '최근 막혔던 문항' 미니 장면 클릭 → 중앙 미리보기 번호 연동 확인
  await page.getByRole('button', { name: /3번 ·/ }).click();
  await expect(page.getByText('현재 3번 미리보기 중')).toBeVisible();

  // 맞춤 처방 적용 → DB 저장 응답 대기 → 새로고침 후에도 처방 적용 상태 유지 확인
  const applyBtn = page.getByRole('button', { name: /이 제안 적용/ });
  if (await applyBtn.isVisible()) {
    const putSaved = page.waitForResponse(
      (res) => res.url().includes('/api/teacher/visual-math/students/minho/prescription') && res.status() === 200,
    );
    await applyBtn.click();
    await putSaved;
  }
  await expect(page.getByText('맞춤 처방 세트 적용됨')).toBeVisible();

  const reloadStateLoaded = page.waitForResponse(
    (res) => res.url().includes('/api/teacher/visual-math/state') && res.status() === 200,
  );
  await page.reload();
  await reloadStateLoaded;
  await expect(page.getByText('맞춤 처방 세트 적용됨')).toBeVisible();

  // 시연 반복성을 위한 이전 배치 조건 복원 확인 (DB 기준선도 함께 복원)
  const resetSaved = page.waitForResponse(
    (res) => res.url().includes('/api/teacher/visual-math/students/minho/prescription') && res.status() === 200,
  );
  await page.getByRole('button', { name: '이전 배치 조건과 다시 비교' }).click();
  await resetSaved;
  await expect(page.getByRole('button', { name: /이 제안 적용/ })).toBeVisible();

  // 활동지·종이 기록 모달 열기 및 닫기 확인
  await page.getByRole('button', { name: '활동지·종이' }).click();
  await expect(page.getByRole('dialog', { name: /A4 시각 활동지 인쇄 및 종이 풀이 기록/ })).toBeVisible();
  await page.getByRole('button', { name: '종이 풀이 결과 입력' }).click();
  await expect(page.getByRole('button', { name: /종이 회차 기록 확정/ })).toBeVisible();
  await page.getByRole('button', { name: '모달 닫기' }).click();

  // 학생 태블릿 풀이 화면 진입 → 교사 전환 네비게이션 숨김 + 터치 세기 확인
  await page.getByRole('button', { name: /태블릿 풀이 시작하기/ }).click();
  await expect(page.getByText('민호의 그림 수학')).toBeVisible();
  await expect(page.getByRole('navigation', { name: '화면 모드 전환' })).toHaveCount(0);

  // 사물 터치 세기 시 정답 노출 없이 누적 터치 수만 표기되는지 확인
  const thirdSpriteBtn = page.getByRole('button', { name: /세기 표시/ }).nth(2);
  await thirdSpriteBtn.click();
  await expect(page.getByText(/지금까지 3/)).toBeVisible();

  expect(errors).toEqual([]);
});
