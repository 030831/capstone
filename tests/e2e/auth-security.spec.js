// 교사 인증·온보딩·계정 보안 End-to-End(초안): npm run test:e2e:auth-security
//
// 검증 항목(P1 프론트)
//  1) 시연 교사 계정으로 1초 체험하기 → 교사 콘솔(학급 고르기, 프로필 칩)
//  2) 신규 가입(고유 이메일 + 첫 학급) → 첫 학급 마법사 3단계(학급 확인 → 샘플 학생 → 기초 수학 묶음 주기) → 오늘 화면
//  3) 약한 비밀번호: 강도 "약함" + 조건 체크표 + 칸 아래 안내(흔들림·빨간 X 없음)
//  4) 계정 드로어: 이 기기 배지, 다른 기기 원격 로그아웃(확인 한 번), 최근 보안 활동, Escape 로 닫고 칩으로 포커스 복귀
//  5) 새로 고침·새 탭에서도 Refresh 쿠키로 로그인 유지
//  6) Access 토큰을 일부러 망가뜨려도 자동 갱신되어 화면 유지
//  7) 1440×900 · 1280×800 · 1024×768 · 390×844 캡처, 가로 스크롤 0, axe 위반 0건
// 필요한 것: P1 계약(logs/thursday-marathon/P1_work/api_contract.md)대로 만든 서버(8080, local 프로파일: 시연 로그인 켜짐) + 화면(4173).
// 캡처: test-results/auth-security/
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';

test.skip(!process.env.AUTH_E2E, 'P1 인증 서버가 필요한 테스트입니다. npm run test:e2e:auth-security 로 실행합니다.');
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const API = process.env.PIPELINE_API || 'http://127.0.0.1:8080';
const BASE = process.env.PIPELINE_BASE || 'http://127.0.0.1:4173';
const TEACHER_URL = `${BASE}/teacher.html`;
const SHOTS = 'test-results/auth-security';
const TOKEN_KEY = 'neulbom.teacherapp.token';
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
];

const stamp = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
const NEW_PASSWORD = 'Haetsal-garden-26';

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

async function openAuth(page) {
  await page.goto(`${TEACHER_URL}#/today`);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
}

async function demoLogin(page) {
  await openAuth(page);
  await page.getByRole('button', { name: '시연 교사 계정으로 1초 체험하기' }).click();
  await expect(page.locator('#ta-classroom')).toBeVisible();
  await expect(page.getByTestId('profile-chip')).toBeVisible();
}

async function signupFresh(page, { classroomName } = {}) {
  const email = `e2e-auth-${stamp()}@neulbom.test`;
  await openAuth(page);
  await page.getByRole('tab', { name: '무료 교사 가입' }).click();
  await expect(page.getByRole('heading', { name: '무료 교사 가입' })).toBeVisible();
  await page.getByLabel('이름', { exact: true }).fill('김새봄');
  await page.getByLabel('학교·기관명').fill('늘봄초등학교');
  await page.getByLabel('이메일').fill(email);
  await page.getByLabel('비밀번호').fill(NEW_PASSWORD);
  if (classroomName) await page.getByLabel('첫 학급 이름').fill(classroomName);
  await page.getByRole('button', { name: '무료로 가입하기' }).click();
  await expect(page.getByTestId('onboarding')).toBeVisible();
  return email;
}

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

test('0. 로그인 화면 호환: 제목·이메일·비밀번호 칸이 하나씩, 틀린 비밀번호는 서버 문장 그대로', async ({ page }) => {
  await openAuth(page);
  await expect(page.getByLabel('이메일')).toHaveCount(1);
  await expect(page.getByLabel('비밀번호')).toHaveCount(1);
  await page.getByLabel('이메일').fill('teacher@neulbom.kr');
  await page.getByLabel('비밀번호').fill('wrong-password-1');
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.getByText('이메일 또는 비밀번호가 올바르지 않습니다.')).toBeVisible();
  // 눈 아이콘: 글자 보이기 ↔ 숨기기
  const pw = page.getByLabel('비밀번호');
  await expect(pw).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: '입력한 글자 보이기' }).click();
  await expect(pw).toHaveAttribute('type', 'text');
  // 탭 키보드 이동: 오른쪽 화살표로 가입 탭
  await page.getByRole('tab', { name: '로그인' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: '무료 교사 가입' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toHaveCount(0); // 안 보이는 탭의 폼은 그리지 않음
});

test('1. 시연 교사 계정으로 1초 체험하기', async ({ page }) => {
  await demoLogin(page);
  await expect(page.getByTestId('profile-chip')).toContainText('시연');
});

test('2. 신규 가입 → 첫 학급 마법사 3단계 → 오늘 화면', async ({ page }) => {
  const className = `햇살반-${stamp().slice(-4)}`;
  await signupFresh(page, { classroomName: className });
  // ① 가입 때 만든 학급 확인
  await expect(page.getByTestId('onboarding').getByText(className)).toBeVisible();
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}/10-마법사-1-학급-1280.png` });
  await page.getByRole('button', { name: '이 이름으로 다음' }).click();
  // ② 샘플 학생
  await page.getByRole('button', { name: '별님·하늘 추가하기' }).click();
  await expect(page.getByText('우리 학급 학생 2명')).toBeVisible();
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}/11-마법사-2-학생-1280.png` });
  await page.getByRole('button', { name: '다음', exact: true }).click();
  // ③ 기초 수학 묶음 하나 주기
  await expect(page.locator('.ob-set').first()).toBeVisible();
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}/12-마법사-3-활동-1280.png` });
  await page.getByRole('button', { name: '활동 주고 시작하기' }).click();
  await expect(page.getByRole('heading', { name: '오늘', level: 1 })).toBeVisible();
  await expect(page.getByTestId('live-row')).toHaveCount(2);
  await expect(page.getByTestId('onboarding')).toHaveCount(0);
});

test('3. 약한 비밀번호 안내: 강도 약함 + 조건 체크표 + 칸 아래 문장', async ({ page }) => {
  await openAuth(page);
  await page.getByRole('tab', { name: '무료 교사 가입' }).click();
  await page.getByLabel('이름', { exact: true }).fill('박선생');
  await page.getByLabel('이메일').fill(`weak-${stamp()}@neulbom.test`);
  await page.getByLabel('비밀번호').fill('password123');
  await expect(page.locator('.au-meter-label')).toHaveText('강도 약함');
  await expect(page.locator('[data-check="common"]')).toHaveAttribute('data-ok', 'false');
  await page.getByRole('button', { name: '무료로 가입하기' }).click();
  await expect(page.getByText('너무 흔한 비밀번호입니다. 다른 비밀번호를 정해 주세요.')).toBeVisible();
  await expect(page.getByLabel('비밀번호')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('비밀번호').fill(NEW_PASSWORD);
  await expect(page.locator('.au-meter-label')).toHaveText('강도 강함');
  await page.waitForTimeout(400); // 막대 색 전환이 끝난 뒤 찍는다
  await page.screenshot({ path: `${SHOTS}/20-가입-강도-1280.png` });
});

test('4. 계정 드로어: 이 기기 배지, 원격 로그아웃(확인 한 번), 보안 활동', async ({ page, playwright }) => {
  const email = await signupFresh(page);
  await page.getByRole('button', { name: '나중에 하기' }).click();
  // 다른 기기 하나 더 로그인(쿠키 발급) → 기기 2곳
  const other = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { 'User-Agent': 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/605.1.15' } });
  const res = await other.post('/api/auth/teacher/login', { data: { email, password: NEW_PASSWORD } });
  expect(res.ok()).toBeTruthy();

  const chip = page.getByTestId('profile-chip');
  await chip.click();
  const drawer = page.getByRole('dialog', { name: '내 계정과 보안' });
  await expect(drawer).toBeVisible();
  const rows = drawer.getByTestId('session-row');
  await expect(rows).toHaveCount(2);
  await expect(drawer.locator('[data-current="true"]')).toContainText('이 기기');
  await expect(drawer.locator('[data-event="TEACHER_SIGNUP"]')).toContainText('가입');
  await page.waitForTimeout(350);
  await assertAxeClean(page, '계정 드로어');
  await page.screenshot({ path: `${SHOTS}/30-계정드로어-1280.png` });

  const otherRow = drawer.locator('[data-testid="session-row"][data-current="false"]');
  await otherRow.getByRole('button', { name: /로그아웃/ }).click();
  await otherRow.getByRole('button', { name: '로그아웃하기' }).click();
  await expect(rows).toHaveCount(1);
  await expect(drawer.getByText(/에서 로그아웃시켰습니다/)).toBeVisible();
  // 원격 로그아웃된 기기의 쿠키는 더 이상 갱신되지 않는다
  const refreshed = await other.post('/api/auth/refresh', { headers: { 'X-Neulbom-Auth': '1' } });
  expect(refreshed.status()).toBe(401);
  await other.dispose();

  // 프로필 저장 → 칩에 반영
  await drawer.getByLabel('직책').fill('특수교사');
  await drawer.getByRole('button', { name: '프로필 저장' }).click();
  await expect(drawer.getByText('프로필을 저장했습니다.')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(chip).toBeFocused();
});

test('4-2. 기기가 많으면 이 기기를 맨 위에 두고 4곳만 보인 뒤 펼친다', async ({ page, playwright }) => {
  const email = await signupFresh(page);
  await page.getByRole('button', { name: '나중에 하기' }).click();
  const other = await playwright.request.newContext({ baseURL: API });
  for (let i = 0; i < 4; i += 1) {
    const r = await other.post('/api/auth/teacher/login', { data: { email, password: NEW_PASSWORD } });
    expect(r.ok()).toBeTruthy();
  }
  await other.dispose();
  await page.getByTestId('profile-chip').click();
  const drawer = page.getByRole('dialog', { name: '내 계정과 보안' });
  const rows = drawer.getByTestId('session-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toHaveAttribute('data-current', 'true');
  await drawer.getByRole('button', { name: '다른 기기 1곳 더 보기' }).click();
  await expect(rows).toHaveCount(5);
  await drawer.getByRole('button', { name: '목록 접기' }).click();
  await expect(rows).toHaveCount(4);
});

test('4-1. 시연 계정은 비밀번호 변경이 잠겨 있다', async ({ page }) => {
  await demoLogin(page);
  await page.getByTestId('profile-chip').click();
  const drawer = page.getByRole('dialog', { name: '내 계정과 보안' });
  await expect(drawer.getByTestId('password-locked')).toBeVisible();
  await expect(drawer.getByLabel('새 비밀번호')).toHaveCount(0);
});

test('5. 새로 고침·새 탭에서도 쿠키로 로그인 유지', async ({ page, context }) => {
  await demoLogin(page);
  await page.reload();
  await expect(page.locator('#ta-classroom')).toBeVisible();
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toHaveCount(0);
  // 새 탭: sessionStorage 는 비어 있고 Refresh 쿠키만 있다
  const tab = await context.newPage();
  await tab.goto(`${TEACHER_URL}#/today`);
  await expect(tab.locator('#ta-classroom')).toBeVisible();
  expect(await tab.evaluate((k) => sessionStorage.getItem(k), TOKEN_KEY)).toBeTruthy();
  await tab.close();
});

test('6. Access 토큰을 망가뜨려도 자동 갱신되어 화면 유지', async ({ page }) => {
  await demoLogin(page);
  await page.evaluate((k) => sessionStorage.setItem(k, 'broken-token'), TOKEN_KEY);
  const refreshWait = page.waitForResponse((r) => r.url().includes('/api/auth/refresh') && r.status() === 200);
  await page.evaluate(() => (window.location.hash = '#/students'));
  await refreshWait;
  await expect(page.getByRole('heading', { name: '학생', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toHaveCount(0);
  const token = await page.evaluate((k) => sessionStorage.getItem(k), TOKEN_KEY);
  expect(token).not.toBe('broken-token');
});

test('7. 4개 해상도 캡처 · 가로 스크롤 0 · axe 0건(로그인·가입·콘솔·드로어)', async ({ browser }) => {
  for (const vp of VIEWPORTS) {
    const name = `${vp.width}x${vp.height}`;
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    await openAuth(page);
    await page.waitForTimeout(300);
    await assertNoHorizontalScroll(page, `로그인-${name}`);
    await assertAxeClean(page, `로그인-${name}`);
    await page.screenshot({ path: `${SHOTS}/01-로그인-${name}.png` });

    await page.getByRole('tab', { name: '무료 교사 가입' }).click();
    await page.getByLabel('비밀번호').fill('bomnal26');
    await page.waitForTimeout(300);
    await assertNoHorizontalScroll(page, `가입-${name}`);
    await assertAxeClean(page, `가입-${name}`);
    await page.screenshot({ path: `${SHOTS}/02-가입-${name}.png` });

    await page.getByRole('tab', { name: '로그인' }).click();
    await page.getByRole('button', { name: '시연 교사 계정으로 1초 체험하기' }).click();
    await expect(page.locator('#ta-classroom')).toBeVisible();
    await page.waitForTimeout(300);
    await assertNoHorizontalScroll(page, `콘솔-${name}`);
    await page.screenshot({ path: `${SHOTS}/03-콘솔-${name}.png` });

    await page.getByTestId('profile-chip').click();
    await expect(page.getByRole('dialog', { name: '내 계정과 보안' })).toBeVisible();
    await page.waitForTimeout(400);
    await assertNoHorizontalScroll(page, `드로어-${name}`);
    await assertAxeClean(page, `드로어-${name}`);
    await page.screenshot({ path: `${SHOTS}/04-드로어-${name}.png` });
    await context.close();
  }
});
