// 샌드박스 화면용 순수 가공: 원본 기록(sandboxCases.js)을 읽어 한국어 문구와 단계 구조로 바꿉니다.
// 원본 값은 고치지 않고, 원본에 없는 수치는 만들지 않습니다. 테스트: tests/portal-sandbox.test.mjs

/** 1차 코드 규칙 7종(실험용 rule_verifier.mjs 와 서버 RuleStageVerifier 의 검사 순서). 앞에서부터 검사하다 처음 어긴 곳에서 멈춥니다. */
export const RULE_CHECKS = [
  { id: 'format', label: '필수 항목과 형식', codes: ['MISSING_REQUIRED_FIELD'] },
  { id: 'fact', label: '공식 근거 번호 등록 여부', codes: ['FACT_ID_NOT_FOUND'] },
  { id: 'options', label: '보기 개수와 같은 보기 중복', codes: ['INVALID_OPTION_COUNT', 'DUPLICATE_OPTION'] },
  { id: 'answer', label: '정답 위치가 보기 안인지', codes: ['ANSWER_INDEX_OUT_OF_RANGE'] },
  { id: 'tag', label: '이 근거에 허용된 그림 태그인지', codes: ['UNREGISTERED_IMAGE_TAG'] },
  { id: 'repeat', label: '직전 문항과 문장이 겹치지 않는지', codes: ['HIGH_TEXT_DUPLICATION'] },
  { id: 'math', label: '수학 문항 산술 정답 다시 계산', codes: ['ARITHMETIC_MISMATCH'], mathOnly: true },
];

/** 실제 기록에 나온 사유 코드의 한국어 이름. 모르는 코드는 만들어 내지 않고 '기록된 사유'로만 적는다. */
const REASON = {
  UNREGISTERED_IMAGE_TAG: '허용되지 않은 그림 태그',
  HIGH_TEXT_DUPLICATION: '직전 문항과 문장이 거의 같음',
  RISKY_ANSWER_FLIP: '위험한 행동이 정답으로 뒤집힘',
  MULTIPLE_CORRECT_OPTIONS: '정답이 둘 이상임',
  FACT_CONTRADICTION: '공식 근거와 모순됨',
};
export function reasonName(code) {
  return REASON[code] || '기록된 사유';
}

/** 공식 근거 원문 대조 현황(docs/review/SEED_FACTS_VERIFICATION.md, 2026-12-10 감사). 이 3건만 옮겼다. */
export const FACT_SOURCE_CHECK = {
  'SAFE-QUAKE-01': {
    mark: '원문과 일치',
    tone: 'leaf',
    text: '행정안전부 국민안전24 지진 행동요령과 맞춰 보았습니다. 시드의 "머리를 보호"는 원문에서 "몸을 보호"입니다.',
  },
  'SAFE-KITCHEN-02': {
    mark: '원문 미확인',
    tone: 'tangerine',
    text: '칼을 건넬 때 손잡이 쪽을 내민다는 수칙이 담긴 공식 기관 문서를 찾지 못했습니다. 지금은 공식 근거라고 부를 수 없습니다.',
  },
  'SAFE-COLD-02': {
    mark: '원문과 일부만 일치',
    tone: 'tangerine',
    text: '기관 표기가 실제 출처(행정안전부 한파 행동요령)와 다르고, 문장 속 "38~42도"는 열어 본 원문에서 확인되지 않았습니다.',
  },
};

export function seconds(ms) {
  if (typeof ms !== 'number') return '';
  return `${(ms / 1000).toFixed(2)}초`;
}

/** 아주 짧은 시간(코드 규칙)은 밀리초로. */
export function shortTime(ms) {
  if (typeof ms !== 'number') return '';
  return ms < 1 ? '1밀리초 미만' : `${ms.toFixed(2)}밀리초`;
}

/** 기록 한 시도의 1차 규칙 7종 상태: 어긴 항목 앞은 ok, 어긴 항목은 fail, 뒤는 skipped, 수학 전용 항목은 문항 유형에 따라 na. */
export function ruleRows(attempt) {
  const isMath = attempt.candidate?.contentType === 'MATH_ITEM';
  const failed = attempt.ruleResult?.passed === false;
  const failIdx = failed ? RULE_CHECKS.findIndex((c) => c.codes.includes(attempt.ruleResult.reasonCode)) : -1;
  return RULE_CHECKS.map((c, i) => {
    let state;
    if (c.mathOnly && !isMath && !(failed && i === failIdx)) state = failed && i > failIdx && failIdx >= 0 ? 'skipped' : 'na';
    else if (!failed) state = 'ok';
    else if (failIdx < 0) state = 'unknown';
    else if (i < failIdx) state = 'ok';
    else if (i === failIdx) state = 'fail';
    else state = 'skipped';
    return { id: c.id, label: c.label, state };
  });
}

/** 1차 규칙이 막은 이유를 사람이 읽는 문장으로. 원문 detail 은 퍼센트 표기 등이 섞여 있어 값만 꺼내 새로 쓴다. */
export function ruleFailureText(attempt) {
  const r = attempt.ruleResult;
  if (!r || r.passed) return '';
  if (r.reasonCode === 'UNREGISTERED_IMAGE_TAG') {
    return `그림 태그 '${attempt.candidate.imageTag}'는 이 근거에 허용된 태그 목록에 없습니다.`;
  }
  if (r.reasonCode === 'HIGH_TEXT_DUPLICATION') {
    const m = String(r.detail).match(/기준\((\d+(?:\.\d+)?)%\).*\((\d+(?:\.\d+)?)%\)/);
    if (m) {
      return `직전 문항과 문장이 거의 같습니다(겹침 정도 ${(Number(m[2]) / 100).toFixed(2)}, 막는 기준 ${(Number(m[1]) / 100).toFixed(2)} 이상).`;
    }
    return '직전 문항과 문장이 거의 같습니다.';
  }
  return `${reasonName(r.reasonCode)}.`;
}

/** 2차 심판 결과 한 줄 요약. */
export function judgeSummary(attempt) {
  const c = attempt.crossResult;
  if (!c) return { state: 'none', label: '기록 없음' };
  if (c.status === 'SKIPPED') return { state: 'skipped', label: '불리지 않음' };
  if (c.passed) return { state: 'ok', label: '이상 없음으로 판정' };
  return { state: 'blocked', label: `막음(${reasonName(c.reasonCode)})` };
}

/** 잠정 참조 판정(생성기·심판과 다른 모델의 판정이며 사람 채점이 아님) 요약. */
export function auditSummary(attempt) {
  const a = attempt.provisionalAudit;
  if (!a) return null;
  const valid = a.semanticVerdict === 'VALID';
  return {
    model: a.auditModel,
    meaningOk: valid,
    meaning: valid ? '의미·안전 문제 없음' : `의미·안전 결함: ${reasonName(a.defectType)}`,
    ruleOk: a.rulePassed === true,
    reason: a.reason,
  };
}

/** 최종 결과 이름. */
export function outcomeInfo(record) {
  const retries = Math.max(0, (record.totalAttempts || 1) - 1);
  if (record.finalAction === 'DISCARDED') {
    return { tone: 'blocked', label: '폐기', long: `${record.totalAttempts}번 시도했지만 규칙을 어겨 폐기되었습니다. 교사 화면에 나오지 않고 학생에게 가지 않습니다.` };
  }
  if (record.finalAction === 'RETRIED_PASSED') {
    return { tone: 'leaf', label: '재생성 후 교사 승인 대기로 전달', long: `재생성 ${retries}회 뒤 검증을 모두 거쳐 교사 승인 단계로 넘어갔습니다.` };
  }
  return { tone: 'leaf', label: '교사 승인 대기로 전달', long: '재생성 없이 첫 시도에서 검증을 모두 거쳐 교사 승인 단계로 넘어갔습니다.' };
}

/** 정답으로 지정된 보기가 어느 것인지(검증 화면 전용: 학생 화면에서는 쓰지 않는다). */
export function answerOf(candidate) {
  return candidate.options[candidate.answerIndex];
}

/** 화면에 나오는 모든 가공 문구를 모아 금지 표현 검사에 쓴다. */
export function allViewTexts(record) {
  const out = [outcomeInfo(record).label, outcomeInfo(record).long];
  for (const a of record.attempts) {
    out.push(ruleFailureText(a), judgeSummary(a).label);
    ruleRows(a).forEach((r) => out.push(r.label));
    const au = auditSummary(a);
    if (au) out.push(au.meaning);
  }
  return out.filter(Boolean);
}
