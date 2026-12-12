package kr.neulbom.api.learning;

/**
 * 문항 결과.
 * <ul>
 *   <li>IN_PROGRESS: 아직 다 맞히지 않음(종이 회차에서는 하나도 안 적었거나, 일부만 적었고 적은 것은 다 맞음)</li>
 *   <li>CORRECT: 모든 빈칸을 맞힘</li>
 *   <li>INCORRECT: 종이 회차에서 적은 값 중 틀린 것이 있음. 태블릿(WEB) 회차는 틀려도 계속 풀 수 있으므로 이 상태가 되지 않습니다.</li>
 * </ul>
 */
public enum ItemResultStatus {
    IN_PROGRESS, CORRECT, INCORRECT
}
