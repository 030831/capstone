package kr.neulbom.api.item;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 틀린 값에 "가능한 이유"를 붙이는 규칙. DB·스프링을 쓰지 않는 순수 함수입니다(같은 입력이면 항상 같은 결과).
 * <p>한 값이 여러 실수에서 똑같이 나올 수 있으므로(예: 2×3 문항의 5는 "2+3"이기도 하고 "6보다 하나 덜 센 값"이기도 함)
 * 맞는 이유를 <b>모두</b> 우선순위 순서로 돌려줍니다. 목록의 첫 번째를 대표 이유로 DB(error_code)에 저장합니다.
 * 어느 규칙에도 맞지 않으면 {@link ErrorReason#UNCLASSIFIED} 하나만 들어 있습니다.
 * <p>이 결과는 "학생이 이런 실수를 했다"는 판정이 아닙니다. 같은 값이 나올 수 있는 이유를 알려 줄 뿐입니다.
 */
public final class ErrorReasonRules {

    /** 문항 종류 중 "하나씩 세는 문제". 우선순위가 다릅니다. */
    static final String KIND_COUNT = "count";

    private static final Pattern NUMBER = Pattern.compile("\\d+");

    private ErrorReasonRules() {
    }

    /**
     * 틀린 값 v 의 가능한 이유를 모두 돌려줍니다.
     *
     * @param slot         빈칸 자리: m(한 묶음의 수), g(묶음 수), b(전체 수)
     * @param kind         문항 종류(count, mul, build, table)
     * @param m            한 묶음의 수
     * @param g            묶음 수
     * @param extraNumbers 문제에 나오지만 풀이에 쓰지 않는 수(예: "손님은 2명" → 2). 없으면 빈 목록
     * @param v            학생이 고르거나 적은 값
     * @return 맞는 이유 목록(우선순위 순). 맞는 것이 없으면 [UNCLASSIFIED]. v 가 정답이면 빈 목록(틀린 값이 아니므로)
     */
    public static List<ErrorReason> reasonsFor(String slot, String kind, int m, int g, List<Integer> extraNumbers, int v) {
        if (v == answerOf(slot, m, g)) {
            return List.of();
        }
        List<ErrorReason> reasons = switch (slot) {
            case ItemBlank.SLOT_TOTAL -> totalReasons(kind, m, g, extraNumbers, v);
            case ItemBlank.SLOT_PER_GROUP -> factorReasons(m, g, m, g, extraNumbers, v);
            default -> factorReasons(g, m, m, g, extraNumbers, v); // 자리 g
        };
        return reasons.isEmpty() ? List.of(ErrorReason.UNCLASSIFIED) : List.copyOf(reasons);
    }

    /** 문항의 빈칸 하나에 대해 부르는 편의 메서드. 문항의 m, g, 종류, 쓰지 않는 수를 꺼내 위 함수를 부릅니다. */
    public static List<ErrorReason> reasonsFor(ItemBlank blank, int v) {
        Item item = blank.getItem();
        if (item.isSafety() || ItemBlank.SLOT_CHOICE.equals(blank.getSlot())) {
            return blank.isCorrect(v) ? List.of() : List.of(ErrorReason.UNCLASSIFIED);
        }
        return reasonsFor(blank.getSlot(), item.getKind(), item.getPerGroup(), item.getGroupCount(),
                extraNumbersOf(item.getDistractorNote()), v);
    }

    /**
     * distractor_note 에서 숫자만 뽑습니다. "2명" → [2], "9천 원" → [9], null → [].
     * "9천"의 천(1000) 같은 단위는 셈하지 않습니다. 학생이 종이나 보기에서 실제로 볼 수 있는 숫자는 "9"이기 때문입니다.
     */
    public static List<Integer> extraNumbersOf(String distractorNote) {
        List<Integer> numbers = new ArrayList<>();
        if (distractorNote == null) {
            return numbers;
        }
        Matcher matcher = NUMBER.matcher(distractorNote);
        while (matcher.find()) {
            numbers.add(Integer.parseInt(matcher.group()));
        }
        return numbers;
    }

    /**
     * 자리 b(전체 수). 정답은 m × g.
     * <p>우선순위 가정(검증된 사실이 아니라 설계상의 가정입니다):
     * <ul>
     *   <li>세는 문제(count)에서는 하나씩 세다가 하나를 빠뜨리거나 두 번 세는 실수가 가장 그럴듯하다고 보고
     *       COUNT_OFF_BY_ONE 을 맨 앞에 둡니다.</li>
     *   <li>그 밖의 문제(식으로 푸는 문제)에서는 곱하기와 더하기를 헷갈리는 실수가 가장 그럴듯하다고 보고
     *       ADDED_INSTEAD 를 맨 앞에 둡니다. COUNT_OFF_BY_ONE 은 뒤로 갑니다.</li>
     *   <li>COUNT_OFF_BY_TWO 는 세는 문제에서도 맨 뒤입니다. 한 묶음이 2개인 문항에서는 "둘을 덜 센 값"과
     *       "묶음 하나를 덜 센 값"이 같은 수가 되는데, 그때는 묶음으로 설명하는 쪽을 대표로 둡니다
     *       (예: 2개씩 6묶음의 10 → 대표 ONE_GROUP_LESS. 목록에는 COUNT_OFF_BY_TWO 도 함께 들어 있습니다).</li>
     * </ul>
     */
    private static List<ErrorReason> totalReasons(String kind, int m, int g, List<Integer> extras, int v) {
        int answer = m * g;
        List<ErrorReason> found = new ArrayList<>();
        boolean countKind = KIND_COUNT.equals(kind);

        if (countKind && Math.abs(v - answer) == 1) {
            found.add(ErrorReason.COUNT_OFF_BY_ONE);
        }
        if (v == m + g) {
            found.add(ErrorReason.ADDED_INSTEAD);
        }
        if (m * (g - 1) > 0 && v == m * (g - 1)) {
            found.add(ErrorReason.ONE_GROUP_LESS);
        }
        if (v == m * (g + 1)) {
            found.add(ErrorReason.ONE_GROUP_MORE);
        }
        if (m * (g - 2) > 0 && v == m * (g - 2)) {
            found.add(ErrorReason.TWO_GROUPS_LESS);
        }
        if (v == m * (g + 2)) {
            found.add(ErrorReason.TWO_GROUPS_MORE);
        }
        if (v == m) {
            found.add(ErrorReason.PER_GROUP_ONLY);
        }
        if (v == g) {
            found.add(ErrorReason.GROUP_COUNT_ONLY);
        }
        for (int n : extras) {
            if (v == m * n || v == g * n || v == answer + n) {
                found.add(ErrorReason.USED_EXTRA_NUMBER);
                break;
            }
        }
        if (v == (m + 1) * g || v == (m - 1) * g) {
            found.add(ErrorReason.NEIGHBOR_TIMES);
        }
        if (!countKind && Math.abs(v - answer) == 1) {
            found.add(ErrorReason.COUNT_OFF_BY_ONE);
        }
        if (Math.abs(v - answer) == 2) {
            found.add(ErrorReason.COUNT_OFF_BY_TWO);
        }
        return found;
    }

    /**
     * 자리 m 또는 g(곱하는 두 수 중 하나). 순서: 바꿔 씀 → 쓰지 않는 수 → 전체 수 → 하나 차이.
     *
     * @param answer 이 자리의 정답(자리 m 이면 m, 자리 g 이면 g)
     * @param other  다른 자리의 수(자리 m 이면 g, 자리 g 이면 m)
     */
    private static List<ErrorReason> factorReasons(int answer, int other, int m, int g, List<Integer> extras, int v) {
        List<ErrorReason> found = new ArrayList<>();
        if (v == other) {
            found.add(ErrorReason.SWAPPED_FACTORS);
        }
        if (extras.contains(v)) {
            found.add(ErrorReason.USED_EXTRA_NUMBER);
        }
        if (v == m * g) {
            found.add(ErrorReason.PRODUCT_AS_FACTOR);
        }
        if (Math.abs(v - answer) == 1) {
            found.add(ErrorReason.NEAR_VALUE);
        }
        return found;
    }

    /** 자리의 정답. 알 수 없는 자리면 예외(데이터가 잘못된 것이므로 숨기지 않습니다). */
    private static int answerOf(String slot, int m, int g) {
        return switch (slot) {
            case ItemBlank.SLOT_PER_GROUP -> m;
            case ItemBlank.SLOT_GROUP_COUNT -> g;
            case ItemBlank.SLOT_TOTAL -> m * g;
            default -> throw new IllegalArgumentException("알 수 없는 빈칸 자리입니다: " + slot);
        };
    }
}
