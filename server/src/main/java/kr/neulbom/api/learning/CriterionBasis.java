package kr.neulbom.api.learning;

/**
 * 기준에서 무엇을 셀지(교사가 고름).
 * <ul>
 *   <li>CORRECT: 맞힌 문항 수</li>
 *   <li>INDEPENDENT_CORRECT: 맞혔고 사람의 도움이 "혼자 풂"(INDEPENDENT)으로 기록된 문항 수.
 *       "기록 없음"(NOT_OBSERVED)은 혼자 푼 것이 아니므로 세지 않습니다.</li>
 * </ul>
 */
public enum CriterionBasis {
    CORRECT, INDEPENDENT_CORRECT
}
