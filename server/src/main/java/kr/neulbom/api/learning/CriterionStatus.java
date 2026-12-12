package kr.neulbom.api.learning;

/**
 * 기록이 교사가 정한 기준에 닿았는지(판정이 아니라 기준과 기록을 견준 결과).
 * <ul>
 *   <li>NO_CRITERION: 기준을 정하지 않음</li>
 *   <li>NOT_ENOUGH_SESSIONS: 마친 회차가 "몇 번 이어서"보다 적어 아직 볼 수 없음</li>
 *   <li>MET: 가장 최근에 마친 회차부터 거꾸로 "몇 번 이어서"만큼이 모두 "몇 문항 이상"</li>
 *   <li>NOT_MET: 그 밖</li>
 * </ul>
 */
public enum CriterionStatus {
    NO_CRITERION, NOT_ENOUGH_SESSIONS, MET, NOT_MET
}
