// 학생 화면의 순수 함수: 받은 활동과 회차 합치기, 기록 격자의 행 만들기, 종이 입력 칸의 상태, 학생 추가 양식 검사.
// React 를 쓰지 않으므로 node --test 로 확인합니다(tests/teacherapp-students.test.mjs).
import {
  AVATARS,
  isValidPin,
  josa,
  paperInputsFromRow,
  parsePaperInputs,
  SLOT_LABEL,
  stampOfRow,
} from '../labels.js';

// ---------- 활동과 회차 합치기 ----------

/** 격자 한 줄의 날짜: 마친 시각, 없으면(진행 중) 시작 시각. */
export function sessionDate(session) {
  return session?.completedAt || session?.startedAt || null;
}

const time = (iso) => {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
};

/** 오래된 회차가 위, 가장 최근이 아래. 같은 시각이면 회차 번호 순. */
export function compareSessions(a, b) {
  return time(sessionDate(a)) - time(sessionDate(b)) || a.sessionId - b.sessionId;
}

/**
 * 받은 활동(studentAssignments)과 회차(studentSessions)를 assignmentId 로 합칩니다.
 * → [{ assignmentId, assignment, sessions: [오래된 것 → 최근] }]  (활동 순서는 서버 순서)
 */
export function mergeAssignments(assignments, sessions) {
  const byAssignment = new Map();
  for (const s of sessions || []) {
    if (!byAssignment.has(s.assignmentId)) byAssignment.set(s.assignmentId, []);
    byAssignment.get(s.assignmentId).push(s);
  }
  return (assignments || []).map((a) => ({
    assignmentId: a.assignmentId,
    assignment: a,
    sessions: [...(byAssignment.get(a.assignmentId) || [])].sort(compareSessions),
  }));
}

/** 회차 번호가 들어 있는 활동 묶음을 찾습니다. */
export function findSessionGroup(groups, sessionId) {
  if (sessionId == null) return null;
  return (groups || []).find((g) => g.sessions.some((s) => s.sessionId === sessionId)) || null;
}

/** 진행 중인 종이 회차 중 가장 최근 것(이어서 입력할 회차). */
export function activePaperSession(sessions) {
  const list = (sessions || []).filter((s) => s.medium === 'PAPER' && s.status === 'IN_PROGRESS');
  return list.length ? [...list].sort(compareSessions)[list.length - 1] : null;
}

// ---------- 격자 ----------

/**
 * 격자의 문항 열. 회차에 들어 있는 문항(번호 순)을 합치고, 회차가 하나도 없으면 문항 수로 "가1…" 이름을 만듭니다.
 * extraItems: 종이 회차 상세의 문항([{seq, label}]) — 아직 목록에 반영되기 전에도 열이 맞도록.
 */
export function gridColumns(group, extraItems = []) {
  const map = new Map();
  const add = (seq, label) => {
    if (!map.has(seq)) map.set(seq, { seq, label });
  };
  for (const s of group?.sessions || []) for (const it of s.items || []) add(it.seq, it.label);
  for (const it of extraItems || []) add(it.seq, it.label);
  if (map.size === 0) {
    const n = group?.assignment?.itemCount || 0;
    const unit = group?.assignment?.itemSet?.unitLabel || '';
    for (let i = 1; i <= n; i += 1) add(i, `${unit}${i}`);
  }
  return [...map.values()].sort((a, b) => a.seq - b.seq);
}

/** 서버의 도장 정보(ItemStamp) → HelpStamp 의 stamp 값. */
export function stampOfItem(it) {
  return {
    label: it.label,
    status: it.status,
    supportLevel: it.supportLevel,
    hintOpened: it.hintOpened === true,
    paperWritten: false,
  };
}

/** 격자 한 줄: 열마다 도장(해당 문항이 없으면 null). */
export function gridRow(session, columns) {
  const bySeq = new Map((session.items || []).map((i) => [i.seq, i]));
  return {
    sessionId: session.sessionId,
    assignmentId: session.assignmentId,
    medium: session.medium,
    inProgress: session.status === 'IN_PROGRESS',
    selfReport: session.selfReport || null,
    date: sessionDate(session),
    cells: columns.map((c) => {
      const it = bySeq.get(c.seq);
      return { seq: c.seq, label: c.label, stamp: it ? stampOfItem(it) : null };
    }),
  };
}

/** 줄 끝 칸의 짧은 글: 진행 중이면 "푸는 중", 아니면 학생의 돌아보기. 없으면 빈 글. */
export function selfReportShort(row) {
  if (row.inProgress) return '푸는 중';
  if (row.selfReport === 'ALONE') return '혼자';
  if (row.selfReport === 'HELPED') return '도움 받음';
  return '';
}

/** 활동 이름 아래 지시 한 줄(묶음의 제목). */
export function instructionLine(assignment) {
  return assignment?.itemSet?.unitTitle || '';
}

// ---------- 격자 열 폭(px): 문항 열은 같은 고정 폭, 남는 폭은 마지막 빈 열이 가진다 ----------

export const GRID_DATE_W = 84;
export const GRID_COL_W = 48;
export const GRID_COL_W_WIDE = 92; // 종이 입력에서 빈칸이 둘 이상인 문항(칸 이름이 보인다)
export const GRID_END_W = 84;
export const GRID_END_W_PAPER = 136; // 종이 입력 줄의 돌아보기 선택과 마치기

/** 문항 열 폭. 종이 회차 상세(items)에서 그 문항의 빈칸이 둘 이상이면 넓게, 아니면 모두 같은 폭. */
export function columnWidth(paperItems, seq) {
  const item = (paperItems || []).find((it) => it.seq === seq);
  return item && (item.blanks || []).length > 1 ? GRID_COL_W_WIDE : GRID_COL_W;
}

// ---------- 종이 입력 ----------

/** 안전 문항(빈칸 자리 c)인지. */
export function isSafetyItem(item) {
  return (
    (item?.blanks || []).some((b) => b.slot === 'c') ||
    item?.kind === 'safety' ||
    item?.picture?.pic === 'safety'
  );
}

export function sortedBlanks(item) {
  return [...(item?.blanks || [])].sort((a, b) => a.seq - b.seq);
}

/** 입력칸의 화면 낭독 이름: "가1 모두", 안전 문항은 "안1 보기 번호". */
export function paperInputLabel(item, blank) {
  if (blank.slot === 'c') return `${item.label} 보기 번호`;
  return `${item.label} ${SLOT_LABEL[blank.slot] || '값'}`;
}

/** 입력칸 옆에 보이는 짧은 이름. 빈칸이 하나뿐이면 없습니다. */
export function paperSlotCaption(item, blank) {
  if (sortedBlanks(item).length <= 1) return '';
  return blank.slot === 'c' ? '보기 번호' : SLOT_LABEL[blank.slot] || '';
}

/** 회차 상세의 문항 한 줄 → 칸 상태. saved: 서버에 종이 값이 한 번이라도 저장돼 있는지. */
export function initialPaperCell(item) {
  const inputs = paperInputsFromRow(item);
  const saved = (item.paperAnswers || []).length > 0;
  const parsed = parsePaperInputs(inputs);
  return {
    inputs,
    savedKey: saved && parsed.values ? paperKey(parsed.values) : null,
    stamp: saved ? stampOfRow(item) : null,
    editing: false,
    status: 'idle', // idle | saving | error
    error: '',
    autoFocus: false,
  };
}

export function initialPaperCells(items) {
  return Object.fromEntries((items || []).map((it) => [it.itemId, initialPaperCell(it)]));
}

export const paperKey = (values) => JSON.stringify(values);

/**
 * 입력 문자열 → 서버에 보낼 값. 수 검사는 parsePaperInputs, 안전 문항은 보기 번호(1부터 보기 수까지)도 확인합니다.
 * → { values } | { error }
 */
export function paperValuesFor(item, inputs) {
  const parsed = parsePaperInputs(inputs);
  if (parsed.error) return parsed;
  const blanks = sortedBlanks(item);
  for (let i = 0; i < blanks.length; i += 1) {
    const v = parsed.values[i];
    if (blanks[i].slot === 'c' && v != null) {
      const count = blanks[i].optionLabels?.length;
      if (v < 1 || (count && v > count)) {
        return {
          error: count
            ? `보기 번호는 1부터 ${count}까지 적을 수 있습니다.`
            : '보기 번호는 1부터 적습니다.',
        };
      }
    }
  }
  return parsed;
}

/** 빈칸이 모두 채워졌는지(자동 저장의 "다 차면"). */
export function allFilled(inputs) {
  return inputs.length > 0 && inputs.every((v) => String(v ?? '').trim() !== '');
}

/**
 * 칸을 떠날 때(또는 다 찼을 때) 무엇을 할지.
 *  skip: 저장할 것이 없음, error: 값이 잘못됨, save: 저장
 */
export function planPaperCommit(item, cell) {
  const parsed = paperValuesFor(item, cell.inputs);
  if (parsed.error) return { action: 'error', error: parsed.error };
  const key = paperKey(parsed.values);
  if (key === cell.savedKey) return { action: 'skip' };
  if (cell.savedKey == null && parsed.values.every((v) => v == null)) return { action: 'skip' };
  return { action: 'save', values: parsed.values, key };
}

/** 칸 안에 입력칸을 보일지(고치는 중이거나, 아직 저장한 적 없거나, 저장 중·오류). */
export function showsInputs(cell) {
  return cell.editing || !cell.stamp || cell.status !== 'idle';
}

/** 칸 아래 작은 글. */
export function cellNote(cell) {
  if (cell.status === 'saving') return '저장 중';
  if (cell.status === 'error') return '저장 안 됨';
  return '';
}

export const paperSavedMessage = (label) => `${label} 저장했습니다.`;
export const paperSavingMessage = (label) => `${label} 저장하는 중입니다.`;
export const paperFailedMessage = (label, message) =>
  `${josa(label, '을/를')} 저장하지 못했습니다. ${message}`;

// ---------- 학생 추가 양식 ----------

export const ALIAS_MAX = 30;

/** → { value: {alias, avatar, pin?} } | { error } */
export function validateNewStudent({ alias, avatar, pin }) {
  const name = String(alias ?? '').trim();
  if (!name) return { error: '가명을 적어 주세요.' };
  if (name.length > ALIAS_MAX) return { error: `가명은 ${ALIAS_MAX}자까지 적을 수 있습니다.` };
  if (!AVATARS.some((a) => a.id === avatar)) return { error: '그림을 하나 골라 주세요.' };
  const p = String(pin ?? '').trim();
  if (!isValidPin(p)) return { error: 'PIN은 비워 두거나 숫자 4자리로 적어 주세요.' };
  const value = { alias: name, avatar };
  if (p) value.pin = p;
  return { value };
}

export const studentAddedMessage = (alias) => `${josa(alias, '을/를')} 추가했습니다.`;

/** 학생 목록의 새 줄(서버의 StudentResponse → 목록 줄 모양). */
export function recordRowOfStudent(student) {
  return { ...student, assignmentCount: 0, latestSession: null };
}
