// 교사 앱의 순수 함수 모음: 주소 해석, 서버 코드 값 → 한국어 문구, 도장 정보, 수업 중 화면의 "살펴볼 것" 사실 계산.
// React 를 쓰지 않으므로 node --test 로 바로 확인합니다(tests/teacherapp-labels.test.mjs).
// 옛 교사 화면(src/teacher/labels.js)의 함수 중 필요한 것을 옮겨 다듬었습니다(옛 파일은 그대로 둡니다).
//
// 표현 원칙(docs/design/DESIGN.md 7절):
//  - 센 수만 보여 줍니다. 비율·점수·등급·순위·평가 낱말을 만들지 않습니다.
//  - "기록 없음"(NOT_OBSERVED)은 "혼자 풂"이 아닙니다. 좋게도 나쁘게도 보이지 않게 씁니다.
//  - 화면 도움말(태블릿이 보여 준 문장)과 사람의 도움(옆에서 본 사람이 기록)은 서로 다른 정보입니다.
//  - "가능한 이유"는 판정이 아니므로 "…값과 같습니다"로 끝냅니다.

// ---------- 주소(해시) ----------

const LIST_VIEWS = ['login', 'today', 'students', 'activities', 'pipeline', 'print', 'settings'];

/**
 * 교사 앱 주소를 해석합니다.
 *   #/login, #/today, #/students, #/activities, #/print, #/settings → { view }
 *   #/students/12            → { view: 'student', id: 12, sessionId: null }
 *   #/students/12/s/34       → { view: 'student', id: 12, sessionId: 34 }  (학생 화면 옆에 회차를 펼침)
 *   #/sessions/34            → { view: 'session', id: 34 }                  (회차 단독 화면)
 *   #/print?student=12&session=34 → { view: 'print', query: { student: '12', session: '34' } }
 * 모르는 주소는 오늘 화면으로 봅니다.
 */
export function parseRoute(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(queryPart));
  const isId = (v) => /^\d+$/.test(v || '');
  if (parts[0] === 'students' && isId(parts[1])) {
    const sessionId = parts[2] === 's' && isId(parts[3]) ? Number(parts[3]) : null;
    return { view: 'student', id: Number(parts[1]), sessionId, query };
  }
  if (parts[0] === 'sessions' && isId(parts[1])) return { view: 'session', id: Number(parts[1]), query };
  if (LIST_VIEWS.includes(parts[0])) return { view: parts[0], query };
  return { view: 'today', query };
}

/** 주소 만들기. href('student', 12) → '#/students/12', href('student', 12, 34) → '#/students/12/s/34' */
export function href(view, id, sessionId) {
  if (view === 'student') return sessionId ? `#/students/${id}/s/${sessionId}` : `#/students/${id}`;
  if (view === 'session') return `#/sessions/${id}`;
  return `#/${view}`;
}

/** 인쇄 화면 주소. printHref({ tab: 'record', student: 12, session: 34 }) */
export function printHref(params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `#/print?${s}` : '#/print';
}

/** 학생 입장 주소(교사 앱 주소를 기준으로 같은 폴더의 student.html). */
export function studentEntryUrl(joinCode, base) {
  return new URL(`student.html#/c/${encodeURIComponent(joinCode)}`, base).href;
}

/**
 * 주소창 ?api= 는 이 화면과 같은 컴퓨터(같은 호스트 이름이나 127.0.0.1·localhost)를 가리킬 때만 따릅니다.
 * 교사 앱은 비밀번호를 보내므로, 남이 만든 링크의 ?api= 로 로그인 정보가 다른 서버에 가지 않게 합니다.
 */
export function allowedApiParam(param, here) {
  if (!param) return null;
  try {
    const u = new URL(param);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
    if (!loopback && u.hostname !== here) return null;
    return u.origin;
  } catch {
    return null;
  }
}

// ---------- 사람의 도움 ----------

/** 고르는 버튼 순서. "기록 없음"은 버튼이 아니라 "기록 지우기"로 되돌립니다. */
export const SUPPORT_CHOICES = [
  { value: 'INDEPENDENT', label: '혼자 풂', short: '혼' },
  { value: 'VERBAL', label: '말로 안내함', short: '말' },
  { value: 'MODELED', label: '시범을 보임', short: '시' },
];

const SUPPORT = {
  INDEPENDENT: { label: '혼자 풂', short: '혼', tone: 'leaf' },
  VERBAL: { label: '말로 안내함', short: '말', tone: 'water' },
  MODELED: { label: '시범을 보임', short: '시', tone: 'plum' },
  NOT_OBSERVED: { label: '기록 없음', short: '·', tone: 'none' },
};

export function supportInfo(level) {
  return SUPPORT[level] || SUPPORT.NOT_OBSERVED;
}

export function supportLabel(level) {
  return supportInfo(level).label;
}

// ---------- 도장 ----------

/**
 * 문항 한 번의 결과를 도장 정보로 바꿉니다(DESIGN.md 3절).
 *   모양(글자) = 사람의 도움, 채움 = 결과, 오른쪽 위 점 = 화면 도움말(태블릿만).
 * stamp: { label, status, supportLevel, hintOpened, paperWritten? }
 * medium: 'WEB' | 'PAPER'
 * → { short, tone, fill: 'solid'|'outline'|'hatch', dot, result, name }
 *   name 은 화면 낭독기용 이름: "가2: 맞힘, 말로 안내함, 화면 도움말 열림"
 */
export function stampInfo(stamp, medium) {
  const s = stamp || {};
  const sup = supportInfo(s.supportLevel);
  let fill = 'outline';
  let result;
  if (s.status === 'CORRECT') {
    fill = 'solid';
    result = '맞힘';
  } else if (s.status === 'INCORRECT') {
    fill = 'hatch';
    result = '다른 답을 적음';
  } else if (medium === 'PAPER') {
    result = s.paperWritten ? '일부만 적음' : '입력 안 함';
  } else {
    result = '아직 맞히지 않음';
  }
  const dot = medium !== 'PAPER' && s.hintOpened === true;
  const support = s.supportLevel === 'NOT_OBSERVED' || !s.supportLevel ? '도움 기록 없음' : sup.label;
  const parts = [result, support];
  if (dot) parts.push('화면 도움말 열림');
  const name = `${s.label ? `${s.label}: ` : ''}${parts.join(', ')}`;
  return { short: sup.short, tone: sup.tone, fill, dot, result, support, name };
}

// ---------- 회차 ----------

export const MEDIUM_LABEL = { WEB: '태블릿', PAPER: '종이' };

/** 학생의 돌아보기 */
export function selfReportLabel(selfReport) {
  if (selfReport === 'ALONE') return '혼자서 했어요';
  if (selfReport === 'HELPED') return '도움을 받았어요';
  return '고르지 않음';
}

export const PAPER_SELF_REPORT_OPTIONS = [
  { value: 'ALONE', label: '혼자서 했어요' },
  { value: 'HELPED', label: '도움을 받았어요' },
  { value: '', label: '표시 없음' },
];

/** 종이 회차에서 교사가 옮겨 적은 값이 하나라도 있는지. */
export function hasPaperInput(paperAnswers) {
  return Array.isArray(paperAnswers) && paperAnswers.some((a) => a.writtenValue != null);
}

/** 회차 결과 표의 문항 한 줄을 도장 정보 모양으로. */
export function stampOfRow(row) {
  return {
    itemId: row.itemId,
    label: row.label,
    status: row.status,
    supportLevel: row.supportLevel,
    hintOpened: row.hintOpened,
    paperWritten: hasPaperInput(row.paperAnswers),
  };
}

// ---------- 빈칸과 정답 ----------

/** 더하기 식으로 보여 줄 묶음 수의 끝. */
const MAX_ADD_TERMS = 6;

/**
 * 정답을 식으로(교사용).
 *  - 빈칸이 셋(m·g·b)이면 "4 × 2 = 8"
 *  - 빈칸이 하나(모두): 세는 문제 "2개씩 3묶음 → 6", 더하기 식 문제 "3 + 3 = 6", 그 밖 "2 × 3 = 6"
 * row: { blanks:[{seq, slot, answer}], kind, form, perGroup, groupCount }
 */
export function answerFormula(row) {
  const blanks = [...(row?.blanks || [])].sort((a, b) => a.seq - b.seq);
  const bySlot = Object.fromEntries(blanks.map((b) => [b.slot, b.answer]));
  if (blanks.length === 3 && 'm' in bySlot && 'g' in bySlot && 'b' in bySlot) {
    return `${bySlot.m} × ${bySlot.g} = ${bySlot.b}`;
  }
  const m = row?.perGroup ?? row?.picture?.perGroup;
  const g = row?.groupCount ?? row?.picture?.groupCount;
  if (blanks.length === 1 && blanks[0].slot === 'b' && m > 0 && g > 0) {
    const total = blanks[0].answer;
    if (row.kind === 'count') return `${m}개씩 ${g}묶음 → ${total}`;
    if (row.form === 'add' && g <= MAX_ADD_TERMS) return `${Array(g).fill(m).join(' + ')} = ${total}`;
    return `${m} × ${g} = ${total}`;
  }
  return blanks.map((b) => b.answer).join(', ');
}

export const SLOT_LABEL = { m: '한 묶음의 수', g: '묶음 수', b: '모두' };

// ---------- 낸 답 ----------

/**
 * 태블릿에서 낸 답을 빈칸별로 나눠 "10 → 14 → 12" 줄을 만듭니다.
 * attempts: [{blankSeq, value, correct}] (낸 순서) → [{ blankSeq, steps:[{value, correct}] }]
 */
export function attemptLines(attempts) {
  const lines = [];
  for (const a of attempts || []) {
    let line = lines.find((l) => l.blankSeq === a.blankSeq);
    if (!line) {
      line = { blankSeq: a.blankSeq, steps: [] };
      lines.push(line);
    }
    line.steps.push({ value: a.value, correct: a.correct });
  }
  return lines.sort((x, y) => x.blankSeq - y.blankSeq);
}

/** 낸 답 한 줄의 낭독용 글: "10, 14 다음에 12를 내서 맞힘" */
export function attemptLineText(steps) {
  if (!steps.length) return '';
  const values = steps.map((s) => s.value);
  const last = steps[steps.length - 1];
  return `${values.join(' 다음 ')}${last.correct ? '(맞힘)' : ''}`;
}

// ---------- 가능한 이유 ----------

/** 받침이 있는 글자로 끝나는지(조사 고르기). 한글이 아니면 받침이 없다고 봅니다. 숫자는 읽는 소리로 봅니다. */
export function endsWithBatchim(text) {
  const last = String(text ?? '').trim().slice(-1);
  if (/[0-9]/.test(last)) return '013678'.includes(last); // 영·일·삼·육·칠·팔
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return false;
  return code % 28 !== 0;
}

/** 은/는, 이/가, 과/와, 을/를 */
export function josa(word, pair) {
  const [withBatchim, without] = pair.split('/');
  return `${word}${endsWithBatchim(word) ? withBatchim : without}`;
}

/** 이유 하나를 문장으로: "묶음 하나를 덜 센 값과 같습니다." */
export function reasonSentence(reason) {
  if (!reason || reason.code === 'UNCLASSIFIED') return '규칙으로 설명되지 않는 값입니다.';
  const d = String(reason.description || '').trim();
  if (!d) return '규칙으로 설명되지 않는 값입니다.';
  return `${josa(d, '과/와')} 같습니다.`;
}

export const REASONS_SHOWN = 2;

/**
 * 틀린 값을 (빈칸, 값)별로 묶고 이유 문장을 붙입니다(같은 값을 두 번 냈으면 times 2).
 * 태블릿: wrongChoices [{blankSeq, value, reasons}] / 종이: paperAnswers 중 틀린 것.
 * → [{ blankSeq, value, times, sentences: [...] }]
 */
export function wrongValueGroups(row, medium) {
  const source =
    medium === 'PAPER'
      ? (row.paperAnswers || [])
          .filter((a) => a.writtenValue != null && !a.correct)
          .map((a) => ({ blankSeq: a.blankSeq, value: a.writtenValue, reasons: a.reasons }))
      : row.wrongChoices || [];
  const groups = [];
  for (const w of source) {
    const same = groups.find((g) => g.blankSeq === w.blankSeq && g.value === w.value);
    if (same) same.times += 1;
    else {
      const reasons = Array.isArray(w.reasons) && w.reasons.length ? w.reasons : [null];
      groups.push({ blankSeq: w.blankSeq, value: w.value, times: 1, sentences: reasons.map(reasonSentence) });
    }
  }
  return groups;
}

// ---------- 종이 값 입력 ----------

/** 입력칸 문자열들 → 서버에 보낼 값(빈칸은 null). 0~9999 정수가 아니면 { error }. */
export function parsePaperInputs(inputs) {
  const values = [];
  for (const raw of inputs) {
    const t = String(raw ?? '').trim();
    if (t === '') {
      values.push(null);
      continue;
    }
    if (!/^\d{1,4}$/.test(t)) return { error: '0부터 9999까지의 수만 적을 수 있습니다.' };
    values.push(Number(t));
  }
  return { values };
}

/** 서버의 종이 값(빈칸별) → 입력칸 문자열. */
export function paperInputsFromRow(row) {
  const answers = row.paperAnswers || [];
  return [...(row.blanks || [])]
    .sort((a, b) => a.seq - b.seq)
    .map((b) => {
      const a = answers.find((x) => x.blankSeq === b.seq);
      return a && a.writtenValue != null ? String(a.writtenValue) : '';
    });
}

// ---------- 묶음 ----------

/** "과일 가게 · 가" 대신 쓰는 짧은 이름: "가 과일 가게" */
export function unitName(brief) {
  if (!brief) return '';
  const label = brief.unitLabel ?? brief.unit?.label;
  const place = brief.unitPlace ?? brief.unit?.place;
  return [label, place].filter(Boolean).join(' ');
}

/** 묶음의 변형 이름: "기본" / "한 번 더" / "3단" */
export function variantLabel(set) {
  if (!set) return '';
  if (set.dan != null) return `${set.dan}단`;
  return set.variant ? '한 번 더' : '기본';
}

/** 묶음 이름 전체: "가 과일 가게 (3단)" — 기본이면 꼬리를 붙이지 않습니다. */
export function itemSetName(set) {
  if (!set) return '';
  const name = unitName(set) || set.code || '';
  const v = variantLabel(set);
  return v === '기본' ? name : `${name} (${v})`;
}

/** 묶음 목록을 묶음(가~마)별로. 안에서는 기본 → 한 번 더 → 1~9단. */
export function groupItemSets(sets) {
  const groups = new Map();
  for (const s of sets || []) {
    const key = s.unit?.label ?? s.code;
    if (!groups.has(key)) groups.set(key, { label: key, unit: s.unit, sets: [] });
    groups.get(key).sets.push(s);
  }
  const order = (s) => (s.dan == null ? (s.variant ? 1 : 0) : 10 + s.dan);
  return [...groups.values()]
    .map((g) => ({ ...g, sets: [...g.sets].sort((a, b) => order(a) - order(b)) }))
    .sort((a, b) => String(a.label).localeCompare(String(b.label), 'ko'));
}

// ---------- 그림 설명 ----------

const OBJ_NAME = {
  tangerine: '귤',
  pencil: '연필',
  donut: '도넛',
  can: '캔',
  cupnoodle: '컵라면',
  kimbap: '김밥',
  ball: '공',
  egg: '달걀',
  chair: '의자',
  day: '날',
};
const PIC_UNIT = { bag: '봉지', bundle: '묶음', box: '상자', pack: '팩', row: '줄', tray: '판', week: '주' };

/** 그림의 낭독용 설명: "귤 2개씩 6봉지" */
export function pictureLabel(p) {
  if (!p) return '';
  const obj = OBJ_NAME[p.obj] || p.obj || '';
  const unit = PIC_UNIT[p.pic] || '묶음';
  const each = p.obj === 'day' ? `${p.perGroup}일씩` : `${p.perGroup}개씩`;
  return `${obj} ${each} ${p.groupCount}${unit}`.trim();
}

// ---------- 학생 ----------

export const AVATARS = [
  { id: 'rabbit', name: '토끼' },
  { id: 'bear', name: '곰' },
  { id: 'cat', name: '고양이' },
  { id: 'dog', name: '강아지' },
  { id: 'bird', name: '새' },
  { id: 'fish', name: '물고기' },
  { id: 'turtle', name: '거북' },
  { id: 'squirrel', name: '다람쥐' },
  { id: 'penguin', name: '펭귄' },
  { id: 'frog', name: '개구리' },
  { id: 'owl', name: '부엉이' },
  { id: 'deer', name: '사슴' },
];

export function avatarName(id) {
  return AVATARS.find((a) => a.id === id)?.name || '';
}

/** PIN: 비워 두거나 숫자 4자리. */
export function isValidPin(pin) {
  return pin === '' || /^\d{4}$/.test(pin);
}

/** 활동 주기 결과 문구. */
export function assignResultMessage(result, names) {
  const given = (result.created || []).map((a) => a.studentAlias || names[a.studentId]);
  const skipped = (result.skippedStudentIds || []).map((id) => names[id] || `학생 ${id}`);
  const parts = [];
  if (given.length) parts.push(`${given.join(', ')}에게 활동을 주었습니다.`);
  if (skipped.length) {
    const list = [...skipped.slice(0, -1), josa(skipped[skipped.length - 1], '은/는')];
    parts.push(`${list.join(', ')} 이미 받은 활동이라 건너뛰었습니다.`);
  }
  return parts.join(' ') || '준 활동이 없습니다.';
}

// ---------- 수업 중 화면 ----------

/** "3분 넘게 답이 없음"의 기준(초). */
export const IDLE_SECONDS = 180;

/**
 * 수업 중 화면의 학생 한 줄에서 "살펴볼 것" 사실을 고릅니다. 판단이 아니라 서버가 준 사실 두 가지만 봅니다.
 * → { look: boolean, reasons: ['hint'|'idle'] }
 */
export function lookFacts(student) {
  const reasons = [];
  const w = student?.webSession;
  if (!w) return { look: false, reasons };
  const unfinished = w.currentItemId != null;
  if (student.hintOpenOnCurrentItem) reasons.push('hint');
  if (unfinished && student.idleSeconds != null && student.idleSeconds >= IDLE_SECONDS) reasons.push('idle');
  return { look: reasons.length > 0, reasons };
}

/**
 * 화면의 줄 순서: 살펴볼 것 → 태블릿으로 푸는 중 → 종이로 푸는 중 → 받은 활동은 있으나 진행 중인 회차 없음 → 받은 활동 없음.
 * 같은 묶음 안에서는 서버 순서(학생 번호 순)를 지킵니다.
 */
export function orderLiveStudents(students) {
  const rank = (s) => {
    if (lookFacts(s).look) return 0;
    if (s.webSession) return 1;
    if (s.paperSession) return 2;
    if (s.assignmentCount > 0) return 3;
    return 4;
  };
  return (students || [])
    .map((s, i) => ({ s, i, r: rank(s) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.s);
}

/** 지난 시간: 95 → "1분", 30 → "1분 안" */
export function minutesText(seconds) {
  if (seconds == null) return '';
  const m = Math.floor(seconds / 60);
  return m < 1 ? '1분 안' : `${m}분`;
}

/** 수업 중 화면의 상태 한 마디(사실만). */
export function liveStatus(student) {
  const w = student.webSession;
  const facts = lookFacts(student);
  if (w) {
    const cur = w.items.find((i) => i.itemId === w.currentItemId);
    if (!cur) return `${w.items.length}문항을 다 풀었습니다`;
    if (facts.reasons.includes('hint')) return `화면 도움말이 열린 채 ${josa(cur.label, '을/를')} 풀고 있습니다`;
    if (facts.reasons.includes('idle')) return `${minutesText(student.idleSeconds)} 넘게 답이 없습니다`;
    if (w.lastAnsweredAt == null) return `${cur.label}부터 시작합니다`;
    return `${cur.label} 푸는 중`;
  }
  if (student.paperSession) return '종이로 푸는 중';
  if (student.assignmentCount > 0) return '지금 푸는 활동이 없습니다';
  return '받은 활동이 없습니다';
}

// ---------- 날짜 ----------

const SEOUL = 'Asia/Seoul';

/** "12월 8일" */
export function formatDay(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('ko-KR', { timeZone: SEOUL, month: 'long', day: 'numeric' });
}

/** "12. 8." 짧은 날짜(표의 좁은 칸) */
export function formatShortDay(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('ko-KR', { timeZone: SEOUL, month: 'numeric', day: 'numeric' });
}

/** "오후 2:05:10" */
export function formatClock(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ko-KR', { timeZone: SEOUL, hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

/** "2026년 12월 8일 오후 2:05" */
export function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('ko-KR', {
    timeZone: SEOUL,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

// ---------- 기준 ----------

export const CRITERION_HELP = '기준은 선생님이 정합니다. 늘봄은 기록이 이 기준에 닿았는지만 알려 줍니다.';

export const CRITERION_BASIS_OPTIONS = [
  { value: 'INDEPENDENT_CORRECT', label: '혼자 맞힌 문항', note: '맞혔고 "혼자 풂"으로 기록된 문항만 셉니다. "기록 없음"은 세지 않습니다.' },
  { value: 'CORRECT', label: '맞힌 문항', note: '사람의 도움 기록과 상관없이 맞힌 문항을 셉니다.' },
];

export function criterionFormInitial(criterion, itemCount) {
  if (!criterion) {
    return {
      basis: 'INDEPENDENT_CORRECT',
      minItems: String(Math.max(1, (itemCount || 1) - 1)),
      consecutiveSessions: '2',
      reviewIntervalDays: '',
    };
  }
  return {
    basis: criterion.basis,
    minItems: String(criterion.minItems),
    consecutiveSessions: String(criterion.consecutiveSessions),
    reviewIntervalDays: criterion.reviewIntervalDays == null ? '' : String(criterion.reviewIntervalDays),
  };
}

function intIn(text, min, max) {
  const t = String(text ?? '').trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
}

/** 기준 폼 값 → 서버에 보낼 값. 틀리면 { error }. */
export function parseCriterionForm(form, itemCount) {
  if (!CRITERION_BASIS_OPTIONS.some((o) => o.value === form.basis)) return { error: '무엇을 셀지 골라 주세요.' };
  const minItems = intIn(form.minItems, 1, itemCount);
  if (minItems == null) return { error: `몇 문항은 1부터 ${itemCount}까지 적을 수 있습니다.` };
  const consecutiveSessions = intIn(form.consecutiveSessions, 1, 10);
  if (consecutiveSessions == null) return { error: '몇 번 이어서는 1부터 10까지 적을 수 있습니다.' };
  let reviewIntervalDays = null;
  if (String(form.reviewIntervalDays ?? '').trim() !== '') {
    reviewIntervalDays = intIn(form.reviewIntervalDays, 1, 365);
    if (reviewIntervalDays == null) return { error: '복습 간격은 비워 두거나 1부터 365까지 적을 수 있습니다.' };
  }
  return { value: { basis: form.basis, minItems, consecutiveSessions, reviewIntervalDays } };
}

/** 복습 간격이 지났을 때만: "마지막으로 마친 지 9일 지났습니다." */
export function reviewDueLine(review) {
  if (!review || !review.due || review.daysSince == null) return '';
  return `마지막으로 마친 지 ${review.daysSince}일 지났습니다.`;
}

// ---------- 표현 검사(테스트에서 씀) ----------

/** 화면에 나오면 안 되는 낱말. 테스트가 화면 글 전체에서 찾습니다. */
export const FORBIDDEN_WORDS = ['%', '점수', '등급', '순위', '숙달', '통과', '미달', '우수', '미흡', '부족', '정답률', '레벨'];

/** "5점", "10 점"처럼 수 뒤에 붙은 점(點). 가운뎃점(·)이나 "시작점" 같은 낱말은 걸리지 않습니다. */
export const FORBIDDEN_POINT_PATTERN = /\d\s*점(?![검선])/;

/** 글에서 금지어를 찾아 돌려줍니다(없으면 빈 목록). */
export function findForbidden(text) {
  const t = String(text ?? '');
  const hits = FORBIDDEN_WORDS.filter((w) => t.includes(w));
  if (FORBIDDEN_POINT_PATTERN.test(t)) hits.push('N점');
  return hits;
}
