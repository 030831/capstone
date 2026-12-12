// 문항 한 개를 화면에 그릴 때 쓰는 순수 함수(활동 미리보기와 종이 활동지가 함께 씁니다).
// React 를 쓰지 않으므로 node --test 로 확인합니다(tests/teacherapp-activities.test.mjs, teacherapp-print.test.mjs).
import { answerFormula } from '../labels.js';
import { mathEquationModel } from '../../student/logic.js';

/** 안전 문항 보기 번호 기호. 보기는 많아야 8개입니다. */
export const OPTION_MARKS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

/** 보기 번호(0부터)의 기호: 0 → ①. 8번째를 넘으면 "(9)"처럼 씁니다. 숫자가 아니면 빈 글. */
export function optionMark(index) {
  const i = Number(index);
  if (index == null || index === '' || !Number.isInteger(i) || i < 0) return '';
  return OPTION_MARKS[i] ?? `(${i + 1})`;
}

/** 안전 문항인지: kind 가 safety 이거나 그림 종류가 safety. */
export function isSafetyItem(item) {
  return item?.kind === 'safety' || item?.picture?.pic === 'safety';
}

const EMPTY_STATE = Object.freeze({
  solvedValues: [],
  done: false,
  currentBlank: -1,
  selected: null,
});

/**
 * 수학 문항의 식(빈칸은 비워 둔 채): [{ type: 'text'|'num'|'op'|'unit'|'blank', value, index? }].
 * 학생 화면과 같은 규칙(student/logic.js mathEquationModel)을 씁니다. 안전 문항이면 빈 목록.
 */
export function equationTokens(item) {
  if (!item || isSafetyItem(item) || !item.picture) return [];
  return mathEquationModel(item, EMPTY_STATE).tokens;
}

/** 식에 들어 있는 빈칸 수(종이 활동지의 답 칸 수). 안전 문항은 보기 번호 칸 하나. */
export function answerBoxCount(item) {
  if (!item) return 0;
  if (isSafetyItem(item)) return 1;
  const fromTokens = equationTokens(item).filter((t) => t.type === 'blank').length;
  return fromTokens || (item.blanks || []).length;
}

/**
 * 빈칸마다 보기 목록. 안전 문항(optionLabels 가 있음)은 값 = 보기 번호(0부터), 글 = 보기 문장.
 * 수학은 값 = 글 = 수. isAnswer 는 교사용 정답 표시.
 * → [{ seq, slot, answer, options: [{ value, label, mark, isAnswer }] }]
 */
export function blankChoices(item) {
  return [...(item?.blanks || [])]
    .sort((a, b) => a.seq - b.seq)
    .map((b) => {
      const labels = Array.isArray(b.optionLabels) ? b.optionLabels : null;
      const options = labels
        ? labels.map((label, i) => ({
            value: i,
            label,
            mark: optionMark(i),
            isAnswer: i === b.answer,
          }))
        : (b.options || []).map((v) => ({
            value: v,
            label: String(v),
            mark: '',
            isAnswer: v === b.answer,
          }));
      return { seq: b.seq, slot: b.slot, answer: b.answer, options };
    });
}

/** 교사용 정답 한 줄: "정답 2 × 6 = 12" 또는 "정답 보기 ② 젖은 수건으로 코와 입을 막는다". */
export function answerText(item) {
  if (!item) return '';
  if (isSafetyItem(item)) {
    const hit = blankChoices(item)[0]?.options.find((o) => o.isAnswer);
    return hit ? `정답 보기 ${hit.mark} ${hit.label}` : '';
  }
  const formula = answerFormula(item);
  return formula ? `정답 ${formula}` : '';
}
