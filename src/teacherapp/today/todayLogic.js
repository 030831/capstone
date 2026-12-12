// 오늘(수업 중) 화면의 순수 함수. React 를 쓰지 않으므로 node --test 로 확인합니다(tests/teacherapp-today.test.mjs).
// 표현 원칙은 labels.js 와 같습니다: 센 수와 사실만 쓰고, 판정하는 말을 만들지 않습니다.
import {
  SLOT_LABEL,
  formatClock,
  href,
  itemSetName,
  josa,
  liveStatus,
  lookFacts,
  supportLabel,
} from '../labels.js';

/** 자동으로 새로 고치는 간격(밀리초). */
export const REFRESH_MS = 10_000;

/**
 * 다음 새로 고침까지 기다릴 시간(밀리초). 마지막으로 불러오려고 한 때(lastAt)에서 간격이 지났으면 0.
 * 지금 새로 고침을 누르거나 도움을 기록해 일찍 불러온 뒤에는 그 시각부터 다시 셉니다.
 */
export function refreshDelay(lastAt, now, interval = REFRESH_MS) {
  if (!Number.isFinite(lastAt)) return 0;
  return Math.max(0, Math.min(interval, lastAt + interval - now));
}

/** 머리 오른쪽의 새로 고침 안내: "10초마다 새로 고침 · 마지막 오후 2:05:10" */
export function refreshNote(lastOkAt) {
  const base = `${Math.round(REFRESH_MS / 1000)}초마다 새로 고침`;
  const clock = lastOkAt ? formatClock(lastOkAt) : '';
  return clock ? `${base} · 마지막 ${clock}` : base;
}

/** 머리의 마지막 갱신 시각: "마지막 오후 2:05:10" (아직 없으면 빈 글) */
export function lastUpdateNote(lastOkAt) {
  const clock = lastOkAt ? formatClock(lastOkAt) : '';
  return clock ? `마지막 ${clock}` : '';
}

/** 새로 고치다 오류가 났을 때 한 줄: 무슨 일 + 어떻게 되는지. message 는 ApiError 의 문장. */
export function refreshErrorLine(message, lastOkAt) {
  const clock = lastOkAt ? formatClock(lastOkAt) : '';
  const shown = clock ? `${clock}에 불러온 자료를 보여 줍니다.` : '이전 자료를 보여 줍니다.';
  const what = String(message || '').trim() || '서버에 연결하지 못했습니다.';
  return `새로 고치지 못했습니다. ${shown} ${what} 10초 뒤에 다시 시도하며, 지금 새로 고침으로 바로 시도할 수 있습니다.`;
}

/**
 * 답이 없는 시간을 사람이 읽는 말로: 1분 안 → "1분", 3분, 59분 → "59분", 1시간, 5시간, 하루, 3일.
 * 분 단위로만 쓰면 하루 넘게 쉬던 회차가 "2340분"처럼 읽히므로 단위를 키웁니다.
 */
export function spanText(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds))) return '';
  const s = Math.max(0, Number(seconds));
  if (s < 60) return '1분';
  if (s < 3600) return `${Math.floor(s / 60)}분`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간`;
  const d = Math.floor(s / 86400);
  return d === 1 ? '하루' : `${d}일`;
}

/** "답이 없다"는 상태 문장: "3분 넘게 답이 없습니다", "1시간 넘게 답이 없습니다", "하루 넘게 답이 없습니다" */
export function idleStatusText(seconds) {
  const span = spanText(seconds);
  return span ? `${span} 넘게 답이 없습니다` : '답이 없습니다';
}

/** 마지막 답이 언제였는지: 방금 / 3분 전 / 2시간 전 / 하루 전 / 3일 전 / 아직 답하지 않음 */
export function sinceText(seconds, answered = true) {
  if (!answered) return '아직 답하지 않음';
  if (seconds == null || !Number.isFinite(Number(seconds))) return '';
  if (Number(seconds) < 60) return '방금';
  return `${spanText(seconds)} 전`;
}

/**
 * 맨 위 요약 카드 4장. 숫자와 짧은 말만 쓴다(순위·점수·비율 없음).
 *  summary: 서버 today-summary(없으면 null). 서버 값이 없을 때 "수업 참여 중"은 오늘 표의 태블릿 줄 수로 대신한다.
 * → [{ key, label, value('—' 가능), unit, hint, tone, href? }]
 */
export function summaryCards({ summary, lookCount = 0, webCount = 0 } = {}) {
  const num = (v) => (Number.isFinite(Number(v)) && v != null ? Number(v) : null);
  const active = num(summary?.activeNow) ?? webCount;
  const done = num(summary?.completedToday);
  const pending = num(summary?.pendingApprovals);
  return [
    {
      key: 'active',
      label: '수업 참여 중',
      value: String(active),
      unit: '명',
      hint: active > 0 ? '지금 태블릿으로 풀고 있습니다' : '지금 태블릿으로 푸는 학생이 없습니다',
      tone: 'leaf',
    },
    {
      key: 'look',
      label: '지금 살펴볼 학생',
      value: String(lookCount),
      unit: '명',
      hint: lookCount > 0 ? '화면 도움말이 열렸거나 오래 답이 없습니다' : '지금은 없습니다',
      tone: lookCount > 0 ? 'tangerine' : 'neutral',
    },
    {
      key: 'done',
      label: '오늘 마친 회차',
      value: done == null ? '—' : String(done),
      unit: done == null ? '' : '회',
      hint: done == null ? '불러오지 못했습니다' : '태블릿과 종이를 합한 수입니다',
      tone: 'water',
    },
    {
      key: 'approvals',
      label: '승인 대기 AI 문항',
      value: pending == null ? '—' : String(pending),
      unit: pending == null ? '' : '개',
      hint: pending == null ? '불러오지 못했습니다' : pending > 0 ? '검토하러 가기' : '검증·출제 탭 열기',
      tone: pending > 0 ? 'plum' : 'neutral',
      href: '#/pipeline',
    },
  ];
}

/** 표에서 태블릿으로 푸는 학생 수 */
export function countWeb(students) {
  return (students || []).filter((s) => s.webSession).length;
}

/** 살펴볼 것 수 */
export function countLook(students) {
  return (students || []).filter((s) => lookFacts(s).look).length;
}

/**
 * 문항 하나의 도장 그리기 값.
 *  - current: 지금 푸는 문항
 *  - empty: 아직 손대지 않은 문항(맞히지 않았고, 틀린 적·화면 도움말·사람의 도움 기록이 모두 없고, 지금 푸는 문항도 아님)
 *  - clickable: 비어 있지 않은 도장만 눌러 도움을 기록할 수 있다
 */
export function stampView(item, currentItemId) {
  const current = item.itemId === currentItemId;
  const noHelp = !item.supportLevel || item.supportLevel === 'NOT_OBSERVED';
  const untouched = item.status !== 'CORRECT' && !(item.wrongCount > 0) && !item.hintOpened && noHelp;
  const empty = untouched && !current;
  return {
    itemId: item.itemId,
    label: item.label,
    stamp: {
      label: item.label,
      status: item.status,
      supportLevel: item.supportLevel,
      hintOpened: item.hintOpened === true,
    },
    current,
    empty,
    clickable: !empty,
  };
}

/** 상태 한 마디. 도움말이 열린 줄은 labels.liveStatus 를 그대로 쓰고, 오래 답이 없는 줄만 사람이 읽는 시간 단위로 바꾼다. */
function statusOf(student) {
  const facts = lookFacts(student);
  if (student.webSession && facts.reasons.includes('idle') && !facts.reasons.includes('hint') && student.webSession.currentItemId != null) {
    return idleStatusText(student.idleSeconds);
  }
  return liveStatus(student);
}

/**
 * 학생 한 줄을 화면이 그리기 쉬운 모양으로.
 * kind: 'web'(태블릿으로 푸는 중) | 'paper'(종이로 푸는 중) | 'idle'(받은 활동은 있으나 진행 중인 회차 없음) | 'none'(받은 활동 없음)
 */
export function liveRowModel(student) {
  const w = student.webSession;
  const kind = w ? 'web' : student.paperSession ? 'paper' : student.assignmentCount > 0 ? 'idle' : 'none';
  const look = lookFacts(student).look;
  const activitySet = w?.itemSet || student.paperSession?.itemSet || null;
  let action = null;
  if (kind === 'paper') action = { href: href('student', student.studentId), text: '결과 넣기 →' };
  else if (kind === 'idle' || kind === 'none') {
    action = { href: `#/activities?student=${student.studentId}`, text: '활동 주기 →' };
  }
  return {
    studentId: student.studentId,
    alias: student.alias,
    avatar: student.avatar,
    look,
    kind,
    activity: activitySet ? itemSetName(activitySet) : '',
    stamps: w ? w.items.map((it) => stampView(it, w.currentItemId)) : [],
    stampNote: kind === 'paper' ? '종이로 푸는 중' : kind === 'none' ? '받은 활동이 없습니다' : '',
    statusText: kind === 'paper' || kind === 'none' ? '' : statusOf(student),
    action,
    sessionId: w?.sessionId ?? null,
  };
}

/** 팝오버의 도움 버튼 네 개(기록 없음 = 기록 지우기). */
export const SUPPORT_BUTTONS = [
  { value: 'INDEPENDENT', label: '혼자 풂', tone: 'leaf' },
  { value: 'VERBAL', label: '말로 안내함', tone: 'water' },
  { value: 'MODELED', label: '시범을 보임', tone: 'plum' },
  { value: 'NOT_OBSERVED', label: '기록 없음', tone: 'none' },
];

/** 기록한 뒤 화면 낭독기와 화면에 알리는 문장: "가2에 말로 안내함을 기록했습니다." */
export function recordedMessage(itemLabel, level) {
  if (level === 'NOT_OBSERVED') return `${itemLabel}의 도움 기록을 지웠습니다.`;
  return `${itemLabel}에 ${josa(supportLabel(level), '을/를')} 기록했습니다.`;
}

export function isSafetyItem(row) {
  return row?.kind === 'safety' || row?.picture?.pic === 'safety';
}

/** 회차 상세에서 문항 하나. */
export function pickItem(detail, itemId) {
  return (detail?.items || []).find((i) => i.itemId === itemId) || null;
}

/**
 * 낸 답을 빈칸별 한 줄로. 수학은 "10 → 14 → 12", 안전은 "2번째 보기 “…” → 3번째 보기 “…”"
 * (보기 문장은 서버가 attempts[].optionLabel 로 줍니다. 없으면 번호만 씁니다).
 * → [{ blankSeq, slotLabel(빈칸이 여럿일 때만), text, solved }]
 */
export function attemptSummary(row) {
  const safety = isSafetyItem(row);
  const blanks = row?.blanks || [];
  const lines = [];
  for (const a of row?.attempts || []) {
    let line = lines.find((l) => l.blankSeq === a.blankSeq);
    if (!line) {
      line = { blankSeq: a.blankSeq, steps: [] };
      lines.push(line);
    }
    let text = String(a.value);
    if (safety) {
      const n = Number(a.value) + 1;
      text = a.optionLabel ? `${n}번째 보기 “${a.optionLabel}”` : `${n}번째 보기`;
    }
    line.steps.push({ text, correct: a.correct === true });
  }
  lines.sort((x, y) => x.blankSeq - y.blankSeq);
  const several = lines.length > 1 || blanks.length > 1;
  return lines.map((l) => ({
    blankSeq: l.blankSeq,
    slotLabel: several ? SLOT_LABEL[blanks.find((b) => b.seq === l.blankSeq)?.slot] || '' : '',
    text: l.steps.map((s) => s.text).join(' → '),
    solved: l.steps[l.steps.length - 1].correct,
  }));
}

/** 화면 도움말 열림 여부 한 줄 */
export function hintLine(opened) {
  return opened ? '화면 도움말이 열렸습니다.' : '화면 도움말은 열리지 않았습니다.';
}

// ---------- 수업 뒤 사실 목록(서버 overview) ----------

const OVERVIEW_KIND = {
  CRITERION_MET: '기준에 닿음',
  REVIEW_DUE: '복습할 때',
  OBSERVATION_MISSING: '도움 기록 없음',
  PAPER_NOT_FINISHED: '종이 결과 입력 전',
};

export function overviewKindLabel(kind) {
  return OVERVIEW_KIND[kind] || '확인할 기록';
}

/** 그 줄을 누르면 가는 곳: 회차가 있으면 학생 화면 + 그 회차, 없으면 학생 화면. */
export function overviewHref(item) {
  return href('student', item.studentId, item.sessionId || undefined);
}

/** 화면에 처음 보이는 줄 수 */
export const OVERVIEW_SHOWN = 6;

export function overviewShown(items, expanded) {
  const list = items || [];
  return expanded ? list : list.slice(0, OVERVIEW_SHOWN);
}
