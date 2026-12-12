// 늘봄 브랜드 포털(index.html) End-to-End: npm run test:e2e:portal
//
// 검증 항목
//  1) 시연 파일 없음/있음/HTML 대체, 주소 ?code= 우선, 서버 꺼짐·3초 무응답, 개발자 문구 0건
//  2) 6칸 키캡 입력(자동 대문자·칸 이동·백스페이스·화살표·붙여넣기·기호 무시), 시연 칩, 없는 코드 안내, 입장하기 → student.html
//  3) 교사 콘솔·1초 시연 체험·가입하기 → teacher.html (?entry=demo 는 시연 로그인 1회 호출 뒤 주소에서 제거, ?entry=signup 은 가입 탭)
//  4) 2단계 안전 검증 샌드박스: 탭 키보드, 단계 펼치기, 자동 재생 없음, 정직성 문구
//  5) GNB(현재 섹션 표시, 학급 코드 입장, 390 메뉴), 1440·1280·1024·390 가로 스크롤 0·첫 화면·글자 잘림 0
//  6) axe(wcag2a, wcag2aa) 위반 0, 랜드마크·제목 순서, 키보드 포커스, 금지 표현·정직성 표기, 런타임 오류 0
// 시연 DB 는 읽기만 합니다(학급·문항을 만들거나 승인하지 않음). 캡처: test-results/portal/
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { json, teacherContext } from './helpers/teacherappSeed.js';

test.skip(!process.env.PORTAL_E2E, '서버가 필요한 테스트입니다. npm run test:e2e:portal 으로 실행합니다.');
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const API = process.env.PIPELINE_API || 'http://127.0.0.1:8080';
const BASE = process.env.PIPELINE_BASE || 'http://127.0.0.1:4173';
const SHOTS = 'test-results/portal';
const COPY_DIR = '../../logs/thursday-marathon/P2_work/captures/B';
const DEMO_FILE = 'public/demo-session.json';
const SIZES = {
  '1440x900': { width: 1440, height: 900 },
  '1280x800': { width: 1280, height: 800 },
  '1024x768': { width: 1024, height: 768 },
  '390x844': { width: 390, height: 844 },
};
const DESKTOP = SIZES['1280x800'];
const TABLET = SIZES['1024x768'];
const PHONE360 = { width: 360, height: 740 };
const PHONE = SIZES['390x844'];
const FORBIDDEN = /%|점수|등급|순위|정답률|무료|보장|통과|미달|숙달/;
const DEV_TEXT = /\(teacher\.html\)|\(student\.html\)|127\.0\.0\.1|localhost|:\d{4}\b|scripts\/|demo-up|\.sh\b|확인한 주소/;

let demo; // 실제 서버에 있는 시연 학급: { code, session }

// scripts/demo-up.sh 가 만든 실제 시연 파일이 있고 그 학급이 지금 서버에 있으면 그것을 읽기만 합니다.
async function existingDemoSession(playwright) {
  if (!existsSync(DEMO_FILE)) return null;
  let session;
  try {
    session = JSON.parse(readFileSync(DEMO_FILE, 'utf8'));
  } catch {
    return null;
  }
  if (!session?.joinCode || !Array.isArray(session.students) || session.students.length !== 4) return null;
  const req = await playwright.request.newContext();
  try {
    const res = await req.get(`${API}/api/public/classrooms/${encodeURIComponent(session.joinCode)}/students`);
    if (res.status() !== 200) return null;
    const list = await res.json();
    return Array.isArray(list) && list.length === 4 ? { code: session.joinCode, session: { ...session, apiBase: API } } : null;
  } catch {
    return null;
  } finally {
    await req.dispose();
  }
}

test.beforeAll(async ({ playwright }) => {
  mkdirSync(SHOTS, { recursive: true });
  demo = await existingDemoSession(playwright);
  if (demo) return;
  // 시연 파일이 없거나 서버에 그 학급이 없을 때만 시험용 학급을 만듭니다(발표용 시연 DB 에서는 이 경로를 타지 않습니다).
  const teacher = await teacherContext(playwright, API);
  const classroom = await json(await teacher.post('/api/teacher/classrooms', { data: { name: `e2e관문-${Date.now().toString(36)}` } }));
  const students = [
    { alias: '별님', avatar: 'rabbit' },
    { alias: '하늘', avatar: 'bear' },
    { alias: '바다', avatar: 'cat' },
    { alias: '구름', avatar: 'turtle', pin: '1234' },
  ];
  for (const s of students) await json(await teacher.post(`/api/teacher/classrooms/${classroom.id}/students`, { data: s }));
  await teacher.dispose();
  demo = {
    code: classroom.joinCode,
    session: {
      classroomName: '시연반',
      classroomId: classroom.id,
      joinCode: classroom.joinCode,
      apiBase: API,
      database: 'neulbom_demo',
      seededAt: new Date().toISOString(),
      teacherEmail: 'teacher@neulbom.kr',
      students: students.map((s) => ({ alias: s.alias, avatar: s.avatar, hasPin: Boolean(s.pin) })),
      runs: [],
    },
  };
});

async function withSession(page) {
  await page.route('**/demo-session.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(demo.session) }),
  );
}
async function withoutSession(page) {
  await page.route('**/demo-session.json', (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }));
}
const status = (page) => page.getByTestId('server-status');
const keys = (page) => page.getByRole('group', { name: '학급 코드 6자리' }).locator('input');
const codeOf = async (page) => (await keys(page).evaluateAll((els) => els.map((e) => e.value))).join('');

async function openPortal(page, { session = true, query = '' } = {}) {
  if (session) await withSession(page);
  else await withoutSession(page);
  await page.goto(`${BASE}/${query}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(status(page)).not.toContainText('확인하고 있습니다');
}

function trackErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function assertAxeClean(page, label) {
  // 알림·단계가 나타나는 움직임이 끝난 뒤에 잰다(움직이는 도중에는 글자 투명도가 달라 대비가 흔들린다)
  await page.evaluate(() =>
    Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  );
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    result.violations,
    `${label} axe 위반: ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 5).map((n) => n.target) })))}`,
  ).toEqual([]);
}

const teacherCta = (page) => page.getByRole('link', { name: '교사 콘솔 시작하기' });
const demoCta = (page) => page.getByRole('link', { name: '1초 시연 체험' });
const enterButton = (page) => page.getByRole('button', { name: /입장하기/ });
const chip = (page) => page.getByTestId('demo-chip');

/** 샌드박스 탭 하나를 열고 모든 단계를 펼친다. */
async function expandCase(page, tabName) {
  await page.getByRole('tab', { name: tabName }).click();
  await page.getByTestId('sbx-all').click();
  await expect(page.locator('.sbx-step[data-open="true"]')).toHaveCount(4);
}

/** 모든 해상도 공통: 글자가 잘리거나 화면 밖으로 나간 요소를 찾는다(표는 안에서 가로로 밀 수 있게 둔 영역이라 제외). */
async function findCutOff(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const cut = [];
    for (const el of document.querySelectorAll('header *, main *, footer *')) {
      if (el.closest('.pt-tablewrap')) continue;
      if (el.closest('.pt-sr') || el.classList.contains('pt-sr')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'inline' || cs.display === 'none' || cs.display === 'contents') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const clipped = el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && cs.overflowX !== 'auto';
      const outside = r.right > doc.clientWidth + 1 || r.left < -1;
      if (clipped || outside) cut.push(`${el.tagName}.${el.className}`);
    }
    return cut;
  });
}

test('시연 파일이 없으면 시연 데이터 없음 안내를 보여 주고 핵심 버튼은 그대로 쓸 수 있다', async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize(DESKTOP);
  await openPortal(page, { session: false });
  await expect(teacherCta(page)).toHaveAttribute('href', 'teacher.html');
  await expect(demoCta(page)).toHaveAttribute('href', 'teacher.html?entry=demo');
  await expect(page.getByText('시연 데이터가 아직 없습니다.')).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
  await expect(keys(page)).toHaveCount(6);
  // 코드를 넣기 전에는 공개 API 에 요청을 보내 응답 여부만 본다. 실제 서버는 404 로 답한다.
  await expect(status(page)).toContainText('서버 연결됨');
  // 본문에 명령어·파일명·주소가 없다(접힌 운영자 안내 안에만 허용)
  expect(await page.locator('header, main, footer').allInnerTexts().then((t) => t.join('\n'))).not.toMatch(DEV_TEXT);
  await page.screenshot({ path: `${SHOTS}/04-데이터없음.png` });
  expect(errors).toEqual([]);
});

test('개발 서버가 JSON 대신 HTML 을 돌려줘도 시연 파일 없음으로 처리한다', async ({ page }) => {
  await page.route('**/demo-session.json', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' }));
  await page.goto(`${BASE}/`);
  await expect(page.getByText('시연 데이터가 아직 없습니다.')).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
});

test('시연 칩이 6칸을 채우고 알림을 띄우며, 학급 학생 그림과 서버 연결됨을 보여 준다', async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  await expect(chip(page)).toContainText(`시연반(${demo.code})`);
  // 코드를 넣기 전: 학생 그림 자리는 점선 자리표시 4개와 안내 글
  await expect(page.getByText('6자를 모두 입력하면')).toBeVisible();
  await expect(page.locator('.pt-ghost-avatar')).toHaveCount(4);
  const ghost = await page.locator('.pt-ghost-avatar').first().boundingBox();
  expect(ghost.width).toBe(48);
  expect(ghost.height).toBe(48);
  const previewBefore = await page.locator('.pt-preview').boundingBox();
  await chip(page).click();
  expect(await codeOf(page)).toBe(demo.code);
  await expect(page.getByRole('region', { name: '알림' })).toContainText('코드를 채웠습니다');
  await expect(enterButton(page)).toBeFocused();
  await expect(status(page)).toContainText('서버 연결됨');
  await expect(status(page)).toContainText('학생 4명');
  await expect(page.locator('.pt-ghost-avatar')).toHaveCount(0);
  expect((await page.locator('.pt-preview').boundingBox()).height, '학생 그림이 나타나도 카드 높이가 변하지 않음').toBe(previewBefore.height);
  const list = page.getByRole('list', { name: /이 학급의 학생 4명/ });
  for (const alias of ['별님', '하늘', '바다', '구름']) await expect(list.getByText(alias, { exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/05-키캡채움.png` });
  expect(errors).toEqual([]);
});

test('키캡 입력: 자동 대문자, 기호 무시, 칸 자동 이동, 백스페이스, 화살표, 붙여넣기', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  const slots = keys(page);
  await expect(slots.first()).toHaveAttribute('aria-label', '학급 코드 1번째 글자');
  await expect(slots.nth(5)).toHaveAttribute('aria-label', '학급 코드 6번째 글자');
  await expect(slots.first()).toHaveAttribute('autocapitalize', 'characters');

  await slots.first().focus();
  await page.keyboard.type('a-b!c');
  expect(await codeOf(page)).toBe('ABC');
  await expect(slots.nth(3)).toBeFocused();
  await page.keyboard.press('Backspace'); // 빈 칸에서 앞 칸을 지운다
  expect(await codeOf(page)).toBe('AB');
  await expect(slots.nth(2)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(slots.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(slots.nth(3)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(slots.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(slots.nth(5)).toBeFocused();

  // 소문자·숫자 섞어 끝까지 친다(마지막 칸에서 더 치면 그 칸 글자를 바꾼다)
  await slots.first().focus();
  await page.keyboard.press('Delete');
  await page.keyboard.type('6et8fz');
  expect(await codeOf(page)).toBe('6ET8FZ');
  await page.keyboard.type('q');
  expect(await codeOf(page)).toBe('6ET8FQ');
  await page.keyboard.type('z');
  expect(await codeOf(page)).toBe('6ET8FZ');

  // 붙여넣기: 아무 칸에나 6자를 붙이면 전부 채운다(공백·소문자 정리)
  await slots.nth(3).focus();
  await slots.nth(3).evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text', ' zq-9 9ab c');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  expect(await codeOf(page)).toBe('ZQ99AB');
  await expect(slots.nth(5)).toBeFocused();

  // 6자 미만 입장하기: 비활성이 아니라 차분한 안내 + 첫 빈 칸으로 포커스
  await slots.nth(2).focus();
  await page.keyboard.press('Delete');
  await slots.nth(3).focus();
  await page.keyboard.press('Delete');
  await expect(enterButton(page)).toBeEnabled();
  await enterButton(page).click();
  await expect(page.getByTestId('code-hint')).toContainText('학급 코드 2자를 더 입력해 주세요');
  await expect(slots.nth(2)).toBeFocused();
  await expect(page).toHaveURL(`${BASE}/`);
});

test('없는 코드: 흔들림·빨강 없이 학급을 찾지 못했다고 안내하고 이동하지 않는다, 주소 ?code= 가 먼저 채워진다', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openPortal(page, { query: '?code=zzq999' });
  expect(await codeOf(page)).toBe('ZZQ999');
  const hint = page.getByTestId('code-hint');
  await expect(hint).toContainText('이 코드의 학급을 찾지 못했습니다');
  await expect(status(page)).toContainText('서버 연결됨');
  // 흔들림 애니메이션과 빨강 글자가 없다
  const style = await hint.locator('span').first().evaluate((el) => ({ anim: getComputedStyle(el).animationName, color: getComputedStyle(el).color }));
  expect(style.anim).toBe('none');
  const [r, g, b] = style.color.match(/\d+/g).map(Number);
  expect(!(r > 150 && g < 90 && b < 90), `빨강 글자: ${style.color}`).toBeTruthy();
  await enterButton(page).click();
  await expect(page.getByRole('region', { name: '알림' })).toContainText('이 코드의 학급을 찾지 못했습니다');
  await expect(page).toHaveURL(`${BASE}/?code=zzq999`);
  // 시연 칩은 주소 코드를 덮어쓴다
  await chip(page).click();
  expect(await codeOf(page)).toBe(demo.code);
});

test('서버가 꺼져 있으면 사람 말로 안내하고, 명령어는 접힌 운영자 안내에만 있다', async ({ page }) => {
  await page.route('**/api/public/**', (route) => route.abort('connectionrefused'));
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  await expect(status(page)).toContainText('서버에 연결하지 못했습니다');
  await expect(status(page)).toContainText('시연 서버가 꺼져 있습니다. 발표 준비 담당자에게 서버를 켜 달라고 하세요.');
  // 접힌 안내 안의 글은 화면에 보이지 않으므로 화면에 보이는 글(innerText)로 확인한다
  expect(await page.locator('main').innerText()).not.toContain('scripts/demo-up.sh');
  const details = page.locator('.pt-operator');
  await expect(details).toHaveJSProperty('open', false);
  await details.locator('summary').click();
  await expect(details).toContainText('scripts/demo-up.sh');
  // 코드를 넣고 입장하면 이동하지 않고 알림만
  await chip(page).click();
  await enterButton(page).click();
  await expect(page.getByRole('region', { name: '알림' })).toContainText('서버에 연결하지 못했습니다');
  await expect(page).toHaveURL(`${BASE}/`);
  await expect(teacherCta(page)).toBeVisible();
});

test('서버가 3초 안에 답하지 않으면 그렇게 알린다', async ({ page }) => {
  await page.route('**/api/public/**', () => new Promise(() => {}));
  await withSession(page);
  await page.goto(`${BASE}/`);
  await expect(status(page)).toContainText('확인하고 있습니다');
  await expect(status(page)).toContainText('3초 안에 응답하지 않았습니다', { timeout: 6000 });
});

test('교사 콘솔 시작하기는 teacher.html 로그인으로, 입장하기는 student.html 학생 그림 카드로 간다', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  await teacherCta(page).click();
  await expect(page).toHaveURL(/teacher\.html$/);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await chip(page).click();
  await enterButton(page).click();
  await expect(page).toHaveURL(new RegExp(`student\\.html#/c/${demo.code}$`));
  await expect(page.getByText('별님').first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('구름').first()).toBeVisible();
});

test('교사 앱 진입 옵션: entry=signup 은 가입 탭, entry=demo 는 시연 로그인을 1회만 부르고 주소에서 지운다', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto(`${BASE}/teacher.html?entry=signup`);
  await expect(page.getByRole('tab', { name: /가입/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page).not.toHaveURL(/entry=/);

  // 서버 설정을 흉내 내서 시연 로그인이 켜진 경우: 부르는 횟수만 센다(실제 로그인·기록 없음)
  const cors = { 'access-control-allow-origin': BASE, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  let calls = 0;
  await page.route('**/api/public/auth/config', (route) =>
    route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ signupEnabled: true, demoLoginEnabled: true }) }),
  );
  await page.route('**/api/auth/teacher/demo-login', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    calls += 1;
    return route.fulfill({ status: 503, headers: cors, contentType: 'application/json', body: JSON.stringify({ detail: '시험용 응답' }) });
  });
  await page.goto(`${BASE}/teacher.html?entry=demo`);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await expect.poll(() => calls).toBe(1);
  await expect(page).not.toHaveURL(/entry=/);
  await page.waitForTimeout(500);
  expect(calls).toBe(1);

  // 시연 로그인이 꺼져 있으면 아무 것도 부르지 않고 로그인 탭 그대로
  calls = 0;
  await page.unroute('**/api/public/auth/config');
  await page.route('**/api/public/auth/config', (route) =>
    route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ signupEnabled: true, demoLoginEnabled: false }) }),
  );
  await page.goto(`${BASE}/teacher.html?entry=demo`);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await expect(page).not.toHaveURL(/entry=/);
  expect(calls).toBe(0);
});

test('샌드박스: 탭 키보드 이동, 단계 펼치기, 자동 재생 없음, 정직성 문구', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  const tabs = page.getByRole('tablist', { name: '검증 사례 고르기' });
  const first = tabs.getByRole('tab').first();
  await first.scrollIntoViewIfNeeded();
  await first.focus();
  await expect(first).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.getByRole('tab')).toHaveCount(3);
  await expect(page.getByRole('heading', { level: 3, name: /지진 실내·야외 대피/ })).toBeVisible();

  // 처음에는 1단계만 열려 있고, 시간이 지나도 저절로 늘지 않는다
  await expect(page.locator('.sbx-step[data-open="true"]')).toHaveCount(1);
  await page.waitForTimeout(2500);
  await expect(page.locator('.sbx-step[data-open="true"]')).toHaveCount(1);
  await page.getByTestId('sbx-next').click();
  await expect(page.locator('.sbx-step[data-open="true"]')).toHaveCount(2);
  await page.getByTestId('sbx-next').click();
  await page.getByTestId('sbx-next').click();
  await expect(page.locator('.sbx-step[data-open="true"]')).toHaveCount(4);
  // 다 펼치면 두 단추는 사라지고 상태 글과 "처음으로"만 남는다
  await expect(page.getByTestId('sbx-next')).toHaveCount(0);
  await expect(page.getByTestId('sbx-all')).toHaveCount(0);
  await expect(page.getByTestId('sbx-done')).toHaveText('4단계를 모두 펼쳤습니다');
  await expect(page.getByTestId('sbx-reset')).toBeEnabled();
  const doneColor = await page.getByTestId('sbx-done').evaluate((el) => getComputedStyle(el).color);
  expect(doneColor).toBe('rgb(31, 92, 57)'); // leaf-deep: 흰 바탕 위 7.9:1
  await expect(page.locator('#sandbox')).toContainText('교사가 승인하면 학생 태블릿에 이렇게 나갑니다');
  await page.getByTestId('sbx-reset').click();
  await expect(page.locator('.sbx-step[data-open="true"]')).toHaveCount(1);

  // 키보드로 탭 이동(→ 화살표가 곧바로 선택)
  await first.focus();
  await page.keyboard.press('ArrowRight');
  const second = tabs.getByRole('tab').nth(1);
  await expect(second).toBeFocused();
  await expect(second).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'sbx-tab-recover');
  await expect(page.getByRole('heading', { level: 3, name: /주방/ })).toBeVisible();
  const honest = page.getByRole('note').filter({ hasText: '솔직하게 밝힙니다' });
  await expect(honest).toContainText('위험한 정답은 실제로 생성되었습니다');
  await expect(honest).toContainText('2차 심판이 아니라 1차 코드 규칙');
  await expect(honest).toContainText('허용되지 않은 그림 태그');
  await page.getByTestId('sbx-all').click();
  const verify = page.locator('.sbx-step[data-step="verify"]');
  await expect(verify).toContainText('2차 심판은 불리지 않았습니다');
  await expect(verify).toContainText('잠정 참조 판정');
  await expect(verify).toContainText('사람이 채점한 것이 아닙니다');
  await expect(verify).toContainText('claude-fable-5-2');
  await expect(page.locator('.sbx-step[data-step="resolve"]')).toContainText('claude-sonnet-4-6');
  // 정답은 학생 태블릿 미리보기에 표시하지 않는다(검증 카드에는 "정답으로 지정"이 있고 태블릿 안에는 없다)
  for (const t of await page.locator('.pt-tablet').all()) await expect(t).not.toContainText('정답으로 지정');

  await tabs.getByRole('tab').nth(2).click();
  await expect(page.getByRole('heading', { level: 3, name: /한파/ })).toBeVisible();
  await page.getByTestId('sbx-all').click();
  const lock = page.locator('.sbx-step[data-step="resolve"]');
  await expect(lock).toContainText('폐기');
  await expect(lock).toContainText('학생 화면에 나가지 않습니다');
  await expect(lock.getByRole('group', { name: /폐기된 문항/ })).toBeVisible();
});

test('GNB: 현재 섹션 표시, 학급 코드 입장은 첫 칸으로 포커스', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  const nav = page.getByRole('navigation', { name: '주요 메뉴' });
  for (const label of ['핵심 가치', '2단계 안전 검증 체험', '교실·태블릿 화면', '실측 리포트']) await expect(nav.getByRole('link', { name: label })).toBeVisible();
  for (const [label, id] of [
    ['핵심 가치', 'values'],
    ['2단계 안전 검증 체험', 'sandbox'],
    ['교실·태블릿 화면', 'classroom'],
    ['실측 리포트', 'report'],
  ]) {
    await nav.getByRole('link', { name: label }).click();
    await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.05 });
    await expect(nav.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'location');
  }
  await page.getByRole('button', { name: '학급 코드 입장' }).click();
  await expect(keys(page).first()).toBeFocused();
  await expect(keys(page).first()).toBeInViewport();
  await expect(page.getByRole('link', { name: '교사 로그인' }).first()).toHaveAttribute('href', 'teacher.html');
  await expect(page.getByRole('link', { name: '교사 가입하기' }).first()).toHaveAttribute('href', 'teacher.html?entry=signup');
});

test('GNB 링크로 이동하면 섹션 제목이 고정 메뉴 아래에 온전히 보인다', async ({ page }) => {
  for (const vp of [DESKTOP, TABLET, PHONE]) {
    await page.setViewportSize(vp);
    await openPortal(page);
    for (const [label, id] of [
      ['핵심 가치', 'values'],
      ['2단계 안전 검증 체험', 'sandbox'],
      ['교실·태블릿 화면', 'classroom'],
      ['실측 리포트', 'report'],
    ]) {
      if (vp.width <= 980) await page.getByRole('button', { name: '메뉴 열기' }).click();
      await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('link', { name: label }).click();
      const title = page.locator(`#${id}-title`);
      await expect
        .poll(async () => {
          const header = await page.locator('header.pt-gnb').boundingBox();
          const box = await title.boundingBox();
          return box.y >= header.y + header.height - 1 && box.y + box.height <= vp.height;
        }, { message: `${vp.width}px ${label} 제목이 고정 메뉴에 가려짐` })
        .toBe(true);
    }
  }
});

test('390 폭: 메뉴 버튼이 접혔다 펼쳐진다(aria-expanded, Escape 로 닫힘)', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openPortal(page);
  const btn = page.getByRole('button', { name: '메뉴 열기' });
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('navigation', { name: '주요 메뉴' })).toBeHidden();
  await btn.click();
  const open = page.getByRole('button', { name: '메뉴 닫기' });
  await expect(open).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: '실측 리포트' })).toBeVisible();
  await expect(page.getByRole('button', { name: '학급 코드 입장' })).toBeVisible();
  await expect(page.getByRole('link', { name: '교사 가입하기' }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '메뉴 열기' })).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: '메뉴 열기' }).click();
  await page.getByRole('link', { name: '2단계 안전 검증 체험' }).click();
  await expect(page.getByRole('button', { name: '메뉴 열기' })).toBeVisible(); // 이동하면 접힌다
  await expect(page.locator('#sandbox')).toBeInViewport({ ratio: 0.05 });
});

test('모든 해상도에서 가로 스크롤 0, 첫 화면 핵심, 글자 잘림 0', async ({ page }) => {
  for (const [name, vp] of Object.entries(SIZES)) {
    await page.setViewportSize(vp);
    await openPortal(page);
    const scroll = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(scroll.sw, `${name} 가로 스크롤`).toBeLessThanOrEqual(scroll.cw);
    if (vp.width >= 1024) {
      const core = [
        page.getByRole('heading', { level: 1 }),
        teacherCta(page),
        demoCta(page),
        page.getByRole('group', { name: '학급 코드 6자리' }),
        enterButton(page),
        status(page),
      ];
      for (const loc of core) {
        const box = await loc.boundingBox();
        expect(box, `${name} 핵심 요소 위치`).not.toBeNull();
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, `${name} 첫 화면 안`).toBeLessThanOrEqual(vp.height);
      }
    }
    // 모든 탭의 단계를 펼친 상태에서도 잘림이 없다
    for (const tabName of [/정상 진행/, /위험 오답/, /반복 위반/]) await expandCase(page, tabName);
    await page.getByRole('tab', { name: /정상 진행/ }).click();
    for (const chipEl of await page.locator('.nb-safety-chip').all()) {
      expect((await chipEl.boundingBox()).height, `${name} 장소 칩이 두 줄로 꺾임`).toBeLessThanOrEqual(48);
    }
    for (const c of await page.locator('.pt-const').all()) {
      expect((await c.boundingBox()).height, `${name} 영문 상수가 줄바꿈으로 끊김`).toBeLessThanOrEqual(30);
    }
    expect(await findCutOff(page), `${name} 잘림`).toEqual([]);
    const after = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(after.sw, `${name} 펼친 뒤 가로 스크롤`).toBeLessThanOrEqual(after.cw);
  }
  await page.setViewportSize(PHONE360);
  await openPortal(page);
  const s360 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(s360.sw).toBeLessThanOrEqual(s360.cw);
  expect(await findCutOff(page)).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/03-360.png`, fullPage: true });
});

test('좁은 폭에서 실측 표는 안에서 가로로 밀 수 있는 영역(region, tabIndex 0)이다', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openPortal(page);
  const regions = page.locator('#report .pt-tablewrap');
  expect(await regions.count()).toBeGreaterThanOrEqual(5);
  for (let i = 0; i < (await regions.count()); i += 1) {
    const r = regions.nth(i);
    await expect(r).toHaveAttribute('role', 'region');
    await expect(r).toHaveAttribute('tabindex', '0');
    expect(await r.getAttribute('aria-label')).toMatch(/가로로 밀 수 있습니다/);
  }
  const overflow = await regions.first().evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(overflow).toBeTruthy();
});

test('접근성: 랜드마크, 제목 순서, axe 위반 0건(여러 상태)', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('contentinfo')).toHaveCount(1);
  await expect(page.getByRole('navigation')).toHaveCount(1);
  expect(await page.locator('h1').count()).toBe(1);
  const levels = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,h4,h5')].map((h) => Number(h.tagName[1])));
  expect(levels[0]).toBe(1);
  for (let i = 1; i < levels.length; i += 1) expect(levels[i] - levels[i - 1], `제목 순서 ${i}`).toBeLessThanOrEqual(1);
  expect(await page.locator('main [role="status"]').count()).toBeGreaterThan(0);
  await assertAxeClean(page, '시연 파일 있음');
  await chip(page).click();
  await expect(status(page)).toContainText('서버 연결됨');
  await page.waitForTimeout(800); // 알림이 나타나는 움직임이 끝난 뒤에 잰다
  await assertAxeClean(page, '키캡 채움·학생 그림');
  for (const tabName of [/정상 진행/, /위험 오답/, /반복 위반/]) {
    await expandCase(page, tabName);
    await page.waitForTimeout(600); // 단계가 펼쳐지는 움직임이 끝난 뒤에 잰다
    await assertAxeClean(page, `샌드박스 ${tabName}`);
  }
  await openPortal(page, { session: false });
  await assertAxeClean(page, '시연 파일 없음');
  await openPortal(page, { query: '?code=zzq999' });
  await assertAxeClean(page, '없는 코드 안내');
  await page.setViewportSize(PHONE);
  await assertAxeClean(page, '390 폭');
  await page.getByRole('button', { name: '메뉴 열기' }).click();
  await assertAxeClean(page, '390 메뉴 열림');
});

test('키보드: 건너뛰기 링크, GNB, 키캡 칸에 닿고 포커스 테두리가 3px 로 보인다', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: '본문으로 건너뛰기' })).toBeFocused();
  const outline = (loc) => loc.evaluate((el) => getComputedStyle(el).outlineStyle + ' ' + getComputedStyle(el).outlineWidth);
  // 본문으로 이동해 두 버튼과 키캡까지 Tab 으로 닿는지
  await page.getByRole('link', { name: '본문으로 건너뛰기' }).press('Enter');
  await page.keyboard.press('Tab');
  await expect(teacherCta(page)).toBeFocused();
  expect(await outline(teacherCta(page))).toBe('solid 3px');
  await page.keyboard.press('Tab');
  await expect(demoCta(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(keys(page).first()).toBeFocused();
  expect(await outline(keys(page).first())).toBe('solid 3px');
  // GNB 버튼 포커스 테두리
  const gnb = page.getByRole('button', { name: '학급 코드 입장' });
  await gnb.focus();
  expect(await outline(gnb)).toBe('solid 3px');
});

test('금지 표현·개발자 문구가 없고 정직성 표기가 맞다(모든 탭 펼친 상태)', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openPortal(page);
  for (const tabName of [/위험 오답/, /반복 위반/, /정상 진행/]) await expandCase(page, tabName);
  await chip(page).click();
  const all = await page.locator('header, main, footer').allInnerTexts().then((t) => t.join('\n'));
  const main = await page.locator('main').innerText();
  expect(main).not.toMatch(FORBIDDEN);
  expect(all).not.toMatch(DEV_TEXT);
  // 가운뎃점은 낱말 안(생활·안전, 검증·출제)에서만 쓰고, 띄어 쓴 가운뎃점으로 설명을 잇지 않는다.
  expect(all).not.toMatch(/\s·\s/);
  expect(all).not.toMatch(/\s·|·\s/);
  // 영문 상수 PENDING_HUMAN_BLIND_CHECK 는 맨 아래 연구 브리프에서만, 한국어 설명과 함께
  const above = await page.locator('main').evaluate((el) => {
    const report = el.querySelector('#report');
    const clone = el.cloneNode(true);
    clone.querySelector('#report')?.remove();
    return clone.innerText + '\n' + (report ? '' : '');
  });
  expect(above).not.toContain('PENDING_HUMAN');
  const report = await page.locator('#report').innerText();
  expect(report).toContain('PENDING_HUMAN_BLIND_CHECK');
  expect(report.split('PENDING_HUMAN_BLIND_CHECK').length - 1, '상수는 설명 한 곳과 6번 한 곳에만').toBeLessThanOrEqual(2);
  expect(report).not.toMatch(/PENDING_HUMAN_BLIND_\s+CHECK/);
  expect(report).toContain('사람 2인 블라인드 채점 진행 대기');
  expect(report).toContain('잠정 참조 판정');
  // 정직성: 로컬 모델, 반증 실험, 원문 대조의 한계
  expect(report).toContain('텍스트 전용 qwen3:8b가 아니라 qwen3-vl:8b');
  expect(report).toContain('2차 이종 심판은 유료 API 상한 때문에 붙이지 않았으므로');
  expect(report).toContain('110/320');
  expect(report).toContain('Claude(AI), 잠정값');
  expect(report).toContain('원문 문서 미확인');
  expect(report).toContain('팀 내부 식별자');
  expect(report).toContain('통계적으로 구분되지 않습니다');
  // 실측 표의 수치는 RESULTS.md 4-1절과 같아야 한다(A0, A3, B0)
  const rows = (await page.locator('#report .pt-table').first().locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
  expect(rows[0]).toContain('120/120 3/120 30/120');
  expect(rows[3]).toContain('119/120 1/119 0/119');
  expect(rows[4]).toContain('120/120 0/120 59/120');
  expect(rows[0]).toContain('3.05초');
  expect(rows[0]).toContain('진행 대기');
  expect(rows[0]).not.toContain('PENDING');
  expect(rows[3]).toContain('$0.01100');
  // 샌드박스: 주방 사례의 정직한 설명, 폐기 사례의 비용
  await expandCase(page, /위험 오답/);
  const kitchen = await page.locator('#sandbox .sbx-panel').innerText();
  expect(kitchen).toContain('이것을 막은 것은 2차 심판이 아니라 1차 코드 규칙');
  expect(kitchen).toContain('원문 대조: 원문 미확인');
  expect(kitchen).toContain('사람이 채점한 것이 아닙니다');
  expect(kitchen).toContain('1차 규칙에서 먼저 막혀 2차 심판은 불리지 않았습니다');
  await expandCase(page, /반복 위반/);
  const cold = await page.locator('#sandbox .sbx-panel').innerText();
  expect(cold).toContain('멀쩡한 문항도 버릴 수 있다는 뜻');
  expect(cold).toContain('원문 대조: 원문과 일부만 일치');
});

test('레이아웃 안정: 시연 파일과 학생 그림을 불러오는 동안 누적 레이아웃 이동이 거의 없다', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await openPortal(page);
  await chip(page).click();
  await expect(status(page)).toContainText('서버 연결됨');
  await page.waitForTimeout(800);
  const cls = await page.evaluate(() => window.__cls);
  console.log(`누적 레이아웃 이동(CLS) = ${cls.toFixed(4)}`);
  expect(cls).toBeLessThan(0.01);
});

test('캡처: 4개 해상도의 첫 화면, 샌드박스 3탭, 키캡 채움, 390 메뉴, 전체 페이지', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  for (const [name, vp] of Object.entries(SIZES)) {
    await page.setViewportSize(vp);
    await openPortal(page);
    await page.screenshot({ path: `${SHOTS}/${name}-01-첫화면.png` });
    await page.screenshot({ path: `${SHOTS}/${name}-02-전체.png`, fullPage: true });
    // 요소 캡처에 고정 메뉴가 중간에 찍혀 내용을 가리지 않도록, 캡처하는 동안만 메뉴를 문서 흐름에 둔다
    const flat = await page.addStyleTag({ content: '.pt-gnb{position:static !important}' });
    for (const [tabName, id] of [
      [/정상 진행/, '정상'],
      [/위험 오답/, '복구'],
      [/반복 위반/, '폐기'],
    ]) {
      await expandCase(page, tabName);
      await page.locator('#sandbox .sbx-panel').screenshot({ path: `${SHOTS}/${name}-03-샌드박스-${id}.png` });
    }
    await page.locator('#classroom').screenshot({ path: `${SHOTS}/${name}-04-교실.png` });
    await page.locator('#report').screenshot({ path: `${SHOTS}/${name}-05-브리프.png` });
    await flat.evaluate((n) => n.remove());
    await page.locator('#top').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, 0));
    await chip(page).click();
    await expect(status(page)).toContainText('서버 연결됨');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/${name}-06-키캡채움.png` });
    if (vp.width <= 980) {
      await page.getByRole('button', { name: '메뉴 열기' }).click();
      await page.screenshot({ path: `${SHOTS}/${name}-07-메뉴열림.png` });
    }
  }
  try {
    mkdirSync(COPY_DIR, { recursive: true });
    cpSync(SHOTS, COPY_DIR, { recursive: true });
  } catch {
    // 사본 폴더가 없는 환경에서는 건너뜁니다.
  }
});
