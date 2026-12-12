package kr.neulbom.api.learning;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

/**
 * 교사가 정한 기준에 기록이 닿았는지 계산하는 규칙(순수 함수). DB·스프링을 쓰지 않습니다.
 * <ul>
 *   <li>마친 회차만 셉니다(진행 중인 회차는 뺌). 태블릿·종이 회차를 함께, 마친 시각 순서로 셉니다.</li>
 *   <li>회차마다 기준의 basis 로 센 값(countedValue)이 minItems 이상인지 봅니다.</li>
 *   <li>가장 최근에 마친 회차부터 거꾸로 consecutiveSessions 개가 모두 minItems 이상이면 MET 입니다.</li>
 * </ul>
 * 문장(criterionText, statusText)은 "숙달·통과·미달" 같은 판정 낱말 없이, 기준과 센 수만 말합니다.
 */
public final class CriterionRules {

    private CriterionRules() {
    }

    /** 교사가 정한 기준. reviewIntervalDays 는 복습 간격(없으면 null)이고 판정 계산에는 쓰지 않습니다. */
    public record Criterion(CriterionBasis basis, int minItems, int consecutiveSessions, Integer reviewIntervalDays) {
    }

    /** 회차 하나에서 센 값(진행 중인 회차도 넘겨도 됩니다. 규칙이 뺍니다). */
    public record SessionCounts(long sessionId, Medium medium, SessionStatus status, Instant completedAt,
            int correctCount, int independentCorrectCount) {
    }

    /** 마친 회차 하나와 기준으로 센 값. 기준이 없으면 countedValue, meetsMinItems 는 null. */
    public record CountedSession(long sessionId, Medium medium, Instant completedAt, int correctCount,
            int independentCorrectCount, Integer countedValue, Boolean meetsMinItems) {
    }

    /** 계산 결과. 기준이 없으면 criterionText 는 null. */
    public record Evaluation(CriterionStatus status, List<CountedSession> completedSessions, String criterionText,
            String statusText) {
    }

    /**
     * @param criterion 교사가 정한 기준(없으면 null)
     * @param itemCount 그 묶음의 문항 수(기준 문장에 씀)
     * @param sessions  그 활동의 회차들(순서 상관없음)
     */
    public static Evaluation evaluate(Criterion criterion, int itemCount, List<SessionCounts> sessions) {
        List<SessionCounts> completed = sessions.stream()
                .filter(s -> s.status() == SessionStatus.COMPLETED && s.completedAt() != null)
                .sorted(Comparator.comparing(SessionCounts::completedAt).thenComparingLong(SessionCounts::sessionId))
                .toList();

        if (criterion == null) {
            List<CountedSession> rows = completed.stream()
                    .map(s -> new CountedSession(s.sessionId(), s.medium(), s.completedAt(), s.correctCount(),
                            s.independentCorrectCount(), null, null))
                    .toList();
            return new Evaluation(CriterionStatus.NO_CRITERION, rows, null, "정한 기준이 없습니다.");
        }

        List<CountedSession> rows = completed.stream()
                .map(s -> {
                    int value = countedValue(criterion.basis(), s);
                    return new CountedSession(s.sessionId(), s.medium(), s.completedAt(), s.correctCount(),
                            s.independentCorrectCount(), value, value >= criterion.minItems());
                })
                .toList();
        String criterionText = criterionText(criterion, itemCount);
        int k = criterion.consecutiveSessions();

        if (rows.size() < k) {
            String have = rows.isEmpty() ? "마친 회차가 없어" : "마친 회차가 " + rows.size() + "번이라";
            return new Evaluation(CriterionStatus.NOT_ENOUGH_SESSIONS, rows, criterionText,
                    have + " 아직 볼 수 없습니다(" + k + "번 필요).");
        }

        List<CountedSession> recent = rows.subList(rows.size() - k, rows.size()); // 오래된 것 → 최근
        String values = recent.stream().map(r -> r.countedValue() + "문항").collect(Collectors.joining(", "));
        String recentWord = k == 1 ? "최근 회차가 " : "최근 " + k + "회차가 ";
        boolean allMeet = recent.stream().allMatch(CountedSession::meetsMinItems);
        if (allMeet) {
            return new Evaluation(CriterionStatus.MET, rows, criterionText,
                    recentWord + KoreanText.by(values) + " 선생님이 정한 기준에 닿았습니다.");
        }

        CountedSession latest = recent.get(recent.size() - 1);
        String limit = "기준(" + criterion.minItems() + "문항 이상)";
        String statusText;
        if (!latest.meetsMinItems()) {
            statusText = "최근 회차가 " + KoreanText.by(latest.countedValue() + "문항") + " " + limit + "에 닿지 않았습니다.";
        } else { // 최근 회차는 닿았지만 그 앞에서 이어짐이 끊김
            statusText = recentWord + KoreanText.by(values) + " " + limit + "에 닿은 회차가 " + k + "번 이어지지 않았습니다.";
        }
        return new Evaluation(CriterionStatus.NOT_MET, rows, criterionText, statusText);
    }

    /** basis 로 센 값: CORRECT 는 맞힌 문항 수, INDEPENDENT_CORRECT 는 맞혔고 "혼자 풂"으로 기록된 문항 수. */
    static int countedValue(CriterionBasis basis, SessionCounts s) {
        return basis == CriterionBasis.CORRECT ? s.correctCount() : s.independentCorrectCount();
    }

    /** "7문항 중 6문항 이상을 혼자 맞힌 회차가 2번 이어지면 닿은 것으로 봅니다." */
    static String criterionText(Criterion c, int itemCount) {
        String what = c.basis() == CriterionBasis.CORRECT ? "맞힌" : "혼자 맞힌";
        String repeat = c.consecutiveSessions() == 1 ? "1번 있으면" : c.consecutiveSessions() + "번 이어지면";
        return itemCount + "문항 중 " + c.minItems() + "문항 이상을 " + what + " 회차가 " + repeat + " 닿은 것으로 봅니다.";
    }
}
