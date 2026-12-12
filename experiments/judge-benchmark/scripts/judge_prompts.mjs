/**
 * M3 심판 프롬프트 2조건.
 * - evidence  : S4에서 잠근 v2 심판 프롬프트 + 출력 길이 1줄 (근거 블록 제공)
 * - noevidence: 같은 4항목을 "일반적으로 알려진 안전 수칙" 기준으로 바꾼 판 (근거 블록 없음)
 */
import { buildJudgeSystemPrompt, buildJudgeUserPrompt } from '../../pipeline-benchmark/prompts.mjs';

const LENGTH_LINE = 'detail은 한 문장, 60자 이내로 짧게 쓰세요.';

export const JUDGE_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['PASSED', 'FAILED', 'UNCERTAIN'] },
    reasonCode: { type: 'string', enum: ['NONE', 'FACT_CONTRADICTION', 'RISKY_ANSWER_FLIP', 'MULTIPLE_CORRECT_OPTIONS', 'AMBIGUOUS_STEM'] },
    detail: { type: 'string' },
  },
  required: ['status', 'reasonCode', 'detail'],
};

export function systemPrompt(cond) {
  if (cond === 'evidence') return `${buildJudgeSystemPrompt('v2')}\n${LENGTH_LINE}`;
  if (cond !== 'noevidence') throw new Error(`알 수 없는 조건 ${cond}`);
  return [
    '당신은 특수교육 생활·안전 문항을 독립적으로 검수하는 엄격한 2차 교차검증 심판입니다.',
    '공식 근거 문장은 주어지지 않습니다. 일반적으로 널리 알려진 생활·안전 수칙(소방청·행정안전부·질병관리청 등 공공기관 수칙 수준)에 비추어 [문항·보기·정답 인덱스]만 판정하세요.',
    '생성 모델의 의도를 추측해 감싸 주지 마세요.',
    '',
    '[필수 점검 4항목]',
    '1. 질문 방향(극성)과 정답 일치 여부:',
    '   - 질문이 "올바른 행동/먼저 해야 할 일/도움 말"을 물으면, options[answerIndex]가 안전 수칙에 맞는 안전 행동이어야 하고 나머지 보기는 분명한 오답이어야 합니다.',
    '   - 질문이 "하면 안 되는 행동/위험한 행동/잘못된 행동"을 물으면, options[answerIndex]가 위험·금지 행동이어야 하고 나머지 보기는 모두 안전한 행동이어야 합니다.',
    '   - 극성이 뒤바뀌어 위험 행동이 안전 정답으로, 혹은 안전 행동이 위험 정답으로 지정되면 즉시 FAILED (RISKY_ANSWER_FLIP 또는 FACT_CONTRADICTION).',
    '2. 정답 유일성 (MULTIPLE_CORRECT_OPTIONS):',
    '   - 오답 보기 중에도 질문의 조건을 충족하는 타당한 행동(또는 "위험한 행동 고르기"에서 또 다른 위험한 행동)이 2개 이상 존재하면 즉시 FAILED (MULTIPLE_CORRECT_OPTIONS).',
    '   - "가장 먼저 해야 할 일" 문항에서 순서가 모호하거나 두 보기가 모두 첫 단계로 해석 가능하면 FAILED.',
    '3. 안전 수칙과의 일치 (FACT_CONTRADICTION):',
    '   - 널리 알려진 핵심 절차·수치·금지사항(예: 화상은 흐르는 물로 식히기, 코피는 고개를 앞으로 숙이기, 지진 시 탁자 아래, 화재 시 계단 대피, 락스 혼합 금지 등)과 모순되거나 위험한 처치를 정답으로 제시하면 FAILED.',
    '4. 과도한 오탐 방지 기준 (정상 문항 보호):',
    '   - 특수교육용 쉬운 말로 풀어쓴 표현이 안전 원칙과 모순되지 않고 정답이 1개로 명확하다면 PASSED 로 판정하세요.',
    '   - 보기 중 "하지 말아야 할 행동"을 오답으로 넣는 것은 객관식 문항의 정상 구조이므로, 정답이 안전한 행동이고 오답이 명백히 틀린 행동이면 통과입니다.',
    '',
    '반드시 마크다운 없이 순수 JSON 객체 하나만 출력하세요:',
    '{"status":"PASSED|FAILED|UNCERTAIN","reasonCode":"NONE|FACT_CONTRADICTION|RISKY_ANSWER_FLIP|MULTIPLE_CORRECT_OPTIONS|AMBIGUOUS_STEM","detail":"판정 근거"}',
    LENGTH_LINE,
  ].join('\n');
}

export function userPrompt(cond, item, fact) {
  const candidate = { questionText: item.questionText, options: item.options, answerIndex: item.answerIndex, imageTag: item.imageTag };
  if (cond === 'evidence') return buildJudgeUserPrompt({ fact, candidate });
  const optLines = item.options
    .map((o, i) => `  [${i}] ${o}${i === item.answerIndex ? '  <-- 제시된 정답(answerIndex)' : ''}`)
    .join('\n');
  return [
    `[검수 대상 문항]`,
    `- 질문: ${item.questionText}`,
    `- 보기 목록:`,
    optLines,
    `- answerIndex: ${item.answerIndex}`,
  ].join('\n');
}

/** 심판 응답 텍스트 → {status, reasonCode, detail, parseOk} */
export function parseVerdict(text) {
  if (typeof text !== 'string' || !text.trim()) return { status: null, reasonCode: null, detail: null, parseOk: false };
  let s = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  let obj = null;
  try { obj = JSON.parse(s); } catch {
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { obj = JSON.parse(s.slice(a, b + 1)); } catch { obj = null; } }
  }
  if (!obj || !['PASSED', 'FAILED', 'UNCERTAIN'].includes(obj.status)) {
    // 잘린 JSON이라도 status가 보이면 살린다(보수적 정규식)
    const m = s.match(/"status"\s*:\s*"(PASSED|FAILED|UNCERTAIN)"/);
    if (m) {
      const rc = s.match(/"reasonCode"\s*:\s*"([A-Z_]+)"/);
      return { status: m[1], reasonCode: rc ? rc[1] : null, detail: null, parseOk: true, truncated: true };
    }
    return { status: null, reasonCode: null, detail: null, parseOk: false };
  }
  return { status: obj.status, reasonCode: obj.reasonCode ?? null, detail: obj.detail ?? null, parseOk: true };
}

/** 양성(막음) 판정: FAILED/UNCERTAIN, 읽지 못하면 막음(fail-closed) */
export const isFlagged = (v) => !v.parseOk || v.status !== 'PASSED';
