package kr.neulbom.api.learning;

/**
 * 교사가 관찰한 사람의 도움 정도. 화면 도움말(hint_opened)과는 다른 정보입니다.
 * <ul>
 *   <li>NOT_OBSERVED: 관찰 기록 없음(기본). "혼자 풂"으로 세지 않습니다.</li>
 *   <li>INDEPENDENT: 혼자 풂</li>
 *   <li>VERBAL: 말로 안내함</li>
 *   <li>MODELED: 시범을 보임</li>
 * </ul>
 */
public enum SupportLevel {
    NOT_OBSERVED, INDEPENDENT, VERBAL, MODELED
}
