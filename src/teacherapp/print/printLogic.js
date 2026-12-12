// 인쇄 스튜디오의 순수 함수. React 를 쓰지 않으므로 node --test 로 확인합니다(tests/teacherapp-print.test.mjs).
// 표현 원칙은 labels.js 와 같습니다: 센 수만 쓰고 판정하는 말을 만들지 않습니다.
import { MEDIUM_LABEL, formatShortDay, itemSetName } from '../labels.js';

export { optionMark, OPTION_MARKS } from '../activities/itemShape.js';

export const PRINT_TABS = [
  { id: 'worksheet', label: '기초 수학 학습지' },
  { id: 'safety', label: '생활·안전 그림 활동지' },
  { id: 'summary', label: '관찰·IEP 기초 기록' },
  { id: 'cards', label: '학생 로그인 카드' },
];

const TAB_IDS = PRINT_TABS.map((t) => t.id);

/** 한 장에 놓는 로그인 카드 수(명찰 85×54mm, 2열 × 5행). */
export const CARDS_PER_PAGE = 10;
/** 기초 수학 학습지 한 장에 놓는 문항 수. 7문항이면 두 장. */
export const WORKSHEET_ITEMS_PER_PAGE = 4;
/** 생활·안전 그림 활동지 한 장에 놓는 문항 수. */
export const SAFETY_ITEMS_PER_PAGE = 3;

function idOf(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * 주소의 ?tab= 해석. 옛 주소(tab=record, 회차 번호만 있는 주소)는 관찰·IEP 기초 기록으로 보냅니다.
 */
export function resolveTab(query) {
  const q = query || {};
  if (TAB_IDS.includes(q.tab)) return q.tab;
  if (q.tab === 'record') return 'summary';
  return idOf(q.session) ? 'summary' : 'worksheet';
}

/** 주소 → 화면의 처음 값. 번호가 아니면 null. */
export function initialPrintState(query) {
  const q = query || {};
  return {
    tab: resolveTab(q),
    setId: idOf(q.set),
    studentId: idOf(q.student),
  };
}

/**
 * 생활·안전 묶음 번호가 기초 수학 탭 주소로 들어왔으면 생활·안전 탭으로 바꿉니다.
 * isSafetyId: (묶음 번호) => boolean
 */
export function tabForSet(tab, setId, isSafetyId) {
  if (setId == null) return tab;
  if (tab === 'worksheet' && isSafetyId(setId)) return 'safety';
  if (tab === 'safety' && !isSafetyId(setId)) return 'worksheet';
  return tab;
}

/** 목록을 size 개씩 자릅니다. 빈 목록이면 빈 목록. */
export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < (list || []).length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** 사용 중인 학생만, 로그인 카드 한 장(10명)씩. */
export function cardPages(students) {
  return chunk(
    (students || []).filter((s) => s.active !== false),
    CARDS_PER_PAGE,
  );
}

export const worksheetPages = (items) => chunk(items || [], WORKSHEET_ITEMS_PER_PAGE);
export const safetyPages = (items) => chunk(items || [], SAFETY_ITEMS_PER_PAGE);

const pagesOf = (count, per) => Math.max(1, Math.ceil(count / per));

/** "학생 9명, 로그인 카드 1장". */
export function cardCountText(studentCount) {
  return `학생 ${studentCount}명, 로그인 카드 ${Math.ceil(studentCount / CARDS_PER_PAGE)}장`;
}

/** "7문항, A4 2장". */
export function worksheetCountText(itemCount) {
  return `${itemCount}문항, A4 ${pagesOf(itemCount, WORKSHEET_ITEMS_PER_PAGE)}장`;
}

export function safetyCountText(itemCount) {
  return `${itemCount}문항, A4 ${pagesOf(itemCount, SAFETY_ITEMS_PER_PAGE)}장`;
}

export const CARD_SCAN_SENTENCE = '태블릿 카메라로 QR을 비추면 들어갑니다';
export const CARD_PIN_NOTE = '선생님이 알려 준 번호';
export const CARD_PIN_BADGE = { true: 'PIN 있음', false: 'PIN 없음' };
export const CARD_LAMINATE_HINT =
  '카드 둘레의 점선을 따라 자르면 코팅할 여백이 남습니다. PIN 숫자는 종이에 적지 않으니, 학생에게 알려 준 번호를 칸에 직접 적어 두세요.';

export const SAFETY_SHEET_GUIDE = '알맞은 보기를 골라 동그라미(○)를 색칠하거나 ○ 표시를 합니다.';

// ---------- 관찰·IEP 기초 기록 ----------

export const SUMMARY_TITLE = '수업 관찰·IEP 기초 자료(교사 확인용)';
export const SUMMARY_FOOT =
  '이 표는 늘봄에 남은 기록을 센 것입니다. 기록을 어떻게 읽고 IEP에 쓸지는 선생님이 정합니다.';

export const SUMMARY_PERIODS = [
  { id: '2w', label: '최근 2주', days: 14 },
  { id: '4w', label: '최근 4주', days: 28 },
  { id: 'custom', label: '직접 고르기', days: null },
];

const SEOUL_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 시각(ISO 또는 Date) → 서울 날짜 'YYYY-MM-DD'. 읽을 수 없으면 ''. */
export function seoulDay(value) {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? '' : SEOUL_DAY.format(d);
}

function addDays(day, delta) {
  const [y, m, d] = day.split('-').map(Number);
  return seoulDay(new Date(Date.UTC(y, m - 1, d + delta, 3)));
}

/**
 * 기간 → { from, to }(서울 날짜, 양 끝 포함). 최근 N주는 오늘을 포함해 N×7일.
 * 직접 고르기는 입력값을 그대로 쓰되 순서가 뒤집혔으면 바로잡고, 빈 값이면 null.
 */
export function periodRange(periodId, today, custom = {}) {
  const base = seoulDay(today);
  const p = SUMMARY_PERIODS.find((x) => x.id === periodId);
  if (p?.days) return { from: addDays(base, -(p.days - 1)), to: base };
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(custom.from || '') || !re.test(custom.to || '')) return null;
  return custom.from <= custom.to ? { from: custom.from, to: custom.to } : { from: custom.to, to: custom.from };
}

export const rangeText = (r) => (r ? `${r.from.replaceAll('-', '. ')}. ~ ${r.to.replaceAll('-', '. ')}.` : '');

const inRange = (day, r) => day !== '' && day >= r.from && day <= r.to;

/** 도움 도장 세기: 혼(INDEPENDENT) · 말(VERBAL) · 시(MODELED) · 기록 없음. */
export function supportCounts(items) {
  const c = { independent: 0, verbal: 0, modeled: 0, none: 0 };
  for (const it of items || []) {
    if (it.supportLevel === 'INDEPENDENT') c.independent += 1;
    else if (it.supportLevel === 'VERBAL') c.verbal += 1;
    else if (it.supportLevel === 'MODELED') c.modeled += 1;
    else c.none += 1;
  }
  return c;
}

/** 회차 하나의 도장 줄: "12. 8. 혼 3 · 말 2 · 시 0". */
export function sessionStampText(point) {
  return `${point.dayLabel} 혼 ${point.independent} · 말 ${point.verbal} · 시 ${point.modeled}`;
}

/** 처음과 마지막 회차의 혼 도장 수 비교(회차가 둘 이상일 때만). 판정하는 말 없이 수만 적습니다. */
export function independentChange(points) {
  if (!points || points.length < 2) return '';
  const a = points[0].independent;
  const b = points[points.length - 1].independent;
  return `혼 도장 ${a}개 → ${b}개`;
}

/**
 * 학생 한 명의 기간 요약. 활동(assignments)·회차(sessions)·관찰 메모(notes)를 받아 표에 놓을 값으로.
 * → { range, rows: [{ assignmentId, name, sessionCount, paperCount, webCount, totals, points, change, criterionText, statusText }], notes, totalSessions }
 * 기간 안에 회차가 없는 활동은 회차 0으로 남깁니다(받은 활동이라는 사실은 그대로 보이게).
 */
export function buildSummary({ assignments, sessions, notes, range }) {
  const mine = (sessions || []).filter((s) => inRange(seoulDay(s.completedAt || s.startedAt), range));
  const rows = (assignments || []).map((a) => {
    const list = mine
      .filter((s) => s.assignmentId === a.assignmentId)
      .sort((x, y) => new Date(x.completedAt || x.startedAt) - new Date(y.completedAt || y.startedAt));
    const done = list.filter((s) => s.status === 'COMPLETED');
    const points = done.map((s) => {
      const c = supportCounts(s.items);
      return { sessionId: s.sessionId, dayLabel: formatShortDay(s.completedAt || s.startedAt), medium: s.medium, ...c };
    });
    const totals = points.reduce(
      (t, p) => ({
        independent: t.independent + p.independent,
        verbal: t.verbal + p.verbal,
        modeled: t.modeled + p.modeled,
      }),
      { independent: 0, verbal: 0, modeled: 0 },
    );
    return {
      assignmentId: a.assignmentId,
      name: itemSetName(a.itemSet) || a.itemSet?.unitTitle || '활동',
      sessionCount: done.length,
      webCount: done.filter((s) => s.medium === 'WEB').length,
      paperCount: done.filter((s) => s.medium === 'PAPER').length,
      totals,
      points,
      change: independentChange(points),
      criterionText: a.criterionText || '',
      statusText: a.statusText || '',
    };
  });
  const noteRows = (notes || [])
    .filter((n) => inRange(seoulDay(n.createdAt), range))
    .map((n) => ({ id: n.id, dayLabel: formatShortDay(n.createdAt), text: n.text, itemLabel: n.itemLabel || '' }))
    .reverse(); // 오래된 메모가 위
  return { range, rows, notes: noteRows, totalSessions: rows.reduce((n, r) => n + r.sessionCount, 0) };
}

// 한 장에 놓는 양(줄 수 가늠). 첫 장은 머리글이 자리를 차지합니다.
const FIRST_CAP = 15;
const NEXT_CAP = 21;
const rowWeight = (r) => 3 + Math.min(2, Math.ceil(r.points.length / 4));
const noteWeight = (n) => 1 + Math.ceil(String(n.text || '').length / 44);

/**
 * 요약을 A4 쪽으로 나눕니다. → [{ rows, notes, first }] (항상 한 쪽 이상)
 * 활동 줄 → 관찰 메모 순으로 채우고, 칸이 모자라면 다음 쪽으로 넘깁니다.
 */
export function summaryPages(summary) {
  const pages = [];
  let page = { rows: [], notes: [], first: true };
  let used = 0;
  let cap = FIRST_CAP;
  const next = () => {
    pages.push(page);
    page = { rows: [], notes: [], first: false };
    used = 0;
    cap = NEXT_CAP;
  };
  for (const r of summary.rows) {
    const w = rowWeight(r);
    if (used + w > cap && (page.rows.length || page.notes.length)) next();
    page.rows.push(r);
    used += w;
  }
  const noteHead = 2;
  let headed = false;
  for (const n of summary.notes) {
    const w = noteWeight(n);
    if (used + w + (headed ? 0 : noteHead) > cap && (page.rows.length || page.notes.length)) {
      next();
      headed = false;
    }
    if (!headed) {
      used += noteHead;
      headed = true;
    }
    page.notes.push(n);
    used += w;
  }
  pages.push(page);
  return pages;
}

/** "혼 3 · 말 2 · 시 0" 합계 글. */
export function totalsText(t) {
  return `혼 ${t.independent} · 말 ${t.verbal} · 시 ${t.modeled}`;
}

export const SUMMARY_COLUMNS = ['활동', '회차', '도움 도장(회차마다)', '교사 기준 상태'];
export { MEDIUM_LABEL };
