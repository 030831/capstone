package kr.neulbom.api.learning;

import java.util.List;
import java.util.function.Predicate;

/**
 * 회차 요약 API(GET /api/teacher/sessions/{sessionId}/summary)의 응답 모양. 교사용입니다.
 * <p>요약은 판정이 아니라 기록을 센 수와 사실 문장입니다. 비율·점수·등급은 만들지 않습니다.
 */
public final class SummaryDtos {

    private SummaryDtos() {
    }

    /** 모든 요약 응답 끝에 붙이는 안내 문장. */
    public static final String NOTICE =
            "이번 활동에 관한 기록입니다. 이 기록만으로 곱셈 능력이나 다음 단계로 넘어갈지를 판정하지 않습니다.";

    public record SummaryResponse(long sessionId, Medium medium, SessionStatus status, SummaryFacts facts,
            List<SummarySentence> sentences, String notice) {
    }

    /**
     * 요약 문장 하나.
     *
     * @param kind       문장 종류
     * @param text       문장
     * @param itemLabels 근거 문항 번호(회차 전체를 센 문장이면 센 문항 전부, 문항을 세지 않는 문장이면 빈 목록)
     * @param numbers    문장에 쓰인 수(나온 순서대로). 문항 번호 안의 숫자("가2"의 2)는 넣지 않습니다
     */
    public record SummarySentence(SentenceKind kind, String text, List<String> itemLabels, List<Integer> numbers) {

        public SummarySentence {
            itemLabels = List.copyOf(itemLabels);
            numbers = List.copyOf(numbers);
        }
    }

    /** 요약 문장의 종류. 화면은 이 값으로 아이콘이나 순서를 고를 수 있습니다. */
    public enum SentenceKind {
        /** 맞힌 문항 수 등 결과를 센 문장 */
        RESULT,
        /** 사람의 도움: 혼자 풂으로 기록됨 */
        SUPPORT_INDEPENDENT,
        /** 사람의 도움: 말로 안내함으로 기록됨 */
        SUPPORT_VERBAL,
        /** 사람의 도움: 시범을 보임으로 기록됨 */
        SUPPORT_MODELED,
        /** 사람의 도움 여부가 기록되지 않음(혼자 푼 것이 아님) */
        SUPPORT_NOT_OBSERVED,
        /** (태블릿만) 화면 도움말이 열린 문항 */
        SCREEN_HINT,
        /** (태블릿만) 그림을 누른 횟수 */
        SCREEN_TAP,
        /** (종이만) 화면 기록이 없다는 안내 */
        SCREEN_NOT_APPLICABLE,
        /** 틀린 값과 그 값이 나올 수 있는 대표 이유 */
        WRONG_VALUE,
        /** 학생의 돌아보기 */
        SELF_REPORT
    }

    /**
     * 회차의 기록을 센 수. 해당 없는 값은 0 이 아니라 null 입니다.
     * <ul>
     *   <li>incorrectCount, notEnteredCount: 종이 회차만(태블릿은 null)</li>
     *   <li>inProgressCount: 태블릿은 아직 다 맞히지 않은 문항, 종이는 빈칸 일부만 적었고 적은 값은 모두 맞은 문항</li>
     *   <li>wrongCountTotal, hintOpenedItemCount, tappedItemCount: 태블릿 회차만(종이는 null)</li>
     *   <li>notObservedCount: 사람의 도움이 기록되지 않은 문항. "혼자 풂"으로 세지 않습니다</li>
     * </ul>
     */
    public record SummaryFacts(int itemCount, int correctCount, Integer incorrectCount, Integer notEnteredCount,
            int inProgressCount, int independentCount, int verbalCount, int modeledCount, int notObservedCount,
            Integer wrongCountTotal, Integer hintOpenedItemCount, Integer tappedItemCount, SelfReport selfReport) {

        /** 회차의 기록만 보고 셉니다(순수 함수). 요약 문장을 만들 때와 숫자를 대조할 때 같은 함수를 씁니다. */
        public static SummaryFacts of(SessionRecord record) {
            List<SessionRecord.ItemRecord> items = record.items();
            boolean paper = record.isPaper();
            int correct = count(items, SessionRecord.ItemRecord::isCorrect);
            Integer incorrect = null;
            Integer notEntered = null;
            int inProgress;
            if (paper) {
                incorrect = count(items, i -> i.status() == ItemResultStatus.INCORRECT);
                notEntered = count(items, i -> i.status() == ItemResultStatus.IN_PROGRESS && !i.paperWritten());
                inProgress = count(items, i -> i.status() == ItemResultStatus.IN_PROGRESS && i.paperWritten());
            } else {
                inProgress = count(items, i -> i.status() == ItemResultStatus.IN_PROGRESS);
            }
            Integer wrongTotal = paper ? null : items.stream().mapToInt(SessionRecord.ItemRecord::wrongCount).sum();
            Integer hintItems = paper ? null : count(items, SessionRecord.ItemRecord::hintOpened);
            Integer tappedItems = paper ? null : count(items, i -> i.tapCount() > 0);
            return new SummaryFacts(items.size(), correct, incorrect, notEntered, inProgress,
                    countLevel(items, SupportLevel.INDEPENDENT), countLevel(items, SupportLevel.VERBAL),
                    countLevel(items, SupportLevel.MODELED), countLevel(items, SupportLevel.NOT_OBSERVED),
                    wrongTotal, hintItems, tappedItems, record.selfReport());
        }

        private static int countLevel(List<SessionRecord.ItemRecord> items, SupportLevel level) {
            return count(items, i -> i.supportLevel() == level);
        }

        private static int count(List<SessionRecord.ItemRecord> items,
                Predicate<SessionRecord.ItemRecord> test) {
            return (int) items.stream().filter(test).count();
        }
    }
}
