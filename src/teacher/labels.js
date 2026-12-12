// 교사 화면에서 쓰는 순수 함수 모음: 서버가 주는 코드 값을 한국어 문구로 바꾸고, 주소(해시)를 해석합니다.
// React 를 쓰지 않으므로 node --test 로 바로 확인할 수 있습니다(tests/teacher-labels.test.mjs).
//
// 표현 원칙(README·작업 지시):
//  - 센 수만 보여 줍니다. 비율(%)·점수·등급·순위·"잘함/부족함" 같은 평가 문구를 만들지 않습니다.
//  - "가능한 이유"는 판정이 아니므로 문장 끝을 단정하지 않습니다("…값과 같습니다").
//  - "기록 없음"(NOT_OBSERVED)은 "혼자 풂"이 아닙니다.
//  - 화면 도움말(화면이 보여 준 문장)과 사람의 도움(옆에서 본 사람이 기록)은 서로 다른 정보입니다.

// ---------- 주소(해시) ----------

/**
 * 교사 화면 주소를 해석합니다.
 *   #/teacher          → { view: 'classes' }
 *   #/teacher/c/12     → { view: 'classroom', id: 12 }
 *   #/teacher/s/34     → { view: 'student', id: 34 }
 *   #/teacher/r/56     → { view: 'result', id: 56 }
 * 모르는 주소는 학급 목록으로 봅니다.
 */
export function parseTeacherRoute(hash) {
  const parts = String(hash || '')
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean);
  const views = { c: 'classroom', s: 'student', r: 'result' };
  if (parts[0] === 'teacher' && views[parts[1]] && /^\d+$/.test(parts[2] || '')) {
    return { view: views[parts[1]], id: Number(parts[2]) };
  }
  return { view: 'classes' };
}

/** 화면 이름과 번호로 주소를 만듭니다. teacherHref('result', 5) → '#/teacher/r/5' */
export function teacherHref(view, id) {
  const short = { classroom: 'c', student: 's', result: 'r' }[view];
  return short ? `#/teacher/${short}/${id}` : '#/teacher';
}

// ---------- 회차 ----------

export const MEDIUM_LABEL = { WEB: '태블릿', PAPER: '종이' };
export const SESSION_STATUS_LABEL = { IN_PROGRESS: '진행 중', COMPLETED: '마침' };

/** 학생의 돌아보기(회차 목록에서). 고르지 않았으면 "없음". */
export function selfReportLabel(selfReport) {
  if (selfReport === 'ALONE') return '혼자서 했습니다';
  if (selfReport === 'HELPED') return '도움을 받아 했습니다';
  return '없음';
}

/** 종이 회차를 마칠 때 고르는 "학생이 종이에 표시한 돌아보기". value '' 는 표시 없음(null 로 보냄). */
export const PAPER_SELF_REPORT_OPTIONS = [
  { value: 'ALONE', label: '혼자서 했습니다' },
  { value: 'HELPED', label: '도움을 받아 했습니다' },
  { value: '', label: '표시 없음' },
];

/** "7문항 중 5문항 맞힘". 비율이나 점수로 바꾸지 않습니다. */
export function correctCountLine(correctItemCount, itemCount) {
  return `${itemCount}문항 중 ${correctItemCount}문항 맞힘`;
}

// ---------- 사람의 도움 ----------

/** 고르는 순서 그대로. "기록 없음"을 맨 앞(기본값)에 둡니다. */
export const SUPPORT_LEVELS = [
  { value: 'NOT_OBSERVED', label: '기록 없음' },
  { value: 'INDEPENDENT', label: '혼자 풂' },
  { value: 'VERBAL', label: '말로 안내함' },
  { value: 'MODELED', label: '시범을 보임' },
];

export function supportLevelLabel(level) {
  return (SUPPORT_LEVELS.find((s) => s.value === level) || SUPPORT_LEVELS[0]).label;
}

/** 회차 목록의 사람의 도움 한 줄: "혼자 풂 2 · 말로 안내함 1 · 시범을 보임 0 · 기록 없음 4" */
export function supportCountsLine(counts) {
  const c = counts || {};
  return [
    `혼자 풂 ${c.independent ?? 0}`,
    `말로 안내함 ${c.verbal ?? 0}`,
    `시범을 보임 ${c.modeled ?? 0}`,
    `기록 없음 ${c.notObserved ?? 0}`,
  ].join(' · ');
}

// ---------- 문항 결과 ----------

/** 태블릿 전용 칸(틀린 횟수·그림 누른 횟수·화면 도움말)이 종이 회차에서 보일 문구. */
export const NOT_APPLICABLE = '해당 없음';

/** 종이 회차에서 교사가 옮겨 적은 값이 하나라도 있는지. */
export function hasPaperInput(paperAnswers) {
  return Array.isArray(paperAnswers) && paperAnswers.some((a) => a.writtenValue != null);
}

/**
 * 문항 상태 문구와 표시 종류(kind: CSS 와 아이콘을 고르는 데 씀).
 *  - 맞힘(CORRECT)
 *  - 태블릿: 푸는 중(IN_PROGRESS)
 *  - 종이: 틀림(INCORRECT) / 입력 안 함(아무 값도 옮겨 적지 않음) / 일부만 적음(적은 값은 모두 맞지만 빈칸이 남음)
 */
export function itemStatus(row, medium) {
  if (row.status === 'CORRECT') return { kind: 'correct', label: '맞힘' };
  if (medium === 'PAPER') {
    if (row.status === 'INCORRECT') return { kind: 'incorrect', label: '틀림' };
    if (!hasPaperInput(row.paperAnswers)) return { kind: 'empty', label: '입력 안 함' };
    return { kind: 'partial', label: '일부만 적음' };
  }
  return { kind: 'progress', label: '푸는 중' };
}

/** 종이 빈칸 하나의 채점 결과 문구: 맞음 / 틀림 / 안 적음 */
export function paperBlankLabel(answer) {
  if (!answer || answer.writtenValue == null) return { kind: 'empty', label: '안 적음' };
  return answer.correct ? { kind: 'correct', label: '맞음' } : { kind: 'incorrect', label: '틀림' };
}

/** 화면 도움말 칸: 열림 / 안 열림 / 해당 없음(종이, 서버가 null 을 줌) */
export function hintLabel(hintOpened) {
  if (hintOpened == null) return NOT_APPLICABLE;
  return hintOpened ? '열림' : '안 열림';
}

/** 태블릿 전용 숫자 칸: 종이 회차(null)는 "해당 없음". 0 은 0 으로 보여 줍니다. */
export function countOrNotApplicable(n, unit = '번') {
  return n == null ? NOT_APPLICABLE : `${n}${unit}`;
}

// ---------- 빈칸과 정답 ----------

/** 식에서 빈칸 자리(m/g/b)의 이름. */
export const SLOT_LABEL = { m: '한 묶음의 수', g: '묶음 수', b: '모두' };

export function slotLabel(slot) {
  return SLOT_LABEL[slot] || '빈칸';
}

/**
 * 정답을 식 모양으로 만듭니다.
 *  - 빈칸이 한 묶음의 수(m)·묶음 수(g)·모두(b) 셋이면 "4 × 2 = 8"
 *  - 그 밖에는 정답을 빈칸 순서대로 나열(빈칸이 하나면 그 수 하나)
 */
export function answerExpression(blanks) {
  const list = [...(blanks || [])].sort((a, b) => a.seq - b.seq);
  const bySlot = Object.fromEntries(list.map((b) => [b.slot, b.answer]));
  if (list.length === 3 && 'm' in bySlot && 'g' in bySlot && 'b' in bySlot) {
    return `${bySlot.m} × ${bySlot.g} = ${bySlot.b}`;
  }
  return list.map((b) => b.answer).join(', ');
}

/** 더하기 식으로 보여 줄 묶음 수의 끝. 이보다 많으면 "3 + 3 + … " 이 너무 길어 곱하기 식으로 씁니다. */
const MAX_ADD_TERMS = 6;

/**
 * 문항 한 줄(서버의 회차 결과 row)의 정답을 식으로 만듭니다(교사용).
 *  - 빈칸이 셋(m·g·b)이면 "4 × 2 = 8"
 *  - 빈칸이 하나(모두)일 때 한 묶음의 수(perGroup)·묶음 수(groupCount)가 있으면
 *      세는 문제(kind count): "2개씩 3묶음 → 6"
 *      더하기 식을 만드는 문제(form add): "3 + 3 = 6"
 *      그 밖: "2 × 3 = 6"
 *  - 그 밖에는 answerExpression 과 같습니다.
 */
export function answerFormula(row) {
  const blanks = row?.blanks || [];
  const m = row?.perGroup;
  const g = row?.groupCount;
  const single = blanks.length === 1 && blanks[0].slot === 'b';
  if (single && Number.isInteger(m) && Number.isInteger(g) && m > 0 && g > 0) {
    const total = blanks[0].answer;
    if (row.kind === 'count') return `${m}개씩 ${g}묶음 → ${total}`;
    if (row.form === 'add' && g <= MAX_ADD_TERMS) {
      return `${Array(g).fill(m).join(' + ')} = ${total}`;
    }
    return `${m} × ${g} = ${total}`;
  }
  return answerExpression(blanks);
}

// ---------- 가능한 이유 ----------

/** 받침이 있는 글자로 끝나는지(조사 "과/와"를 고르는 데 씀). 한글이 아니면 받침이 없다고 봅니다. */
export function endsWithBatchim(text) {
  const last = String(text || '')
    .trim()
    .slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return false;
  return code % 28 !== 0;
}

/**
 * 서버가 준 가능한 이유 하나를 화면 문장으로 바꿉니다. 판정이 아니므로 단정하지 않습니다.
 *   { code:'ONE_GROUP_LESS', description:'묶음 하나를 덜 센 값' } → '묶음 하나를 덜 센 값과 같습니다'
 *   UNCLASSIFIED → '규칙으로 설명되지 않는 값'
 */
export function reasonSentence(reason) {
  if (!reason || reason.code === 'UNCLASSIFIED') return '규칙으로 설명되지 않는 값';
  const d = String(reason.description || '').trim();
  if (!d) return '규칙으로 설명되지 않는 값';
  return `${d}${endsWithBatchim(d) ? '과' : '와'} 같습니다`;
}

/** 이유 목록 전체. 비어 있으면 UNCLASSIFIED 와 같게 한 줄을 돌려줍니다. */
export function reasonSentences(reasons) {
  if (!Array.isArray(reasons) || reasons.length === 0) return [reasonSentence(null)];
  return reasons.map(reasonSentence);
}

/** 처음에 보여 줄 이유 수. 이유가 이보다 하나라도 많으면(3개 이상) 나머지는 "더 보기"로 접습니다. */
export const REASONS_SHOWN = 2;

/**
 * 이유 문장 목록을 처음 보이는 것(shown)과 접어 둘 것(more)으로 나눕니다.
 *   2개 이하 → 모두 shown / 3개 이상 → 처음 2개 shown, 나머지 more
 */
export function splitReasons(sentences) {
  const list = sentences || [];
  if (list.length <= REASONS_SHOWN) return { shown: list, more: [] };
  return { shown: list.slice(0, REASONS_SHOWN), more: list.slice(REASONS_SHOWN) };
}

/**
 * 태블릿 회차에서 틀리게 고른 값을 (빈칸, 값)별로 묶습니다. 같은 값을 두 번 골랐으면 times 가 2.
 * 처음 고른 순서를 지킵니다.
 *   [{blankSeq:0,value:2,reasons}, {blankSeq:0,value:2,reasons}] → [{blankSeq:0,value:2,times:2,reasons}]
 */
export function groupWrongChoices(wrongChoices) {
  const groups = [];
  for (const w of wrongChoices || []) {
    const same = groups.find((g) => g.blankSeq === w.blankSeq && g.value === w.value);
    if (same) same.times += 1;
    else groups.push({ blankSeq: w.blankSeq, value: w.value, times: 1, reasons: w.reasons || [] });
  }
  return groups;
}

// ---------- 종이 값 입력 ----------

/**
 * 입력칸 문자열들을 서버에 보낼 값으로 바꿉니다. 빈칸은 null(적지 않음).
 * 0~9999 의 정수가 아니면 { error } 를 돌려줍니다.
 *   ['4', '', ' 8 '] → { values: [4, null, 8] }
 */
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

/** 서버의 종이 값(빈칸별)을 입력칸 문자열로. 아직 입력하지 않았으면 모두 빈 문자열. */
export function paperInputsFromRow(row) {
  const blanks = row.blanks || [];
  const answers = row.paperAnswers || [];
  return blanks.map((b) => {
    const a = answers.find((x) => x.blankSeq === b.seq);
    return a && a.writtenValue != null ? String(a.writtenValue) : '';
  });
}

// ---------- 문항 묶음 ----------

/** 묶음 이름: "묶음 가 · 과일 가게 · 귤은 모두 몇 개인지 세어 봅시다" (unit 이 없으면 코드) */
export function itemSetTitle(set) {
  if (!set) return '';
  const u = set.unit;
  if (!u) return set.code || '';
  return [`묶음 ${u.label}`, u.place, u.title].filter(Boolean).join(' · ');
}

/** 묶음 꼬리표: 단("3단")과 "한 번 더"(다른 수로 한 번 더). 기본 묶음이면 "기본". */
export function itemSetVariantLabel(set) {
  if (!set) return '';
  const parts = [];
  if (set.dan != null) parts.push(`${set.dan}단`);
  if (set.variant) parts.push('한 번 더');
  return parts.length ? parts.join(' · ') : '기본';
}

/** 묶음 이름과 꼬리표를 함께: "묶음 가 · 과일 가게 · … (한 번 더)" */
export function itemSetFullName(set) {
  if (!set) return '';
  return `${itemSetTitle(set)} (${itemSetVariantLabel(set)})`;
}

/**
 * 문항 묶음 목록을 묶음(가~마)별로 나눕니다. 묶음 안에서는 기본 → 한 번 더 → 단 순서.
 * → [{ label:'가', unit, sets:[…] }, …]
 */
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

/**
 * 서버의 묶음 정보(itemSet: { code, dan, variant, unitLabel, unitPlace, unitTitle })로 이름을 만듭니다.
 * itemSetFullName 과 같은 모양: "묶음 가 · 과일 가게 · … (기본)"
 */
export function itemSetBriefName(brief) {
  if (!brief) return '';
  if (!brief.unitLabel) return brief.code || '';
  return itemSetFullName({
    code: brief.code,
    dan: brief.dan,
    variant: brief.variant,
    unit: { label: brief.unitLabel, place: brief.unitPlace, title: brief.unitTitle },
  });
}

/** 코드로 묶음 찾기(회차 응답에는 itemSetCode 만 있음). */
export function findItemSet(sets, code) {
  return (sets || []).find((s) => s.code === code) || null;
}

// ---------- 학생 ----------

/** 고를 수 있는 아바타. 서버는 문자열만 저장하므로, 목록에 없는 값은 이름 없이 그대로 둡니다. */
export const AVATARS = [
  { id: 'rabbit', name: '토끼' },
  { id: 'bear', name: '곰' },
  { id: 'cat', name: '고양이' },
  { id: 'dog', name: '강아지' },
  { id: 'bird', name: '새' },
  { id: 'fish', name: '물고기' },
  { id: 'turtle', name: '거북' },
  { id: 'squirrel', name: '다람쥐' },
];

export function avatarName(id) {
  return AVATARS.find((a) => a.id === id)?.name || '';
}

/** PIN: 비워 두거나 숫자 4자리. */
export function isValidPin(pin) {
  return pin === '' || /^\d{4}$/.test(pin);
}

/** 활동 주기 결과 문구. names: 학생 id → 가명 */
export function assignResultMessage(result, names) {
  const given = (result.created || []).map((a) => a.studentAlias || names[a.studentId]);
  const skipped = (result.skippedStudentIds || []).map((id) => names[id] || `학생 ${id}`);
  const parts = [];
  if (given.length) parts.push(`${given.join(', ')}에게 활동을 주었습니다.`);
  if (skipped.length) {
    const josa = endsWithBatchim(skipped[skipped.length - 1]) ? '은' : '는';
    parts.push(`${skipped.join(', ')}${josa} 이미 받은 활동이라 건너뛰었습니다.`);
  }
  return parts.join(' ') || '준 활동이 없습니다.';
}

// ---------- 날짜 ----------

/** "2026. 12. 8. 오후 2:05" 모양(한국 시간). 값이 없으면 빈 문자열. */
export function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** "2026. 12. 8." 모양(한국 시간, 날짜만). 값이 없으면 빈 문자열. */
export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' });
}

// ---------- 회차 요약 ----------

/** 요약 문장의 근거 칩: 문항 번호 → 그 문항 카드의 요소 id. 카드(ResultItem)가 같은 함수로 id 를 붙입니다. */
export function itemCardId(label) {
  return `tc-card-${label}`;
}

// ---------- 교사가 정하는 기준 ----------
// 기준을 정하는 것은 교사입니다. 서비스는 기록이 그 기준에 닿았는지만 알려 줍니다.
// 판정 낱말("숙달", "통과", "미달")과 비율을 쓰지 않습니다.

export const CRITERION_HELP =
  '기준은 선생님이 정합니다. 서비스는 기록이 이 기준에 닿았는지만 알려 줍니다.';

/** 무엇을 셀지 두 가지. "혼자 맞힌 문항"에는 "기록 없음"이 들어가지 않습니다. */
export const CRITERION_BASIS_OPTIONS = [
  { value: 'CORRECT', label: '맞힌 문항 수', note: '사람의 도움 기록과 상관없이 맞힌 문항을 셉니다.' },
  {
    value: 'INDEPENDENT_CORRECT',
    label: '혼자 맞힌 문항 수',
    note: '맞혔고 사람의 도움이 "혼자 풂"으로 기록된 문항만 셉니다. "기록 없음"은 세지 않습니다.',
  },
];

export function criterionBasisLabel(basis) {
  return CRITERION_BASIS_OPTIONS.find((o) => o.value === basis)?.label || '';
}

/** 기준 폼의 처음 값(문자열). 기준이 없으면 맞힌 문항 수 · 문항 수만큼 · 1번 · 복습 간격 비움. */
export function criterionFormInitial(criterion, itemCount) {
  if (!criterion) {
    return {
      basis: 'CORRECT',
      minItems: String(itemCount || 1),
      consecutiveSessions: '1',
      reviewIntervalDays: '',
    };
  }
  return {
    basis: criterion.basis,
    minItems: String(criterion.minItems),
    consecutiveSessions: String(criterion.consecutiveSessions),
    reviewIntervalDays:
      criterion.reviewIntervalDays == null ? '' : String(criterion.reviewIntervalDays),
  };
}

function intIn(text, min, max) {
  const t = String(text ?? '').trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
}

/**
 * 기준 폼 값(문자열)을 서버에 보낼 값으로 바꿉니다. 틀리면 { error }.
 *  - 몇 문항 이상: 1 ~ 그 묶음의 문항 수
 *  - 몇 번 이어서: 1 ~ 10
 *  - 복습 간격(일): 비우거나 1 ~ 365
 */
export function parseCriterionForm(form, itemCount) {
  if (!CRITERION_BASIS_OPTIONS.some((o) => o.value === form.basis)) {
    return { error: '무엇을 셀지 골라 주세요.' };
  }
  const minItems = intIn(form.minItems, 1, itemCount);
  if (minItems == null) return { error: `몇 문항 이상은 1부터 ${itemCount}까지 적을 수 있습니다.` };
  const consecutiveSessions = intIn(form.consecutiveSessions, 1, 10);
  if (consecutiveSessions == null) return { error: '몇 번 이어서는 1부터 10까지 적을 수 있습니다.' };
  let reviewIntervalDays = null;
  if (String(form.reviewIntervalDays ?? '').trim() !== '') {
    reviewIntervalDays = intIn(form.reviewIntervalDays, 1, 365);
    if (reviewIntervalDays == null) {
      return { error: '복습 간격은 비워 두거나 1부터 365까지 적을 수 있습니다.' };
    }
  }
  return { value: { basis: form.basis, minItems, consecutiveSessions, reviewIntervalDays } };
}

/** 마친 회차 표의 "기준 이상 여부" 칸. 색이 아니라 글자로 나눕니다. */
export function meetsLabel(meets) {
  if (meets == null) return '';
  return meets ? '기준 이상' : '기준보다 적음';
}

/** 복습 간격이 지났을 때만 한 줄: "마지막으로 마친 지 9일 지났습니다." */
export function reviewDueLine(review) {
  if (!review || !review.due || review.daysSince == null) return '';
  return `마지막으로 마친 지 ${review.daysSince}일 지났습니다.`;
}

/** 복습 간격 설명: "복습 간격 7일" / 없으면 빈 문자열 */
export function reviewIntervalLine(criterion) {
  if (!criterion || criterion.reviewIntervalDays == null) return '';
  return `복습 간격 ${criterion.reviewIntervalDays}일`;
}

// ---------- 학급의 살펴볼 것 ----------
// 판단이 아니라 기록 사실 목록입니다. 서버가 정한 순서(종류 → 최근 순)를 그대로 씁니다.

export const OVERVIEW_KINDS = [
  { kind: 'CRITERION_MET', label: '선생님이 정한 기준에 닿은 활동' },
  { kind: 'REVIEW_DUE', label: '복습 간격이 지난 활동' },
  { kind: 'OBSERVATION_MISSING', label: '도움 여부가 기록되지 않은 회차' },
  { kind: 'PAPER_NOT_FINISHED', label: '마치지 않은 종이 회차' },
];

/** 종류별로 묶습니다(종류 순서 고정, 항목이 없는 종류는 뺌). → [{ kind, label, items }] */
export function groupOverview(items) {
  return OVERVIEW_KINDS.map((k) => ({
    ...k,
    items: (items || []).filter((i) => i.kind === k.kind),
  })).filter((g) => g.items.length > 0);
}

/** 항목을 누르면 갈 곳: 회차에 관한 항목은 회차 결과, 활동에 관한 항목은 학생 화면. */
export function overviewHref(item) {
  const sessionKinds = ['OBSERVATION_MISSING', 'PAPER_NOT_FINISHED'];
  if (sessionKinds.includes(item.kind) && item.sessionId != null) {
    return teacherHref('result', item.sessionId);
  }
  return teacherHref('student', item.studentId);
}
