// 학생 화면(서버 연결판) 브라우저 확인: npm run test:e2e:play
//
// 필요한 것(이 테스트는 서버를 켜지 않습니다):
//   1) MySQL + 서버:  cd server && ./scripts/dev-mysql.sh start && SPRING_PROFILES_ACTIVE=local ./gradlew bootRun   (8080)
//   2) 화면 빌드 + 개발 서버:  npm run build:play && npm run dev   (5173, 서버의 CORS 허용 주소)
// 테스트마다 새 학급·학생을 만들어서 몇 번을 돌려도 같은 결과가 나옵니다(로컬 DB 에 e2e 학급이 쌓입니다).
// 정답은 화면이 아니라 테스트 쪽에서만 문항 원본 파일(server/.../seed/mult_items.json)을 읽어 씁니다.
// 스크린샷(1024×768)은 test-results/play/ 에 남습니다.
//
// PLAY_E2E 환경변수가 없으면(= npm run test:e2e) 이 파일의 테스트는 모두 건너뜁니다.
import { test, expect } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

test.skip(!process.env.PLAY_E2E, '서버가 필요한 테스트입니다. npm run test:e2e:play 로 실행합니다.');
test.describe.configure({ mode: 'serial' });

const API = process.env.PLAY_API || 'http://127.0.0.1:8080';
const BASE = process.env.PLAY_BASE || 'http://127.0.0.1:5173';
const PLAY = BASE + '/multiplication-worksheet/play.html';
const SHOTS = 'test-results/play';
const TABLET = { width: 1024, height: 768 };
const TEACHER = { email: 'teacher@neulbom.kr', password: 'neulbom1234' };

// ---------- 정답(테스트 쪽에서만) ----------
const SEED = JSON.parse(readFileSync(new URL('../../server/src/main/resources/seed/mult_items.json', import.meta.url), 'utf8'));
/** 묶음(가, 라 …)의 기본 문항(변형 아님, 단 없음)을 순서대로: [{answers:[빈칸별 정답], options:[빈칸별 보기], help}] */
function seedItems(unit) {
  return SEED.filter((i) => i.set === unit && !i.variant && i.dan == null)
    .sort((a, b) => a.idx - b.idx)
    .map((i) => ({ answers: i.blanks.map((b) => b.ans), options: i.blanks.map((b) => b.opts), help: i.help }));
}
const GA = seedItems('가');
const RA = seedItems('라');

// ---------- 공유 상태 ----------
let teacherApi; // 교사 토큰을 붙인 요청 도구
let classroom; // {id, joinCode}
let alias;
let pinAlias; // PIN 1234 가 있는 학생(테스트 8)
let page; // 테스트 1~4 가 같은 탭을 씁니다(새로 고침 확인을 위해)
const studentResponses = []; // 화면이 받은 학생 API 응답(JSON) 전부 — 테스트 5 에서 정답 키 검사

async function shot(p, name) {
  await p.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** JSON 안에서 이름이 names 중 하나인 키의 경로를 모두 찾습니다(대소문자 무시). */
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

async function json(res) {
  expect(res.ok(), `${res.url()} → ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

/** 학급 코드 → 학생 고르기까지(내 활동 목록이 보일 때까지). */
async function enter(p) {
  await p.goto(PLAY);
  await p.locator('#joincode').fill(classroom.joinCode.toLowerCase()); // 소문자로 넣어도 대문자로 바뀜
  await expect(p.locator('#joincode')).toHaveValue(classroom.joinCode);
  await p.getByRole('button', { name: /다음/ }).click();
  await p.getByRole('button', { name: alias, exact: true }).click();
  await expect(p.locator('.steprow')).toHaveCount(2);
}

/** 지금 보이는 문제 카드에서 값을 골라 "확인". */
async function answer(p, value) {
  const card = p.locator('.card');
  await card.locator(`.opt[data-v="${value}"]`).click();
  await card.getByRole('button', { name: '확인' }).click();
}

test.beforeAll(async ({ browser, playwright }) => {
  mkdirSync(SHOTS, { recursive: true });
  // 교사 로그인 → 새 학급 → 학생 1명 → mult-가, mult-라 주기
  const anon = await playwright.request.newContext({ baseURL: API });
  const { accessToken } = await json(await anon.post('/api/auth/teacher/login', { data: TEACHER }));
  await anon.dispose();
  teacherApi = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } });
  const stamp = Date.now().toString(36);
  classroom = await json(await teacherApi.post('/api/teacher/classrooms', { data: { name: `e2e반-${stamp}` } }));
  alias = `e2e-${stamp}`;
  const student = await json(await teacherApi.post(`/api/teacher/classrooms/${classroom.id}/students`, { data: { alias, avatar: 'rabbit' } }));
  pinAlias = `e2e-pin-${stamp}`;
  await json(await teacherApi.post(`/api/teacher/classrooms/${classroom.id}/students`, { data: { alias: pinAlias, avatar: 'bear', pin: '1234' } }));
  const sets = await json(await teacherApi.get('/api/teacher/item-sets'));
  for (const code of ['mult-가', 'mult-라']) {
    const set = sets.find((s) => s.code === code);
    await json(await teacherApi.post('/api/teacher/assignments', { data: { itemSetId: set.id, studentIds: [student.id] } }));
  }

  page = await browser.newPage({ viewport: TABLET });
  page.on('response', async (res) => {
    if (!res.url().startsWith(API + '/api/student/') || !res.ok()) return;
    try {
      studentResponses.push({ url: res.url(), body: await res.json() });
    } catch {
      /* 본문 없는 응답은 건너뜀 */
    }
  });
});

test.afterAll(async () => {
  await page?.close();
  await teacherApi?.dispose();
});

test('1. 학급 코드 → 학생 → 활동 → 1번에서 2번 틀리면 도움말 → 정답 → 풀었음', async () => {
  await page.goto(PLAY);
  await expect(page.locator('#joincode')).toBeVisible();
  await shot(page, '01-학급코드');
  await page.locator('#joincode').fill(classroom.joinCode.toLowerCase());
  await expect(page.locator('#joincode')).toHaveValue(classroom.joinCode);
  await page.getByRole('button', { name: /다음/ }).click();
  await expect(page.getByRole('button', { name: alias, exact: true })).toBeVisible();
  await shot(page, '02-학생고르기');
  await page.getByRole('button', { name: alias, exact: true }).click();
  await expect(page.locator('.steprow')).toHaveCount(2);
  await shot(page, '03-내활동');

  await page.locator('.steprow', { hasText: '가단계' }).click();
  await expect(page.locator('.qlist')).toBeVisible();
  await shot(page, '04-단계화면');
  await page.getByRole('link', { name: /1번부터 풀기/ }).click();

  const card = page.locator('.card');
  const item = GA[0];
  const wrongs = item.options[0].filter((v) => v !== item.answers[0]);
  await shot(page, '05-1번문제');

  // 첫 번째 오답: "다시 해 봅시다", 그 보기는 못 누름, 아직 도움말 없음
  await answer(page, wrongs[0]);
  await expect(card.locator('.msg.retry')).toContainText('다시 해 봅시다');
  await expect(card.locator('.msg.retry')).not.toContainText(item.help[0]);
  await expect(card.locator(`.opt[data-v="${wrongs[0]}"]`)).toBeDisabled();
  // 두 번째 오답: 서버가 준 도움말이 보임
  await answer(page, wrongs[1]);
  await expect(card.locator('.msg.retry')).toContainText(item.help[0]);
  await expect(card.locator(`.opt[data-v="${wrongs[1]}"]`)).toBeDisabled();
  await shot(page, '06-오답2번-도움말');

  // 그림 두 묶음을 눌러 센 뒤 정답
  await card.locator('[data-u="0"]').click();
  await card.locator('[data-u="1"]').click();
  await answer(page, item.answers[0]);
  await expect(card.locator('.okm')).toContainText('맞았습니다');
  await expect(card.locator('.bl.ok')).toHaveText(String(item.answers[0]));
  await expect(page.locator('.strip a').first()).toHaveClass(/done/);
  await shot(page, '07-정답');

  await page.getByRole('link', { name: '‹ 목록' }).click();
  await expect(page.locator('.qlist li').first()).toContainText('풀었음');
  await shot(page, '08-단계화면-풀었음');
});

test('2. 새로 고침·다시 들어가기 후 1번은 풀었음, 2번의 막힌 보기가 그대로이고 이어서 풀 수 있다', async ({ browser }) => {
  // 2번에서 한 번 틀린 뒤 새로 고침
  await page.locator('.qlist a').nth(1).click(); // 단계 화면(테스트 1의 끝)에서 2번
  const card = page.locator('.card');
  const item = GA[1];
  const wrong = item.options[0].find((v) => v !== item.answers[0]);
  await answer(page, wrong);
  await expect(card.locator(`.opt[data-v="${wrong}"]`)).toBeDisabled();

  await page.reload();
  await expect(page.locator('.card')).toBeVisible();
  await expect(page.locator('.strip a').first()).toHaveClass(/done/); // 1번 풀었음
  await expect(card.locator(`.opt[data-v="${wrong}"]`)).toBeDisabled(); // 틀린 보기는 그대로 막힘
  await shot(page, '09-새로고침-2번-막힌보기');

  // 창을 닫았다가 다시 들어간 경우(새 브라우저 창 = 토큰 없음): 학급 코드부터 다시
  const other = await browser.newPage({ viewport: TABLET });
  await enter(other);
  await other.locator('.steprow', { hasText: '가단계' }).click();
  await expect(other.locator('.qlist li').first()).toContainText('풀었음');
  await shot(other, '10-다시들어가기-단계화면');
  await other.locator('.qlist a').nth(1).click();
  await expect(other.locator(`.card .opt[data-v="${wrong}"]`)).toBeDisabled();
  await answer(other, item.answers[0]);
  await expect(other.locator('.card .okm')).toContainText('맞았습니다');
  await shot(other, '11-다시들어가기-2번정답');
  await other.close();

  // 원래 탭도 새로 고치면 서버 상태(2번 풀었음)를 받아 옵니다.
  await page.reload();
  await expect(page.locator('.card .okm')).toContainText('맞았습니다');
});

test('3. 빈칸 3개 문항(mult-라 1번)을 순서대로 풀 수 있다', async () => {
  await page.goto(PLAY + '#/');
  await page.locator('.steprow', { hasText: '라단계' }).click();
  await page.getByRole('link', { name: /1번부터 풀기/ }).click();
  const card = page.locator('.card');
  const item = RA[0];
  expect(item.answers.length).toBe(3);
  await expect(card.locator('.bl')).toHaveCount(3);

  for (let b = 0; b < 3; b++) {
    await expect(card.locator('.bl').nth(b)).toHaveClass(/on/); // 지금 풀 빈칸 표시
    await answer(page, item.answers[b]);
    await expect(card.locator('.bl.ok')).toHaveCount(b + 1);
    await expect(card.locator('.bl').nth(b)).toHaveText(String(item.answers[b]));
    if (b === 0) await shot(page, '12-라1번-빈칸1맞음');
  }
  await expect(card.locator('.okm')).toContainText('맞았습니다');
  await shot(page, '13-라1번-다풀음');
});

test('4. 모든 문항을 풀고 "혼자서 했습니다"로 마치면 교사 API 에 COMPLETED, ALONE, 문항별 틀린 횟수가 나온다', async () => {
  await page.goto(PLAY + '#/');
  await page.locator('.steprow', { hasText: '가단계' }).click();
  await page.getByRole('link', { name: /1번부터 풀기/ }).click();

  // 정리 화면이 나올 때까지: 문제면(안 풀었으면) 정답을 내고, "다음" 단추로 넘어갑니다.
  for (let guard = 0; guard < 12; guard++) {
    const current = (await page.locator('.strip a[aria-current]').textContent()).trim();
    if (current === '정리') break;
    if (/^\d+$/.test(current) && (await page.locator('.card.done').count()) === 0) {
      const item = GA[Number(current) - 1];
      for (let b = 0; b < item.answers.length; b++) await answer(page, item.answers[b]);
      await expect(page.locator('.card .okm')).toBeVisible();
    }
    // "다음"을 누르고, 순서 띠의 지금 칸이 바뀔 때까지 기다립니다(바뀌기 전 화면을 읽지 않도록).
    const before = await page.locator('.strip a[aria-current]').getAttribute('href');
    await page.locator('.navrow a').last().click();
    await expect(page.locator('.strip a[aria-current]')).not.toHaveAttribute('href', before);
  }
  await expect(page.locator('.finish')).toBeVisible();
  await shot(page, '14-정리-마치기');

  await page.getByRole('button', { name: '혼자서 했습니다' }).click();
  await expect(page.getByText('다 했습니다.')).toBeVisible();
  await shot(page, '15-다했습니다');

  // 교사 API: 회차 결과
  const assignments = await json(await teacherApi.get(`/api/teacher/classrooms/${classroom.id}/assignments`));
  const ga = assignments.find((a) => a.itemSetCode === 'mult-가');
  expect(ga.sessions).toHaveLength(1);
  const detail = await json(await teacherApi.get(`/api/teacher/sessions/${ga.sessions[0].id}`));
  expect(detail.status).toBe('COMPLETED');
  expect(detail.selfReport).toBe('ALONE');
  expect(detail.items.map((i) => i.status)).toEqual(GA.map(() => 'CORRECT'));
  expect(detail.items.map((i) => i.wrongCount)).toEqual([2, 1, 0, 0, 0, 0, 0]);
  expect(detail.items[0].hintOpened).toBe(true);
  expect(detail.items[0].tapCount).toBe(2);
  console.log('교사 회차 결과:', JSON.stringify(detail.items.map(({ label, status, wrongCount, tapCount, hintOpened }) => ({ label, status, wrongCount, tapCount, hintOpened }))));

  await page.getByRole('link', { name: /내 활동으로/ }).click();
  await expect(page.locator('.steprow')).toHaveCount(2);
});

test('5. 화면 파일(play.html)과 화면이 받은 문항 응답에 정답 키가 없다', async ({ request }) => {
  const html = await (await request.get(PLAY)).text();
  expect(html.length).toBeGreaterThan(100000); // 그림 데이터가 들어간 빌드 결과물
  expect(html).not.toContain('"ans"');
  expect(html).not.toContain('"answer"');
  expect(html).not.toContain('const ITEMS');

  const sessions = studentResponses.filter((r) => /\/sessions$/.test(r.url));
  expect(sessions.length).toBeGreaterThan(0);
  for (const r of studentResponses) expect(findKeys(r.body, ['answer', 'ans']), r.url).toEqual([]);
});

test('6. 1024×768 문제 화면에 가로 스크롤이 없다(1280×800 도 확인)', async ({ browser }) => {
  const sizes = [TABLET, { width: 1280, height: 800 }];
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const [unit, n] of [['라', 1], ['가', 4]]) {
      await page.goto(PLAY + '#/');
      await page.locator('.steprow', { hasText: `${unit}단계` }).click();
      await page.getByRole('link', { name: /1번부터 풀기/ }).click();
      if (n > 1) await page.locator('.strip a', { hasText: new RegExp(`^${n}$`) }).click();
      await expect(page.locator('.card')).toBeVisible();
      const m = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        scrollHeight: document.documentElement.scrollHeight,
        clientHeight: document.documentElement.clientHeight,
      }));
      console.log(`play ${unit}${n} ${size.width}×${size.height}:`, JSON.stringify(m));
      expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
      await shot(page, `16-문제화면-${unit}${n}-${size.width}x${size.height}`);
    }
  }
  await page.setViewportSize(TABLET);

  // 비교용: 지금의 정적 활동지(index.html)의 같은 문제 화면
  const original = await browser.newPage({ viewport: TABLET });
  for (const [unit, setIndex, pos] of [['라', 3, 0], ['가', 0, 3]]) {
    await original.goto(`${BASE}/multiplication-worksheet/index.html#/s/${setIndex}/${pos}`);
    await expect(original.locator('.card')).toBeVisible();
    const m = await original.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
    }));
    console.log(`원래 활동지 ${unit}${pos + 1} 1024×768:`, JSON.stringify(m));
    await shot(original, `17-비교-원래활동지-${unit}${pos + 1}-1024x768`);
  }
  await original.close();
});

test('7. 보내다가 응답을 못 받으면 "다시 보내기"가 보이고, 같은 요청 번호로 다시 보내 서버에는 한 번만 기록된다', async () => {
  await page.goto(PLAY + '#/');
  await page.locator('.steprow', { hasText: '라단계' }).click();
  await page.locator('.qlist a').nth(1).click(); // 라 2번
  const card = page.locator('.card');
  const item = RA[1];
  const wrong = item.options[0].find((v) => v !== item.answers[0]);

  // 첫 요청: 서버에는 전달해서 기록되게 한 뒤, 화면에는 응답 대신 연결 끊김을 돌려줍니다.
  const bodies = [];
  page.on('request', (req) => {
    if (req.url().includes('/submissions') && req.method() === 'POST') bodies.push(req.postDataJSON());
  });
  let cut = true;
  await page.route('**/submissions', async (route) => {
    if (!cut) return route.continue();
    cut = false;
    await route.fetch(); // 서버는 받아서 기록함
    await route.abort('internetdisconnected'); // 화면은 응답을 못 받음
  });

  await answer(page, wrong);
  await expect(card.locator('.sendfail')).toContainText('보내지 못했습니다');
  await expect(card.getByRole('button', { name: '확인' })).toBeDisabled();
  await shot(page, '18-보내지못함-다시보내기');
  await card.getByRole('button', { name: '다시 보내기' }).click();
  await expect(card.locator('.msg.retry')).toContainText('다시 해 봅시다');
  await expect(card.locator('.sendfail')).toHaveCount(0);
  await expect(card.locator(`.opt[data-v="${wrong}"]`)).toBeDisabled();
  await page.unroute('**/submissions');

  expect(bodies).toHaveLength(2);
  expect(bodies[1].clientRequestId).toBe(bodies[0].clientRequestId);
  // 교사 API: 라 2번의 틀린 횟수는 1(두 번 보냈지만 한 번만 기록)
  const assignments = await json(await teacherApi.get(`/api/teacher/classrooms/${classroom.id}/assignments`));
  const ra = assignments.find((a) => a.itemSetCode === 'mult-라');
  const detail = await json(await teacherApi.get(`/api/teacher/sessions/${ra.sessions[0].id}`));
  expect(detail.items[1].wrongCount).toBe(1);
});

test('8. PIN 이 있는 학생은 번호 4자리로 들어가고, 토큰이 틀리면(401) 들어가기 화면으로 돌아간다', async ({ browser }) => {
  const p = await browser.newPage({ viewport: TABLET });
  await p.goto(PLAY);
  await expect(p.locator('#joincode')).toHaveValue(''); // 새 창: 기억된 학급 코드 없음
  await p.locator('#joincode').fill(classroom.joinCode);
  await p.getByRole('button', { name: /다음/ }).click();
  await p.getByRole('button', { name: pinAlias, exact: true }).click();
  await expect(p.locator('#pin')).toBeVisible();
  await shot(p, '19-PIN입력');
  await p.locator('#pin').fill('0000');
  await p.getByRole('button', { name: /들어가기/ }).click();
  await expect(p.locator('.lmsg')).toContainText('번호가 맞지 않습니다');
  await p.locator('#pin').fill('1234');
  await p.getByRole('button', { name: /들어가기/ }).click();
  // 이 학생에게는 활동을 주지 않았으므로 빈 목록 문구가 보입니다.
  await expect(p.getByText('아직 받은 활동이 없습니다')).toBeVisible();
  await shot(p, '19b-PIN학생-빈활동목록');

  // 토큰을 망가뜨리고 새로 고치면 서버가 401 → 들어가기 화면(학급 코드는 기억됨)
  await p.evaluate(() => sessionStorage.setItem('neulbom.play.token', 'broken-token'));
  await p.reload();
  await expect(p.locator('#joincode')).toBeVisible();
  await expect(p.locator('#joincode')).toHaveValue(classroom.joinCode);
  await expect(p.locator('.lmsg')).toContainText('다시 들어와 주세요');
  await shot(p, '20-401-들어가기로');
  await p.close();
});
