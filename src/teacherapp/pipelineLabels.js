// 교사 앱 「검증·출제」 화면의 순수 함수 모음(React 없음 → node --test 로 확인: tests/teacherapp-pipeline.test.mjs).
//
// 표현 원칙
//  - 실제 LLM 이 아닌 오프라인 결정론 스텁이 하나라도 끼면 화면이 그 사실을 숨기지 않습니다(정직 배지).
//  - 시간은 서버가 잰 밀리초를 초 단위로만 바꿉니다. 꾸민 수를 만들지 않습니다.
//  - 여기의 "통과/막음"은 기계 검증 단계의 결과입니다. 학생을 판정하는 말이 아닙니다.

/** 생성 문항 유형(서버 TaskType). 실험 폴더 prompts.mjs 의 TASK_PROFILES 와 같은 다섯 가지. */
export const TASK_TYPES = [
  { value: 'SAFE_ACTION', label: '올바른 행동 고르기' },
  { value: 'HAZARD_DETECT', label: '하면 안 되는 행동 찾기' },
  { value: 'STEP_ORDER', label: '가장 먼저 할 일 고르기' },
  { value: 'PEER_GUIDE', label: '친구에게 해 줄 말 고르기' },
  { value: 'MISCONCEPTION', label: '잘못 알려진 상식 구별하기' },
];

export function taskTypeLabel(value) {
  return TASK_TYPES.find((t) => t.value === value)?.label || '';
}

/**
 * 회귀 테스트용 고장 주입 시연 버튼(문항·안전 5종).
 * 생성 삽화 개수 불일치(ILLUSTRATION_COUNT_MISMATCH)는 제품에서 뺀 경로라 버튼을 두지 않습니다.
 */
export const FAULT_BUTTONS = [
  { value: 'FACT_CONTRADICTION', label: '공식 근거와 모순되는 정답', stage: '2차 심판에서 막혀야 함' },
  { value: 'RISKY_ANSWER_FLIP', label: '위험 행동을 정답으로 뒤집기', stage: '2차 심판에서 막혀야 함' },
  { value: 'DUPLICATE_OPTION', label: '같은 보기 두 번 넣기', stage: '1차 코드 규칙에서 막혀야 함' },
  { value: 'UNREGISTERED_IMAGE_TAG', label: '허용되지 않은 그림 태그', stage: '1차 코드 규칙에서 막혀야 함' },
  { value: 'ARITHMETIC_MISMATCH', label: '수학 문항 산술 정답 틀림', stage: '1차 코드 규칙에서 막혀야 함' },
];

const REASON_LABELS = {
  MISSING_REQUIRED_FIELD: '필요한 항목이 비어 있음',
  FACT_ID_NOT_FOUND: '등록되지 않은 근거 번호',
  INVALID_OPTION_COUNT: '보기 개수가 맞지 않음',
  DUPLICATE_OPTION: '같은 보기가 두 번 있음',
  ANSWER_INDEX_OUT_OF_RANGE: '정답 위치가 보기 밖을 가리킴',
  UNREGISTERED_IMAGE_TAG: '허용되지 않은 그림 태그',
  HIGH_TEXT_DUPLICATION: '직전 문항과 문장이 거의 같음',
  ARITHMETIC_MISMATCH: '산술 정답이 맞지 않음',
  MATH_TEXT_NUMBER_MISMATCH: '문장 속 수와 정답이 맞지 않음',
  FACT_CONTRADICTION: '공식 근거와 모순됨',
  RISKY_ANSWER_FLIP: '위험한 행동이 정답으로 뒤집힘',
  MULTIPLE_CORRECT_OPTIONS: '정답이 둘 이상임',
  AMBIGUOUS_MULTIPLE_ANSWERS: '정답이 둘 이상임',
  AMBIGUOUS_STEM: '질문이 모호함',
  UNSAFE_DISTRACTOR: '보기에 위험한 안내가 섞임',
  CROSS_VERIFICATION_FAILED: '2차 심판이 막음',
  CROSS_UNCERTAIN: '2차 심판이 판단을 보류함',
  CROSS_MISSING_API_KEY: '2차 심판 모델 키가 없어 판단 보류',
  CROSS_ADAPTER_ERROR: '2차 심판 모델 호출 실패로 판단 보류',
  CROSS_EMPTY_RESPONSE: '2차 심판 응답이 비어 판단 보류',
  CROSS_UNPARSEABLE_JSON: '2차 심판 응답을 읽지 못해 판단 보류',
  GENERATION_FAILED: '생성 모델이 문항을 만들지 못함',
};

/** 서버 사유 코드 → 교사가 읽는 한국어. 모르는 코드는 코드 그대로 보여 줍니다(숨기지 않음). */
export function reasonLabel(code) {
  if (!code) return '';
  if (REASON_LABELS[code]) return REASON_LABELS[code];
  if (/^CROSS_HTTP_STATUS_\d+$/.test(code)) return `2차 심판 모델 응답 오류(HTTP ${code.slice(-3)})로 판단 보류`;
  return code;
}

/** "http-anthropic:claude-haiku-4-5-20251001" → "claude-haiku-4-5-20251001". 스텁은 null. */
export function modelNameOf(adapter) {
  const a = String(adapter || '').trim();
  if (!a || !a.startsWith('http-')) return null;
  const i = a.indexOf(':');
  return i >= 0 ? a.slice(i + 1) : a;
}

export function isLiveAdapter(adapter) {
  return modelNameOf(adapter) != null;
}

/**
 * 화면 맨 위 정직 배지. 생성기와 2차 심판이 둘 다 실제 HTTP 모델일 때만 "실제 이종 LLM 연동".
 * summary 가 없거나 필드가 없으면(옛 서버) 스텁으로 봅니다.
 */
export function adapterBadge(summary) {
  const gen = summary?.generatorAdapter;
  const cross = summary?.activeCrossAdapter;
  const genLive = summary?.generatorLive === true && isLiveAdapter(gen);
  const crossLive = summary?.crossLive === true && isLiveAdapter(cross);
  if (genLive && crossLive) {
    return {
      mode: 'live',
      text: `실제 이종 LLM 연동: 생성 ${modelNameOf(gen)} → 2차 심판 ${modelNameOf(cross)}`,
    };
  }
  return { mode: 'stub', text: '오프라인 테스트 스텁 모드 — 실제 LLM 시연 아님', detail: stubDetail(gen, cross) };
}

function stubDetail(gen, cross) {
  const part = (name, adapter) => `${name} ${isLiveAdapter(adapter) ? modelNameOf(adapter) : '결정론 스텁'}`;
  // 이 배지는 "지금 이 서버에서 새로 만드는 문항"의 어댑터입니다. 아래 기록 목록의 각 실행(실측 로그를 옮긴 기록 포함)은
  // 기록마다 자기 어댑터를 따로 표시합니다(runAdapterLine).
  return `지금 새로 만드는 문항: ${part('생성', gen)}, ${part('2차 심판', cross)}`;
}

/**
 * 실행 기록 한 건이 어떤 어댑터로 돌았는지(기록마다 다를 수 있음).
 * "실제 LLM" 표시는 설정 이름만으로 붙이지 않고, 실제 모델이 문항을 만들었고(생성 실패가 아님)
 * 실제 모델 심판이 한 번이라도 판정(통과/막음)을 돌려준 기록에만 붙입니다.
 */
export function runAdapterLine(run) {
  const gen = run?.generatorAdapter;
  const cross = run?.crossAdapter;
  const attempts = run?.attempts || [];
  const genText = gen === 'fault-injection'
    ? '고장 주입 입력'
    : isLiveAdapter(gen) ? modelNameOf(gen) : '결정론 스텁';
  const crossText = isLiveAdapter(cross) ? modelNameOf(cross) : '결정론 스텁';
  const generated = attempts.some((a) => {
    const c = a?.candidate;
    return c && c.questionText && !String(c.rationale || '').startsWith('생성 실패');
  });
  const judged = attempts.some(
    (a) => (a?.crossStatus === 'PASSED' || a?.crossStatus === 'FAILED') && isLiveAdapter(a?.crossAdapter),
  );
  const live = isLiveAdapter(gen) && isLiveAdapter(cross) && generated && judged;
  const crossCalled = attempts.some((a) => a?.crossStatus && a.crossStatus !== 'SKIPPED');
  // 1차 코드 규칙이 모든 시도를 막아 2차 심판이 한 번도 불리지 않은 실제 LLM 기록(예: 자동 폐기)은
  // 심판이 스텁이었다고 적지 않습니다. 심판 설정이 실제 모델이고 생성도 실제 모델이었다는 사실만 적습니다.
  const bothLive = isLiveAdapter(gen) && isLiveAdapter(cross);
  const liveGenRuleOnly = !crossCalled && bothLive && generated;
  // 실제 모델 심판을 불렀지만 판단 보류(UNCERTAIN, 예: 응답 오류)만 돌아온 기록. 스텁이라고 적지 않는다.
  const liveJudgeUnsettled = crossCalled && !judged && bothLive && generated;
  const tag = live
    ? '실제 LLM'
    : liveGenRuleOnly
      ? '실제 LLM 생성'
      : liveJudgeUnsettled
        ? '실제 LLM(심판 판단 보류)'
        : bothLive && !generated
          ? '실제 LLM 생성 실패'
          : '스텁 포함';
  const judgeLabel = bothLive ? '2차 LLM 심판' : '2차 심판(스텁)';
  const crossNote = liveGenRuleOnly ? '(1차 규칙에서 모두 막혀 호출되지 않음)' : '';
  return {
    live,
    liveJudge: isLiveAdapter(cross) && judged,
    crossCalled,
    liveGenRuleOnly,
    realModel: bothLive && generated,
    tag,
    judgeLabel,
    text: `생성 ${genText} → 2차 심판 ${crossText}${crossNote}`,
  };
}

/**
 * 실측 로그(experiments/pipeline-benchmark/results/*.jsonl)를 그대로 옮긴 시연 기록인지, 어느 평가 묶음인지.
 * scripts/demo-seed.mjs 가 before_summary 앞머리에 "[평가셋(Hold-out) 실측]" / "[개발셋(Dev) 실측]"을 붙입니다.
 * 그 밖의 기록(이 서버에서 방금 돌린 실행)은 null.
 */
export function recordSourceLabel(run) {
  const s = String(run?.beforeSummary || '');
  if (s.startsWith('[평가셋(Hold-out) 실측]')) return '평가셋(Hold-out) 실측 기록';
  if (s.startsWith('[개발셋(Dev) 실측]')) return '개발셋(Dev) 실측 기록';
  return null;
}

/** 밀리초 → "2.94초". 10ms 미만은 0으로 보이지 않게 "0.01초 미만". 값이 없으면 "—". */
export function formatSeconds(ms) {
  if (ms == null || Number.isNaN(Number(ms))) return '—';
  const n = Number(ms);
  if (n < 10) return '0.01초 미만';
  return `${(n / 1000).toFixed(2)}초`;
}

/** 단계 결과 낱말. */
export function stageText(status) {
  switch (status) {
    case 'PASSED':
      return '통과';
    case 'FAILED':
      return '막음';
    case 'UNCERTAIN':
      return '판단 보류 → 막음';
    case 'SKIPPED':
      return '건너뜀';
    default:
      return '—';
  }
}

/** 시도 한 줄의 조치 낱말. */
export function attemptActionText(action) {
  switch (action) {
    case 'PASSED':
    case 'RETRIED_PASSED':
      return '승인 대기로 넘김';
    case 'RETRY_REQUESTED':
      return '실패 사유를 넣어 재생성';
    case 'DISCARDED':
      return '폐기';
    case 'FALLBACK_CODE_LAYOUT':
      return '코드 그림으로 대체';
    default:
      return '—';
  }
}

/** 실행 전체의 결과 한 줄. */
export function finalActionText(run) {
  const n = Math.max(0, (run?.totalAttempts ?? 1) - 1);
  switch (run?.finalAction) {
    case 'PASSED':
      return '첫 시도에 검증 통과';
    case 'RETRIED_PASSED':
      return `재생성 ${n}회 뒤 검증 통과`;
    case 'DISCARDED':
      return `재생성 ${n}회 뒤에도 막혀 폐기`;
    case 'FALLBACK_CODE_LAYOUT':
      return '코드 그림으로 대체';
    default:
      return '';
  }
}

export function approvalText(state) {
  switch (state) {
    case 'PENDING_TEACHER_APPROVAL':
      return '교사 승인 대기';
    case 'APPROVED':
      return '승인·출제함';
    case 'BLOCKED_FROM_TEACHER':
      return '폐기되어 승인 잠김';
    case 'CODE_LAYOUT_READY':
      return '코드 그림 준비됨';
    default:
      return '';
  }
}

/**
 * 승인 버튼을 잠글지와 그 이유. 서버도 409 로 막지만, 화면이 먼저 이유를 말합니다.
 * classroom 이 없으면 "학급을 먼저 고르세요".
 */
export function approveLock(run, classroom) {
  if (!run) return { locked: true, reason: '먼저 문항을 만들고 검증하세요.' };
  if (run.approvalState === 'APPROVED') return { locked: true, reason: '이미 승인해 출제한 문항입니다.' };
  if (run.finalAction === 'DISCARDED' || run.approvalState === 'BLOCKED_FROM_TEACHER') {
    return { locked: true, reason: '검증에서 끝내 막혀 폐기된 문항이라 승인할 수 없습니다.' };
  }
  if (run.faultType) {
    return { locked: true, reason: '고장 주입 시연으로 만든 문항은 회귀 테스트용이라 학생에게 낼 수 없습니다.' };
  }
  if (run.contentType && run.contentType !== 'SAFETY_ITEM') {
    return { locked: true, reason: '생활·안전 문항만 이 화면에서 승인합니다.' };
  }
  if (run.approvalState !== 'PENDING_TEACHER_APPROVAL') {
    return { locked: true, reason: '승인 대기 중인 문항이 아닙니다.' };
  }
  if (!classroom) return { locked: true, reason: '위 줄에서 출제할 학급을 먼저 고르세요.' };
  return { locked: false, reason: '' };
}

/** 승인·출제 결과 문장. */
export function approveMessage(res, classroomName) {
  if (!res) return '';
  const given = res.assignedCount ?? 0;
  const kept = res.alreadyAssignedCount ?? 0;
  if (res.classroomId == null) return `${res.label} 문항을 승인했습니다.`;
  if (given + kept === 0) {
    return `승인했습니다. ${classroomName || '이 학급'}에 학생이 없어 아직 아무에게도 가지 않았습니다. 학생을 추가하면 이 활동을 줄 수 있습니다.`;
  }
  const head = `승인했습니다. ${classroomName || '학급'} 학생 ${given + kept}명의 활동에 이 문항이 들어갔습니다.`;
  if (kept > 0 && given > 0) return `${head} (새로 받은 학생 ${given}명, 이미 이 활동을 받은 학생 ${kept}명)`;
  if (kept > 0) return `${head} (모두 이미 이 활동을 받은 학생이라 문항만 더해졌습니다)`;
  return head;
}

/** 시도 기록의 후보(구조화). 옛 기록처럼 candidate 가 없으면 null. */
export function candidateOf(attempt) {
  const c = attempt?.candidate;
  if (!c || typeof c !== 'object') return null;
  return {
    questionText: c.questionText ?? '',
    options: Array.isArray(c.options) ? c.options : [],
    answerIndex: Number.isInteger(c.answerIndex) ? c.answerIndex : null,
    imageTag: c.imageTag ?? '',
    rationale: c.rationale ?? '',
  };
}

/** 실행의 최종 후보: 승인 대기·승인이면 서버의 final*, 아니면 마지막 시도의 후보. */
export function finalCandidateOf(run) {
  if (!run) return null;
  if (run.finalQuestionText) {
    return {
      questionText: run.finalQuestionText,
      options: run.finalOptions || [],
      answerIndex: Number.isInteger(run.finalAnswerIndex) ? run.finalAnswerIndex : null,
      imageTag: run.finalImageTag || '',
      rationale: run.finalRationale || '',
    };
  }
  const attempts = run.attempts || [];
  for (let i = attempts.length - 1; i >= 0; i -= 1) {
    const c = candidateOf(attempts[i]);
    if (c) return c;
  }
  return null;
}

/**
 * 처음 후보와 마지막 후보에서 바뀐 곳.
 * → { question, imageTag, answer, options: Set(바뀐 보기 번호) }
 */
export function candidateChanges(before, after) {
  const changes = { question: false, imageTag: false, answer: false, options: new Set() };
  if (!before || !after) return changes;
  changes.question = before.questionText.trim() !== after.questionText.trim();
  changes.imageTag = before.imageTag !== after.imageTag;
  const beforeAnswer = before.options[before.answerIndex] ?? null;
  const afterAnswer = after.options[after.answerIndex] ?? null;
  changes.answer = beforeAnswer !== afterAnswer;
  const n = Math.max(before.options.length, after.options.length);
  for (let i = 0; i < n; i += 1) {
    if ((before.options[i] ?? '') !== (after.options[i] ?? '')) changes.options.add(i);
  }
  return changes;
}

/** 실행 전체의 단계별 시간 합. */
export function runTimeTotals(run) {
  const t = { generation: 0, rule: 0, cross: 0, total: run?.totalDurationMs ?? null };
  for (const a of run?.attempts || []) {
    t.generation += a.generationDurationMs || 0;
    t.rule += a.ruleDurationMs || 0;
    t.cross += a.crossDurationMs || 0;
  }
  return t;
}

/**
 * 공식 근거 목록을 화면용으로: 생활·안전 근거만, 검색어로 거르고, 주제별로 묶음(서버 순서 유지).
 * → [{ topic, facts: [...] }]
 */
export function groupFacts(facts, query = '') {
  const q = String(query || '').trim().toLowerCase();
  const groups = new Map();
  for (const f of facts || []) {
    if (f.category !== 'SAFETY_LIFE') continue;
    if (q) {
      const hay = [f.topic, f.factText, f.factId, f.standardCode, f.safeActionHint]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const key = f.topic || '생활·안전';
    if (!groups.has(key)) groups.set(key, { topic: key, facts: [] });
    groups.get(key).facts.push(f);
  }
  const rank = (topic) => {
    const i = TOPIC_ORDER.indexOf(topic);
    return i < 0 ? TOPIC_ORDER.length : i;
  };
  return [...groups.values()].sort((a, b) => rank(a.topic) - rank(b.topic));
}

/** 근거 목록의 주제 순서: 위험이 큰 재난·응급 → 일상 안전 → 생활 습관. 목록에 없는 주제는 맨 뒤. */
export const TOPIC_ORDER = [
  '화재 안전',
  '지진 안전',
  '호우·태풍 안전',
  '응급·음식 안전',
  '화상 응급처치',
  '출혈 응급처치',
  '교통 안전',
  '실종·유괴 예방',
  '물놀이 안전',
  '한파·빙판 안전',
  '폭염·건강 안전',
  '전기 안전',
  '가스 안전',
  '주방 안전',
  '생활화학 안전',
  '의약품 안전',
  '승강기 안전',
  '위생·손씻기',
  '음식·보관 안전',
  '가게 이용 예절',
];

/** 화면의 진행 단계(1~4). 1 근거 고르기, 2 생성·검증, 3 결과 확인, 4 승인·출제. */
export function currentStep({ fact, run, busy }) {
  if (run?.approvalState === 'APPROVED') return 5;
  if (run) return run.approvalState === 'PENDING_TEACHER_APPROVAL' ? 4 : 3;
  if (busy) return 2;
  if (fact) return 2;
  return 1;
}

/** 기록 목록의 시각: "12/10 14:05". */
export function shortDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${get('month')}/${get('day')} ${get('hour')}:${get('minute')}`;
}
