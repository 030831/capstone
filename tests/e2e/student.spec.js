// 학생 앱(student.html) E2E 검증: npm run test:e2e:student
//
// 검증 항목(T4 통과 기준):
//  1) 학급 코드 입장 → 그림 카드 학생 선택 → PIN 4자리 숫자판 로그인
//  2) 기초 수학 문항(mult-가, mult-라 빈칸 3개): 결정론적 ItemPicture 합성 + 터치 세기 단서 + 2회 오답 도움말 + 정답
//  3) 검증 통과·교사 승인된 생활·안전 AI 문항: 68태그 닫힌 그림(SafetyPicture) + 단계별 시각 촉구(보기 줄이기 → 마지막 보기 강조) + 스스로 정답 선택 + 회차 기록 저장
//  4) 1024×768 및 1280×800 무스크롤(scrollHeight <= clientHeight, scrollWidth <= clientWidth), 옛 사이트 헤더·푸터 제거
//  5) @axe-core/playwright WCAG 2.0/2.1 AA 위반 0건
//  6) 모든 학생 API 응답에 answer/ans 키 0건, 화면 캡처 4장 저장(test-results/student/)
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';

test.skip(!process.env.STUDENT_E2E, '서버가 필요한 테스트입니다. npm run test:e2e:student 로 실행합니다.');
test.describe.configure({ mode: 'serial' });

const API = process.env.STUDENT_API || 'http://127.0.0.1:8080';
const BASE = process.env.STUDENT_BASE || 'http://127.0.0.1:4173';
const STUDENT_URL = `${BASE}/student.html`;
const SHOTS = 'test-results/student';
const TABLET_1024 = { width: 1024, height: 768 };
const TABLET_1280 = { width: 1280, height: 800 };
const TEACHER = { email: 'teacher@neulbom.kr', password: 'neulbom1234' };

const SEED = JSON.parse(
  readFileSync(
    new URL('../../server/src/main/resources/seed/mult_items.json', import.meta.url),
    'utf8',
  ),
);
const GA = SEED.filter((i) => i.set === '가' && !i.variant && i.dan == null)
  .sort((a, b) => a.idx - b.idx)
  .map((i) => ({ answers: i.blanks.map((b) => b.ans), options: i.blanks.map((b) => b.opts), help: i.help }));

// T3 Hold-out 실제 LLM 파이프라인 통과 문항(SAFE-QUAKE-01)
const SAFETY_CANDIDATE = {
  contentType: 'SAFETY_ITEM',
  factId: 'SAFE-QUAKE-01',
  questionText: '지진으로 땅이 흔들릴 때 실내에서 가장 먼저 해야 할 행동은 무엇일까요?',
  options: [
    '탁자 아래로 들어가 머리를 보호한다',
    '창문 가까이 서서 구경한다',
    '엘리베이터를 타고 내려간다',
  ],
  answerIndex: 0,
  imageTag: 'table_wood',
  rationale: '지진이 나면 먼저 탁자 아래로 들어가 머리를 보호해야 합니다.',
};

let teacherApi;
let classroom;
let studentAlias;
let pinAlias;
let safetySetCode;
const studentResponses = [];

async function json(res) {
  expect(res.ok(), `${res.url()} → ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

function findKeys(node, names, path = '$', found = []) {
  if (Array.isArray(node)) node.forEach((v, i) => findKeys(v, names, `${path}[${i}]`, found));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (names.includes(k.toLowerCase())) found.push(`${path}.${k}`);
      findKeys(v, names, `${path}.${k}`, found);
    }
  }
  return found;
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

async function assertNoOldSiteChrome(page) {
  await expect(page.locator('.site-header')).toHaveCount(0);
  await expect(page.locator('.site-footer')).toHaveCount(0);
}

async function assertAxeClean(page, label) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(
    result.violations,
    `${label} axe 위반: ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))}`,
  ).toEqual([]);
}

async function assertAllImagesLoaded(page) {
  const broken = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute('src')),
  );
  expect(broken, `깨진 그림: ${JSON.stringify(broken)}`).toEqual([]);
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
  classroom = await json(await teacherApi.post('/api/teacher/classrooms', { data: { name: `T4학생-${stamp}` } }));
  studentAlias = `별님-${stamp.slice(-4)}`;
  pinAlias = `하늘-${stamp.slice(-4)}`;

  const student = await json(
    await teacherApi.post(`/api/teacher/classrooms/${classroom.id}/students`, {
      data: { alias: studentAlias, avatar: 'rabbit' },
    }),
  );
  await json(
    await teacherApi.post(`/api/teacher/classrooms/${classroom.id}/students`, {
      data: { alias: pinAlias, avatar: 'bear', pin: '1234' },
    }),
  );

  // 1) 기초 수학(mult-가) 배정
  const sets = await json(await teacherApi.get('/api/teacher/item-sets'));
  const gaSet = sets.find((s) => s.code === 'mult-가');
  await json(
    await teacherApi.post('/api/teacher/assignments', {
      data: { itemSetId: gaSet.id, studentIds: [student.id] },
    }),
  );

  // 2) 생활·안전 AI 문항: 파이프라인 검증 통과 → 교사 최종 승인 → 같은 학생에게 배정
  safetySetCode = `safety-${stamp.slice(-6)}`;
  const verified = await json(
    await teacherApi.post('/api/teacher/pipeline/verify', { data: SAFETY_CANDIDATE }),
  );
  expect(verified.finalAction).toBe('PASSED');
  expect(verified.approvalState).toBe('PENDING_TEACHER_APPROVAL');

  const approved = await json(
    await teacherApi.post(`/api/teacher/pipeline/runs/${verified.id}/approve`, {
      data: { itemSetCode: safetySetCode },
    }),
  );
  expect(approved.approvalState).toBe('APPROVED');

  await json(
    await teacherApi.post('/api/teacher/assignments', {
      data: { itemSetId: approved.itemSetId, studentIds: [student.id] },
    }),
  );
});

test.afterAll(async () => {
  await teacherApi?.dispose();
});

test('1. 학급 코드 입장 → 그림 카드 학생 선택 → PIN 숫자판 로그인 및 접근성·무스크롤 통과', async ({ browser }) => {
  const context = await browser.newContext({ viewport: TABLET_1024 });
  const page = await context.newPage();
  page.on('response', async (res) => {
    if (!res.url().startsWith(`${API}/api/student/`) || !res.ok()) return;
    try {
      studentResponses.push({ url: res.url(), body: await res.json() });
    } catch {
      /* ignore */
    }
  });

  await page.goto(STUDENT_URL);
  await assertNoOldSiteChrome(page);
  await expect(page.getByRole('heading', { name: '학급 코드를 넣어 봅시다' })).toBeVisible();
  await assertZeroScroll(page, '학급코드-1024');
  await assertAxeClean(page, '학급코드');

  await page.locator('#student-join-code').fill(classroom.joinCode.toLowerCase());
  await expect(page.locator('#student-join-code')).toHaveValue(classroom.joinCode);
  await page.getByRole('button', { name: '다음' }).click();

  await expect(page.getByRole('heading', { name: '누가 공부하나요?' })).toBeVisible();
  await expect(page.getByTestId(`student-card-${studentAlias}`)).toBeVisible();
  await expect(page.getByTestId(`student-card-${pinAlias}`)).toBeVisible();
  await assertZeroScroll(page, '학생선택-1024');
  await assertAxeClean(page, '학생선택');
  await page.screenshot({ path: `${SHOTS}/01-학생선택-그림카드.png` });

  // PIN 있는 학생 선택 → 큰 숫자판으로 1234 입력
  await page.getByTestId(`student-card-${pinAlias}`).click();
  await expect(page.getByRole('heading', { name: new RegExp(pinAlias) })).toBeVisible();
  await assertZeroScroll(page, 'PIN-1024');
  await assertAxeClean(page, 'PIN');

  const pad = page.getByRole('group', { name: '비밀번호 숫자판' });
  await pad.getByRole('button', { name: '1', exact: true }).click();
  await pad.getByRole('button', { name: '2', exact: true }).click();
  await pad.getByRole('button', { name: '3', exact: true }).click();
  await pad.getByRole('button', { name: '4', exact: true }).click();
  await page.getByRole('button', { name: '들어가기' }).click();

  await expect(page.getByText('아직 받은 활동이 없습니다.')).toBeVisible();
  await assertZeroScroll(page, '빈활동-1024');
  await context.close();
});

test('2. 기초 수학 문항(ItemPicture 합성 + 세기 단서) & 승인된 생활·안전 AI 문항(시각 촉구 + 회차 저장) 통합 풀이', async ({ browser }) => {
  const context = await browser.newContext({ viewport: TABLET_1024 });
  const page = await context.newPage();
  page.on('response', async (res) => {
    if (!res.url().startsWith(`${API}/api/student/`) || !res.ok()) return;
    try {
      studentResponses.push({ url: res.url(), body: await res.json() });
    } catch {
      /* ignore */
    }
  });

  // 학급 코드 포함 주소로 바로 입장 → 학생 그림 카드 선택
  await page.goto(`${STUDENT_URL}#/c/${classroom.joinCode}`);
  await assertNoOldSiteChrome(page);
  await page.getByTestId(`student-card-${studentAlias}`).click();

  // 내 활동: 기초 수학 + 승인된 생활·안전 AI 활동 카드가 함께 보인다
  await expect(page.getByTestId('activity-mult-가')).toBeVisible();
  await expect(page.getByTestId(`activity-${safetySetCode}`)).toBeVisible();
  await assertAllImagesLoaded(page);
  await assertZeroScroll(page, '내활동-1024');
  await assertAxeClean(page, '내활동');
  await page.screenshot({ path: `${SHOTS}/02-내활동-수학과생활안전.png` });

  // ---------- (A) 기초 수학 문항(mult-가 1번) ----------
  await page.getByTestId('activity-mult-가').click();
  await expect(page.getByTestId('item-prompt')).toContainText('귤이 한 봉지에');
  await expect(page.getByTestId('btn-tts')).toBeVisible();
  await assertAllImagesLoaded(page);
  await assertZeroScroll(page, '수학문제-1024');
  await assertAxeClean(page, '수학문제');

  // 그림 묶음 터치 → 단계별 세기 단서 배지 표시
  await page.locator('[data-group="0"]').click();
  await page.locator('[data-group="1"]').click();
  await expect(page.locator('[data-group="0"] .nb-pic-badge')).toBeVisible();
  await expect(page.locator('[data-group="1"] .nb-pic-badge')).toBeVisible();

  const item0 = GA[0];
  const wrongs = item0.options[0].filter((v) => v !== item0.answers[0]);

  // 1회 오답 → 흐려짐 + 다시 해 봅시다
  await page.getByTestId(`choice-${wrongs[0]}`).click();
  await page.getByTestId('btn-confirm').click();
  await expect(page.getByTestId('feedback-bar')).toContainText('다시 해 봅시다.');
  await expect(page.getByTestId(`choice-${wrongs[0]}`)).toBeDisabled();

  // 2회 오답 → 서버 도움말 열림
  await page.getByTestId(`choice-${wrongs[1]}`).click();
  await page.getByTestId('btn-confirm').click();
  await expect(page.getByTestId('feedback-bar')).toContainText(item0.help[0]);

  // 정답 선택 → 확인 → 다음 버튼(같은 자리)
  await page.getByTestId(`choice-${item0.answers[0]}`).click();
  await page.getByTestId('btn-confirm').click();
  await expect(page.getByTestId('feedback-bar')).toContainText(`귤 ${item0.answers[0]}개를 찾았습니다.`);
  await expect(page.getByTestId('btn-next')).toBeVisible();
  await assertZeroScroll(page, '수학정답-1024');
  await page.screenshot({ path: `${SHOTS}/03-기초수학-문제화면-1024x768.png` });

  // 1280×800 에서도 무스크롤 검증
  await page.setViewportSize(TABLET_1280);
  await assertZeroScroll(page, '수학문제-1280');
  await page.setViewportSize(TABLET_1024);

  // 내 활동으로 복귀
  await page.getByRole('button', { name: '내 활동으로 나가기' }).click();
  await expect(page.getByTestId(`activity-${safetySetCode}`)).toBeVisible();

  // ---------- (B) 승인된 생활·안전 AI 문항 ----------
  await page.getByTestId(`activity-${safetySetCode}`).click();
  await expect(page.getByTestId('item-prompt')).toContainText('지진으로 땅이 흔들릴 때');
  await expect(page.locator('[data-image-tag="table_wood"]')).toBeVisible();
  await expect(page.getByTestId('btn-tts')).toBeVisible();
  await assertAllImagesLoaded(page);
  await assertZeroScroll(page, '생활안전-1024');
  await assertAxeClean(page, '생활안전-초기');

  // 1회 오답(보기 1) → 빨간 X/흔들기 없이 단계 1: 보기 줄이기
  await page.getByTestId('choice-1').click();
  await page.getByTestId('btn-confirm').click();
  await expect(page.getByTestId('choice-1')).toBeDisabled();
  await expect(page.getByTestId('choice-1')).toHaveAttribute('data-visual-cue', 'narrowed');
  await expect(page.getByTestId('feedback-bar')).toContainText('다시 해 봅시다.');

  // 2회 오답(보기 2) → 서버 도움말 + 단계 2: 마지막 남은 보기(0) 부드럽게 강조
  await page.getByTestId('choice-2').click();
  await page.getByTestId('btn-confirm').click();
  await expect(page.getByTestId('choice-2')).toBeDisabled();
  await expect(page.getByTestId('choice-0')).toHaveAttribute('data-visual-cue', 'highlight');
  await expect(page.getByTestId('choice-0')).toContainText('이 보기를 골라 봅시다');
  await expect(page.getByTestId('feedback-bar')).toContainText('탁자 아래');
  await assertZeroScroll(page, '생활안전-시각촉구-1024');
  await assertAxeClean(page, '생활안전-시각촉구');
  await page.screenshot({ path: `${SHOTS}/04-생활안전AI-시각촉구-1024x768.png` });

  // 1280×800 에서도 무스크롤 검증
  await page.setViewportSize(TABLET_1280);
  await assertZeroScroll(page, '생활안전-1280');
  await page.setViewportSize(TABLET_1024);

  // 학생이 강조된 보기를 스스로 선택 → 확인 → 마치기 → 혼자서 했어요
  await page.getByTestId('choice-0').click();
  await page.getByTestId('btn-confirm').click();
  await expect(page.getByTestId('btn-next')).toContainText('마치기');
  await page.getByTestId('btn-next').click();

  await expect(page.getByTestId('finish-report')).toBeVisible();
  await assertZeroScroll(page, '마치기-1024');
  await assertAxeClean(page, '마치기');
  await page.getByRole('button', { name: '혼자서 했어요' }).click();
  await expect(page.getByTestId('finish-done')).toBeVisible();

  // 서버 회차 기록 저장 확인(교사 API)
  const assignments = await json(
    await teacherApi.get(`/api/teacher/classrooms/${classroom.id}/assignments`),
  );
  const safetyAssign = assignments.find((a) => a.itemSetCode === safetySetCode);
  expect(safetyAssign.sessions).toHaveLength(1);
  const detail = await json(
    await teacherApi.get(`/api/teacher/sessions/${safetyAssign.sessions[0].id}`),
  );
  expect(detail.status).toBe('COMPLETED');
  expect(detail.selfReport).toBe('ALONE');
  expect(detail.items[0].status).toBe('CORRECT');
  expect(detail.items[0].wrongCount).toBe(2);
  expect(detail.items[0].hintOpened).toBe(true);

  await context.close();
});

test('3. 학생 응답 API 전체에 정답 키(answer/ans)가 사전 노출되지 않는다', async () => {
  expect(studentResponses.length).toBeGreaterThan(0);
  const sessionResponses = studentResponses.filter((r) => /\/sessions$/.test(r.url));
  expect(sessionResponses.length).toBeGreaterThanOrEqual(2);
  for (const r of studentResponses) {
    expect(findKeys(r.body, ['answer', 'ans']), r.url).toEqual([]);
  }
});
