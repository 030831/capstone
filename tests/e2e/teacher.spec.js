// 교사 화면(#/teacher) 브라우저 확인: npm run test:e2e:teacher
//
// 필요한 것(이 테스트는 서버를 켜지 않습니다):
//   1) MySQL + 서버:  cd server && ./scripts/dev-mysql.sh start && SPRING_PROFILES_ACTIVE=local ./gradlew bootRun   (8080)
//   2) 개발 서버:     npm run dev   (5173, 서버의 CORS 허용 주소)
// 테스트마다 새 학급을 만들어 서로 영향이 없습니다(로컬 DB 에 e2e 학급이 쌓입니다).
// 학생 풀이는 화면이 아니라 학생 API 를 직접 불러 만듭니다. 정답은 문항 원본 파일(seed/mult_items.json)에서 읽습니다.
// 스크린샷은 test-results/teacher/ 에 남습니다(1280×800, 회차 결과 화면은 1024×768 도).
//
// TEACHER_E2E 환경변수가 없으면(= npm run test:e2e) 이 파일의 테스트는 모두 건너뜁니다.
import { test, expect } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { reasonSentences } from '../../src/teacher/labels.js';

// 2026-12-10(S3): index.html 이 '늘봄 통합 시연 관문'(src/portal/)으로 바뀌어 옛 교사 화면(#/teacher, src/teacher/)은
// 더 이상 열리지 않습니다. 새 교사 앱(teacher.html)은 tests/e2e/teacherapp.spec.js·teacher-pipeline.spec.js 가 시험합니다.
// 옛 화면 코드와 단위 테스트(teacher-labels·teacher-insight)는 보존하고, 이 화면 시험은 건너뜁니다.
test.skip(true, '옛 교사 화면(index.html#/teacher)은 시연 관문으로 바뀌어 열리지 않습니다. 새 교사 앱은 test:e2e:teacherapp 으로 시험합니다.');

const API = process.env.TEACHER_API || 'http://127.0.0.1:8080';
const BASE = process.env.TEACHER_BASE || 'http://127.0.0.1:5173';
const SHOTS = 'test-results/teacher';
const PC = { width: 1280, height: 800 };
const TABLET = { width: 1024, height: 768 };
const TEACHER = { email: 'teacher@neulbom.kr', password: 'neulbom1234' };

// ---------- 정답(테스트 쪽에서만) ----------
const SEED = JSON.parse(
  readFileSync(
    new URL('../../server/src/main/resources/seed/mult_items.json', import.meta.url),
    'utf8',
  ),
);
/** 묶음 가의 기본 문항: [{answers:[빈칸별 정답]}] */
const GA = SEED.filter((i) => i.set === '가' && !i.variant && i.dan == null)
  .sort((a, b) => a.idx - b.idx)
  .map((i) => ({ answers: i.blanks.map((b) => b.ans) }));

test.use({ viewport: PC });

async function shot(page, name, opts = {}) {
  // 맨 위로 올린 뒤 찍습니다(스크롤된 채 전체 화면을 찍으면 숨겨 둔 "본문으로 바로가기"가 그림에 끼어듭니다).
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true, ...opts });
}

async function json(res) {
  expect(res.ok(), `${res.url()} → ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

const stamp = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

/** 교사 토큰을 붙인 요청 도구. */
async function teacherRequest(playwright) {
  const anon = await playwright.request.newContext({ baseURL: API });
  const { accessToken } = await json(await anon.post('/api/auth/teacher/login', { data: TEACHER }));
  await anon.dispose();
  return playwright.request.newContext({
    baseURL: API,
    extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` },
  });
}

/**
 * 테스트마다 쓰는 새 학급: 학급 → 학생 1명 → mult-가 주기 → (solve 면) 학생이 태블릿으로 1번 문항에서
 * 틀린 값 2번 뒤 정답(그림은 3번 누름). 학생 API 를 직접 부릅니다.
 */
async function makeFixture(playwright, { solve = true } = {}) {
  const api = await teacherRequest(playwright);
  const s = stamp();
  const classroom = await json(
    await api.post('/api/teacher/classrooms', { data: { name: `e2e교사-${s}` } }),
  );
  const alias = `e2e학생-${s}`;
  const student = await json(
    await api.post(`/api/teacher/classrooms/${classroom.id}/students`, {
      data: { alias, avatar: 'cat' },
    }),
  );
  const sets = await json(await api.get('/api/teacher/item-sets'));
  const ga = sets.find((x) => x.code === 'mult-가');
  await json(
    await api.post('/api/teacher/assignments', {
      data: { itemSetId: ga.id, studentIds: [student.id] },
    }),
  );

  const fx = { api, classroom, student, alias, webSessionId: null, wrongValues: [] };
  if (!solve) return fx;

  const anon = await playwright.request.newContext({ baseURL: API });
  const { accessToken } = await json(
    await anon.post('/api/auth/student/login', {
      data: { joinCode: classroom.joinCode, studentId: student.id },
    }),
  );
  await anon.dispose();
  const st = await playwright.request.newContext({
    baseURL: API,
    extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` },
  });
  const [mine] = await json(await st.get('/api/student/assignments'));
  const session = await json(
    await st.post(`/api/student/assignments/${mine.assignmentId}/sessions`),
  );
  const item = session.items[0];
  const answer = GA[0].answers[0];
  const wrong = item.blanks[0].options.filter((v) => v !== answer).slice(0, 2);
  const submit = (value, tapCount) =>
    st.post(`/api/student/sessions/${session.sessionId}/items/${item.itemId}/submissions`, {
      data: { blankSeq: 0, value, tapCount, clientRequestId: `e2e-${stamp()}` },
    });
  await json(await submit(wrong[0], 1));
  const second = await json(await submit(wrong[1], 2));
  expect(second.hintOpened).toBe(true); // 같은 빈칸에서 2번 틀리면 화면 도움말이 열림
  await json(await submit(answer, 3));
  await st.dispose();

  fx.webSessionId = session.sessionId;
  fx.wrongValues = wrong;
  return fx;
}

/** 로그인 화면에서 로그인. */
async function login(page) {
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await page.getByLabel('이메일').fill(TEACHER.email);
  await page.getByLabel('비밀번호').fill(TEACHER.password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible();
}

/** 주소로 바로 가서(로그인 화면이 나오면 로그인) 그 화면을 엽니다. */
async function open(page, hash) {
  await page.goto(`${BASE}/${hash}`);
  if (await page.getByRole('heading', { name: '교사 로그인' }).isVisible()) await login(page);
}

/** 문항 카드: n번 = 가n (묶음 가의 문항 번호). */
const itemCard = (page, n) => page.getByTestId(`item-가${n}`);

/** 가로 스크롤이 없는지. */
async function noHorizontalScroll(page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll, `scrollWidth ${scroll} > innerWidth ${width}`).toBeLessThanOrEqual(width);
}

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

test('1. 로그인 → 학급 만들기 → 학생 추가 → 활동 주기 → 학급 코드와 학생이 보인다', async ({
  page,
  playwright,
}) => {
  await page.goto(`${BASE}/#/teacher`);
  await shot(page, '01-로그인');
  // 틀린 비밀번호는 안내 문구
  await page.getByLabel('이메일').fill(TEACHER.email);
  await page.getByLabel('비밀번호').fill('wrong-password');
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.getByText('이메일 또는 비밀번호가 올바르지 않습니다.')).toBeVisible();
  await page.getByLabel('비밀번호').fill(TEACHER.password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.getByRole('heading', { name: '내 학급' })).toBeVisible();

  const s = stamp();
  const className = `e2e교사UI-${s}`;
  await page.getByLabel('학급 이름').fill(className);
  await page.getByRole('button', { name: '학급 만들기' }).click();
  await expect(page.getByText(`"${className}" 학급을 만들었습니다.`)).toBeVisible();
  await shot(page, '02-학급목록');
  await page.getByRole('link', { name: new RegExp(className) }).click();

  // 학급 화면: 학생 추가(가명, 아바타 고양이, PIN 없음)
  await expect(page.getByRole('heading', { name: className, level: 1 })).toBeVisible();
  await expect(page.getByText('실명은 쓰지 말고 가명으로 적어 주세요.')).toBeVisible();
  const alias = `e2e학생UI-${s}`;
  await page.getByLabel('가명').fill(alias);
  await page.getByRole('radio', { name: '고양이' }).check();
  await page.getByRole('button', { name: '학생 추가' }).click();
  await expect(page.getByText(`${alias} 학생을 추가했습니다.`)).toBeVisible();

  // 활동 주기: 묶음 가(기본)를 이 학생에게
  await page.getByRole('radio', { name: /^묶음 가 · .*\(기본\)$/ }).check();
  await page.getByRole('checkbox', { name: alias }).check();
  await page.getByRole('button', { name: '활동 주기' }).click();
  await expect(page.getByText(`${alias}에게 활동을 주었습니다.`)).toBeVisible();
  // 같은 묶음을 다시 주면 건너뛰었다고 알림
  await page.getByRole('checkbox', { name: alias }).check();
  await page.getByRole('button', { name: '활동 주기' }).click();
  await expect(page.getByText(`${alias}는 이미 받은 활동이라 건너뛰었습니다.`)).toBeVisible();

  // 학급 코드(서버 값과 같음)와 학생 카드(받은 활동)
  const api = await teacherRequest(playwright);
  const classes = await json(await api.get('/api/teacher/classrooms'));
  const created = classes.find((c) => c.name === className);
  await api.dispose();
  await expect(page.getByTestId('join-code')).toHaveText(created.joinCode);
  await expect(page.getByText('학생은 이 코드로 들어옵니다.')).toBeVisible();
  const card = page.getByRole('link', { name: new RegExp(alias) });
  await expect(card).toBeVisible();
  await expect(card).toContainText('받은 활동: 묶음 가(기본)');
  await expect(page.getByRole('link', { name: /학생 화면 열기/ })).toHaveAttribute(
    'href',
    /multiplication-worksheet\/play\.html/,
  );
  await shot(page, '03-학급화면');
});

test('2. 태블릿 회차 결과: 틀린 횟수 2, 틀리게 고른 값과 나올 수 있는 이유, 화면 도움말 열림', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright);
  const detail = await json(await fx.api.get(`/api/teacher/sessions/${fx.webSessionId}`));
  await fx.api.dispose();

  // 학생 화면에서 회차를 눌러 들어갑니다.
  await open(page, `#/teacher/s/${fx.student.id}`);
  await expect(page.getByRole('heading', { name: fx.alias, level: 1 })).toBeVisible();
  await shot(page, '04-학생화면-태블릿');
  await page.locator('.tc-session-row').first().click();
  await expect(page).toHaveURL(new RegExp(`#/teacher/r/${fx.webSessionId}$`));

  const first = itemCard(page, 1);
  await expect(first.getByTestId('item-status')).toHaveText('맞힘');
  await expect(first.getByTestId('wrong-count')).toHaveText('2번');
  await expect(first.getByTestId('tap-count')).toHaveText('3번');
  await expect(first.getByTestId('hint')).toHaveText('열림');
  const wrongBox = first.getByTestId('wrong-choices');
  for (const v of fx.wrongValues) await expect(wrongBox).toContainText(`고른 값 ${v}`);
  await expect(wrongBox.getByText('이 값이 나올 수 있는 이유').first()).toBeVisible();
  // 서버가 준 이유를 화면 문장으로 바꾼 것이 모두 보입니다.
  for (const w of detail.items[0].wrongChoices) {
    for (const sentence of reasonSentences(w.reasons))
      await expect(wrongBox).toContainText(sentence);
  }
  // 정답은 식 모양(빈칸 하나면 그 수)
  await expect(first.locator('.tc-answer')).toContainText(String(GA[0].answers[0]));
  // 위치 표시
  await expect(page.getByRole('navigation', { name: '위치' })).toContainText(fx.alias);
  await shot(page, '05-회차결과-태블릿');
  await page.setViewportSize(TABLET);
  await shot(page, '05-회차결과-태블릿-1024x768');

  // 인쇄 모양: 메뉴·버튼·위치 표시는 숨고 결과만 남습니다.
  await page.setViewportSize(PC);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: '인쇄' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: '위치' })).toBeHidden();
  await expect(first.getByRole('radio', { name: '기록 없음' })).toBeHidden();
  await expect(first.locator('.tc-print-only')).toHaveText('기록 없음');
  await shot(page, '05-회차결과-태블릿-인쇄모양');
  await page.emulateMedia({ media: 'screen' });
});

test('3. 사람의 도움 "말로 안내함" 저장 → 새로 고침해도 남고, 화면 도움말 칸은 그대로', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright);
  await open(page, `#/teacher/r/${fx.webSessionId}`);
  const first = itemCard(page, 1);
  await expect(first.getByTestId('hint')).toHaveText('열림');
  await expect(first.getByRole('radio', { name: '기록 없음' })).toBeChecked();

  await first.getByRole('radio', { name: '말로 안내함' }).check();
  await expect(first.getByText('저장했습니다: 말로 안내함')).toBeVisible();
  await expect(first.getByTestId('hint')).toHaveText('열림');

  await page.reload();
  await expect(itemCard(page, 1).getByRole('radio', { name: '말로 안내함' })).toBeChecked();
  await expect(itemCard(page, 1).getByTestId('hint')).toHaveText('열림');

  // 서버에도: supportLevel 은 VERBAL, hintOpened 는 그대로 true
  const detail = await json(await fx.api.get(`/api/teacher/sessions/${fx.webSessionId}`));
  await fx.api.dispose();
  expect(detail.items[0].supportLevel).toBe('VERBAL');
  expect(detail.items[0].hintOpened).toBe(true);
  await shot(page, '06-사람의도움-저장후');
});

test('4. 종이로 푼 결과 넣기: 맞음 / 틀림(+이유) / 입력 안 함, 태블릿 칸은 해당 없음, 고쳐 저장', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright, { solve: false });
  await fx.api.dispose();
  await open(page, `#/teacher/s/${fx.student.id}`);
  await page.getByRole('button', { name: /종이로 푼 결과 넣기/ }).click();
  await expect(page).toHaveURL(/#\/teacher\/r\/\d+$/);
  await expect(page.getByRole('heading', { name: /회차 결과/ })).toBeVisible();

  const [i1, i2, i3] = [itemCard(page, 1), itemCard(page, 2), itemCard(page, 3)];
  // 태블릿 전용 칸은 해당 없음(0 이나 빈칸이 아님)
  for (const id of ['wrong-count', 'tap-count', 'hint'])
    await expect(i1.getByTestId(id)).toHaveText('해당 없음');
  await expect(i1.getByTestId('item-status')).toHaveText('입력 안 함');

  // 1번: 정답, 2번: 틀린 값(정답 - 1), 3번: 비워 둠
  const a1 = GA[0].answers;
  const a2 = GA[1].answers;
  const inputs1 = i1.locator('input.tc-paper-input');
  for (let k = 0; k < a1.length; k++) await inputs1.nth(k).fill(String(a1[k]));
  await i1.getByRole('button', { name: /저장/ }).click();
  await expect(i1.getByText(/저장했습니다/)).toBeVisible();

  const inputs2 = i2.locator('input.tc-paper-input');
  const last = a2.length - 1;
  for (let k = 0; k < a2.length; k++)
    await inputs2.nth(k).fill(String(k === last ? a2[k] - 1 : a2[k]));
  await i2.getByRole('button', { name: /저장/ }).click();
  await expect(i2.getByText(/저장했습니다/)).toBeVisible();

  await expect(i1.getByTestId('item-status')).toHaveText('맞힘');
  await expect(i1.getByTestId('paper-result-0')).toContainText('맞음');
  await expect(i2.getByTestId('item-status')).toHaveText('틀림');
  await expect(i2.getByTestId(`paper-result-${last}`)).toContainText('틀림');
  await expect(i2.getByTestId(`paper-result-${last}`)).toContainText('이 값이 나올 수 있는 이유');
  await expect(i3.getByTestId('item-status')).toHaveText('입력 안 함');
  for (const id of ['wrong-count', 'tap-count', 'hint'])
    await expect(i2.getByTestId(id)).toHaveText('해당 없음');
  await shot(page, '07-종이회차-저장후');
  await page.setViewportSize(TABLET);
  await shot(page, '07-종이회차-저장후-1024x768');
  await page.setViewportSize(PC);

  // 2번을 정답으로 고쳐 저장하면 맞음
  await inputs2.nth(last).fill(String(a2[last]));
  await i2.getByRole('button', { name: /저장/ }).click();
  await expect(i2.getByTestId(`paper-result-${last}`)).toContainText('맞음');
  await expect(i2.getByTestId('item-status')).toHaveText('맞힘');
  await shot(page, '08-종이회차-고쳐저장');
});

test('5. 종이 회차를 "도움을 받아 했습니다"로 마치면 학생 화면 회차 목록에 태블릿 회차와 함께 보인다', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright);
  await fx.api.dispose();
  await open(page, `#/teacher/s/${fx.student.id}`);
  await page.getByRole('button', { name: /종이로 푼 결과 넣기/ }).click();
  await expect(page.getByRole('heading', { name: /회차 결과/ })).toBeVisible();
  // 1번만 정답으로 적고 마침
  const i1 = itemCard(page, 1);
  await i1.locator('input.tc-paper-input').first().fill(String(GA[0].answers[0]));
  await i1.getByRole('button', { name: /저장/ }).click();
  await expect(i1.getByTestId('item-status')).toHaveText('맞힘');

  // 고르지 않고 마치면 안내
  await page.getByRole('button', { name: '마치기' }).click();
  await expect(page.getByText(/돌아보기를 골라 주세요/)).toBeVisible();
  await page.getByRole('radio', { name: '도움을 받아 했습니다' }).check();
  await page.getByRole('button', { name: '마치기' }).click();
  await expect(page.getByTestId('session-status')).toHaveText('마침');
  await expect(page.getByRole('button', { name: '마치기' })).toHaveCount(0);

  // 위치 표시에서 학생으로
  await page
    .getByRole('navigation', { name: '위치' })
    .getByRole('link', { name: fx.alias })
    .click();
  const rows = page.locator('.tc-session-row');
  await expect(rows).toHaveCount(2);
  // 최신순: 종이 회차가 먼저
  await expect(rows.nth(0)).toContainText('종이');
  await expect(rows.nth(0)).toContainText('마침');
  await expect(rows.nth(0)).toContainText('도움을 받아 했습니다');
  await expect(rows.nth(0)).toContainText('7문항 중 1문항 맞힘');
  await expect(rows.nth(0)).toContainText(
    '혼자 풂 0 · 말로 안내함 0 · 시범을 보임 0 · 기록 없음 7',
  );
  await expect(rows.nth(1)).toContainText('태블릿');
  await expect(rows.nth(1)).toContainText('틀린 횟수 합계 2번');
  await expect(rows.nth(1)).toContainText('화면 도움말이 열린 문항 1개');
  await shot(page, '09-학생화면-종이와태블릿');
});

test('6. 어느 화면에도 %, 점수, 등급, 순위 같은 지표가 없다', async ({ page, playwright }) => {
  const fx = await makeFixture(playwright);
  const assignments = await json(
    await fx.api.get(`/api/teacher/classrooms/${fx.classroom.id}/assignments`),
  );
  const paper = await json(
    await fx.api.post(`/api/teacher/assignments/${assignments[0].id}/paper-sessions`),
  );
  await fx.api.dispose();
  const screens = [
    ['#/teacher', '내 학급'],
    [`#/teacher/c/${fx.classroom.id}`, fx.classroom.name],
    [`#/teacher/s/${fx.student.id}`, fx.alias],
    [`#/teacher/r/${fx.webSessionId}`, '회차 결과'],
    [`#/teacher/r/${paper.sessionId}`, '회차 결과'],
  ];
  for (const [hash, heading] of screens) {
    await open(page, hash);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(heading) })).toBeVisible();
    const text = await page.locator('main').innerText();
    // "편의점·문구점" 같은 장소 이름의 "점"은 지표가 아니므로, 수 뒤에 붙은 "점"과 "점수"만 찾습니다.
    expect(text, hash).not.toMatch(/%/);
    expect(text, hash).not.toMatch(/\d\s*점(?!\S)|점수/);
    expect(text, hash).not.toMatch(/등급|순위|정답률|레벨/);
  }
});

test('7. 회차 결과 화면은 1280×800, 1024×768 에서 가로 스크롤이 없다', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright);
  const assignments = await json(
    await fx.api.get(`/api/teacher/classrooms/${fx.classroom.id}/assignments`),
  );
  const paper = await json(
    await fx.api.post(`/api/teacher/assignments/${assignments[0].id}/paper-sessions`),
  );
  await fx.api.dispose();
  for (const id of [fx.webSessionId, paper.sessionId]) {
    for (const size of [PC, TABLET]) {
      await page.setViewportSize(size);
      await open(page, `#/teacher/r/${id}`);
      await expect(itemCard(page, 1)).toBeVisible();
      await noHorizontalScroll(page);
    }
  }
  // 360px 폭은 확인용 스크린샷만 남깁니다(보고서에서 직접 봄).
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, `#/teacher/r/${fx.webSessionId}`);
  await expect(itemCard(page, 1)).toBeVisible();
  await shot(page, '10-회차결과-360');
});

test('8. 로그인하지 않고 #/teacher/r/1 로 들어가면 로그인 화면이 나온다', async ({ page }) => {
  await page.goto(`${BASE}/#/teacher/r/1`);
  await expect(page.getByRole('heading', { name: '교사 로그인' })).toBeVisible();
  await expect(page.getByLabel('이메일')).toBeVisible();
  await shot(page, '11-로그인없이-회차주소');
});

// ---------- 회차 요약 · 교사가 정하는 기준 · 살펴볼 것 ----------

/** 종이 회차를 API 로 만들고 앞에서부터 correct 문항을 정답으로 적은 뒤(complete 면) 마칩니다. 회차 번호를 돌려줍니다. */
async function apiPaperSession(api, assignmentId, { correct = 0, values = {}, complete = true } = {}) {
  const paper = await json(await api.post(`/api/teacher/assignments/${assignmentId}/paper-sessions`));
  for (let k = 0; k < correct; k++) {
    await json(
      await api.put(`/api/teacher/sessions/${paper.sessionId}/items/${paper.items[k].itemId}/paper-answer`, {
        data: { values: GA[k].answers },
      }),
    );
  }
  for (const [index, v] of Object.entries(values)) {
    await json(
      await api.put(
        `/api/teacher/sessions/${paper.sessionId}/items/${paper.items[Number(index)].itemId}/paper-answer`,
        { data: { values: v } },
      ),
    );
  }
  if (complete) {
    await json(await api.post(`/api/teacher/sessions/${paper.sessionId}/complete`, { data: {} }));
  }
  return paper.sessionId;
}

async function assignmentIdOf(api, fx) {
  const list = await json(await api.get(`/api/teacher/classrooms/${fx.classroom.id}/assignments`));
  return list[0].id;
}

const summaryBox = (page) => page.getByTestId('summary');

test('9. 회차 결과 맨 위 "이 회차의 기록": 요약 문장과 근거 칩, 칩을 누르면 그 문항 카드로 간다', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright);
  const summary = await json(await fx.api.get(`/api/teacher/sessions/${fx.webSessionId}/summary`));
  await fx.api.dispose();
  await open(page, `#/teacher/r/${fx.webSessionId}`);

  const box = summaryBox(page);
  await expect(box.getByRole('heading', { name: '이 회차의 기록' })).toBeVisible();
  // 서버가 준 문장이 모두 보이고, 맨 아래에 안내 문장
  for (const s of summary.sentences) await expect(box).toContainText(s.text);
  await expect(box).toContainText('7문항 중 1문항에서 알맞은 답을 골랐습니다.');
  await expect(box).toContainText('가1에서 화면 도움말이 열렸습니다(틀린 횟수 2번).');
  await expect(box).toContainText('가1~가7은 사람의 도움 여부가 기록되지 않았습니다.');
  await expect(box).toContainText(summary.notice);
  // 요약 칸이 문항 목록보다 위
  const boxTop = (await box.boundingBox()).y;
  const firstItemTop = (await itemCard(page, 1).boundingBox()).y;
  expect(boxTop).toBeLessThan(firstItemTop);
  await shot(page, '12-요약');

  // "아직 풀지 않았습니다" 문장의 근거 칩 가7 → 가7 카드로 스크롤·포커스
  const unfinished = box.locator('li', { hasText: '아직 풀지 않았습니다' });
  await unfinished.getByRole('button', { name: '가7 문항으로 가기' }).click();
  await expect(itemCard(page, 7)).toBeFocused();
  await expect(itemCard(page, 7)).toBeInViewport();
  await shot(page, '12-요약-칩으로이동', { fullPage: false });

  // 인쇄 모양에도 요약 칸이 들어간다
  await page.emulateMedia({ media: 'print' });
  await expect(box).toBeVisible();
  await expect(box).toContainText('7문항 중 1문항에서 알맞은 답을 골랐습니다.');
  await page.emulateMedia({ media: 'screen' });
});

test('10. 사람의 도움을 저장하면 요약 문장이 바뀐다', async ({ page, playwright }) => {
  const fx = await makeFixture(playwright);
  await fx.api.dispose();
  await open(page, `#/teacher/r/${fx.webSessionId}`);
  const box = summaryBox(page);
  await expect(box).toContainText('가1~가7은 사람의 도움 여부가 기록되지 않았습니다.');
  await expect(box).not.toContainText('혼자');

  await itemCard(page, 1).getByRole('radio', { name: '혼자 풂' }).check();
  await expect(itemCard(page, 1).getByText('저장했습니다: 혼자 풂')).toBeVisible();
  await expect(box).toContainText('가1은 혼자 푼 것으로 기록되었습니다.');
  await expect(box).toContainText('가2~가7은 사람의 도움 여부가 기록되지 않았습니다.');
  // 화면 도움말 문장은 그대로(두 기록은 따로)
  await expect(box).toContainText('가1에서 화면 도움말이 열렸습니다(틀린 횟수 2번).');
  await shot(page, '12-요약-사람의도움저장후');
});

test('11. 학생 화면의 기준: 정하면 기준 문장과 상태 문장이 보이고, 회차를 더 마치면 상태 문장이 바뀐다', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright); // 태블릿 회차는 진행 중(마친 회차 아님)
  const assignmentId = await assignmentIdOf(fx.api, fx);
  await open(page, `#/teacher/s/${fx.student.id}`);

  const panel = page.getByTestId('criterion');
  await expect(panel.getByTestId('criterion-status')).toHaveText('정한 기준이 없습니다.');
  await panel.getByRole('button', { name: /기준 정하기/ }).click();
  await expect(panel.getByText('기준은 선생님이 정합니다. 서비스는 기록이 이 기준에 닿았는지만 알려 줍니다.').first()).toBeVisible();
  await panel.getByRole('radio', { name: /^맞힌 문항 수/ }).check();
  await panel.getByLabel(/몇 문항 이상/).fill('1');
  await panel.getByLabel(/몇 번 이어서/).fill('2');
  await panel.getByLabel(/복습 간격/).fill('7');
  // 범위 밖 값은 화면에서 먼저 막음
  await panel.getByLabel(/몇 문항 이상/).fill('8');
  await panel.getByRole('button', { name: '기준 저장' }).click();
  await expect(panel.getByText('몇 문항 이상은 1부터 7까지 적을 수 있습니다.')).toBeVisible();
  await panel.getByLabel(/몇 문항 이상/).fill('1');
  await panel.getByRole('button', { name: '기준 저장' }).click();

  await expect(panel.getByTestId('criterion-text')).toContainText(
    '7문항 중 1문항 이상을 맞힌 회차가 2번 이어지면 닿은 것으로 봅니다.',
  );
  await expect(panel.getByTestId('criterion-text')).toContainText('복습 간격 7일');
  await expect(panel.getByTestId('criterion-status')).toHaveText(
    '마친 회차가 없어 아직 볼 수 없습니다(2번 필요).',
  );
  await expect(panel.getByText('기준을 저장했습니다.')).toBeVisible();

  // 테스트가 API 로 종이 회차 2개(가1 맞힘)를 마침 → 다시 불러오면 상태가 바뀜
  await apiPaperSession(fx.api, assignmentId, { correct: 1 });
  await apiPaperSession(fx.api, assignmentId, { correct: 2 });
  await fx.api.dispose();
  await page.reload();
  await expect(panel.getByTestId('criterion-status')).toHaveText(
    '최근 2회차가 1문항, 2문항으로 선생님이 정한 기준에 닿았습니다.',
  );
  const table = panel.getByTestId('counted-table');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(table).toContainText('종이');
  await expect(table).toContainText('기준 이상');
  await expect(table.locator('tbody tr').first()).toContainText('1문항');
  await shot(page, '13-기준');

  // 표의 날짜를 누르면 그 회차 결과로
  await table.locator('tbody tr').first().getByRole('link').click();
  await expect(page).toHaveURL(/#\/teacher\/r\/\d+$/);
  await page.goBack();

  // 기준 없애기
  await page.getByTestId('criterion').getByRole('button', { name: /기준 없애기/ }).click();
  await expect(page.getByTestId('criterion').getByTestId('criterion-status')).toHaveText('정한 기준이 없습니다.');
});

test('12. 학급 화면 "살펴볼 것": 없으면 안내 문장, 항목이 생기면 종류별로 보이고 누르면 그 학생·회차로 간다', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright, { solve: false });
  const assignmentId = await assignmentIdOf(fx.api, fx);
  await open(page, `#/teacher/c/${fx.classroom.id}`);
  const overview = page.getByTestId('overview');
  await expect(overview.getByRole('heading', { name: '살펴볼 것' })).toBeVisible();
  await expect(overview).toContainText('지금 살펴볼 것이 없습니다.');

  // 도움 여부 기록 없이 마친 종이 회차 + 기준(맞힌 1문항 이상, 1번)
  const sessionId = await apiPaperSession(fx.api, assignmentId, { correct: 1 });
  await json(
    await fx.api.put(`/api/teacher/assignments/${assignmentId}/criterion`, {
      data: { basis: 'CORRECT', minItems: 1, consecutiveSessions: 1, reviewIntervalDays: null },
    }),
  );
  await fx.api.dispose();
  await page.reload();

  const met = overview.locator('[data-kind="CRITERION_MET"]');
  const missing = overview.locator('[data-kind="OBSERVATION_MISSING"]');
  await expect(met.getByRole('heading')).toContainText('선생님이 정한 기준에 닿은 활동');
  await expect(met).toContainText(fx.alias);
  await expect(met).toContainText('최근 회차가 1문항으로 선생님이 정한 기준에 닿았습니다.');
  await expect(missing.getByRole('heading')).toContainText('도움 여부가 기록되지 않은 회차');
  await expect(missing).toContainText('도움 여부가 기록되지 않은 회차입니다.');
  // 살펴볼 것은 학급 코드보다 위
  expect((await overview.boundingBox()).y).toBeLessThan((await page.getByTestId('join-code').boundingBox()).y);
  await shot(page, '14-살펴볼것');

  await missing.getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`#/teacher/r/${sessionId}$`));
  await page.goBack();
  await met.getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`#/teacher/s/${fx.student.id}$`));
});

test('13. "이 값이 나올 수 있는 이유"가 3개 이상이면 처음 2개만 보이고 "다른 이유 n개 더 보기"로 펼친다', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright, { solve: false });
  const assignmentId = await assignmentIdOf(fx.api, fx);
  // 가1(2개씩 2묶음, 정답 4)에 2 를 적으면 이유가 여럿(묶음 하나 덜, 한 묶음의 수만, 묶음 수만 …)
  const sessionId = await apiPaperSession(fx.api, assignmentId, { values: { 0: [2] }, complete: false });
  const detail = await json(await fx.api.get(`/api/teacher/sessions/${sessionId}`));
  await fx.api.dispose();
  const sentences = reasonSentences(detail.items[0].paperAnswers[0].reasons);
  expect(sentences.length).toBeGreaterThanOrEqual(3);

  await open(page, `#/teacher/r/${sessionId}`);
  const reasons = itemCard(page, 1).locator('.tc-reasons');
  const visible = reasons.locator('li:visible');
  await expect(visible).toHaveCount(2);
  await expect(visible.nth(0)).toHaveText(sentences[0]);
  const more = reasons.getByRole('button', { name: `다른 이유 ${sentences.length - 2}개 더 보기` });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(visible).toHaveCount(sentences.length);
  for (const s of sentences) await expect(reasons).toContainText(s);
  await expect(reasons.getByRole('button', { name: '다른 이유 접기' })).toHaveAttribute('aria-expanded', 'true');
  // 정답은 식으로(세는 문제)
  await expect(itemCard(page, 1).locator('.tc-answer')).toContainText(
    `2개씩 2묶음 → ${GA[0].answers[0]}`,
  );
  await shot(page, '15-이유더보기');
});

test('14. 새 화면(요약·기준·살펴볼 것) 어디에도 %, 점수, 등급, "숙달했습니다", "통과"가 없고 서버 저장 안내가 있다', async ({
  page,
  playwright,
}) => {
  const fx = await makeFixture(playwright);
  const assignmentId = await assignmentIdOf(fx.api, fx);
  await apiPaperSession(fx.api, assignmentId, { correct: 3 });
  await apiPaperSession(fx.api, assignmentId, { correct: 5 });
  await json(
    await fx.api.put(`/api/teacher/assignments/${assignmentId}/criterion`, {
      data: { basis: 'CORRECT', minItems: 3, consecutiveSessions: 2, reviewIntervalDays: 7 },
    }),
  );
  await fx.api.dispose();
  const screens = [
    [`#/teacher/c/${fx.classroom.id}`, fx.classroom.name],
    [`#/teacher/s/${fx.student.id}`, fx.alias],
    [`#/teacher/r/${fx.webSessionId}`, '회차 결과'],
  ];
  for (const [hash, heading] of screens) {
    await open(page, hash);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(heading) })).toBeVisible();
    await expect(page.getByText('교사 화면의 기록은 서버에 저장됩니다.')).toBeVisible();
    // 새 칸이 다 그려진 뒤에 읽습니다.
    if (hash.includes('/c/')) await expect(page.getByTestId('overview')).toContainText('기준에 닿은 활동');
    if (hash.includes('/s/')) await expect(page.getByTestId('criterion-status')).toContainText('닿았습니다');
    if (hash.includes('/r/')) await expect(summaryBox(page)).toContainText('문항 중');
    const text = await page.locator('main').innerText();
    expect(text, hash).not.toMatch(/%/);
    expect(text, hash).not.toMatch(/\d\s*점(?!\S)|점수/);
    expect(text, hash).not.toMatch(/등급|순위|정답률|레벨/);
    expect(text, hash).not.toMatch(/숙달|통과|미달|우수|미흡/);
  }
});
