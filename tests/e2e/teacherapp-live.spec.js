// 교사 앱 실시간 콘솔 End-to-End: npm run test:e2e:teacherapp (서버 8080 + 화면 4173 필요)
//
// 검증 항목(P3 · 에이전트 2)
//  1) 실시간 연결: "실시간 연결됨" 표시 뒤, 학생 API 로 회차를 시작하고 답을 내면 교사 오늘 화면이 3초 안에 바뀐다(10초 폴링보다 빠름)
//  2) 학생 미러링 드로어: 열린 채로 학생이 틀린 보기를 고르면 보기가 줄어드는 모양이 따라오고, 그 자리에서 도장 기록·관찰 메모 저장·삭제
//  3) 칠판 입장 보드: 큰 코드·QR·학생 그림 카드, Esc 로 닫힘
//  4) 4개 해상도(1440×900, 1280×800, 1024×768, 390×844) 캡처 + 가로 넘침 0 + 금지어 0 + axe 위반 0
//  5) 학급 설정: 이름 바꾸기, 입장 코드 다시 만들기(확인 단계에서 "이전 코드로는 더 이상 들어올 수 없습니다")
// 캡처: test-results/teacherapp-live/
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { json, seedTeacherapp, TEACHER } from './helpers/teacherappSeed.js';
import { selectClassroom } from './helpers/popoverSelect.js';

test.skip(!process.env.TEACHERAPP_E2E, '서버가 필요한 테스트입니다. npm run test:e2e:teacherapp 으로 실행합니다.');
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const API = process.env.PIPELINE_API || 'http://127.0.0.1:8080';
const BASE = process.env.PIPELINE_BASE || 'http://127.0.0.1:4173';
const TEACHER_URL = `${BASE}/teacher.html`;
const SHOTS = 'test-results/teacherapp-live';
const FORBIDDEN = ['%', '점수', '등급', '순위', '정답률', '레벨', '숙달', '통과', '미달', '우수', '미흡', '부족'];
const SIZES = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '390x844', width: 390, height: 844 },
];

let seed;
let gureum; // { ctx, assignmentId, itemSetId, answers: Map(itemId → [정답...]), session }
let reqSeq = 0;
const rid = () => `live-${Date.now().toString(36)}-${(reqSeq += 1)}`;

async function assertAxeClean(page, label) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(
    result.violations,
    `${label} axe 위반: ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 5).map((n) => n.target) })))}`,
  ).toEqual([]);
}

async function assertNoHorizontalScroll(page, label) {
  const m = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  expect(m.scrollWidth, `${label} 가로 넘침: ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.clientWidth);
}

/** 보이는 본문과 열린 드로어·보드에서 금지어를 찾는다. */
async function assertNoForbidden(page, label) {
  const texts = await page.evaluate(() =>
    [document.getElementById('ta-main'), ...document.querySelectorAll('[role="dialog"]')].filter(Boolean).map((el) => el.innerText),
  );
  const text = texts.join('\n');
  const hits = FORBIDDEN.filter((w) => text.includes(w));
  if (/\d\s*점(?![검선])/.test(text)) hits.push('N점');
  expect(hits, `${label} 금지어`).toEqual([]);
}

async function loginTeacher(page, hash = '#/today') {
  await page.goto(`${TEACHER_URL}${hash}`);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await page.getByLabel('이메일').fill(TEACHER.email);
  await page.getByLabel('비밀번호').fill(TEACHER.password);
  await page.getByRole('button', { name: '로그인' }).click();
  await selectClassroom(page, seed.classroom.id);
  await expect(page.locator('.ta-joincode .ta-code')).toHaveText(seed.classroom.joinCode);
  if (hash) await page.evaluate((h) => (window.location.hash = h), hash);
}

async function openPage(browser, viewport, hash = '#/today') {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await loginTeacher(page, hash);
  return { context, page };
}

/** 학생(구름)이 첫 문항에서 틀린 값을 하나 더 낸다. 이미 낸 값은 건너뛰고 정답이 아닌 값만 고른다. */
async function submitWrong(times = 1) {
  const s = gureum.session;
  const item = s.items[0];
  const correct = gureum.answers.get(item.itemId)[0];
  const blank = [...item.blanks].sort((a, b) => a.seq - b.seq)[0];
  const candidates = blank.options.filter((v) => v !== correct && !gureum.tried.includes(v));
  for (let i = 0; i < times; i += 1) {
    const value = candidates[i];
    expect(value, '틀린 보기가 남아 있어야 합니다').toBeDefined();
    await json(
      await gureum.ctx.post(`/api/student/sessions/${s.sessionId}/items/${item.itemId}/submissions`, {
        data: { blankSeq: blank.seq, value, tapCount: 0, clientRequestId: rid() },
      }),
    );
    gureum.tried.push(value);
  }
}

test.beforeAll(async ({ playwright }) => {
  mkdirSync(SHOTS, { recursive: true });
  seed = await seedTeacherapp(playwright, API);
  // 구름(받은 활동 없음)에게 mult-가 를 주고, 학생 앱과 같은 API 로 로그인만 해 둔다(회차는 시험 1에서 시작).
  const created = (
    await json(await seed.teacher.post('/api/teacher/assignments', { data: { itemSetId: seed.sets.ga.id, studentIds: [seed.students.gureum.id] } }))
  ).created;
  const anon = await playwright.request.newContext({ baseURL: API });
  const { accessToken } = await json(
    await anon.post('/api/auth/student/login', { data: { joinCode: seed.classroom.joinCode, studentId: seed.students.gureum.id, pin: '1234' } }),
  );
  await anon.dispose();
  const ctx = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } });
  const items = await json(await seed.teacher.get(`/api/teacher/item-sets/${seed.sets.ga.id}/items`));
  const answers = new Map(items.map((it) => [it.itemId, [...it.blanks].sort((a, b) => a.seq - b.seq).map((b) => b.answer)]));
  gureum = { ctx, assignmentId: created[0].id, itemSetId: seed.sets.ga.id, answers, session: null, tried: [] };
});

test.afterAll(async () => {
  await gureum?.ctx?.dispose();
  await seed?.teacher?.dispose();
});

test('1. 실시간 연결: 학생이 회차를 시작하고 답을 내면 오늘 화면이 3초 안에 바뀐다', async ({ browser }) => {
  const { context, page } = await openPage(browser, SIZES[1]);
  const note = page.getByTestId('today-refresh-note');
  await expect(note).toContainText('실시간 연결됨');
  await expect(note).toHaveAttribute('data-stream', 'live');
  const active = page.getByTestId('today-card-active').locator('.ta-card-value');
  const before = Number((await active.innerText()).match(/\d+/)[0]);

  // 화면에는 10초 새로 고침이 돌지 않는다. 학생 API 로 회차를 시작하면 신호만으로 숫자가 바뀐다.
  const t0 = Date.now();
  gureum.session = await json(await gureum.ctx.post(`/api/student/assignments/${gureum.assignmentId}/sessions`));
  await expect(active).toHaveText(new RegExp(`^${before + 1}`), { timeout: 3000 });
  const row = page.locator(`[data-testid="live-row"][data-student-id="${seed.students.gureum.id}"]`);
  await expect(row.getByTestId('live-stamp').first()).toBeVisible({ timeout: 3000 });
  const startedMs = Date.now() - t0;
  expect(startedMs, `회차 시작이 화면에 닿기까지 ${startedMs}ms`).toBeLessThan(3000);

  // 답을 내면(틀린 보기) 도장 줄의 지금 문항 상태가 바뀐다
  const t1 = Date.now();
  await submitWrong(1);
  await expect(row.locator('.hs.is-current')).toHaveAttribute('data-stamp', /.+/);
  await expect
    .poll(async () => (await row.innerText()).length, { timeout: 3000 })
    .toBeGreaterThan(0);
  expect(Date.now() - t1).toBeLessThan(3000);
  await page.screenshot({ path: `${SHOTS}/01-실시간-오늘-1280x800.png` });
  await context.close();
});

test('2. 학생 미러링 드로어: 보기 줄어듦이 따라오고, 도장·메모를 그 자리에서 기록한다', async ({ browser }) => {
  const { context, page } = await openPage(browser, SIZES[1]);
  const row = page.locator(`[data-testid="live-row"][data-student-id="${seed.students.gureum.id}"]`);
  await row.getByTestId('open-student-drawer').click();
  const drawer = page.getByTestId('student-live-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByTestId('mirror-screen')).toBeVisible();
  await expect(drawer).toContainText('구름');
  const tried = drawer.locator('[data-testid="mirror-option"][data-state="tried"]');
  await expect(tried).toHaveCount(1);

  // 열린 채로 학생이 한 번 더 틀리면 줄어든 보기가 하나 더 늘어난다(신호 → 그 학생 화면만 다시 읽음)
  await submitWrong(1);
  await expect(tried).toHaveCount(2, { timeout: 3000 });
  await expect(drawer.getByTestId('drawer-stage')).toBeVisible();
  await page.waitForTimeout(400);
  await assertAxeClean(page, '드로어');
  await page.screenshot({ path: `${SHOTS}/02-드로어-미러링-1280x800.png` });

  // 도장: 말로 안내함 → 지금 문항 도장이 말로 바뀐다
  await drawer.getByTestId('drawer-support-VERBAL').click();
  await expect(page.getByText(/말로 안내함을 기록했습니다/).first()).toBeVisible();
  await expect(drawer.locator('[data-testid="drawer-stamp"].is-current')).toHaveAttribute('data-stamp', /^말-/);

  // 메모: 저장 → 목록에 나타남 → 지우기
  const text = `손가락으로 짚으며 읽었습니다 ${Date.now().toString(36)}`;
  await drawer.getByLabel('관찰 메모').fill(text);
  await expect(drawer).toContainText(/\d+ \/ 200자/);
  await drawer.getByTestId('drawer-note-save').click();
  const noteRow = drawer.getByTestId('drawer-note').filter({ hasText: text });
  await expect(noteRow).toBeVisible();
  await noteRow.getByRole('button', { name: /메모 지우기/ }).click();
  await expect(noteRow).toHaveCount(0);

  // 학생 기록 전체 보기 링크
  await expect(drawer.getByRole('link', { name: '학생 기록 전체 보기' })).toHaveAttribute('href', `#/students/${seed.students.gureum.id}`);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await context.close();
});

test('3. 칠판 입장 보드: 큰 코드·QR·학생 그림 카드, Esc 로 닫힘', async ({ browser }) => {
  const { context, page } = await openPage(browser, SIZES[0]);
  await page.getByTestId('open-join-board').click();
  const board = page.getByTestId('join-board');
  await expect(board).toBeVisible();
  await expect(board.getByTestId('board-code')).toHaveAttribute('aria-label', new RegExp(seed.classroom.joinCode.split('').join(' ')));
  await expect(board.getByTestId('board-qr')).toBeVisible();
  await expect(board.getByTestId('board-student')).toHaveCount(4);
  await expect(board).toContainText('코드를 입력하거나 QR을 찍습니다');
  // 코드가 멀리서 읽히도록 충분히 크다(1440×900 에서 글자 높이 100px 이상)
  const box = await board.getByTestId('board-code').boundingBox();
  expect(box.height).toBeGreaterThan(100);
  await page.waitForTimeout(300);
  await assertAxeClean(page, '칠판 입장 보드');
  await page.screenshot({ path: `${SHOTS}/03-칠판입장보드-1440x900.png` });
  // 포커스는 보드 안에서만 돈다
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="join-board"]')))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(board).toBeHidden();
  await expect(page.getByTestId('open-join-board')).toBeFocused();
  await context.close();
});

test('4. 네 해상도 캡처 · 가로 넘침 0 · 금지어 0 · axe 위반 0', async ({ browser }) => {
  for (const size of SIZES) {
    const { context, page } = await openPage(browser, { width: size.width, height: size.height });
    await expect(page.getByTestId('live-row').first()).toBeVisible();
    await expect(page.getByTestId('today-refresh-note')).toContainText(/실시간 연결됨|10초마다 새로 고침 중/);
    await page.waitForTimeout(400);
    await assertNoHorizontalScroll(page, `오늘-${size.name}`);
    await assertNoForbidden(page, `오늘-${size.name}`);
    await assertAxeClean(page, `오늘-${size.name}`);
    await page.screenshot({ path: `${SHOTS}/04-오늘-${size.name}.png` });

    await page.getByTestId('open-student-drawer').first().click();
    await expect(page.getByTestId('student-live-drawer')).toBeVisible();
    await page.waitForTimeout(600);
    await assertNoForbidden(page, `드로어-${size.name}`);
    await assertAxeClean(page, `드로어-${size.name}`);
    await page.screenshot({ path: `${SHOTS}/04-드로어-${size.name}.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('student-live-drawer')).toBeHidden();

    await page.getByTestId('open-join-board').click();
    await expect(page.getByTestId('board-qr')).toBeVisible();
    await page.waitForTimeout(300);
    await assertAxeClean(page, `보드-${size.name}`);
    await page.screenshot({ path: `${SHOTS}/04-보드-${size.name}.png` });
    await page.keyboard.press('Escape');

    await page.getByTestId('open-classroom-settings').click();
    await expect(page.getByRole('dialog', { name: '학급 설정' })).toBeVisible();
    await assertAxeClean(page, `설정-${size.name}`);
    await page.screenshot({ path: `${SHOTS}/04-설정-${size.name}.png` });
    await page.keyboard.press('Escape');
    await context.close();
  }
});

test('5. 학급 설정: 이름 바꾸기, 입장 코드 다시 만들기(확인 단계)', async ({ browser }) => {
  const { context, page } = await openPage(browser, SIZES[1]);
  const oldCode = seed.classroom.joinCode;
  await page.getByTestId('open-classroom-settings').click();
  const dialog = page.getByRole('dialog', { name: '학급 설정' });
  await expect(dialog).toBeVisible();

  const newName = `실시간반-${Date.now().toString(36).slice(-4)}`;
  await dialog.getByLabel('학급 이름').fill(newName);
  await dialog.getByTestId('settings-rename').click();
  await expect(dialog.getByTestId('settings-rename-ok')).toContainText('바꿨습니다');
  await expect(page.locator('#ta-classroom')).toContainText(newName);

  // 확인 단계: 그대로 두면 코드는 그대로
  await dialog.getByTestId('settings-rotate').click();
  await expect(dialog.getByTestId('settings-confirm')).toContainText('이전 코드로는 더 이상 들어올 수 없습니다');
  await page.screenshot({ path: `${SHOTS}/05-설정-코드재발급-확인-1280x800.png` });
  await dialog.getByRole('button', { name: '그대로 두기' }).click();
  await expect(dialog.getByTestId('settings-code')).toHaveText(oldCode);

  // 새 코드 만들기 → 위 줄 코드도 바뀐다. 이전 코드로는 학생이 들어올 수 없다.
  await dialog.getByTestId('settings-rotate').click();
  await dialog.getByTestId('settings-rotate-confirm').click();
  await expect(dialog.getByTestId('settings-rotate-ok')).toContainText('이전 코드로는 더 이상 들어올 수 없습니다');
  const newCode = (await dialog.getByTestId('settings-code').innerText()).trim();
  expect(newCode).not.toBe(oldCode);
  await expect(page.locator('.ta-joincode .ta-code')).toHaveText(newCode);
  await assertAxeClean(page, '학급설정-재발급후');
  await page.screenshot({ path: `${SHOTS}/05-설정-코드재발급-후-1280x800.png` });
  await page.keyboard.press('Escape');

  const anon = await page.context().request;
  const old = await anon.post(`${API}/api/auth/student/login`, { data: { joinCode: oldCode, studentId: seed.students.gureum.id, pin: '1234' } });
  expect(old.ok(), '이전 코드로는 로그인할 수 없어야 합니다').toBeFalsy();
  seed.classroom.joinCode = newCode;
  await context.close();
});
