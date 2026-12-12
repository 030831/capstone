// 학생 미러링 드로어의 순수 규칙(React 를 쓰지 않으므로 node --test 로 확인: tests/teacherapp-live.test.mjs).
// 서버 /students/{id}/live 는 문항 본문 없이 "지금 푸는 문항의 상태"만 준다. 문항 본문은 교사용 문항 목록(itemSetItems)에서 받고,
// 여기서 둘을 합쳐 학생이 태블릿에서 보는 화면(줄어든 보기·강조된 보기·식)을 다시 만든다. 정답은 어디에도 표시하지 않는다.
import { mathEquationModel } from '../../student/logic.js';
import { blankChoices, isSafetyItem } from '../activities/itemShape.js';

export const PROMPT_STAGES = Object.freeze(['none', 'narrow', 'highlight_last']);

/** 서버가 준 단계가 올바르면 그대로, 아니면 틀린 보기 수에서 같은 규칙으로 계산(학생 앱 visualPromptStage 와 같다). */
export function resolvePromptStage(given, optionCount, triedCount) {
  if (PROMPT_STAGES.includes(given)) return given;
  if (triedCount <= 0) return 'none';
  return optionCount - triedCount === 1 ? 'highlight_last' : 'narrow';
}

/** 단계 배지: { text, tone } | null */
export function stageBadge(stage, safety, triedCount) {
  if (safety) {
    if (stage === 'narrow') return { text: '1단계 · 보기 줄임', tone: 'water' };
    if (stage === 'highlight_last') return { text: '2단계 · 남은 보기 강조', tone: 'plum' };
    return null;
  }
  // 수학 문항은 보기를 강조하지 않고 틀린 보기만 흐려진다.
  return triedCount > 0 ? { text: `틀린 보기 ${triedCount}개 흐려짐`, tone: 'water' } : null;
}

/**
 * 문항 본문(item) + 서버가 준 지금 상태(current) → 화면 모양.
 *  → {
 *      safety, label, text, picture, factId, role,
 *      tokens: 수학 식 조각(안전이면 []),
 *      slotLabel: 빈칸이 여럿일 때 지금 빈칸의 이름(없으면 ''),
 *      options: [{ value, label, mark, state: 'normal'|'tried'|'cue' }],
 *      promptStage, triedCount, hintOpened, wrongCount,
 *    }
 */
export function mirrorModel(item, current) {
  if (!item) return null;
  const safety = isSafetyItem(item);
  const blanks = blankChoices(item);
  const idx = Math.min(Math.max(Number(current?.currentBlank) || 0, 0), Math.max(blanks.length - 1, 0));
  const blank = blanks[idx];
  const triedRaw = current?.triedByBlank?.[String(idx)] ?? current?.triedByBlank?.[idx] ?? [];
  const tried = new Set((Array.isArray(triedRaw) ? triedRaw : []).map(String));
  const options = (blank?.options || []).map((o) => ({
    value: o.value,
    label: o.label,
    mark: o.mark,
    state: tried.has(String(o.value)) ? 'tried' : 'normal',
  }));
  const triedCount = options.filter((o) => o.state === 'tried').length;
  const stage = resolvePromptStage(current?.promptStage, options.length, triedCount);
  if (safety && stage === 'highlight_last') {
    const rest = options.filter((o) => o.state !== 'tried');
    if (rest.length === 1) rest[0].state = 'cue';
  }

  let tokens = [];
  if (!safety && item.picture) {
    // 앞 빈칸은 이미 맞힌 것이므로 그 값(= 정답)을 채워서 학생 화면과 같게 그린다.
    const solvedValues = blanks.slice(0, idx).map((b) => b.answer);
    tokens = mathEquationModel(item, { solvedValues, done: false, currentBlank: idx, selected: null }).tokens;
  }
  return {
    safety,
    label: item.label,
    text: item.text,
    picture: item.picture || {},
    factId: item.factId || null,
    role: item.role || null,
    tokens,
    slotLabel: blanks.length > 1 ? blank?.slot || '' : '',
    options,
    promptStage: stage,
    triedCount,
    hintOpened: current?.hintOpened === true,
    wrongCount: Number(current?.wrongCount) || 0,
  };
}

/** 드로어 맨 위 한 줄 설명용: 활동 이름 + 몇 번째 문항 */
export function positionText(session) {
  if (!session || !session.itemCount) return '';
  const n = Math.min(Math.max(Number(session.currentIndex) + 1, 1), session.itemCount);
  return `${session.itemCount}문항 중 ${n}번째`;
}

/** 메모 글자 수 한 줄: "37 / 200자" */
export const NOTE_MAX = 200;
export function noteCounter(text) {
  return `${[...String(text ?? '')].length} / ${NOTE_MAX}자`;
}

/** 저장해도 되는 메모인지: 앞뒤 공백을 뺀 길이 1~200 */
export function noteReady(text) {
  const n = [...String(text ?? '').trim()].length;
  return n >= 1 && n <= NOTE_MAX;
}

/** 서버 메모 시각 → "오후 2:05" (오늘이면) 또는 "12월 8일 오후 2:05" */
export function noteTime(iso, now = new Date()) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const fmt = { timeZone: 'Asia/Seoul' };
  const clock = d.toLocaleTimeString('ko-KR', { ...fmt, hour: 'numeric', minute: '2-digit' });
  const day = (x) => x.toLocaleDateString('ko-KR', { ...fmt, year: 'numeric', month: 'numeric', day: 'numeric' });
  if (day(d) === day(now)) return clock;
  return `${d.toLocaleDateString('ko-KR', { ...fmt, month: 'long', day: 'numeric' })} ${clock}`;
}
