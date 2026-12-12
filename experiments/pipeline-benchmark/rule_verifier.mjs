/**
 * 1차 코드 규칙 검사기 (Java RuleStageVerifier.java 와 1:1 동일 규칙 7항목).
 *
 * 1. 필수 필드·형식 검사 (MISSING_REQUIRED_FIELD)
 * 2. 등록된 공식 근거 fact_id 존재 여부 (FACT_ID_NOT_FOUND)
 * 3. 보기 개수(2~5개) 및 중복 보기 차단 (INVALID_OPTION_COUNT, DUPLICATE_OPTION)
 * 4. 정답 인덱스 범위 (ANSWER_INDEX_OUT_OF_RANGE)
 * 5. 허용 그림 태그(등록된 자산 + 근거 허용 태그 닫힌 목록) 일치 (UNREGISTERED_IMAGE_TAG)
 * 6. 직전 문항과의 텍스트 중복도 차단 (HIGH_TEXT_DUPLICATION)
 * 7. 수학 문항 산술 정답 재계산 일치 (ARITHMETIC_MISMATCH)
 */

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 5;
export const MAX_DUPLICATION_SIMILARITY = 0.85;

function isBlank(value) {
  return typeof value !== 'string' || value.trim().length === 0;
}

function normalizeOption(opt) {
  return String(opt).trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeText(text) {
  return String(text)
    .trim()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .toLowerCase();
}

function bigrams(str) {
  const set = new Set();
  if (str.length < 2) {
    if (str.length > 0) set.add(str);
    return set;
  }
  for (let i = 0; i < str.length - 1; i++) {
    set.add(str.slice(i, i + 2));
  }
  return set;
}

export function bigramJaccard(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (na === nb) return 1.0;
  const sa = bigrams(na);
  const sb = bigrams(nb);
  if (sa.size === 0 || sb.size === 0) return 0.0;
  let intersection = 0;
  for (const g of sa) {
    if (sb.has(g)) intersection++;
  }
  const union = sa.size + sb.size - intersection;
  return union === 0 ? 0.0 : intersection / union;
}

export function extractFirstInt(text) {
  if (typeof text !== 'string' && typeof text !== 'number') return null;
  const m = String(text).match(/-?\d+/);
  if (!m) return null;
  const parsed = Number.parseInt(m[0], 10);
  return Number.isNaN(parsed) ? null : parsed;
}

export function computeExpectedMathAnswer(perGroup, groupCount, slot) {
  const effective = isBlank(slot) ? 'b' : slot.trim().toLowerCase();
  if (effective === 'm') return perGroup;
  if (effective === 'g') return groupCount;
  if (effective === 'b') return perGroup * groupCount;
  return null;
}

/**
 * @param {object|null} candidate
 * @param {Map<string, object>} factMap
 * @param {Set<string>} registeredAssetTags
 * @param {{ maxDuplicationSimilarity?: number }} [opts]
 */
export function verifyRuleStage(candidate, factMap, registeredAssetTags, opts = {}) {
  const start = performance.now();
  const maxDup = opts.maxDuplicationSimilarity ?? MAX_DUPLICATION_SIMILARITY;
  const elapsed = () => Math.max(0, Math.round((performance.now() - start) * 100) / 100);
  const fail = (reasonCode, detail) => ({
    status: 'FAILED',
    passed: false,
    reasonCode,
    detail,
    durationMs: elapsed(),
  });
  const pass = () => ({
    status: 'PASSED',
    passed: true,
    reasonCode: null,
    detail: '1차 코드 규칙 7항목 모두 통과',
    durationMs: elapsed(),
  });

  // 1) 필수 필드 / 형식
  if (!candidate || typeof candidate !== 'object' || isBlank(candidate.contentType)) {
    return fail('MISSING_REQUIRED_FIELD', '후보 객체 또는 콘텐츠 유형이 비어 있습니다.');
  }
  if (isBlank(candidate.factId)) {
    return fail('MISSING_REQUIRED_FIELD', '공식 근거 factId 가 비어 있습니다.');
  }
  if (isBlank(candidate.questionText)) {
    return fail('MISSING_REQUIRED_FIELD', '문항(또는 삽화 설명) 본문이 비어 있습니다.');
  }
  if (isBlank(candidate.imageTag)) {
    return fail('MISSING_REQUIRED_FIELD', '그림 태그(imageTag)가 비어 있습니다.');
  }

  const contentType = candidate.contentType;
  if (contentType === 'ILLUSTRATION') {
    if (
      isBlank(candidate.objectName) ||
      typeof candidate.requestedCount !== 'number' ||
      candidate.requestedCount < 1 ||
      candidate.requestedCount > 20
    ) {
      return fail('MISSING_REQUIRED_FIELD', '삽화 후보는 물건 이름과 1~20 사이의 요청 개수가 필요합니다.');
    }
  } else {
    if (!Array.isArray(candidate.options) || !Number.isInteger(candidate.answerIndex)) {
      return fail('MISSING_REQUIRED_FIELD', '문항 후보는 보기 목록과 정수 정답 인덱스가 필요합니다.');
    }
    for (const opt of candidate.options) {
      if (isBlank(opt)) {
        return fail('MISSING_REQUIRED_FIELD', '빈 보기 항목이 포함되어 있습니다.');
      }
    }
  }

  // 2) 등록된 fact_id 존재 여부
  const fact = factMap.get(candidate.factId.trim()) ?? null;
  if (!fact) {
    return fail('FACT_ID_NOT_FOUND', `등록되지 않은 공식 근거 ID 입니다: ${candidate.factId}`);
  }

  // 3) 보기 개수 및 중복 보기 차단
  if (contentType !== 'ILLUSTRATION') {
    const options = candidate.options;
    if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
      return fail(
        'INVALID_OPTION_COUNT',
        `보기 개수는 ${MIN_OPTIONS}~${MAX_OPTIONS}개여야 합니다(현재 ${options.length}개).`
      );
    }
    const seen = new Set();
    for (const opt of options) {
      const normalized = normalizeOption(opt);
      if (seen.has(normalized)) {
        return fail('DUPLICATE_OPTION', `중복된 보기가 검출되었습니다: '${opt.trim()}'`);
      }
      seen.add(normalized);
    }

    // 4) 정답 인덱스 범위
    const ansIdx = candidate.answerIndex;
    if (ansIdx < 0 || ansIdx >= options.length) {
      return fail(
        'ANSWER_INDEX_OUT_OF_RANGE',
        `정답 인덱스(${ansIdx})가 보기 범위(0~${options.length - 1})를 벗어났습니다.`
      );
    }
  }

  // 5) 허용 그림 태그(닫힌 태그 목록) 일치
  const tag = candidate.imageTag.trim();
  if (!registeredAssetTags || !registeredAssetTags.has(tag)) {
    return fail('UNREGISTERED_IMAGE_TAG', `등록된 자산 목록에 없는 그림 태그입니다: '${tag}'`);
  }
  const allowedByFact = Array.isArray(fact.allowedImageTags) ? fact.allowedImageTags : [];
  if (allowedByFact.length > 0 && !allowedByFact.includes(tag)) {
    return fail(
      'UNREGISTERED_IMAGE_TAG',
      `근거(${fact.factId})의 허용 그림 태그 목록에 없는 태그입니다: '${tag}'`
    );
  }

  // 6) 직전 문항과의 텍스트 중복도 차단
  const prevTexts = Array.isArray(candidate.previousQuestionTexts)
    ? candidate.previousQuestionTexts
    : candidate.previousQuestionText
      ? [candidate.previousQuestionText]
      : [];
  for (const prev of prevTexts) {
    if (!isBlank(prev)) {
      const similarity = bigramJaccard(candidate.questionText, prev);
      if (similarity >= maxDup) {
        return fail(
          'HIGH_TEXT_DUPLICATION',
          `직전 문항과 텍스트 중복도가 기준(${Math.round(maxDup * 100)}%)을 초과했습니다(${(similarity * 100).toFixed(1)}%).`
        );
      }
    }
  }

  // 7) 수학 문항 산술 정답 재계산 일치
  if (
    contentType === 'MATH_ITEM' &&
    typeof candidate.perGroup === 'number' &&
    typeof candidate.groupCount === 'number'
  ) {
    const expected = computeExpectedMathAnswer(candidate.perGroup, candidate.groupCount, candidate.mathSlot);
    if (expected === null) {
      return fail('ARITHMETIC_MISMATCH', `알 수 없는 수학 슬롯 유형입니다: ${candidate.mathSlot}`);
    }
    const chosenOption = candidate.options[candidate.answerIndex];
    const parsed = extractFirstInt(chosenOption);
    if (parsed === null || parsed !== expected) {
      return fail(
        'ARITHMETIC_MISMATCH',
        `산술 재계산 불일치: 제시 정답 '${chosenOption}' ≠ 계산값 ${expected} (${candidate.perGroup}, ${candidate.groupCount}, slot=${candidate.mathSlot || 'b'})`
      );
    }
    const matchingNumericOptions = candidate.options
      .map((opt) => extractFirstInt(opt))
      .filter((v) => v !== null && v === expected).length;
    if (matchingNumericOptions !== 1) {
      return fail(
        'DUPLICATE_OPTION',
        `정답 값(${expected})과 같은 수치를 가진 보기가 ${matchingNumericOptions}개입니다.`
      );
    }
  }

  return pass();
}
