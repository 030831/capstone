// 교사 앱 「인쇄」 순수 함수(src/teacherapp/print/printLogic.js) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  CARDS_PER_PAGE,
  CARD_LAMINATE_HINT,
  CARD_PIN_BADGE,
  CARD_PIN_NOTE,
  CARD_SCAN_SENTENCE,
  PRINT_TABS,
  SAFETY_ITEMS_PER_PAGE,
  SAFETY_SHEET_GUIDE,
  SUMMARY_FOOT,
  SUMMARY_PERIODS,
  SUMMARY_TITLE,
  WORKSHEET_ITEMS_PER_PAGE,
  buildSummary,
  cardCountText,
  cardPages,
  chunk,
  independentChange,
  initialPrintState,
  optionMark,
  periodRange,
  rangeText,
  resolveTab,
  safetyCountText,
  safetyPages,
  seoulDay,
  sessionStampText,
  summaryPages,
  supportCounts,
  tabForSet,
  totalsText,
  worksheetCountText,
  worksheetPages,
} from '../src/teacherapp/print/printLogic.js';
import { findForbidden, printHref } from '../src/teacherapp/labels.js';

test('탭 4종: 이름과 순서', () => {
  assert.deepEqual(
    PRINT_TABS.map((t) => t.id),
    ['worksheet', 'safety', 'summary', 'cards'],
  );
  assert.deepEqual(
    PRINT_TABS.map((t) => t.label),
    ['기초 수학 학습지', '생활·안전 그림 활동지', '관찰·IEP 기초 기록', '학생 로그인 카드'],
  );
});

test('주소 ?tab= 해석: 올바른 값, 옛 주소(record·회차 번호), 없을 때', () => {
  assert.equal(resolveTab({ tab: 'cards' }), 'cards');
  assert.equal(resolveTab({ tab: 'safety' }), 'safety');
  assert.equal(resolveTab({ tab: 'summary' }), 'summary');
  assert.equal(resolveTab({ tab: 'record', student: '3' }), 'summary');
  assert.equal(resolveTab({ session: '3' }), 'summary');
  assert.equal(resolveTab({ tab: 'worksheet', session: '3' }), 'worksheet');
  assert.equal(resolveTab({ tab: '엉뚱한값' }), 'worksheet');
  assert.equal(resolveTab({}), 'worksheet');
  assert.equal(resolveTab(undefined), 'worksheet');
});

test('주소로 처음 값 만들기: 번호가 아니면 null, printHref 와 왕복', () => {
  assert.deepEqual(initialPrintState({ tab: 'summary', set: '4', student: '12' }), {
    tab: 'summary',
    setId: 4,
    studentId: 12,
  });
  assert.deepEqual(initialPrintState({ set: 'x', student: '-1' }), { tab: 'worksheet', setId: null, studentId: null });
  const q = Object.fromEntries(new URLSearchParams(printHref({ tab: 'summary', student: 12 }).split('?')[1]));
  assert.deepEqual(initialPrintState(q), { tab: 'summary', setId: null, studentId: 12 });
});

test('묶음 종류가 탭과 다르면 알맞은 탭으로 옮긴다', () => {
  const safe = (id) => id === 9;
  assert.equal(tabForSet('worksheet', 9, safe), 'safety');
  assert.equal(tabForSet('safety', 3, safe), 'worksheet');
  assert.equal(tabForSet('worksheet', 3, safe), 'worksheet');
  assert.equal(tabForSet('cards', 9, safe), 'cards');
  assert.equal(tabForSet('worksheet', null, safe), 'worksheet');
});

test('로그인 카드는 한 장에 10명씩(명찰 85×54mm 2열 × 5행)', () => {
  const students = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, alias: `학생${i + 1}` }));
  assert.equal(CARDS_PER_PAGE, 10);
  assert.deepEqual(cardPages(students(0)), []);
  assert.deepEqual(cardPages(students(10)).map((p) => p.length), [10]);
  assert.deepEqual(cardPages(students(11)).map((p) => p.length), [10, 1]);
  assert.deepEqual(cardPages(students(23)).map((p) => p.length), [10, 10, 3]);
  const mixed = [...students(8), { id: 99, alias: '쉬는 학생', active: false }];
  assert.deepEqual(cardPages(mixed).map((p) => p.length), [8]);
  assert.deepEqual(cardPages(null), []);
  assert.equal(cardCountText(11), '학생 11명, 로그인 카드 2장');
  assert.equal(cardCountText(10), '학생 10명, 로그인 카드 1장');
});

test('chunk: 순서를 지키고 빈 목록은 빈 목록', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 3), []);
  assert.deepEqual(chunk(undefined, 3), []);
});

test('기초 수학 학습지 7문항은 두 장(4 + 3), 안전 그림 활동지 7문항은 세 장(3 + 3 + 1)', () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ itemId: i }));
  assert.equal(WORKSHEET_ITEMS_PER_PAGE, 4);
  assert.deepEqual(worksheetPages(items).map((p) => p.length), [4, 3]);
  assert.deepEqual(worksheetPages([]), []);
  assert.equal(worksheetCountText(7), '7문항, A4 2장');
  assert.equal(SAFETY_ITEMS_PER_PAGE, 3);
  assert.deepEqual(safetyPages(items).map((p) => p.length), [3, 3, 1]);
  assert.equal(safetyCountText(6), '6문항, A4 2장');
  assert.equal(safetyCountText(7), '7문항, A4 3장');
});

// ---------- 관찰·IEP 기초 기록 ----------

test('서울 날짜: 한국 시각 기준으로 날짜가 바뀐다', () => {
  assert.equal(seoulDay('2026-12-09T15:30:00Z'), '2026-12-10');
  assert.equal(seoulDay('2026-12-09T14:59:00Z'), '2026-12-09');
  assert.equal(seoulDay('엉터리'), '');
});

test('기간: 최근 2주·4주는 오늘 포함 14·28일, 직접 고르기는 순서를 바로잡는다', () => {
  const today = new Date('2026-12-10T03:00:00Z');
  assert.deepEqual(periodRange('2w', today), { from: '2026-11-27', to: '2026-12-10' });
  assert.deepEqual(periodRange('4w', today), { from: '2026-11-13', to: '2026-12-10' });
  assert.deepEqual(periodRange('custom', today, { from: '2026-12-05', to: '2026-12-01' }), {
    from: '2026-12-01',
    to: '2026-12-05',
  });
  assert.equal(periodRange('custom', today, { from: '', to: '2026-12-01' }), null);
  assert.deepEqual(SUMMARY_PERIODS.map((p) => p.label), ['최근 2주', '최근 4주', '직접 고르기']);
  assert.equal(rangeText({ from: '2026-11-27', to: '2026-12-10' }), '2026. 11. 27. ~ 2026. 12. 10.');
});

const item = (supportLevel) => ({ supportLevel, status: 'CORRECT' });
const sess = (id, assignmentId, day, levels, extra = {}) => ({
  sessionId: id,
  assignmentId,
  medium: 'WEB',
  status: 'COMPLETED',
  startedAt: `${day}T01:00:00Z`,
  completedAt: `${day}T01:10:00Z`,
  items: levels.map(item),
  ...extra,
});

test('도움 도장 세기: 혼·말·시·기록 없음', () => {
  const c = supportCounts([item('INDEPENDENT'), item('INDEPENDENT'), item('VERBAL'), item('MODELED'), item('NOT_OBSERVED'), {}]);
  assert.deepEqual(c, { independent: 2, verbal: 1, modeled: 1, none: 2 });
  assert.deepEqual(supportCounts(null), { independent: 0, verbal: 0, modeled: 0, none: 0 });
  assert.equal(totalsText({ independent: 3, verbal: 2, modeled: 0 }), '혼 3 · 말 2 · 시 0');
});

test('요약표: 기간 안의 마친 회차만 세고, 회차마다 도장 줄과 처음→마지막 변화를 만든다', () => {
  const range = { from: '2026-12-01', to: '2026-12-10' };
  const assignments = [
    { assignmentId: 1, itemSet: { unitLabel: '가', unitPlace: '과일 가게' }, criterionText: '3문항을 혼자 풀기', statusText: '2번 기록했습니다.' },
    { assignmentId: 2, itemSet: { unitLabel: '나', unitPlace: '문구점' }, criterionText: null, statusText: '' },
  ];
  const sessions = [
    sess(11, 1, '2026-12-02', ['VERBAL', 'VERBAL', 'MODELED']),
    sess(12, 1, '2026-12-08', ['INDEPENDENT', 'INDEPENDENT', 'VERBAL']),
    sess(13, 1, '2026-11-20', ['INDEPENDENT']), // 기간 밖
    sess(14, 1, '2026-12-09', ['INDEPENDENT'], { status: 'IN_PROGRESS', completedAt: null }), // 진행 중은 세지 않음
    sess(15, 1, '2026-12-03', ['INDEPENDENT'], { medium: 'PAPER' }),
  ];
  const notes = [
    { id: 2, createdAt: '2026-12-08T02:00:00Z', text: '두 번째', itemLabel: '가2' },
    { id: 1, createdAt: '2026-12-02T02:00:00Z', text: '첫째' },
    { id: 0, createdAt: '2026-11-01T02:00:00Z', text: '기간 밖' },
  ];
  const sum = buildSummary({ assignments, sessions, notes, range });
  assert.equal(sum.rows.length, 2);
  const a = sum.rows[0];
  assert.equal(a.sessionCount, 3);
  assert.equal(a.webCount, 2);
  assert.equal(a.paperCount, 1);
  assert.deepEqual(a.totals, { independent: 3, verbal: 3, modeled: 1 });
  assert.deepEqual(a.points.map((p) => p.sessionId), [11, 15, 12]);
  assert.equal(a.change, '혼 도장 0개 → 2개');
  assert.equal(sessionStampText(a.points[0]), `${a.points[0].dayLabel} 혼 0 · 말 2 · 시 1`);
  assert.equal(a.criterionText, '3문항을 혼자 풀기');
  assert.equal(sum.rows[1].sessionCount, 0);
  assert.equal(sum.rows[1].change, '');
  assert.equal(sum.totalSessions, 3);
  assert.deepEqual(sum.notes.map((n) => n.id), [1, 2]); // 기간 안, 오래된 것이 위
  assert.equal(independentChange([{ independent: 1 }]), '');
});

test('요약표 쪽 나누기: 항상 한 쪽 이상, 활동과 메모가 한 쪽에 넘치면 다음 쪽으로', () => {
  assert.equal(summaryPages({ rows: [], notes: [] }).length, 1);
  const row = (id) => ({ assignmentId: id, points: [1, 2, 3, 4, 5] });
  const few = summaryPages({ rows: [row(1), row(2)], notes: [{ id: 1, text: '가' }] });
  assert.equal(few.length, 1);
  assert.equal(few[0].first, true);
  const many = summaryPages({
    rows: [row(1), row(2), row(3), row(4), row(5), row(6)],
    notes: Array.from({ length: 30 }, (_, i) => ({ id: i, text: '메모'.repeat(30) })),
  });
  assert.ok(many.length >= 3);
  assert.equal(many[1].first, false);
  assert.equal(many.reduce((n, p) => n + p.notes.length, 0), 30);
  assert.equal(many.reduce((n, p) => n + p.rows.length, 0), 6);
});

// ---------- 고정 문구 ----------

test('인쇄물에 고정으로 들어가는 글에 금지어·판정 낱말이 없고 PIN 숫자를 쓰지 않는다', () => {
  const banned = ['진단', '평가', '등급', '점수', '%', '합격', '불합격'];
  for (const t of [
    SUMMARY_TITLE,
    SUMMARY_FOOT,
    CARD_SCAN_SENTENCE,
    CARD_PIN_NOTE,
    CARD_LAMINATE_HINT,
    SAFETY_SHEET_GUIDE,
    CARD_PIN_BADGE.true,
    CARD_PIN_BADGE.false,
    worksheetCountText(7),
    cardCountText(9),
    ...PRINT_TABS.map((x) => x.label),
  ]) {
    assert.deepEqual(findForbidden(t), [], t);
    for (const w of banned) assert.ok(!t.includes(w), `${t} 에 ${w}`);
  }
  assert.equal(SUMMARY_TITLE, '수업 관찰·IEP 기초 자료(교사 확인용)');
  assert.equal(CARD_SCAN_SENTENCE, '태블릿 카메라로 QR을 비추면 들어갑니다');
  assert.ok(!/\d/.test(CARD_PIN_NOTE), 'PIN 숫자가 들어가지 않는다');
  assert.equal(CARD_PIN_BADGE.true, 'PIN 있음');
});

test('보기 번호 기호는 활동 쪽과 같다', () => {
  assert.equal(optionMark(0), '①');
  assert.equal(optionMark(7), '⑧');
});

// FitFrame.jsx 는 글이 없는 크기 계산 부품(스타일 값 '100%')이라 뺍니다.
test('인쇄 화면 소스에 금지어가 없다', () => {
  const dir = new URL('../src/teacherapp/print/', import.meta.url);
  for (const name of readdirSync(dir).filter((n) => /\.(jsx?|mjs)$/.test(n) && n !== 'FitFrame.jsx')) {
    const text = readFileSync(new URL(name, dir), 'utf8');
    assert.deepEqual(findForbidden(text), [], `${name} 에 금지어가 있습니다`);
  }
});
