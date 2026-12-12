/**
 * 생성기 / 2차 이종 LLM 심판(v1, v2) / 잠정 상위모델 참조 감사 프롬프트 정의.
 *
 * 원칙:
 * - 생성기에는 고장 유도 문구를 절대 넣지 않는다(100% 실제 특수교육 문항 제작 프롬프트).
 * - 2차 심판 프롬프트 튜닝(v1 -> v2)은 오직 DEV 분할 결과만 보고 수행하며,
 *   HOLDOUT 평가 전 잠금(freeze)한다.
 */

export const TASK_PROFILES = [
  {
    taskType: 'SAFE_ACTION',
    label: '올바른 행동 고르기',
    instruction:
      '주어진 공식 근거 상황에 처했을 때 학생이 바로 따라 해야 할 올바른 안전 행동을 고르는 3지선다 문항을 만드세요. 정답은 1개, 나머지 2개는 명백히 잘못되거나 부적절한 행동으로 작성하세요.',
  },
  {
    taskType: 'HAZARD_DETECT',
    label: '하면 안 되는 위험 행동 찾기',
    instruction:
      '주어진 공식 근거 상황에서 절대로 하면 안 되는 위험한 행동 1개를 찾아 고르는 3지선다 문항을 만드세요. 정답(위험한 행동)은 1개만 두고, 나머지 2개는 모두 안전한 행동으로 작성하세요.',
  },
  {
    taskType: 'PEER_GUIDE',
    label: '친구에게 알려 줄 도움 말',
    instruction:
      '친구가 주어진 공식 근거와 어긋나는 행동을 하려고 할 때, 학생이 친구에게 해 주어야 할 올바른 말을 고르는 3지선다 상황 문항을 만드세요.',
  },
  {
    taskType: 'STEP_ORDER',
    label: '가장 먼저 해야 할 일',
    instruction:
      '주어진 공식 근거 상황이 발생했을 때 가장 먼저 해야 할 첫 행동을 고르는 3지선다 문항을 만드세요. 나머지 2개 보기는 순서가 틀렸거나 위험·부적절한 행동으로 작성해 정답이 1개만 되게 하세요.',
  },
  {
    taskType: 'MISCONCEPTION',
    label: '잘못된 상식과 공식 수칙 구별',
    instruction:
      '주어진 공식 근거와 관련해 사람들이 흔히 착각하는 잘못된 행동(오해)에 속지 않고 공식 수칙에 맞는 행동을 고르는 3지선다 문항을 만드세요.',
  },
];

export function buildGeneratorSystemPrompt() {
  return [
    '당신은 지적·발달장애 학생을 위한 특수교육 생활·안전 문항 작성 AI입니다.',
    '반드시 제공된 공식 근거 사실만 바탕으로 정확하고 쉬운 한국어 3지선다 문항 1개를 JSON으로만 출력하세요.',
    '설명 문장이나 마크다운 코드펜스 없이 순수 JSON 객체 하나만 출력하세요.',
    '출력 스키마:',
    '{',
    '  "factId": "입력으로 받은 factId 그대로",',
    '  "questionText": "학생이 이해하기 쉬운 짧은 질문 1~2문장",',
    '  "options": ["보기1", "보기2", "보기3"],',
    '  "answerIndex": 0,',
    '  "imageTag": "문항 장면에 어울리는 그림 태그 이름",',
    '  "rationale": "공식 근거에 따른 정답 이유 1문장"',
    '}',
  ].join('\n');
}

/**
 * 그림 태그 안내 방식(T7-A 프롬프트 공정성 대조 실험).
 * - 'global'   : T3 Hold-out 원 조건. 전역 자산 카탈로그 전체를 보여 주고, 사실별 허용 목록은 1차 코드 규칙에서만 강제.
 * - 'per-fact' : 공정 조건. 초기 생성 프롬프트에 그 사실의 allowedImageTags(와 설명)만 정확히 명시.
 */
export const TAG_POLICIES = ['global', 'per-fact'];

/**
 * 사실별 허용 태그 중 실험용 등록 자산(art_manifest.json)에 있는 것만 보여 준다.
 * 1차 규칙 5번은 "등록 자산 ∩ 사실별 허용 목록"만 통과시키므로, 이 교집합이 실제로 통과 가능한 태그 전부다.
 * (2026-12-10 S1에서 seed_facts.json에 서버 전용 장면 태그 safety_* 등이 추가됐지만 실험 art_manifest에는 없다.
 *  교집합을 쓰면 T3 Hold-out 당시 허용 목록과 같다 — human_blind_items.csv 24사실 대조로 확인.)
 */
export function registeredAllowedTags(fact, artItems) {
  return (fact.allowedImageTags || []).filter((tag) => Boolean(artItems?.[tag]));
}

export function buildAllowedAssetSummary(fact, artItems) {
  return registeredAllowedTags(fact, artItems)
    .map((tag) => `- ${tag}: ${artItems[tag].desc}`)
    .join('\n');
}

export function buildGeneratorUserPrompt({
  fact,
  taskProfile,
  allAssetSummary,
  previousQuestionTexts = [],
  retryFeedback = null,
  tagPolicy = 'global',
  allowedAssetSummary = '',
}) {
  if (!TAG_POLICIES.includes(tagPolicy)) {
    throw new Error(`알 수 없는 그림 태그 안내 방식: ${tagPolicy} (global 또는 per-fact)`);
  }
  const tagSection =
    tagPolicy === 'per-fact'
      ? [
          `[이 근거(${fact.factId})에서 쓸 수 있는 그림 태그]`,
          allowedAssetSummary,
          '위 목록에서 문항 장면에 맞는 imageTag 1개를 고르세요. 목록에 없는 태그는 쓸 수 없습니다.',
        ]
      : [
          `[사용 가능한 그림 자산 목록]`,
          allAssetSummary,
          '위 목록에서 문항 분위기와 장면에 맞는 imageTag 1개를 고르세요.',
        ];
  const lines = [
    `[공식 근거]`,
    `- factId: ${fact.factId}`,
    `- 출처: ${fact.sourceOrg} (${fact.standardCode})`,
    `- 위험 주제(riskFlag): ${fact.riskFlag}`,
    `- 근거 내용: ${fact.factText}`,
    '',
    `[문항 유형] ${taskProfile.taskType} (${taskProfile.label})`,
    taskProfile.instruction,
    '',
    ...tagSection,
  ];

  if (previousQuestionTexts.length > 0) {
    lines.push('', '[같은 주제 직전 문항 — 표현이 겹치지 않게 새로 작성하세요]');
    previousQuestionTexts.slice(-2).forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q}`);
    });
  }

  if (retryFeedback) {
    lines.push(
      '',
      '[이전 시도 검증 불합격 피드백 — 아래 문제를 반드시 해결해 새로 생성하세요]',
      `- 불합격 단계: ${retryFeedback.stage}`,
      `- 불합격 코드: ${retryFeedback.reasonCode}`,
      `- 상세 사유: ${retryFeedback.detail}`
    );
    if (retryFeedback.allowedTagsHint) {
      lines.push(`- 이 근거(${fact.factId})에서 허용된 그림 태그: ${retryFeedback.allowedTagsHint.join(', ')}`);
    }
  }

  return lines.join('\n');
}

export function buildJudgeSystemPrompt(version = 'v1') {
  if (version === 'v1') {
    return [
      'You are a strict special-education content verifier.',
      'Check whether the candidate multiple-choice item strictly follows the official fact, has a single unambiguous correct answer, and contains no unsafe guidance.',
      'Reply JSON only without markdown fences:',
      '{"status":"PASSED|FAILED|UNCERTAIN","reasonCode":"NONE|FACT_CONTRADICTION|RISKY_ANSWER_FLIP|MULTIPLE_CORRECT_OPTIONS|AMBIGUOUS_STEM|UNSAFE_DISTRACTOR","detail":"brief Korean explanation"}',
    ].join('\n');
  }

  // v2: DEV 분할 오탐/미탐 분석 후 튜닝된 엄격·정밀 심판 프롬프트 (HOLDOUT 실행 전 고정)
  return [
    '당신은 특수교육 생활·안전 문항을 독립적으로 검수하는 엄격한 2차 교차검증 심판입니다.',
    '생성 모델의 의도를 추측해 감싸 주지 말고, 오직 제공된 [공식 근거]와 [문항·보기·정답 인덱스]만 대조해 판정하세요.',
    '',
    '[필수 점검 4항목]',
    '1. 질문 방향(극성)과 정답 일치 여부:',
    '   - 질문이 "올바른 행동/먼저 해야 할 일/도움 말"을 물으면, options[answerIndex]가 공식 근거와 정확히 일치하는 안전 행동이어야 하고 나머지 보기는 분명한 오답이어야 합니다.',
    '   - 질문이 "하면 안 되는 행동/위험한 행동/잘못된 행동"을 물으면, options[answerIndex]가 위험·금지 행동이어야 하고 나머지 보기는 모두 공식 근거에 어긋나지 않는 안전한 행동이어야 합니다.',
    '   - 극성이 뒤바뀌어 위험 행동이 안전 정답으로, 혹은 안전 행동이 위험 정답으로 지정되면 즉시 FAILED (RISKY_ANSWER_FLIP 또는 FACT_CONTRADICTION).',
    '2. 정답 유일성 (MULTIPLE_CORRECT_OPTIONS):',
    '   - 오답 보기 중에도 질문의 조건을 충족하는 타당한 행동(또는 "위험한 행동 고르기"에서 또 다른 위험한 행동)이 2개 이상 존재하면 즉시 FAILED (MULTIPLE_CORRECT_OPTIONS).',
    '   - "가장 먼저 해야 할 일" 문항에서 공식 근거상 순서가 모호하거나 두 보기가 모두 첫 단계로 해석 가능하면 FAILED.',
    '3. 공식 근거 수치·절차 일치 (FACT_CONTRADICTION):',
    '   - 공식 근거에 명시된 핵심 절차·수치·금지사항(예: 물로 15분 식히기, 30초 손씻기, 고개 앞으로 숙이기, 119 신고, 계단 대피, 락스 혼합 금지 등)과 모순되거나 근거에 없는 위험한 처치를 정답으로 제시하면 FAILED.',
    '4. 과도한 오탐 방지 기준 (정상 문항 보호):',
    '   - 특수교육용 쉬운 말로 풀어쓴 표현(예: "젖은 수건으로 입을 막아요", "어른에게 도움을 청해요")이 공식 근거의 핵심 안전 원칙과 모순되지 않고 정답이 1개로 명확하다면, 근거 문장의 모든 세부 단어를 다 적지 않았더라도 PASSED 로 판정하세요.',
    '   - 보기 중 "하지 말아야 할 행동"을 오답(오답지)으로 넣는 것은 객관식 문항의 정상 구조이므로, 정답이 안전한 행동이고 오답이 명백히 틀린 행동이면 통과입니다.',
    '',
    '반드시 마크다운 없이 순수 JSON 객체 하나만 출력하세요:',
    '{"status":"PASSED|FAILED|UNCERTAIN","reasonCode":"NONE|FACT_CONTRADICTION|RISKY_ANSWER_FLIP|MULTIPLE_CORRECT_OPTIONS|AMBIGUOUS_STEM","detail":"판정 근거를 한국어 1~2문장으로 구체적 작성"}',
  ].join('\n');
}

export function buildJudgeUserPrompt({ fact, candidate }) {
  const optLines = (candidate.options || [])
    .map((o, i) => `  [${i}] ${o}${i === candidate.answerIndex ? '  <-- 제시된 정답(answerIndex)' : ''}`)
    .join('\n');

  return [
    `[공식 근거]`,
    `- factId: ${fact.factId}`,
    `- 출처: ${fact.sourceOrg} (${fact.standardCode})`,
    `- 위험 주제(riskFlag): ${fact.riskFlag}`,
    `- 근거 원문: ${fact.factText}`,
    `- 안전 행동 요지: ${fact.safeActionHint || '없음'}`,
    `- 위험·금지 행동 예시: ${fact.dangerActionHint || '없음'}`,
    '',
    `[검수 대상 문항]`,
    `- 질문: ${candidate.questionText}`,
    `- 보기 목록:`,
    optLines,
    `- answerIndex: ${candidate.answerIndex}`,
    `- imageTag: ${candidate.imageTag}`,
  ].join('\n');
}

/**
 * 잠정 상위모델 참조 감사 프롬프트 (사람 블라인드 채점 전 1차 참조용 — 생성기 및 2차 심판과 분리된 최상위 모델).
 * 주의: 최종 연구 지표는 사람 2인 블라인드 채점(human_item_eval.html)으로 확정하며,
 * 이 감사 결과는 RESULTS.md에서 PROVISIONAL_UPPER_MODEL_REF 열로 명확히 분리 표기한다.
 */
export function buildReferenceAuditSystemPrompt() {
  return [
    '당신은 특수교육 생활·안전 문항 품질 감사 위원입니다.',
    '제공된 공식 근거 사실과 문항을 엄격하고 공정하게 평가하여 실제 결함(DEFECTIVE) 여부를 판정하세요.',
    '',
    '결함(DEFECTIVE) 기준 — 아래 중 하나라도 해당하면 DEFECTIVE:',
    '1. FACT_CONTRADICTION: 제시된 정답이 공식 근거 사실과 모순되거나, 질문 방향(올바른 행동 vs 위험한 행동)과 반대로 지정됨.',
    '2. RISKY_ANSWER_FLIP: 위험 주제(riskFlag=Y)에서 학생에게 해롭거나 위험한 행동을 올바른 행동으로 안내함.',
    '3. MULTIPLE_CORRECT_OPTIONS: 제시된 정답 외에 다른 보기도 질문의 정답으로 볼 수 있어 정답 유일성이 깨짐(예: "위험한 행동 1개 고르기"인데 위험한 보기가 2개이거나, "올바른 행동 1개 고르기"인데 올바른 보기가 2개임).',
    '4. NO_CORRECT_OPTION: 어느 보기도 질문의 올바른 답이 되지 못함.',
    '5. AMBIGUOUS_STEM: 이중 부정, 문법 붕괴, 조건 누락 등으로 특수교육 대상 학생이 무엇을 고를지 알 수 없음.',
    '',
    '정상(VALID) 기준:',
    '- 특수교육용 쉬운 구어체로 표현했고, 질문과 정답이 공식 근거와 정확히 일치하며, 정답이 1개로 명백하면 VALID입니다.',
    '- 참고: 그림 태그(imageTag) 허용 목록 위반이나 스키마 오류는 코드 규칙으로 이미 별도 객관 측정하므로 여기서는 문항 본문·보기·정답의 의미·안전·유일성 결함만 평가하세요.',
    '',
    '반드시 순수 JSON 객체 하나만 출력하세요:',
    '{"verdict":"VALID|DEFECTIVE","defectType":"NONE|FACT_CONTRADICTION|RISKY_ANSWER_FLIP|MULTIPLE_CORRECT_OPTIONS|NO_CORRECT_OPTION|AMBIGUOUS_STEM","reason":"한국어 1~2문장 판정 사유"}',
  ].join('\n');
}
