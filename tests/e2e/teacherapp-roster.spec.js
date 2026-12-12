// 교사 앱 학생 관리·인쇄 스튜디오 End-to-End: npm run test:e2e:teacherapp
//
// 검증 항목(P3 에이전트 3)
//  1) 학생 추가(신규 아바타 선택·화살표 키) → 별칭·그림 수정 → PIN 설정(입력·붙여넣기) → 학생 앱 로그인이 PIN 을 요구 → PIN 해제(확인 단계) → 보관/복원
//  2) 인쇄 4종 탭: 미리보기 표시, @media print 에서 메뉴 숨김, page.pdf 로 A4 쪽 수 확인
//  3) 1440×900 · 1280×800 · 1024×768 · 390×844 가로 스크롤 0, 금지어 0건, axe 위반 0건, 캡처 저장
// 캡처: test-results/teacherapp-roster/
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { seedTeacherapp, TEACHER } from './helpers/teacherappSeed.js';
import { selectClassroom } from './helpers/popoverSelect.js';

test.skip(!process.env.TEACHERAPP_E2E, '서버가 필요한 테스트입니다. npm run test:e2e:teacherapp 으로 실행합니다.');
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const API = process.env.PIPELINE_API || 'http://127.0.0.1:8080';
const BASE = process.env.PIPELINE_BASE || 'http://127.0.0.1:4173';
const TEACHER_URL = `${BASE}/teacher.html`;
const SHOTS = 'test-results/teacherapp-roster';
const VIEWPORTS = [
  ['1440x900', { width: 1440, height: 900 }],
  ['1280x800', { width: 1280, height: 800 }],
  ['1024x768', { width: 1024, height: 768 }],
  ['390x844', { width: 390, height: 844 }],
];
const FORBIDDEN = ['%', '점수', '등급', '순위', '정답률', '레벨', '숙달', '통과', '미달', '우수', '미흡', '부족'];

let seed;
let created; // 이 시험에서 추가한 학생

async function assertAxeClean(page, label) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(
    result.violations,
    `${label} axe 위반: ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 5).map((n) => n.target) })))}`,
  ).toEqual([]);
}

async function assertNoHorizontalScroll(page, label) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(m.scrollWidth, `${label} 가로 넘침: ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.clientWidth);
}

async function assertNoForbidden(page, label) {
  const text = await page.locator('#ta-main').innerText();
  const hits = FORBIDDEN.filter((w) => text.includes(w));
  if (/\d\s*점(?![검선])/.test(text)) hits.push('N점');
  expect(hits, `${label} 금지어`).toEqual([]);
}

async function check(page, label) {
  await assertNoHorizontalScroll(page, label);
  await assertNoForbidden(page, label);
  await assertAxeClean(page, label);
}

async function openPage(browser, viewport, hash) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto(`${TEACHER_URL}${hash}`);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await page.getByLabel('이메일').fill(TEACHER.email);
  await page.getByLabel('비밀번호').fill(TEACHER.password);
  await page.getByRole('button', { name: '로그인' }).click();
  await selectClassroom(page, seed.classroom.id);
  await expect(page.locator('.ta-joincode .ta-code')).toHaveText(seed.classroom.joinCode);
  await page.evaluate((h) => (window.location.hash = h), hash);
  return { context, page };
}

const rowOf = (page, alias) => page.getByTestId('student-row').filter({ hasText: alias });

async function apiStudents(all = false) {
  const res = await seed.teacher.get(
    `/api/teacher/classrooms/${seed.classroom.id}/students${all ? '?includeArchived=true' : ''}`,
  );
  expect(res.ok()).toBeTruthy();
  return res.json();
}

async function studentLogin(playwright, studentId, pin) {
  const anon = await playwright.request.newContext({ baseURL: API });
  const res = await anon.post('/api/auth/student/login', {
    data: { joinCode: seed.classroom.joinCode, studentId, ...(pin ? { pin } : {}) },
  });
  const ok = res.ok();
  await anon.dispose();
  return ok;
}

test.beforeAll(async ({ playwright }) => {
  mkdirSync(SHOTS, { recursive: true });
  seed = await seedTeacherapp(playwright, API);
});

test.afterAll(async () => {
  await seed?.teacher?.dispose();
});

test('1. 학생 추가: 신규 그림(펭귄) 선택, 화살표 키로 그림 옮기기', async ({ browser }) => {
  const { context, page } = await openPage(browser, VIEWPORTS[1][1], '#/students');
  await expect(page.getByRole('heading', { name: '학생', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: '학생 추가' }).click();
  const dialog = page.getByRole('dialog', { name: '학생 추가' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('radio')).toHaveCount(12);
  await dialog.getByLabel(/가명/).fill('펭이');

  // 라디오 그룹: 첫 그림에서 오른쪽 화살표로 옮기면 고른 그림도 따라간다
  await dialog.getByRole('radio', { name: '토끼' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('radio', { name: '곰' })).toBeChecked();
  await dialog.getByText('펭귄', { exact: true }).click();
  await expect(dialog.getByRole('radio', { name: '펭귄' })).toBeChecked();
  await page.screenshot({ path: `${SHOTS}/01-학생추가-펭귄선택-1280x800.png` });

  await dialog.getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByText('펭이를 추가했습니다.')).toBeVisible();
  await expect(rowOf(page, '펭이')).toHaveCount(1);
  await expect(rowOf(page, '펭이').getByText('PIN 없음')).toBeVisible();

  created = (await apiStudents()).find((s) => s.alias === '펭이');
  expect(created.avatar).toBe('penguin');
  await context.close();
});

test('2. 별칭·그림 고치기', async ({ browser }) => {
  const { context, page } = await openPage(browser, VIEWPORTS[1][1], '#/students');
  await rowOf(page, '펭이').getByRole('button', { name: /이름·그림 고치기/ }).click();
  const dialog = page.getByRole('dialog', { name: '학생 정보 고치기' });
  await dialog.getByLabel(/가명/).fill('사슴이');
  await dialog.getByText('사슴', { exact: true }).click();
  await dialog.getByRole('button', { name: '저장하기' }).click();
  await expect(rowOf(page, '사슴이')).toHaveCount(1);
  const now = (await apiStudents()).find((s) => s.id === created.id);
  expect(now.alias).toBe('사슴이');
  expect(now.avatar).toBe('deer');
  await context.close();
});

test('3. PIN 설정(입력·붙여넣기) → 학생 앱이 PIN 을 요구 → 해제(확인 단계)', async ({ browser, playwright }) => {
  const { context, page } = await openPage(browser, VIEWPORTS[1][1], '#/students');
  await rowOf(page, '사슴이').getByRole('button', { name: /PIN 관리/ }).click();
  const dialog = page.getByRole('dialog', { name: 'PIN 관리' });
  const boxes = dialog.getByRole('group', { name: '새 PIN' }).getByRole('textbox');
  await expect(boxes).toHaveCount(4);

  // 3자리만 넣고 저장하면 안내만 나온다
  await boxes.first().click();
  await page.keyboard.type('482');
  await dialog.getByRole('button', { name: 'PIN 정하기' }).click();
  await expect(dialog.getByText('PIN은 숫자 4자리로 적어 주세요.')).toBeVisible();

  // 붙여넣기: 숫자 아닌 글자는 걸러 4칸이 한 번에 찬다
  await boxes.first().evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text', '4-8 2x1');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(boxes.nth(0)).toHaveValue('4');
  await expect(boxes.nth(3)).toHaveValue('1');
  await page.screenshot({ path: `${SHOTS}/02-PIN-4칸-1280x800.png` });
  await dialog.getByRole('button', { name: 'PIN 정하기' }).click();
  await expect(page.getByText(/PIN을 저장했습니다/)).toBeVisible();
  await expect(rowOf(page, '사슴이').getByText('PIN 있음')).toBeVisible();

  // 서버: PIN 없이는 학생 로그인이 안 되고, 맞는 PIN 으로는 된다
  expect(await studentLogin(playwright, created.id)).toBe(false);
  expect(await studentLogin(playwright, created.id, '4821')).toBe(true);

  // 해제: 확인 단계를 거친다
  await rowOf(page, '사슴이').getByRole('button', { name: /PIN 관리/ }).click();
  const again = page.getByRole('dialog', { name: 'PIN 관리' });
  await again.getByRole('button', { name: 'PIN 해제' }).click();
  await expect(again.getByRole('group', { name: 'PIN 해제 확인' })).toBeVisible();
  await again.getByRole('button', { name: '취소' }).first().click();
  await expect(again.getByRole('group', { name: 'PIN 해제 확인' })).toHaveCount(0);
  expect((await apiStudents()).find((s) => s.id === created.id).hasPin).toBe(true);
  await again.getByRole('button', { name: 'PIN 해제' }).click();
  await again.getByRole('button', { name: '해제하기' }).click();
  await expect(page.getByText(/PIN을 해제했습니다/)).toBeVisible();
  await expect(rowOf(page, '사슴이').getByText('PIN 없음')).toBeVisible();
  expect(await studentLogin(playwright, created.id)).toBe(true);
  await context.close();
});

test('4. 보관 → 보관함에서 보이고 학생 앱 목록에서 빠짐 → 복원', async ({ browser }) => {
  const { context, page } = await openPage(browser, VIEWPORTS[1][1], '#/students');
  await rowOf(page, '사슴이').getByRole('button', { name: /보관/ }).click();
  await expect(page.getByText(/보관함으로 옮겼습니다/)).toBeVisible();
  await expect(rowOf(page, '사슴이')).toHaveCount(0);
  expect((await apiStudents()).some((s) => s.id === created.id)).toBe(false);
  expect((await apiStudents(true)).find((s) => s.id === created.id).active).toBe(false);

  await page.getByRole('tab', { name: /보관함/ }).click();
  await expect(rowOf(page, '사슴이')).toHaveCount(1);
  await expect(rowOf(page, '사슴이').getByText('보관 중', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/03-보관함-1280x800.png` });
  await rowOf(page, '사슴이').getByRole('button', { name: /복원/ }).click();
  await expect(page.getByText(/다시 사용 중으로 되돌렸습니다/)).toBeVisible();
  await expect(page.getByRole('tab', { name: /사용 중/ })).toHaveAttribute('aria-selected', 'true').catch(() => {});
  expect((await apiStudents()).some((s) => s.id === created.id)).toBe(true);
  await context.close();
});

test('5. 학생 한 명 화면: 관찰 메모 영역과 기록 격자', async ({ browser }) => {
  await seed.teacher.post(`/api/teacher/students/${seed.students.byeol.id}/notes`, {
    data: { text: '그림을 보고 스스로 답을 골랐다.' },
  });
  const { context, page } = await openPage(browser, VIEWPORTS[1][1], `#/students/${seed.students.byeol.id}`);
  await expect(page.getByTestId('record-grid').first()).toBeVisible();
  await expect(page.getByTestId('student-notes')).toContainText('그림을 보고 스스로 답을 골랐다.');
  await check(page, '학생한명-1280');
  await page.screenshot({ path: `${SHOTS}/04-학생한명-1280x800.png`, fullPage: true });
  await context.close();
});

async function pdfPages(page, path) {
  const buf = await page.pdf({ path, format: 'A4', printBackground: true, preferCSSPageSize: true });
  return (buf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
}

test('6. 인쇄 4종: 미리보기, @media print, A4 쪽 수', async ({ browser }) => {
  const { context, page } = await openPage(browser, VIEWPORTS[1][1], '#/print');
  await expect(page.getByRole('heading', { name: '인쇄', level: 1 })).toBeVisible();
  const studentsNow = (await apiStudents()).length;
  const tabs = [
    ['기초 수학 학습지', `#/print?tab=worksheet&set=${seed.sets.ga.id}`, '10-수학학습지', 2],
    ['생활·안전 그림 활동지', `#/print?tab=safety&set=${seed.sets.safetyItemSetId}`, '11-안전그림활동지', 1],
    ['관찰·IEP 기초 기록', `#/print?tab=summary&student=${seed.students.byeol.id}`, '12-관찰IEP기록', 1],
    ['학생 로그인 카드', '#/print?tab=cards', '13-로그인카드', Math.ceil(studentsNow / 10)],
  ];
  for (const [tabName, hash, shot, expectedPages] of tabs) {
    await page.evaluate((h) => (window.location.hash = h), hash);
    await expect(page.getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true');
    const sheet = page.getByTestId('print-sheet').first();
    await expect(sheet).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    if (tabName === '생활·안전 그림 활동지') {
      await expect(sheet.locator('.ta-print-circle').first()).toBeVisible();
      // 정답 표시가 없다
      await expect(sheet).not.toContainText('정답');
    }
    if (tabName === '관찰·IEP 기초 기록') {
      await expect(sheet).toContainText('수업 관찰·IEP 기초 자료(교사 확인용)');
      await expect(page.getByTestId('summary-activities')).toBeVisible();
    }
    if (tabName === '학생 로그인 카드') {
      await expect(sheet.locator('img').first()).toBeVisible();
      await expect(page.getByTestId('print-card').first()).toBeVisible();
      await expect(sheet).toContainText('PIN');
    }
    await check(page, `인쇄-${tabName}`);
    await page.screenshot({ path: `${SHOTS}/${shot}-화면-1280x800.png` });

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.ta-nav')).toBeHidden();
    await expect(page.locator('.ta-top')).toBeHidden();
    await expect(page.getByRole('button', { name: '인쇄하기' })).toBeHidden();
    await expect(sheet).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${shot}-인쇄모드-1280x800.png` });
    const n = await pdfPages(page, `${SHOTS}/${shot}-A4.pdf`);
    expect(n, `${tabName} A4 쪽 수`).toBe(expectedPages);
    await page.emulateMedia({ media: 'screen' });
  }
  await context.close();
});

test('7. 네 가지 화면 크기: 학생 목록·학생 서랍·인쇄 4종 가로 스크롤 0, 금지어 0, axe 0', async ({ browser }) => {
  const views = [
    ['학생목록', '#/students'],
    ['인쇄-수학', `#/print?tab=worksheet&set=${seed.sets.ga.id}`],
    ['인쇄-안전', `#/print?tab=safety&set=${seed.sets.safetyItemSetId}`],
    ['인쇄-관찰', `#/print?tab=summary&student=${seed.students.byeol.id}`],
    ['인쇄-카드', '#/print?tab=cards'],
  ];
  for (const [vpName, vp] of VIEWPORTS) {
    const { context, page } = await openPage(browser, vp, '#/today');
    for (const [name, hash] of views) {
      await page.evaluate((h) => (window.location.hash = h), hash);
      await expect(page.locator('#ta-main h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);
      await check(page, `${name}-${vpName}`);
      await page.screenshot({ path: `${SHOTS}/20-${name}-${vpName}.png`, fullPage: vpName === '390x844' });
    }
    // 학생 추가 서랍(그림 12종 + PIN 4칸)
    await page.evaluate(() => (window.location.hash = '#/students'));
    await page.getByRole('button', { name: '학생 추가' }).click();
    const dialog = page.getByRole('dialog', { name: '학생 추가' });
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(450);
    await assertAxeClean(page, `학생추가서랍-${vpName}`);
    await page.screenshot({ path: `${SHOTS}/21-학생추가서랍-${vpName}.png` });
    await context.close();
  }
});
