// 발표 시연 상태 확인(읽기 전용): npm run test:e2e:demo-tour
//
// scripts/demo-up.sh 가 띄운 환경(백엔드 8080 + 화면 4173 미리보기 + scripts/demo-seed.mjs 로 적재한 "시연반")에서
// 발표 동선의 화면이 실제로 그렇게 보이는지 확인하고 캡처를 남깁니다. 이 테스트는 아무것도 만들거나 승인하지 않습니다
// (발표 때 쓸 승인 대기 1건을 소모하지 않도록). 시연 정보는 시더가 쓴 public/demo-session.json 에서 읽습니다.
//
// 확인하는 것:
//  1) 시연 관문(index.html)이 실제 demo-session.json 의 학급 코드와 서버 연결 상태를 보여 준다.
//  2) 교사 앱 "오늘": 별님 줄이 맨 위이고 "살펴볼 것"으로 표시된다(지금 문항에서 화면 도움말이 열림).
//  3) 교사 앱 "학생" → 별님: mult-가 기록 격자에 태블릿 회차 2줄(과거 → 최근)이 있다.
//  4) 교사 앱 "검증·출제": 실측 로그를 옮긴 기록 5건이 보이고, 승인 대기(SAFE-QUAKE-01)는 승인 버튼이 열려 있으며,
//     평가셋 위험 정답 복구(SAFE-KITCHEN-02)는 재생성 전 위험한 정답이 보이고,
//     자동 폐기(SAFE-COLD-02)는 "실제 LLM 생성"으로 적히고 "2차 심판(스텁)"으로 잘못 적히지 않는다.
//  5) 각 화면 @axe-core/playwright 위반 0건. 캡처: test-results/demo-tour/
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { selectClassroom } from './helpers/popoverSelect.js';

test.skip(!process.env.DEMO_TOUR_E2E, 'scripts/demo-up.sh 로 띄운 시연 환경이 필요합니다. npm run test:e2e:demo-tour 로 실행합니다.');

const BASE = process.env.DEMO_BASE || 'http://127.0.0.1:4173';
const SHOTS = 'test-results/demo-tour';
const DESKTOP = { width: 1280, height: 800 };
const TEACHER = { email: 'teacher@neulbom.kr', password: 'neulbom1234' };

function readDemo() {
  const file = existsSync('public/demo-session.json') ? 'public/demo-session.json' : 'dist/demo-session.json';
  return JSON.parse(readFileSync(file, 'utf8'));
}

async function assertAxeClean(page, label) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    result.violations,
    `${label} axe 위반: ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 5).map((n) => n.target) })))}`,
  ).toEqual([]);
}

async function loginTeacher(page, demo) {
  await page.goto(`${BASE}/teacher.html#/today`);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await page.getByLabel('이메일').fill(TEACHER.email);
  await page.getByLabel('비밀번호').fill(TEACHER.password);
  await page.getByRole('button', { name: '로그인' }).click();
  await selectClassroom(page, demo.classroomId);
  await expect(page.locator('.ta-joincode .ta-code')).toHaveText(demo.joinCode);
}

/** 교사 앱은 본문만 스크롤되는 틀이라 fullPage 캡처는 고정된 메뉴가 중간에 겹쳐 찍힌다. 검증 결과 판을 첫 화면 위로 올려 찍는다. */
async function shotResult(page, path) {
  await page.getByTestId('run-result').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path });
}

let demo;
let studentIds;

test.beforeAll(async ({ request }) => {
  mkdirSync(SHOTS, { recursive: true });
  demo = readDemo();
  const res = await request.get(`${demo.apiBase}/api/public/classrooms/${demo.joinCode}/students`);
  expect(res.ok(), '시연반 학생 목록을 읽지 못했습니다. scripts/demo-up.sh 가 켜져 있는지 확인하세요.').toBeTruthy();
  studentIds = Object.fromEntries((await res.json()).map((s) => [s.alias, s.id]));
  expect(Object.keys(studentIds).sort()).toEqual(['구름', '바다', '별님', '하늘'].sort());
});

test('1. 시연 관문: 시연 칩 → 6칸 채워짐 → 입장하기 → 학생 앱', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto(`${BASE}/`);
  const chip = page.getByTestId('demo-chip');
  await expect(chip).toContainText(demo.joinCode);
  await chip.click();
  const slots = page.getByRole('group', { name: '학급 코드 6자리' }).locator('input');
  await expect(slots).toHaveCount(6);
  expect((await slots.evaluateAll((els) => els.map((e) => e.value))).join('')).toBe(demo.joinCode);
  await expect(page.getByText('서버 연결됨')).toBeVisible();
  await assertAxeClean(page, '관문');
  await page.screenshot({ path: `${SHOTS}/01-시연관문-실데이터.png` });
  await page.getByRole('button', { name: /입장하기/ }).click();
  await expect(page).toHaveURL(new RegExp(`student\\.html#/c/${demo.joinCode}$`));
});

test('2. 오늘: 별님이 맨 위 "살펴볼 것"', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await loginTeacher(page, demo);
  const rows = page.getByTestId('live-row');
  await expect(rows.first()).toBeVisible();
  await expect(rows.first()).toHaveAttribute('data-student-id', String(studentIds['별님']));
  await expect(rows.first()).toHaveAttribute('data-look', 'true');
  await expect(page.getByTestId('today-card-look')).toContainText('지금 살펴볼 학생');
  await assertAxeClean(page, '오늘');
  await page.screenshot({ path: `${SHOTS}/02-교사앱-오늘-살펴볼것.png` });
});

test('3. 학생 → 별님: mult-가 기록 격자에 과거·최근 태블릿 회차', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await loginTeacher(page, demo);
  await page.evaluate((id) => (window.location.hash = `#/students/${id}`), studentIds['별님']);
  const grid = page.getByTestId('record-grid').first();
  await expect(grid).toBeVisible();
  expect(await grid.getByTestId('grid-session-row').count()).toBeGreaterThanOrEqual(2);
  await assertAxeClean(page, '학생 별님');
  await page.screenshot({ path: `${SHOTS}/03-교사앱-별님-말에서혼.png` });
});

test('4. 검증·출제: 실측 기록 5건, 승인 대기 1건, 폐기 기록의 정직한 표기', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await loginTeacher(page, demo);
  await page.evaluate(() => (window.location.hash = '#/pipeline'));
  await page.locator('#ta-tab-runs').click();
  for (const r of demo.runs) {
    await expect(page.locator(`[data-run-id="${r.runId}"]`)).toBeVisible();
  }
  // 승인 대기: 지진(SAFE-QUAKE-01)
  await page.locator(`[data-run-id="${demo.pendingRunId}"]`).click();
  const result = page.getByTestId('run-result');
  await expect(result).toBeVisible();
  await expect(result).toContainText('평가셋(Hold-out) 실측 기록');
  await expect(result).toContainText('claude-haiku-4-5-20251001');
  await expect(result).toContainText('claude-sonnet-4-6');
  // 발표 때 누를 승인 버튼이 열려 있어야 한다(누르지는 않는다)
  await expect(result.getByRole('button', { name: /교사 최종 승인 및 현재 학급 출제/ })).toBeEnabled();
  await assertAxeClean(page, '검증·출제 승인 대기');
  await shotResult(page, `${SHOTS}/04-검증출제-승인대기.png`);

  // 복수 정답 차단 → 재생성 통과(SAFE-TRAFFIC-02)
  const traffic = demo.runs.find((r) => r.factId === 'SAFE-TRAFFIC-02');
  await page.locator(`[data-run-id="${traffic.runId}"]`).click();
  await expect(result).toContainText('2차 LLM 심판');
  await shotResult(page, `${SHOTS}/05-검증출제-복수정답-재생성.png`);

  // 자동 폐기(SAFE-COLD-02): 1차 규칙이 3번 모두 막아 심판은 불리지 않음. 스텁이라고 적지 않는다.
  const cold = demo.runs.find((r) => r.factId === 'SAFE-COLD-02');
  await page.locator(`[data-run-id="${cold.runId}"]`).click();
  await expect(result).toContainText('실제 LLM 생성');
  await expect(result).not.toContainText('2차 심판(스텁)');
  await expect(result).not.toContainText('스텁 포함');
  // 심판이 불리지 않았으므로 심판 시간은 "—"(0.01초 미만처럼 불린 것으로 보이지 않게)
  await expect(result.getByLabel('단계별 걸린 시간 합').locator('div').nth(2).locator('dd')).toHaveText('—');
  await assertAxeClean(page, '검증·출제 폐기');
  await shotResult(page, `${SHOTS}/06-검증출제-자동폐기.png`);

  // 위험 정답 뒤집기 차단 → 재생성 통과(개발셋 LIFE-FOOD-02)
  const food = demo.runs.find((r) => r.factId === 'LIFE-FOOD-02');
  await page.locator(`[data-run-id="${food.runId}"]`).click();
  await expect(result).toContainText('개발셋(Dev) 실측 기록');
  // 목록 줄에도 실측 기록 꼬리표가 붙는다(방금 돌린 실행처럼 보이지 않게)
  await expect(page.locator(`[data-run-id="${food.runId}"]`)).toContainText('개발셋(Dev) 실측 기록');
  await expect(page.locator(`[data-run-id="${demo.pendingRunId}"]`)).toContainText('평가셋(Hold-out) 실측 기록');
  await shotResult(page, `${SHOTS}/07-검증출제-위험정답-개발셋.png`);

  // 평가셋 위험 정답 복구(SAFE-KITCHEN-02 / 위험 찾기, 원본 117줄): 1차 시도의 정답이 "칼끝을 내 쪽으로 받기"였고
  // 1차 규칙이 다른 사유(등록되지 않은 그림 태그)로 먼저 막아 재생성된 기록. 재생성 전후 비교에 그 위험한 정답이 보여야 한다.
  const kitchen = demo.runs.find((r) => r.factId === 'SAFE-KITCHEN-02');
  await page.locator(`[data-run-id="${kitchen.runId}"]`).click();
  await expect(result).toContainText('평가셋(Hold-out) 실측 기록');
  await expect(result).toContainText('허용되지 않은 그림 태그');
  await expect(result).toContainText('날카로운 끝');
  await assertAxeClean(page, '검증·출제 위험 정답 복구');
  await shotResult(page, `${SHOTS}/08-검증출제-위험정답-평가셋-복구.png`);
});
