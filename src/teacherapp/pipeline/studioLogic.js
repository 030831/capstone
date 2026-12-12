// 「검증·출제」 스튜디오의 순수 함수 모음(React 없음 → node --test 로 확인: tests/teacherapp-studio.test.mjs).
// 계약: logs/thursday-marathon/P4_work/p4_contract.md 1절(보기 균형)·4절(화면).
//
// 표현 원칙(pipelineLabels.js 와 같음)
//  - 서버가 잰 값만 보여 주고 꾸민 수를 만들지 않습니다. 점수·%·정답률·순위 낱말을 쓰지 않습니다.
//  - 막힘·폐기는 빨강이 아니라 회색 빗금·취소선·자물쇠로 그립니다(화면 쪽). 여기서는 상태 이름만 정합니다.
import { visualPromptStage } from '../../student/logic.js';
import {
  candidateOf,
  formatSeconds,
  isLiveAdapter,
  modelNameOf,
  reasonLabel,
  runAdapterLine,
  runTimeTotals,
  stageText,
  TOPIC_ORDER,
} from '../pipelineLabels.js';

// ---------------------------------------------------------------------------
// 1. 보기 균형 진단(Option Balance) — 서버 kr.neulbom.api.pipeline.OptionBalance 와 같은 알고리즘
// ---------------------------------------------------------------------------

const TRAILING_MARKS = '.!?"\'”’。…';
// 서버(Java)의 \s 와 같은 공백만 지웁니다(유니코드 공백 전체가 아님).
const JAVA_SPACE = /[ \t\n\x0B\f\r]+/g;

/** 앞뒤 공백을 지우고 끝의 문장부호·따옴표를 반복해서 뗍니다(뗄 때마다 끝 공백도 정리). */
export function stripTrailingMarks(s) {
  let body = String(s ?? '').trim();
  while (body.length > 0 && TRAILING_MARKS.includes(body[body.length - 1])) {
    body = body.slice(0, -1).trimEnd();
  }
  return body;
}

/** 보기 글자 수: 끝 부호를 뗀 뒤 모든 공백을 지운 코드포인트 수. */
export function optionLength(s) {
  return [...stripTrailingMarks(s).replace(JAVA_SPACE, '')].length;
}

/** 보기 끝맺음: 다 → DA, 기 → GI, 요 → YO, 그 밖 → OTHER. */
export function optionEnding(s) {
  const chars = [...stripTrailingMarks(s)];
  if (chars.length === 0) return 'OTHER';
  const last = chars[chars.length - 1];
  if (last === '다') return 'DA';
  if (last === '기') return 'GI';
  if (last === '요') return 'YO';
  return 'OTHER';
}

const round = (x, digits) => {
  const k = 10 ** digits;
  return Math.round(x * k) / k;
};

/**
 * 보기 균형 진단. 입력이 맞지 않으면 null(서버와 같음).
 * → { lengths, answerLength, meanOtherLength, ratio, withinBand, lengthCue, endings, endingConsistent, status }
 */
export function optionBalance(options, answerIndex) {
  if (!Array.isArray(options) || options.length === 0) return null;
  if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) return null;
  const lengths = options.map(optionLength);
  const endings = options.map(optionEnding);
  const answerLength = lengths[answerIndex];
  let otherSum = 0;
  let otherCount = 0;
  let uniquelyLongest = true;
  let withinBand = true;
  lengths.forEach((len, i) => {
    if (Math.abs(len - answerLength) > 0.4 * answerLength) withinBand = false;
    if (i === answerIndex) return;
    otherSum += len;
    otherCount += 1;
    if (len >= answerLength) uniquelyLongest = false;
  });
  const meanOther = otherCount === 0 ? answerLength : otherSum / otherCount;
  const ratio = meanOther === 0 ? 1.0 : round(answerLength / meanOther, 2);
  const lengthCue = uniquelyLongest && ratio >= 1.4;
  const endingConsistent = new Set(endings).size <= 1;
  let status = 'BALANCED';
  if (lengthCue && !endingConsistent) status = 'LENGTH_CUE_AND_ENDING';
  else if (lengthCue) status = 'LENGTH_CUE';
  else if (!endingConsistent) status = 'ENDING_MIXED';
  return {
    lengths,
    answerLength,
    meanOtherLength: round(meanOther, 1),
    ratio,
    withinBand,
    lengthCue,
    endings,
    endingConsistent,
    status,
  };
}

/**
 * 보기 균형 칩에 쓸 말과 색. BALANCED 만 초록(leaf), 나머지는 귤색(tangerine).
 * → { status, tone, lines: [문장], tip: 다듬기 팁 | null, detail: 글자 수 한 줄 }
 */
export function balanceView(balance) {
  if (!balance) return null;
  const lines = [];
  if (balance.lengthCue) lines.push('정답 보기만 깁니다');
  if (!balance.endingConsistent) lines.push('보기 끝맺음이 섞여 있습니다');
  if (lines.length === 0) lines.push('보기 길이·끝맺음 고름');
  const tips = [];
  if (balance.lengthCue) tips.push('오답 보기에도 상황을 한 구절 더해 길이를 맞추거나, 정답을 짧게 다듬어 보세요.');
  if (!balance.endingConsistent) tips.push('모든 보기를 "~한다."처럼 같은 끝맺음으로 맞춰 보세요.');
  return {
    status: balance.status,
    tone: balance.status === 'BALANCED' ? 'leaf' : 'tangerine',
    lines,
    tip: tips.length ? tips.join(' ') : null,
    detail: `정답 ${balance.answerLength}자 · 다른 보기 평균 ${balance.meanOtherLength.toFixed(1)}자`,
  };
}

// ---------------------------------------------------------------------------
// 2. 공식 근거 탐색기: 주제 칩 8개, 검색, 출처 기관 배지, 생성·출제 수
// ---------------------------------------------------------------------------

/** 주제 칩(순서 고정). prefixes 는 factId 두 번째 마디(SAFE-QUAKE-01 → QUAKE). */
export const FACT_GROUPS = Object.freeze([
  { id: 'all', label: '전체', prefixes: [] },
  { id: 'disaster', label: '재난', prefixes: ['QUAKE', 'FLOOD', 'HEAT', 'COLD'] },
  { id: 'fire', label: '화재', prefixes: ['FIRE', 'ELEC', 'GAS'] },
  { id: 'traffic', label: '교통', prefixes: ['TRAFFIC', 'ELEV'] },
  { id: 'kitchen', label: '주방', prefixes: ['KITCHEN'] },
  { id: 'emergency', label: '응급', prefixes: ['CHOKE', 'BURN', 'BLEED'] },
  { id: 'chem', label: '약물/화학', prefixes: ['MED', 'CHEM'] },
  { id: 'life', label: '위생/생활', prefixes: ['WASH', 'FOOD', 'STORE', 'STRANGER', 'WATER'] },
]);

/** factId → 주제 칩 id. 모르는 접두사는 null(전체에서만 보임). */
export function factGroupOf(factId) {
  const key = String(factId || '').split('-')[1];
  if (!key) return null;
  const g = FACT_GROUPS.find((x) => x.prefixes.includes(key));
  return g ? g.id : null;
}

function factHay(f) {
  return [f.topic, f.factText, f.factId, f.standardCode, f.safeActionHint, f.sourceOrg]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function groupRank(factId) {
  const i = FACT_GROUPS.findIndex((g) => g.id === factGroupOf(factId));
  return i < 0 ? FACT_GROUPS.length : i;
}

function topicRank(topic) {
  const i = TOPIC_ORDER.indexOf(topic);
  return i < 0 ? TOPIC_ORDER.length : i;
}

/** 생활·안전 근거만, 칩·검색어로 거르고 주제 칩 순서 → 주제 순서 → 번호 순으로. */
export function filterFacts(facts, { group = 'all', query = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  return (facts || [])
    .filter((f) => f.category === 'SAFETY_LIFE')
    .filter((f) => group === 'all' || factGroupOf(f.factId) === group)
    .filter((f) => !q || factHay(f).includes(q))
    .sort(
      (a, b) =>
        groupRank(a.factId) - groupRank(b.factId) ||
        topicRank(a.topic) - topicRank(b.topic) ||
        String(a.factId).localeCompare(String(b.factId)),
    );
}

/** 칩마다 근거 수(검색어 반영). → { all: n, disaster: n, ... } */
export function factGroupCounts(facts, query = '') {
  const list = filterFacts(facts, { group: 'all', query });
  const counts = Object.fromEntries(FACT_GROUPS.map((g) => [g.id, 0]));
  counts.all = list.length;
  for (const f of list) {
    const g = factGroupOf(f.factId);
    if (g) counts[g] += 1;
  }
  return counts;
}

/** "행정안전부 국민재난안전포털 화재 행동요령" → "행정안전부". */
export function sourceAgencyOf(sourceOrg) {
  const s = String(sourceOrg || '').trim();
  return s ? s.split(/\s+/)[0] : '';
}

/** 근거 카드의 "생성 N · 출제 M". 옛 서버처럼 값이 없으면 null(꾸민 0 을 보이지 않음). */
export function factUsageText(fact) {
  const runs = Number(fact?.runCount);
  if (fact?.runCount == null || !Number.isFinite(runs)) return null;
  const approved = Number.isFinite(Number(fact?.approvedCount)) ? Number(fact.approvedCount) : 0;
  return `생성 ${runs} · 출제 ${approved}`;
}

// ---------------------------------------------------------------------------
// 3. 태블릿 미리보기: 촉구 단계별 보기 상태(학생 앱 visualPromptStage 를 그대로 씀)
// ---------------------------------------------------------------------------

export const PREVIEW_STAGES = Object.freeze([
  { id: 'base', label: '첫 화면', hint: '학생이 처음 보는 모습' },
  { id: 'narrow', label: '1차 도움', hint: '오답 1개 줄이기' },
  { id: 'highlight', label: '2차 도움', hint: '정답 강조' },
]);

/**
 * 미리보기 단계별 보기 상태. 학생 앱과 같은 규칙: 틀린 보기는 흐려지고 비활성, 남은 보기가 하나면 그 보기를 강조.
 *  - base: 아무것도 틀리지 않음
 *  - narrow: 오답 하나(가장 앞 번호)를 틀린 상태
 *  - highlight: 오답을 모두 틀린 상태
 * → { promptStage: 'none'|'narrow'|'highlight_last', states: ['normal'|'narrowed'|'highlight'] }
 */
export function previewChoiceStates(options, answerIndex, stage = 'base') {
  const n = Array.isArray(options) ? options.length : 0;
  if (!n || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= n) {
    return { promptStage: 'none', states: Array.from({ length: n }, () => 'normal') };
  }
  const wrongs = [];
  for (let i = 0; i < n; i += 1) if (i !== answerIndex) wrongs.push(i);
  let tried = [];
  if (stage === 'narrow') tried = wrongs.slice(0, 1);
  else if (stage === 'highlight') tried = wrongs;
  const item = { blanks: [{ options: options.map((label, value) => ({ value, label })) }] };
  const state = { done: false, currentBlank: 0, triedByBlank: [tried] };
  const promptStage = visualPromptStage(item, state);
  const states = options.map((_, i) => {
    if (tried.includes(i)) return 'narrowed';
    return promptStage === 'highlight_last' ? 'highlight' : 'normal';
  });
  return { promptStage, states };
}

/** 학생 앱 늘봄이 안내 줄과 같은 문장(서버 도움말이 없을 때의 문장). */
export function previewMascotText(promptStage) {
  if (promptStage === 'highlight_last') return '다시 해 봅시다. 강조된 보기를 눌러 확인해 봅시다.';
  if (promptStage === 'narrow') return '다시 해 봅시다. 남은 보기 중에서 골라 봅시다.';
  return '알맞은 보기를 고르고 확인을 눌러 봅시다.';
}

// ---------------------------------------------------------------------------
// 4. 차이 하이라이트: 낱말 단위 diff(LCS)
// ---------------------------------------------------------------------------

/** 낱말과 공백을 따로 떼어 순서대로. */
export function tokenize(text) {
  return String(text ?? '').match(/\s+|[^\s]+/g) || [];
}

function pushSeg(list, kind, text) {
  const last = list[list.length - 1];
  if (last && last.kind === kind) last.text += text;
  else list.push({ kind, text });
}

/**
 * 낱말 단위 차이. → { before: [{kind:'same'|'removed', text}], after: [{kind:'same'|'added', text}], changed }
 * 공백만 다른 경우는 바뀌지 않은 것으로 봅니다.
 */
export function wordDiff(beforeText, afterText) {
  const a = tokenize(beforeText);
  const b = tokenize(afterText);
  const eq = (x, y) => x === y || (/^\s+$/.test(x) && /^\s+$/.test(y));
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = eq(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const before = [];
  const after = [];
  let i = 0;
  let j = 0;
  let changed = false;
  while (i < m && j < n) {
    if (eq(a[i], b[j])) {
      pushSeg(before, 'same', a[i]);
      pushSeg(after, 'same', b[j]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      pushSeg(before, 'removed', a[i]);
      if (!/^\s+$/.test(a[i])) changed = true;
      i += 1;
    } else {
      pushSeg(after, 'added', b[j]);
      if (!/^\s+$/.test(b[j])) changed = true;
      j += 1;
    }
  }
  for (; i < m; i += 1) {
    pushSeg(before, 'removed', a[i]);
    if (!/^\s+$/.test(a[i])) changed = true;
  }
  for (; j < n; j += 1) {
    pushSeg(after, 'added', b[j]);
    if (!/^\s+$/.test(b[j])) changed = true;
  }
  return { before: joinGaps(before, 'removed'), after: joinGaps(after, 'added'), changed };
}

/** 바뀐 낱말 두 덩이 사이의 공백 하나는 같은 덩이로 묶습니다("내 쪽으로"가 두 조각으로 갈라지지 않게). */
function joinGaps(segs, kind) {
  const out = [];
  segs.forEach((seg, i) => {
    const gap =
      seg.kind === 'same' && /^\s+$/.test(seg.text) && segs[i - 1]?.kind === kind && segs[i + 1]?.kind === kind;
    pushSeg(out, gap ? kind : seg.kind, seg.text);
  });
  return out;
}

/**
 * 두 후보(질문·보기·그림 태그) 비교. 보기는 같은 번호끼리.
 * → { question, options: [{ index, diff, answerBefore, answerAfter }], imageTag: { before, after, changed }, answerMoved }
 */
export function candidateDiff(before, after) {
  const b = before || { questionText: '', options: [], answerIndex: null, imageTag: '' };
  const a = after || { questionText: '', options: [], answerIndex: null, imageTag: '' };
  const n = Math.max(b.options.length, a.options.length);
  const options = [];
  for (let i = 0; i < n; i += 1) {
    options.push({
      index: i,
      diff: wordDiff(b.options[i] ?? '', a.options[i] ?? ''),
      answerBefore: i === b.answerIndex,
      answerAfter: i === a.answerIndex,
    });
  }
  const beforeAnswer = b.options[b.answerIndex] ?? null;
  const afterAnswer = a.options[a.answerIndex] ?? null;
  return {
    question: wordDiff(b.questionText, a.questionText),
    options,
    imageTag: { before: b.imageTag || '', after: a.imageTag || '', changed: (b.imageTag || '') !== (a.imageTag || '') },
    answerMoved: b.answerIndex !== a.answerIndex || beforeAnswer !== afterAnswer,
  };
}

/** AI 가 마지막으로 만든 후보(시도 기록 기준). 교사 편집본(run.final*)과 비교할 때 씁니다. */
export function aiFinalCandidateOf(run) {
  const attempts = run?.attempts || [];
  for (let i = attempts.length - 1; i >= 0; i -= 1) {
    const c = candidateOf(attempts[i]);
    if (c) return c;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 5. 4단계 파이프라인 카드와 1차 코드 규칙 7종 체크리스트
// ---------------------------------------------------------------------------

function stageStatusOf(status) {
  switch (status) {
    case 'PASSED':
      return 'passed';
    case 'FAILED':
      return 'blocked';
    case 'UNCERTAIN':
      return 'uncertain';
    case 'SKIPPED':
      return 'skipped';
    default:
      return 'idle';
  }
}

function generationFailed(attempt) {
  const c = attempt?.candidate;
  return Boolean(c && String(c.rationale || '').startsWith('생성 실패'));
}

/**
 * 실행 한 건의 4단계 카드.
 * → [{ id, no, title, status: 'passed'|'blocked'|'uncertain'|'skipped'|'idle', statusText, reason, timeText, model, stub, note }]
 */
export function pipelineStages(run, fact) {
  const attempts = run?.attempts || [];
  const last = attempts[attempts.length - 1] || null;
  const adapters = runAdapterLine(run);
  const totals = runTimeTotals(run);
  const fault = run?.generatorAdapter === 'fault-injection';
  const n = attempts.length;
  const ruleBlocked = attempts.filter((a) => a.ruleStatus === 'FAILED').length;
  const crossBlocked = attempts.filter((a) => a.crossStatus === 'FAILED' || a.crossStatus === 'UNCERTAIN').length;

  const gen = run?.generatorAdapter;
  const cross = run?.crossAdapter;
  const genFailedLast = generationFailed(last);

  const stages = [
    {
      id: 'fact',
      no: 1,
      title: '공식 근거 구속',
      status: run?.factId ? 'passed' : 'idle',
      statusText: run?.factId ? '근거 고정' : '—',
      reason: '',
      timeText: null,
      model: fact?.standardCode || run?.factId || '',
      stub: false,
      note: fact ? `${fact.topic} 근거 안에서만 만듦` : '',
    },
    {
      id: 'generate',
      no: 2,
      title: '초안 생성',
      status: !last ? 'idle' : genFailedLast ? 'blocked' : 'passed',
      statusText: !last ? '—' : fault ? '고장 주입 입력' : genFailedLast ? '생성 실패' : n > 1 ? `${n}번 생성` : '생성함',
      reason: genFailedLast ? reasonLabel('GENERATION_FAILED') : '',
      timeText: fault ? null : formatSeconds(totals.generation),
      model: fault ? '고장 주입' : isLiveAdapter(gen) ? modelNameOf(gen) : '결정론 스텁',
      stub: !fault && !isLiveAdapter(gen),
      note: n > 1 ? `재생성 ${n - 1}회 포함` : '',
    },
    {
      id: 'rule',
      no: 3,
      title: '1차 코드 규칙 7종',
      status: stageStatusOf(last?.ruleStatus),
      statusText: last?.ruleStatus ? stageText(last.ruleStatus) : '—',
      reason: last?.ruleStatus === 'FAILED' ? reasonLabel(last.ruleReasonCode) : '',
      timeText: last ? formatSeconds(totals.rule) : null,
      model: '코드 규칙',
      stub: false,
      note: ruleBlocked > 0 ? `시도 ${n}번 중 ${ruleBlocked}번 막음` : '',
    },
    {
      id: 'cross',
      no: 4,
      title: '2차 이종 AI 심판',
      status: stageStatusOf(last?.crossStatus),
      statusText: last?.crossStatus ? stageText(last.crossStatus) : '—',
      reason:
        last?.crossStatus === 'FAILED' || last?.crossStatus === 'UNCERTAIN' ? reasonLabel(last.crossReasonCode) : '',
      timeText: adapters.crossCalled ? formatSeconds(totals.cross) : '—',
      model: isLiveAdapter(cross) ? modelNameOf(cross) : '결정론 스텁',
      stub: !isLiveAdapter(cross),
      note: adapters.liveGenRuleOnly
        ? '1차 규칙에서 모두 막혀 호출되지 않음'
        : crossBlocked > 0
          ? `시도 ${n}번 중 ${crossBlocked}번 막음`
          : '',
    },
  ];
  return stages;
}

/** 1차 코드 규칙 7종(서버 RuleStageVerifier 의 검사 순서). 앞에서 막히면 뒤는 검사하지 않습니다. */
export const RULE_CHECKS = Object.freeze([
  { no: 1, label: '필수 항목이 모두 있음', codes: ['MISSING_REQUIRED_FIELD'] },
  { no: 2, label: '등록된 공식 근거 번호', codes: ['FACT_ID_NOT_FOUND'] },
  { no: 3, label: '보기 2~5개, 같은 보기 없음', codes: ['INVALID_OPTION_COUNT', 'DUPLICATE_OPTION'] },
  { no: 4, label: '정답 위치가 보기 안에 있음', codes: ['ANSWER_INDEX_OUT_OF_RANGE'] },
  { no: 5, label: '근거가 허용한 그림 태그', codes: ['UNREGISTERED_IMAGE_TAG'] },
  {
    no: 6,
    label: '직전 문항과 문장이 겹치지 않음',
    codes: ['HIGH_TEXT_DUPLICATION'],
    conditional: '직전 문항이 함께 온 경우에만 검사',
  },
  {
    no: 7,
    label: '수학 산술 정답 재계산',
    codes: ['ARITHMETIC_MISMATCH', 'MATH_TEXT_NUMBER_MISMATCH'],
    mathOnly: '수학 문항에만 검사',
  },
]);

function blockedCheckIndex(code, detail, contentType) {
  if (contentType === 'MATH_ITEM' && code === 'DUPLICATE_OPTION' && String(detail || '').startsWith('정답 값')) {
    return 6; // 수학 산술 검사 안의 같은 수치 보기 검사
  }
  return RULE_CHECKS.findIndex((c) => c.codes.includes(code));
}

/**
 * 시도 하나의 1차 규칙 체크리스트.
 * state: 'pass'(통과) | 'blocked'(여기서 막힘) | 'unchecked'(앞에서 막혀 검사 안 함) | 'na'(이 문항에 해당 없음)
 * → [{ no, label, state, note }]
 */
export function ruleChecklist(attempt, contentType = 'SAFETY_ITEM') {
  const status = attempt?.ruleStatus;
  const passedState = (c) => {
    if (c.mathOnly && contentType !== 'MATH_ITEM') return { state: 'na', note: c.mathOnly };
    if (c.conditional) return { state: 'na', note: c.conditional };
    return { state: 'pass', note: '' };
  };
  if (status !== 'PASSED' && status !== 'FAILED') {
    return RULE_CHECKS.map((c) => ({ no: c.no, label: c.label, state: 'unchecked', note: '' }));
  }
  if (status === 'PASSED') {
    return RULE_CHECKS.map((c) => ({ no: c.no, label: c.label, ...passedState(c) }));
  }
  const at = blockedCheckIndex(attempt.ruleReasonCode, attempt.ruleDetail, contentType);
  return RULE_CHECKS.map((c, i) => {
    if (at < 0) return { no: c.no, label: c.label, state: 'unchecked', note: '' };
    if (i < at) return { no: c.no, label: c.label, ...passedState(c) };
    if (i === at) {
      return { no: c.no, label: c.label, state: 'blocked', note: reasonLabel(attempt.ruleReasonCode) };
    }
    return { no: c.no, label: c.label, state: 'unchecked', note: '' };
  });
}

// ---------------------------------------------------------------------------
// 6. 교사 인라인 문구 다듬기
// ---------------------------------------------------------------------------

export const EDIT_LIMITS = Object.freeze({ question: 200, option: 100, rationale: 500 });

/** 다듬기 버튼 잠금과 그 이유(서버도 403/404/409 로 막지만 화면이 먼저 말합니다). */
export function editLock(run) {
  if (!run) return { locked: true, reason: '먼저 문항을 만들고 검증하세요.' };
  if (run.contentType && run.contentType !== 'SAFETY_ITEM') {
    return { locked: true, reason: '생활·안전 문항만 문구를 다듬을 수 있습니다.' };
  }
  if (run.faultType) return { locked: true, reason: '고장 주입 시연 문항은 다듬지 않습니다.' };
  if (run.finalAction === 'DISCARDED' || run.approvalState === 'BLOCKED_FROM_TEACHER') {
    return { locked: true, reason: '폐기된 문항은 다듬을 수 없습니다.' };
  }
  if (run.approvalState === 'APPROVED') return { locked: true, reason: '이미 승인해 출제한 문항은 고칠 수 없습니다.' };
  if (run.shared) {
    return { locked: true, reason: '공용 시연 기록은 고칠 수 없습니다. 같은 근거로 새로 만들어 다듬으세요.' };
  }
  if (run.approvalState !== 'PENDING_TEACHER_APPROVAL') {
    return { locked: true, reason: '승인 대기 중인 문항만 다듬을 수 있습니다.' };
  }
  if (!run.finalQuestionText) return { locked: true, reason: '최종 후보가 없어 다듬을 수 없습니다.' };
  return { locked: false, reason: '' };
}

/** 후보 → 편집 초안. */
export function draftFrom(candidate) {
  return {
    questionText: candidate?.questionText ?? '',
    options: [...(candidate?.options || [])],
    answerIndex: Number.isInteger(candidate?.answerIndex) ? candidate.answerIndex : null,
    imageTag: candidate?.imageTag ?? '',
    rationale: candidate?.rationale ?? '',
  };
}

/** 저장 전 공백 정리(앞뒤 공백 제거, 연속 공백 1칸). 서버도 같은 정리를 합니다. */
export function tidyText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** 초안이 원래 후보와 달라졌는지(공백 정리 뒤 비교). */
export function draftChanged(draft, candidate) {
  if (!draft || !candidate) return false;
  if (tidyText(draft.questionText) !== tidyText(candidate.questionText)) return true;
  if ((draft.imageTag || '') !== (candidate.imageTag || '')) return true;
  if (tidyText(draft.rationale) !== tidyText(candidate.rationale)) return true;
  return draft.options.some((o, i) => tidyText(o) !== tidyText(candidate.options[i]));
}

/**
 * 화면에서 먼저 막는 문제(길이·빈칸·허용 태그). 같은 보기 같은 의미 규칙은 서버 1차 규칙이 판정합니다.
 * → [{ field: 'questionText'|'options'|'imageTag'|'rationale', index?, message }]
 */
export function draftProblems(draft, allowedTags = []) {
  const out = [];
  if (!draft) return out;
  const q = tidyText(draft.questionText);
  if (!q) out.push({ field: 'questionText', message: '질문을 적어 주세요.' });
  else if (q.length > EDIT_LIMITS.question) {
    out.push({ field: 'questionText', message: `질문은 ${EDIT_LIMITS.question}자까지 적을 수 있습니다.` });
  }
  draft.options.forEach((o, index) => {
    const t = tidyText(o);
    if (!t) out.push({ field: 'options', index, message: `보기 ${index + 1}을 적어 주세요.` });
    else if (t.length > EDIT_LIMITS.option) {
      out.push({ field: 'options', index, message: `보기 ${index + 1}은 ${EDIT_LIMITS.option}자까지 적을 수 있습니다.` });
    }
  });
  if (allowedTags.length && !allowedTags.includes(draft.imageTag)) {
    out.push({ field: 'imageTag', message: '이 근거가 허용한 그림 가운데 하나를 고르세요.' });
  }
  if (tidyText(draft.rationale).length > EDIT_LIMITS.rationale) {
    out.push({ field: 'rationale', message: `정답 이유는 ${EDIT_LIMITS.rationale}자까지 적을 수 있습니다.` });
  }
  return out;
}

/** PATCH 본문. 정답 위치(answerIndex)는 보내지 않습니다(바꿀 수 없음). */
export function editBody(draft) {
  const body = {
    questionText: tidyText(draft.questionText),
    options: draft.options.map(tidyText),
    imageTag: draft.imageTag,
  };
  const r = tidyText(draft.rationale);
  if (r) body.rationale = r;
  return body;
}

/** 서버 1차 규칙과 같은 정규화(앞뒤 공백, 연속 공백, 소문자)로 같은 보기 번호들. */
export function duplicateOptionIndexes(options) {
  const seen = new Map();
  (options || []).forEach((o, i) => {
    const key = tidyText(o).toLowerCase();
    if (!key) return;
    if (!seen.has(key)) seen.set(key, []);
    seen.get(key).push(i);
  });
  return [...seen.values()].filter((list) => list.length > 1).flat().sort((a, b) => a - b);
}

function fieldOfRuleCode(code) {
  switch (code) {
    case 'DUPLICATE_OPTION':
    case 'INVALID_OPTION_COUNT':
      return 'options';
    case 'UNREGISTERED_IMAGE_TAG':
      return 'imageTag';
    case 'HIGH_TEXT_DUPLICATION':
      return 'questionText';
    default:
      return null;
  }
}

/**
 * 저장 실패 해석. 422(CANDIDATE_EDIT_RULE_FAILED)는 1차 규칙 사유를 입력칸 옆에 보입니다.
 * → { kind: 'rule'|'state'|'other', reasonCode, reasonText, detail, message, field, optionIndexes }
 */
export function editErrorOf(err, draft) {
  const p = err?.problem && typeof err.problem === 'object' ? err.problem : {};
  const code = err?.ruleReasonCode ?? p.ruleReasonCode ?? null;
  const detail = err?.ruleDetail ?? p.ruleDetail ?? '';
  if (err?.status === 422 || err?.code === 'CANDIDATE_EDIT_RULE_FAILED') {
    return {
      kind: 'rule',
      reasonCode: code,
      reasonText: code ? reasonLabel(code) : '1차 코드 규칙에 막힘',
      detail: detail || '',
      message: err?.message || '다듬은 문구가 1차 코드 규칙을 통과하지 못해 반영하지 않았습니다.',
      field: fieldOfRuleCode(code),
      optionIndexes: code === 'DUPLICATE_OPTION' ? duplicateOptionIndexes(draft?.options) : [],
    };
  }
  return {
    kind: err?.status === 409 || err?.status === 403 ? 'state' : 'other',
    reasonCode: null,
    reasonText: '',
    detail: '',
    message: err?.message || '저장하지 못했습니다. 잠시 뒤에 다시 시도하세요.',
    field: null,
    optionIndexes: [],
  };
}

// ---------------------------------------------------------------------------
// 7. 맞춤 활동 세트 트레이
// ---------------------------------------------------------------------------

export const TRAY_MAX = 8;
export const TRAY_MIN = 2;
export const TRAY_KEY = 'neulbom.teacherapp.setTray';
export const SET_TITLE_MIN = 2;
export const SET_TITLE_MAX = 40;

/** 실행 → 트레이 한 줄(화면에 필요한 것만). */
export function trayItemOf(run, fact) {
  return {
    runId: run.id,
    factId: run.factId || '',
    topic: fact?.topic || '',
    questionText: run.finalQuestionText || '',
    imageTag: run.finalImageTag || '',
    approvalState: run.approvalState || '',
    shared: Boolean(run.shared),
    teacherEdited: Boolean(run.teacherEdited),
  };
}

/** 세트에 담을 수 있는지: 승인됨 또는 내 승인 대기만. 폐기·고장 주입·수학·중복·9번째는 안 됨. */
export function addToSetLock(run, tray = []) {
  if (!run) return { locked: true, reason: '먼저 문항을 만들고 검증하세요.' };
  if (run.contentType && run.contentType !== 'SAFETY_ITEM') {
    return { locked: true, reason: '생활·안전 문항만 세트에 담을 수 있습니다.' };
  }
  if (run.faultType) return { locked: true, reason: '고장 주입 시연 문항은 세트에 담을 수 없습니다.' };
  if (run.finalAction === 'DISCARDED' || run.approvalState === 'BLOCKED_FROM_TEACHER') {
    return { locked: true, reason: '폐기된 문항은 세트에 담을 수 없습니다.' };
  }
  if (!run.finalQuestionText) return { locked: true, reason: '최종 후보가 없는 문항은 담을 수 없습니다.' };
  if (run.approvalState === 'PENDING_TEACHER_APPROVAL' && run.shared) {
    return { locked: true, reason: '공용 시연 기록의 승인 대기 문항은 세트에 담을 수 없습니다.' };
  }
  if (run.approvalState !== 'APPROVED' && run.approvalState !== 'PENDING_TEACHER_APPROVAL') {
    return { locked: true, reason: '승인한 문항이나 내 승인 대기 문항만 담을 수 있습니다.' };
  }
  if (tray.some((t) => t.runId === run.id)) return { locked: true, reason: '이미 세트에 담은 문항입니다.' };
  if (tray.length >= TRAY_MAX) return { locked: true, reason: `세트에는 ${TRAY_MAX}문항까지 담을 수 있습니다.` };
  return { locked: false, reason: '' };
}

export function addToTray(tray, item) {
  if (!item || tray.some((t) => t.runId === item.runId) || tray.length >= TRAY_MAX) return tray;
  return [...tray, item];
}

export function removeFromTray(tray, runId) {
  return tray.filter((t) => t.runId !== runId);
}

/** index 의 문항을 delta(-1 위, +1 아래)만큼 옮김. 끝을 넘으면 그대로. */
export function moveInTray(tray, index, delta) {
  const to = index + delta;
  if (index < 0 || index >= tray.length || to < 0 || to >= tray.length) return tray;
  const next = [...tray];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** sessionStorage 에 넣을 글. */
export function serializeTray({ items = [], title = '' } = {}) {
  return JSON.stringify({ v: 1, items, title });
}

/** sessionStorage 에서 꺼낸 글 → { items, title }. 망가진 값은 버리고, 중복·9번째 이후는 뺍니다. */
export function parseTray(raw) {
  const empty = { items: [], title: '' };
  if (!raw) return empty;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (!data || typeof data !== 'object' || data.v !== 1 || !Array.isArray(data.items)) return empty;
  const items = [];
  for (const it of data.items) {
    if (!it || typeof it !== 'object' || !Number.isInteger(it.runId) || it.runId <= 0) continue;
    if (items.some((x) => x.runId === it.runId)) continue;
    items.push({
      runId: it.runId,
      factId: String(it.factId || ''),
      topic: String(it.topic || ''),
      questionText: String(it.questionText || ''),
      imageTag: String(it.imageTag || ''),
      approvalState: String(it.approvalState || ''),
      shared: Boolean(it.shared),
      teacherEdited: Boolean(it.teacherEdited),
    });
    if (items.length >= TRAY_MAX) break;
  }
  const title = typeof data.title === 'string' ? data.title.slice(0, SET_TITLE_MAX) : '';
  return { items, title };
}

/** 세트 만들기 버튼 잠금과 그 이유. target: 'all' | 'pick' */
export function setSubmitLock({ items = [], title = '', classroom = null, target = 'all', studentIds = [] } = {}) {
  if (items.length < TRAY_MIN) return { locked: true, reason: `${TRAY_MIN}문항 이상 담아야 세트를 만들 수 있습니다.` };
  if (items.length > TRAY_MAX) return { locked: true, reason: `세트에는 ${TRAY_MAX}문항까지 담을 수 있습니다.` };
  const t = tidyText(title);
  if (t.length < SET_TITLE_MIN) return { locked: true, reason: '세트 이름을 두 글자 이상 적어 주세요.' };
  if (t.length > SET_TITLE_MAX) return { locked: true, reason: `세트 이름은 ${SET_TITLE_MAX}자까지 적을 수 있습니다.` };
  if (!classroom) return { locked: true, reason: '위 줄에서 출제할 학급을 먼저 고르세요.' };
  if (target === 'pick' && studentIds.length === 0) return { locked: true, reason: '세트를 줄 학생을 한 명 이상 고르세요.' };
  return { locked: false, reason: '' };
}

/** POST /api/teacher/item-sets/custom-safety 본문. 학급 전체면 studentIds 를 보내지 않습니다. */
export function customSetBody({ items, title, classroom, target = 'all', studentIds = [] }) {
  const body = { title: tidyText(title), runIds: items.map((t) => t.runId), classroomId: classroom.id };
  if (target === 'pick') body.studentIds = [...studentIds];
  return body;
}

/** 세트 출제 결과 문장. */
export function setResultMessage(res, classroomName) {
  if (!res) return '';
  const name = res.title ? `「${res.title}」` : '맞춤';
  const count = res.itemCount ?? (res.items || []).length;
  const given = res.assignedCount ?? 0;
  const kept = res.alreadyAssignedCount ?? 0;
  const room = classroomName || '학급';
  let head;
  if (given + kept === 0) head = `${name} 세트 ${count}문항을 만들었습니다. ${room}에 받을 학생이 없어 아직 아무에게도 가지 않았습니다.`;
  else head = `${name} 세트 ${count}문항을 ${room} 학생 ${given + kept}명에게 냈습니다.`;
  const approved = (res.approvedRunIds || []).length;
  return approved > 0 ? `${head} 승인 대기였던 문항 ${approved}개도 함께 승인했습니다.` : head;
}
