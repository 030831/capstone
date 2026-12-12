package kr.neulbom.api.item.seed;

import java.util.ArrayList;
import java.util.List;
import kr.neulbom.api.item.seed.SeedRecords.SeedBlank;
import kr.neulbom.api.item.seed.SeedRecords.SeedItem;

/**
 * 문항을 DB 에 넣기 전에 정답을 코드로 다시 계산해 대조합니다. 하나라도 틀리면 예외를 던져 서버 시작을 멈춥니다.
 * <ul>
 *   <li>slot m 의 정답 = 한 묶음의 수(perGroup)</li>
 *   <li>slot g 의 정답 = 묶음 수(groups)</li>
 *   <li>slot b 의 정답 = perGroup × groups</li>
 *   <li>보기에 정답이 정확히 1번 들어 있어야 함</li>
 *   <li>도움말은 1개이거나 빈칸 수와 같아야 함(빈칸마다 도움말을 찾을 수 있도록)</li>
 * </ul>
 */
public final class ItemSeedValidator {

    private ItemSeedValidator() {
    }

    public static void validate(List<SeedItem> items) {
        List<String> problems = new ArrayList<>();
        for (SeedItem item : items) {
            String where = item.set() + (item.variant() ? "(변형)" : "") + (item.dan() != null ? "/" + item.dan() + "단" : "")
                    + " " + item.no();
            if (item.blanks() == null || item.blanks().isEmpty()) {
                problems.add(where + ": 빈칸이 없습니다");
                continue;
            }
            for (int i = 0; i < item.blanks().size(); i++) {
                SeedBlank blank = item.blanks().get(i);
                Integer expected = expectedAnswer(item, blank.slot());
                if (expected == null) {
                    problems.add(where + " 빈칸" + i + ": 알 수 없는 slot '" + blank.slot() + "'");
                } else if (blank.ans() != expected) {
                    problems.add(where + " 빈칸" + i + ": 정답 " + blank.ans() + " ≠ 다시 계산한 값 " + expected);
                }
                long answerCount = blank.opts() == null ? 0 : blank.opts().stream().filter(v -> v == blank.ans()).count();
                if (answerCount != 1) {
                    problems.add(where + " 빈칸" + i + ": 보기에 정답이 " + answerCount + "번 있습니다(1번이어야 함)");
                }
            }
            int helpCount = item.help() == null ? 0 : item.help().size();
            if (helpCount != 1 && helpCount != item.blanks().size()) {
                problems.add(where + ": 도움말 " + helpCount + "개(1개 또는 빈칸 수 " + item.blanks().size() + "개여야 함)");
            }
        }
        if (!problems.isEmpty()) {
            throw new IllegalStateException("문항 데이터 검증 실패 " + problems.size() + "건:\n" + String.join("\n", problems));
        }
    }

    /** slot 에 맞는 정답을 문항의 수로 다시 계산합니다. 모르는 slot 이면 null. */
    static Integer expectedAnswer(SeedItem item, String slot) {
        if (slot == null) {
            return null;
        }
        return switch (slot) {
            case "m" -> item.perGroup();
            case "g" -> item.groups();
            case "b" -> item.perGroup() * item.groups();
            default -> null;
        };
    }
}
