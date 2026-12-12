// 교사 앱 「검증·출제」 End-to-End: npm run test:e2e:teacher-pipeline
//
// 검증 항목(S1 / T5 통과 기준)
//  1) teacher.html 로그인 → 학급 선택 → 공식 근거 선택 → 서버 생성·다단계 검증 → 시도별 결과·학생 화면 미리보기
//  2) [교사 최종 승인 및 현재 학급 출제] 한 번으로 승인 + 학급 전체 학생 배정
//  3) student.html 에서 학생이 그 생활·안전 문항을 실제로 열어 끝까지 풂(회차 저장 확인), 학생 화면에 영문 근거 코드 없음
//  4) 어댑터 정직 배지, 고장 주입 5종(삽화 개수 불일치 버튼 없음), 사전 반증 실험 안내 카드, 폐기 문항 승인 잠김
//  5) @axe-core/playwright WCAG 2.0/2.1 AA 위반 0건, 1280×800 캡처(test-results/teacher-pipeline/), 1024·360 폭 깨짐 없음
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { selectClassroom } from './helpers/popoverSelect.js';

test.skip(!process.env.TEACHER_PIPELINE_E2E, '서버가 필요한 테스트입니다. npm run test:e2e:teacher-pipeline 으로 실행합니다.');
test.describe.configure({ mode: 'serial' });

const API = process.env.PIPELINE_API || 'http://127.0.0.1:8080';
const BASE = process.env.PIPELINE_BASE || 'http://127.0.0.1:4173';
const TEACHER_URL = `${BASE}/teacher.html`;
const STUDENT_URL = `${BASE}/student.html`;
const SHOTS = 'test-results/teacher-pipeline';
const DESKTOP = { width: 1280, height: 800 };
const TABLET_1024 = { width: 1024, height: 768 };
const TEACHER = { email: 'teacher@neulbom.kr', password: 'neulbom1234' };
const FACT_ID = 'SAFE-QUAKE-01';
// 결정론 스텁 서버로 돌릴 때 기대하는 배지. 실제 LLM 서버로 돌리면 PIPELINE_EXPECT_LIVE=1.
const EXPECT_LIVE = Boolean(process.env.PIPELINE_EXPECT_LIVE);

let teacherApi;
let classroom;
const aliases = [];
let approvedRun;

async function json(res) {
  expect(res.ok(), `${res.url()} → ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

async function assertAxeClean(page, label) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(
    result.violations,
    `${label} axe 위반: ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))}`,
  ).toEqual([]);
}

async function assertNoHorizontalScroll(page, label) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(m.scrollWidth, `${label} 가로 넘침: ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.clientWidth);
}

async function assertZeroScroll(page, label) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }));
  expect(m.scrollWidth, `${label} 가로 스크롤: ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.clientWidth);
  expect(m.scrollHeight, `${label} 세로 스크롤: ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.clientHeight);
}

async function loginTeacherUi(page) {
  await page.goto(`${TEACHER_URL}#/pipeline`);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await page.getByLabel('이메일').fill(TEACHER.email);
  await page.getByLabel('비밀번호').fill(TEACHER.password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.getByRole('heading', { name: '검증·출제', level: 1 })).toBeVisible();
  await selectClassroom(page, classroom.id);
  await expect(page.locator('.ta-joincode .ta-code')).toHaveText(classroom.joinCode);
}

test.beforeAll(async ({ playwright }) => {
  mkdirSync(SHOTS, { recursive: true });
  const anon = await playwright.request.newContext({ baseURL: API });
  const { accessToken } = await json(await anon.post('/api/auth/teacher/login', { data: TEACHER }));
  await anon.dispose();
  teacherApi = await playwright.request.newContext({
    baseURL: API,
    extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` },
  });
  const stamp = Date.now().toString(36);
  classroom = await json(await teacherApi.post('/api/teacher/classrooms', { data: { name: `T5시연-${stamp.slice(-5)}` } }));
  for (const [alias, avatar] of [
    [`별님-${stamp.slice(-4)}`, 'rabbit'],
    [`구름-${stamp.slice(-4)}`, 'bear'],
  ]) {
    await json(await teacherApi.post(`/api/teacher/classrooms/${classroom.id}/students`, { data: { alias, avatar } }));
    aliases.push(alias);
  }
});

test.afterAll(async () => {
  await teacherApi?.dispose();
});

test('1. 공식 근거 선택 → 서버 생성·다단계 검증 → 원클릭 승인·학급 출제 (1280×800)', async ({ browser }) => {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  await loginTeacherUi(page);

  // 어댑터 정직 배지
  const badge = page.getByTestId('adapter-badge');
  await expect(badge).toBeVisible();
  if (EXPECT_LIVE) {
    await expect(badge).toHaveAttribute('data-mode', 'live');
    await expect(badge).toContainText('[실제 이종 LLM 연동: 생성');
  } else {
    await expect(badge).toHaveAttribute('data-mode', 'stub');
    await expect(badge).toContainText('[오프라인 테스트 스텁 모드 — 실제 LLM 시연 아님]');
  }

  // 보조 패널: 고장 주입 5종, 삽화 개수 불일치 버튼 없음, 사전 반증 실험 안내 카드
  await expect(page.locator('[data-fault]')).toHaveCount(5);
  await expect(page.locator('[data-fault="ILLUSTRATION_COUNT_MISMATCH"]')).toHaveCount(0);
  await expect(page.getByTestId('ablation-card')).toContainText('개수 지정 56장 중 12장(21%)·320장(잠정 34.4%, 7개 이상 59%)');
  await expect(page.getByTestId('ablation-card')).toContainText('100% 코드 합성(ItemPicture) 단일 경로');

  // 공식 근거 40건 목록 + 검색 → 고르기
  await expect(page.getByRole('tab', { name: /공식 근거/ })).toContainText('40');
  await assertAxeClean(page, '검증출제-첫화면');
  await page.screenshot({ path: `${SHOTS}/01-검증출제-첫화면-1280x800.png` });

  await page.getByLabel('공식 근거 찾기').fill('지진');
  await page.locator(`[data-fact-id="${FACT_ID}"]`).click();
  const factPanel = page.getByTestId('fact-panel');
  await expect(factPanel).toContainText('지진 안전');
  await expect(factPanel).toContainText('MOIS-QUAKE-01');

  // 생성·다단계 검증 실행(서버가 직접 생성 → 1차 규칙 → 2차 심판 → 필요 시 재생성)
  await page.getByTestId('generate-button').click();
  const result = page.getByTestId('run-result');
  await expect(result).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('final-action')).toContainText('검증 통과');
  await expect(page.getByTestId('final-action')).toContainText('교사 승인 대기');
  const rows = page.locator('[data-testid="attempt-table"] tbody tr');
  expect(await rows.count()).toBeGreaterThanOrEqual(1);
  await expect(rows.first()).toContainText('초');
  await expect(page.getByTestId('student-preview')).toBeVisible();
  await expect(page.getByTestId('approve-button')).toBeEnabled();
  await expect(page.getByTestId('approve-box')).toContainText('학생 2명');

  // 화면이 보여 준 실행 기록과 서버 기록이 같은지(교사 API)
  const runs = await json(await teacherApi.get('/api/teacher/pipeline/logs?limit=5'));
  approvedRun = runs.find((r) => r.factId === FACT_ID && r.approvalState === 'PENDING_TEACHER_APPROVAL');
  expect(approvedRun, '방금 만든 승인 대기 기록').toBeTruthy();
  expect(approvedRun.generatorAdapter).toBeTruthy();
  expect(approvedRun.crossAdapter).toBeTruthy();
  expect(approvedRun.attempts[0].candidate?.questionText).toBeTruthy();

  await assertAxeClean(page, '검증결과-승인대기');
  await result.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/02-검증결과-승인대기-1280x800.png` });
  await page.screenshot({ path: `${SHOTS}/02b-검증결과-전체페이지.png`, fullPage: true });

  // 원클릭 승인·출제
  await page.getByTestId('approve-button').click();
  await expect(page.getByTestId('approve-done')).toContainText('학생 2명의 활동에 이 문항이 들어갔습니다', { timeout: 15_000 });
  await expect(page.getByTestId('final-action')).toContainText('승인·출제함');
  await expect(page.getByTestId('approve-button')).toHaveCount(0);
  await assertAxeClean(page, '승인출제-완료');
  await page.getByTestId('approve-box').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/03-승인출제-완료-1280x800.png` });

  // 서버 확인: 학급 학생 2명 모두 safety-c<학급> 묶음을 받음
  const assignments = await json(await teacherApi.get(`/api/teacher/classrooms/${classroom.id}/assignments`));
  const safety = assignments.filter((a) => a.itemSetCode === `safety-c${classroom.id}`);
  expect(safety.map((a) => a.studentAlias).sort()).toEqual([...aliases].sort());

  // 같은 실행을 다시 승인하면 서버가 409 로 막음
  const again = await teacherApi.post(`/api/teacher/pipeline/runs/${approvedRun.id}/approve`, {
    data: { classroomId: classroom.id },
  });
  expect(again.status()).toBe(409);
  await context.close();
});

test('2. 학생이 student.html 에서 승인된 안전 문항을 열어 끝까지 푼다(영문 근거 코드 없음, 1024×768)', async ({ browser }) => {
  const run = await json(await teacherApi.get(`/api/teacher/pipeline/runs/${approvedRun.id}`));
  expect(run.approvalState).toBe('APPROVED');
  const context = await browser.newContext({ viewport: TABLET_1024 });
  const page = await context.newPage();
  // 학생 API 응답 본문을 모두 모은 뒤(끝까지 기다림) 정답 관련 키가 없는지 본다.
  const pendingBodies = [];
  page.on('response', (res) => {
    if (!res.url().startsWith(`${API}/api/student/`) || !res.ok()) return;
    pendingBodies.push(res.text().catch(() => ''));
  });

  await page.goto(`${STUDENT_URL}#/c/${classroom.joinCode}`);
  await page.getByTestId(`student-card-${aliases[0]}`).click();
  const card = page.getByTestId(`activity-safety-c${classroom.id}`);
  await expect(card).toBeVisible();
  await card.click();

  await expect(page.getByTestId('item-prompt')).toContainText(run.finalQuestionText.slice(0, 12));
  await expect(page.locator(`[data-image-tag="${run.finalImageTag}"]`)).toBeVisible();
  // 아동 화면에는 영문 근거 코드가 없다
  await expect(page.locator('.nb-safety-source')).toHaveCount(0);
  const bodyText = await page.locator('body').innerText();
  expect(bodyText).not.toContain('근거 기준');
  expect(bodyText).not.toMatch(/[A-Z]{3,}-[A-Z]+-\d{2}/);
  await assertZeroScroll(page, '학생-안전문항-1024');
  await assertAxeClean(page, '학생-안전문항');
  await page.screenshot({ path: `${SHOTS}/04-학생화면-승인문항-1024x768.png` });

  await page.getByTestId(`choice-${run.finalAnswerIndex}`).click();
  await page.getByTestId('btn-confirm').click();
  await expect(page.getByTestId('btn-next')).toContainText('마치기');
  await page.getByTestId('btn-next').click();
  await expect(page.getByTestId('finish-report')).toBeVisible();
  await page.getByRole('button', { name: '혼자서 했어요' }).click();
  await expect(page.getByTestId('finish-done')).toBeVisible();

  // 회차가 서버에 저장되었는지(교사 API), 학생 응답에 정답 키가 없는지
  const assignments = await json(await teacherApi.get(`/api/teacher/classrooms/${classroom.id}/assignments`));
  const mine = assignments.find((a) => a.itemSetCode === `safety-c${classroom.id}` && a.studentAlias === aliases[0]);
  expect(mine.sessions).toHaveLength(1);
  const detail = await json(await teacherApi.get(`/api/teacher/sessions/${mine.sessions[0].id}`));
  expect(detail.status).toBe('COMPLETED');
  expect(detail.items[0].status).toBe('CORRECT');
  const bodies = await Promise.all(pendingBodies);
  expect(bodies.length).toBeGreaterThan(0);
  // 제출 뒤 응답의 "correct"(방금 낸 답이 맞았는지)는 정답 사전 노출이 아니므로 뺀다. 정답 위치·값·이유 키만 본다.
  expect(bodies.join('\n')).not.toMatch(/"(answer\w*|ans|\w*answerIndex|correctIndex|correctOption\w*|correctAnswer\w*|rationale|finalRationale)"\s*:/i);
  await context.close();
});

test('3. 고장 주입 재생성 비교 + 폐기 문항 승인 잠김 + 학생 화면 열기·QR (1280×800)', async ({ browser }) => {
  // 자동 복구 없이 넣은 고장 → 폐기 기록(화면에서 승인 잠김을 확인)
  const discarded = await json(
    await teacherApi.post('/api/teacher/pipeline/fault-inject', {
      data: { faultType: 'RISKY_ANSWER_FLIP', autoRecover: false, maxRetries: 0 },
    }),
  );
  expect(discarded.finalAction).toBe('DISCARDED');
  // 화면 잠금과 별개로 서버도 폐기 실행 승인을 막는다
  const direct = await teacherApi.post(`/api/teacher/pipeline/runs/${discarded.id}/approve`, {
    data: { classroomId: classroom.id },
  });
  expect(direct.status()).toBe(409);

  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  await loginTeacherUi(page);

  // 고장 주입(자동 복구, 생활·안전 문항) → 시도 2회 이상, 처음/최종 후보 비교
  await page.locator('[data-fault="FACT_CONTRADICTION"]').click();
  await expect(page.getByTestId('run-result')).toBeVisible({ timeout: 30_000 });
  const rows = page.locator('[data-testid="attempt-table"] tbody tr');
  expect(await rows.count()).toBeGreaterThanOrEqual(2);
  await expect(rows.first()).toContainText('공식 근거와 모순됨');
  await expect(page.getByTestId('run-result')).toContainText('2차 심판(스텁)');
  await expect(page.getByTestId('run-result')).toContainText('처음 후보 (시도 1)');
  // 자동 복구로 승인 대기가 됐어도 고장 주입 문항은 학생에게 낼 수 없다(화면 잠금 + 서버 409)
  await expect(page.getByTestId('approve-button')).toBeDisabled();
  await expect(page.getByTestId('approve-box')).toContainText('고장 주입 시연으로 만든 문항은');
  const recovered = (await json(await teacherApi.get('/api/teacher/pipeline/logs?limit=3'))).find(
    (r) => r.faultType === 'FACT_CONTRADICTION' && r.approvalState === 'PENDING_TEACHER_APPROVAL',
  );
  const recoveredApprove = await teacherApi.post(`/api/teacher/pipeline/runs/${recovered.id}/approve`, {
    data: { classroomId: classroom.id },
  });
  expect(recoveredApprove.status()).toBe(409);
  await assertAxeClean(page, '고장주입-재생성');
  await page.getByTestId('run-result').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/05-고장주입-재생성전후비교-1280x800.png` });

  // 검증 기록 탭 → 폐기 기록 → 승인 잠김
  await page.getByRole('tab', { name: /검증 기록/ }).click();
  await page.locator(`[data-run-id="${discarded.id}"]`).click();
  await expect(page.getByTestId('final-action')).toContainText('폐기');
  await expect(page.getByTestId('approve-button')).toBeDisabled();
  await expect(page.getByTestId('approve-box')).toContainText('폐기된 문항이라 승인할 수 없습니다');
  await assertAxeClean(page, '폐기-승인잠김');
  await page.getByTestId('approve-box').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/06-폐기문항-승인잠김-1280x800.png` });

  // 학생 화면 열기(새 탭 주소)와 칠판 입장 보드(QR·큰 코드)
  const open = page.getByTestId('open-student');
  await expect(open).toHaveAttribute('target', '_blank');
  await expect(open).toHaveAttribute('href', new RegExp(`student\\.html#/c/${classroom.joinCode}$`));
  await page.getByRole('button', { name: '칠판 입장 보드' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img', { name: /학생 입장 QR 코드/ })).toBeVisible();
  await expect(dialog.getByTestId('board-code')).toHaveAttribute('aria-label', new RegExp(classroom.joinCode.split('').join(' ')));
  await assertAxeClean(page, '칠판 입장 보드');
  await page.screenshot({ path: `${SHOTS}/07-칠판입장보드-1280x800.png` });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await context.close();
});

test('4. 좁은 화면: 1024px 아이콘 메뉴, 360px 아래 메뉴에서도 가로로 깨지지 않는다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: TABLET_1024 });
  const page = await context.newPage();
  await loginTeacherUi(page);
  await page.locator(`[data-fact-id="${FACT_ID}"]`).click();
  const navBox = await page.locator('.ta-nav').boundingBox();
  expect(Math.round(navBox.width)).toBe(64);
  await assertNoHorizontalScroll(page, '1024');
  await assertAxeClean(page, '1024');
  await page.screenshot({ path: `${SHOTS}/08-검증출제-1024x768.png` });

  await page.setViewportSize({ width: 360, height: 740 });
  await assertNoHorizontalScroll(page, '360');
  await expect(page.getByRole('link', { name: '검증·출제' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/09-검증출제-360.png` });
  // 360 폭에서도 결과 화면이 깨지지 않고 접근성 위반이 없다
  await page.getByTestId('generate-button').click();
  await expect(page.getByTestId('run-result')).toBeVisible({ timeout: 90_000 });
  await assertNoHorizontalScroll(page, '360-결과');
  await assertAxeClean(page, '360-결과');
  await page.screenshot({ path: `${SHOTS}/09b-검증결과-360.png` });
  await context.close();
});
