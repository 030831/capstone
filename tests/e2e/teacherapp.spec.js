// 교사 앱 오늘·학생·회차·활동·인쇄 End-to-End: npm run test:e2e:teacherapp
//
// 검증 항목(S2 / T6 통과 기준)
//  1) 오늘(수업 중): 살펴볼 것 N(화면 도움말이 열린 채 풀이 중인 학생이 맨 위 + 귤색 띠), 도장 팝오버 원클릭 저장
//  2) 학생: 기록 격자에서 같은 문항이 "말 → 혼"으로 세로로 바뀜, 기준 정하기·고치기·없애기, 종이로 푼 결과 넣기(Tab 연속 입력)
//  3) 회차 상세: 학생이 본 그림, 시간순 낸 답, 생활·안전 문항은 보기 문장(숫자 0·1 노출 없음), SummaryChecker 를 거친 요약 문장 + 근거 칩 포커스
//  4) 활동: 기초 수학·생활·안전 선반, 문항 미리보기, 학생 골라 활동 주기
//  5) 인쇄: 기초 수학 학습지·학생 로그인 카드(10명/장, QR)·관찰·IEP 기초 기록, @media print 에서 메뉴가 사라지고 A4 PDF 로 나옴
//  6) 1280×800·1024×768 문서 가로 스크롤 0px, 360×740 무깨짐, 금지어 0건, @axe-core/playwright 위반 0건
//  7) 학생 앱 끊김 복구: 보내기 실패 시 "보내지 못했습니다" + "다시 보내기"로 다시 보내면 이어서 풀림
// 캡처: test-results/teacherapp/
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { seedTeacherapp, TEACHER } from './helpers/teacherappSeed.js';
import { selectClassroom } from './helpers/popoverSelect.js';

test.skip(!process.env.TEACHERAPP_E2E, '서버가 필요한 테스트입니다. npm run test:e2e:teacherapp 으로 실행합니다.');
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const API = process.env.PIPELINE_API || 'http://127.0.0.1:8080';
const BASE = process.env.PIPELINE_BASE || 'http://127.0.0.1:4173';
const TEACHER_URL = `${BASE}/teacher.html`;
const STUDENT_URL = `${BASE}/student.html`;
const SHOTS = 'test-results/teacherapp';
const DESKTOP = { width: 1280, height: 800 };
const TABLET = { width: 1024, height: 768 };
const PHONE = { width: 360, height: 740 };
const FORBIDDEN = ['%', '점수', '등급', '순위', '정답률', '레벨', '숙달', '통과', '미달', '우수', '미흡', '부족'];

let seed;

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

/** 화면에 보이는 본문(#ta-main)에서 금지어를 찾는다. 수 뒤의 "점"도 본다. */
async function assertNoForbidden(page, label) {
  const text = await page.locator('#ta-main').innerText();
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

async function openPage(browser, viewport, hash) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await loginTeacher(page, hash);
  return { context, page };
}

async function check(page, label, { axe = true } = {}) {
  await assertNoHorizontalScroll(page, label);
  await assertNoForbidden(page, label);
  if (axe) await assertAxeClean(page, label);
}

test.beforeAll(async ({ playwright }) => {
  mkdirSync(SHOTS, { recursive: true });
  seed = await seedTeacherapp(playwright, API);
});

test.afterAll(async () => {
  await seed?.teacher?.dispose();
});

test('1. 오늘(수업 중): 살펴볼 것이 맨 위 + 도장 팝오버 원클릭 저장 (1280×800)', async ({ browser }) => {
  const { context, page } = await openPage(browser, DESKTOP, '#/today');
  await expect(page.getByRole('heading', { name: '오늘', level: 1 })).toBeVisible();
  // 요약 카드 4장: 살펴볼 학생 1명(귤색), 오늘 마친 회차·승인 대기는 서버 요약 값
  await expect(page.getByTestId('today-card-look').locator('.ta-card-value')).toHaveText(/^1/);
  await expect(page.getByTestId('today-card-look')).toContainText('지금 살펴볼 학생');
  for (const key of ['active', 'done', 'approvals']) await expect(page.getByTestId(`today-card-${key}`)).toBeVisible();
  // 연결 상태: 실시간 연결이 되면 "실시간 연결됨", 아니면 10초 새로 고침으로 지낸다(둘 중 하나가 항상 보인다)
  await expect(page.getByTestId('today-refresh-note')).toContainText(/실시간 연결됨|10초마다 새로 고침 중/);

  const rows = page.getByTestId('live-row');
  await expect(rows).toHaveCount(4);
  const first = rows.first();
  await expect(first).toHaveAttribute('data-student-id', String(seed.students.byeol.id));
  await expect(first).toHaveAttribute('data-look', 'true');
  await expect(first).toContainText('화면 도움말');
  // 귤색 띠는 살펴볼 것 줄에만
  const lookCount = await page.locator('[data-testid="live-row"][data-look="true"]').count();
  expect(lookCount).toBe(1);
  await page.waitForTimeout(400);
  await check(page, '오늘-1280');
  await page.screenshot({ path: `${SHOTS}/01-오늘-살펴볼것-1280x800.png` });

  // 지금 푸는 문항(나3) 도장 → 팝오버: 학생이 본 그림, 낸 답, 원클릭 저장
  const currentStamp = first.locator('.hs.is-current');
  await currentStamp.click();
  const pop = page.getByTestId('stamp-popover');
  await expect(pop).toBeVisible();
  for (const name of ['혼자 풂', '말로 안내함', '시범을 보임', '기록 없음']) {
    await expect(pop.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await expect(pop.locator('svg, img').first()).toBeVisible();
  await page.waitForTimeout(300);
  await assertAxeClean(page, '오늘-팝오버');
  await page.screenshot({ path: `${SHOTS}/02-오늘-도장팝오버-1280x800.png` });

  await pop.getByRole('button', { name: '시범을 보임', exact: true }).click();
  await expect(pop).toBeHidden();
  await expect(page.getByText(/시범을 보임을 기록했습니다/)).toBeVisible();
  await expect(first.locator('.hs.is-current')).toHaveAttribute('data-stamp', /^시-/);
  await expect(currentStamp).toBeFocused();

  // Esc 로 닫기 → 포커스가 도장으로 돌아옴
  await currentStamp.click();
  await expect(pop).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pop).toBeHidden();
  await expect(currentStamp).toBeFocused();
  await context.close();
});

test('2. 오늘: 1024×768 무가로스크롤, 360×740 무깨짐', async ({ browser }) => {
  for (const [vp, name] of [
    [TABLET, '1024x768'],
    [PHONE, '360x740'],
  ]) {
    const { context, page } = await openPage(browser, vp, '#/today');
    await expect(page.getByTestId('live-row').first()).toBeVisible();
    await page.waitForTimeout(400);
    await check(page, `오늘-${name}`);
    await page.screenshot({ path: `${SHOTS}/03-오늘-${name}.png`, fullPage: name === '360x740' });
    await context.close();
  }
});

test('3. 학생 목록 + 학생 추가', async ({ browser }) => {
  const { context, page } = await openPage(browser, DESKTOP, '#/students');
  await expect(page.getByRole('heading', { name: '학생', level: 1 })).toBeVisible();
  await expect(page.getByTestId('student-row')).toHaveCount(4);
  await page.waitForTimeout(300);
  await check(page, '학생목록-1280');
  await page.screenshot({ path: `${SHOTS}/04-학생목록-1280x800.png` });

  await page.getByRole('button', { name: '학생 추가' }).click();
  const form = page.getByRole('dialog', { name: '학생 추가' });
  await form.getByLabel(/가명/).fill('새싹');
  await form.getByRole('radio').nth(4).check({ force: true });
  await form.getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByText('새싹을 추가했습니다.')).toBeVisible();
  await expect(page.getByTestId('student-row')).toHaveCount(5);
  await context.close();
});

test('4. 학생 한 명: 기록 격자 말 → 혼 세로 변화 + 회차 상세(옆) + 근거 칩 포커스 + 기준', async ({ browser }) => {
  const { context, page } = await openPage(browser, DESKTOP, `#/students/${seed.students.byeol.id}`);
  const grid = page.locator(`[data-testid="record-grid"][data-assignment-id="${seed.gaAssignByeol}"]`);
  await expect(grid).toBeVisible();
  const rows = grid.getByTestId('grid-session-row');
  await expect(rows).toHaveCount(3);
  // 1회차(가장 오래됨, 위) 가2 = 말, 2회차 가2 = 혼 — 같은 열이 세로로 말 → 혼
  const r1 = rows.nth(0);
  const r2 = rows.nth(1);
  await expect(r1).toHaveAttribute('data-session-id', String(seed.sessions.byeol1));
  await expect(r2).toHaveAttribute('data-session-id', String(seed.sessions.byeol2));
  await expect(r1.locator('[data-stamp]').nth(1)).toHaveAttribute('data-stamp', /^말-solid/);
  await expect(r2.locator('[data-stamp]').nth(1)).toHaveAttribute('data-stamp', /^혼-solid/);
  // 종이 회차의 다른 답 = 빗금
  await expect(rows.nth(2).locator('[data-stamp]').nth(2)).toHaveAttribute('data-stamp', /hatch/);
  await page.waitForTimeout(300);
  await check(page, '학생-격자-1280');
  await page.screenshot({ path: `${SHOTS}/05-학생-기록격자-말에서혼-1280x800.png` });

  // 2회차 줄 → 오른쪽 회차 상세
  await r2.click();
  await expect(page).toHaveURL(new RegExp(`#/students/${seed.students.byeol.id}/s/${seed.sessions.byeol2}`));
  const detail = page.getByTestId('session-detail');
  await expect(detail).toBeVisible();
  await expect(detail.getByTestId('attempt-line').first()).toBeVisible();
  const summary = detail.getByTestId('summary-sentences');
  await expect(summary).toContainText('7문항 모두 알맞은 답을 골랐습니다.');
  // 근거 칩 → 그 문항으로 포커스
  const chip = summary.getByTestId('evidence-chip').first();
  const label = await chip.getAttribute('data-item-label');
  await chip.click();
  await expect(detail.locator(`[data-testid="ses-item"][data-item-label="${label}"]`)).toHaveAttribute('aria-current', /.+/);
  const focusedText = await page.evaluate(() => document.activeElement?.textContent || '');
  expect(focusedText).toContain(label);
  await page.waitForTimeout(300);
  await check(page, '학생-회차상세-1280');
  await page.screenshot({ path: `${SHOTS}/06-학생-회차상세-근거칩-1280x800.png` });

  // 기준 정하기 → 고치기 → 없애기
  await grid.getByRole('button', { name: '기준 정하기' }).click();
  const cform = page.getByTestId('criterion-form');
  await expect(cform).toBeVisible();
  await cform.getByRole('button', { name: /저장|정하기/ }).last().click();
  await expect(grid.getByRole('button', { name: '기준 고치기' })).toBeVisible();
  await expect(grid).toContainText('기준');
  await page.screenshot({ path: `${SHOTS}/07-학생-기준정함-1280x800.png` });
  await grid.getByRole('button', { name: '기준 없애기' }).click();
  await page.getByRole('button', { name: '없애기', exact: true }).click();
  await expect(grid.getByRole('button', { name: '기준 정하기' })).toBeVisible();
  await context.close();
});

test('5. 종이로 푼 결과 넣기: Tab 연속 입력 → 도장으로 바뀜 → 마치기', async ({ browser }) => {
  const { context, page } = await openPage(browser, DESKTOP, `#/students/${seed.students.haneul.id}`);
  const answers = await (await seed.teacher.get(`/api/teacher/item-sets/${seed.sets.ga.id}/items`)).json();
  const grid = page.locator('[data-testid="record-grid"]').filter({ hasText: '가' }).first();
  await expect(grid).toBeVisible();
  const before = await grid.getByTestId('grid-session-row').count();
  await grid.getByRole('button', { name: '종이로 푼 결과 넣기' }).click();
  const inputs = page.getByTestId('paper-input');
  await expect(inputs.first()).toBeVisible();
  await inputs.first().focus();
  // 가1~가3 은 정답, 가4 는 다른 값
  for (let i = 0; i < 4; i += 1) {
    const blanks = [...answers[i].blanks].sort((a, b) => a.seq - b.seq);
    for (let b = 0; b < blanks.length; b += 1) {
      const v = i === 3 && b === blanks.length - 1 ? blanks[b].answer + 1 : blanks[b].answer;
      await page.keyboard.type(String(v));
      await page.keyboard.press('Tab');
    }
  }
  const paperRow = grid.locator('[data-testid="grid-session-row"][data-paper="true"]');
  await expect(paperRow.locator('[data-stamp]').nth(0)).toHaveAttribute('data-stamp', /solid/);
  await expect(paperRow.locator('[data-stamp]').nth(3)).toHaveAttribute('data-stamp', /hatch/);
  await page.waitForTimeout(300);
  await check(page, '종이입력-1280');
  await page.screenshot({ path: `${SHOTS}/08-종이결과넣기-Tab입력-1280x800.png` });
  await paperRow.getByRole('button', { name: '마치기' }).click();
  await expect(grid.getByTestId('grid-session-row')).toHaveCount(before + 1);
  await context.close();
});

test('6. 생활·안전 회차 상세: 보기 문장으로 낸 답·요약(숫자 인덱스 없음)', async ({ browser }) => {
  const { context, page } = await openPage(browser, DESKTOP, `#/sessions/${seed.sessions.haneulSafety}`);
  const detail = page.getByTestId('session-detail');
  await expect(detail).toBeVisible();
  const line = detail.getByTestId('attempt-line').first();
  await expect(line).toContainText('번째 보기');
  const lineText = await line.innerText();
  expect(lineText).not.toMatch(/(^|\s)0(\s|→|$)/);
  const summary = detail.getByTestId('summary-sentences');
  await expect(summary).toContainText(/안1에서 \d번째 보기 ".+"[을를] 골랐습니다\./);
  await expect(summary).not.toContainText('규칙으로 설명되지 않는');
  await expect(summary).not.toContainText('고른 0');
  await page.waitForTimeout(400);
  await check(page, '안전회차-1280');
  await page.screenshot({ path: `${SHOTS}/09-안전문항-회차상세-1280x800.png` });
  await page.setViewportSize(TABLET);
  await page.waitForTimeout(300);
  await check(page, '안전회차-1024', { axe: false });
  await page.screenshot({ path: `${SHOTS}/10-안전문항-회차상세-1024x768.png` });
  await context.close();
});

test('7. 활동: 선반 + 미리보기 + 활동 주기', async ({ browser }) => {
  const { context, page } = await openPage(browser, DESKTOP, `#/activities?student=${seed.students.gureum.id}`);
  await expect(page.getByRole('heading', { name: '활동', level: 1 })).toBeVisible();
  await expect(page.getByTestId('activity-shelf')).toHaveCount(2);
  await expect(page.locator('[data-testid="item-set-card"][data-code="mult-가"]')).toBeVisible();
  await page.waitForTimeout(400);
  await check(page, '활동-1280');
  await page.screenshot({ path: `${SHOTS}/11-활동-선반-1280x800.png` });

  await page.locator('[data-testid="item-set-card"][data-code="mult-가"]').click();
  const give = page.getByRole('button', { name: '활동 주기', exact: true });
  await expect(give).toBeVisible();
  await page.waitForTimeout(400);
  await check(page, '활동-미리보기-1280');
  await page.screenshot({ path: `${SHOTS}/12-활동-미리보기-활동주기-1280x800.png`, fullPage: true });
  await give.click();
  await expect(page.getByText(/구름에게 활동을 주었습니다/)).toBeVisible();
  await context.close();
});

test('8. 인쇄: 활동지·입장 카드·회차 기록 + @media print A4 PDF', async ({ browser }) => {
  const { context, page } = await openPage(browser, DESKTOP, `#/print?tab=worksheet&set=${seed.sets.ga.id}`);
  await expect(page.getByRole('heading', { name: '인쇄', level: 1 })).toBeVisible();
  const tabs = [
    ['기초 수학 학습지', `#/print?tab=worksheet&set=${seed.sets.ga.id}`, '13-인쇄-수학학습지'],
    ['학생 로그인 카드', '#/print?tab=cards', '14-인쇄-로그인카드'],
    ['관찰·IEP 기초 기록', `#/print?tab=summary&student=${seed.students.byeol.id}`, '15-인쇄-관찰기록'],
  ];
  for (const [tabName, hash, shot] of tabs) {
    await page.evaluate((h) => (window.location.hash = h), hash);
    await expect(page.getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true');
    const sheet = page.getByTestId('print-sheet').first();
    await expect(sheet).toBeVisible();
    await expect(page.getByRole('button', { name: '인쇄하기' })).toBeVisible();
    if (tabName === '학생 로그인 카드') await expect(sheet.locator('img').first()).toBeVisible();
    if (tabName === '관찰·IEP 기초 기록') await expect(sheet).toContainText('수업 관찰·IEP 기초 자료(교사 확인용)');
    await page.waitForTimeout(500);
    await check(page, `인쇄-${tabName}`);
    await page.screenshot({ path: `${SHOTS}/${shot}-화면-1280x800.png` });

    // @media print: 메뉴·위 줄·조작부가 사라지고 종이만 남는다
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.ta-nav')).toBeHidden();
    await expect(page.locator('.ta-top')).toBeHidden();
    await expect(page.getByRole('button', { name: '인쇄하기' })).toBeHidden();
    await expect(sheet).toBeVisible();
    await page.pdf({ path: `${SHOTS}/${shot}-A4.pdf`, format: 'A4', printBackground: true, preferCSSPageSize: true });
    await page.emulateMedia({ media: 'screen' });
  }
  await context.close();
});

test('9. 학생·회차·활동·인쇄 화면 1024×768 무가로스크롤, 360×740 무깨짐', async ({ browser }) => {
  const views = [
    ['학생목록', '#/students'],
    ['학생격자', `#/students/${seed.students.byeol.id}/s/${seed.sessions.byeol1}`],
    ['활동', '#/activities'],
    ['인쇄', '#/print?tab=cards'],
  ];
  for (const [vp, vpName] of [
    [TABLET, '1024x768'],
    [PHONE, '360x740'],
  ]) {
    const { context, page } = await openPage(browser, vp, '#/today');
    for (const [name, hash] of views) {
      await page.evaluate((h) => (window.location.hash = h), hash);
      await expect(page.locator('#ta-main h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
      await check(page, `${name}-${vpName}`);
      await page.screenshot({ path: `${SHOTS}/16-${name}-${vpName}.png`, fullPage: vpName === '360x740' });
    }
    await context.close();
  }
});

test('10. 학생 앱 끊김 복구: 보내지 못했습니다 → 다시 보내기', async ({ browser }) => {
  const context = await browser.newContext({ viewport: TABLET });
  const page = await context.newPage();
  await page.goto(`${STUDENT_URL}#/c/${seed.classroom.joinCode}`);
  await page.getByTestId('student-card-바다').click();
  await page.getByTestId('activity-mult-가').click();
  await expect(page.getByTestId('item-prompt')).toBeVisible();

  let block = true;
  await page.route('**/submissions', async (route) => {
    if (block) {
      await route.abort('internetdisconnected');
      return;
    }
    await route.continue();
  });
  await page.locator('[data-testid^="choice-"]').first().click();
  await page.getByTestId('btn-confirm').click();
  const bar = page.getByTestId('offline-bar');
  await expect(bar).toContainText('보내지 못했습니다');
  await expect(page.getByTestId('item-prompt')).toBeVisible(); // 문제 화면은 그대로
  await page.screenshot({ path: `${SHOTS}/17-학생앱-보내지못함-1024x768.png` });
  block = false;
  await bar.getByRole('button', { name: '다시 보내기' }).click();
  await expect(bar).toBeHidden();
  await expect(page.getByTestId('feedback-bar')).toBeVisible(); // 다시 보낸 답이 채점되어 늘봄이 안내가 나옴
  await context.close();
});
