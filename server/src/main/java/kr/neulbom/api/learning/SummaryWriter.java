package kr.neulbom.api.learning;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import kr.neulbom.api.item.ErrorReason;
import kr.neulbom.api.learning.SessionRecord.ItemRecord;
import kr.neulbom.api.learning.SessionRecord.WrongValue;
import kr.neulbom.api.learning.SummaryDtos.SentenceKind;
import kr.neulbom.api.learning.SummaryDtos.SummaryFacts;
import kr.neulbom.api.learning.SummaryDtos.SummarySentence;

/**
 * 회차의 기록으로 요약 문장을 만드는 규칙(순수 함수). DB·스프링을 쓰지 않고, 같은 기록이면 항상 같은 문장이 나옵니다.
 * <p>문장은 기록된 사실만 말합니다. 학생의 수준·능력·원인을 판단하지 않고, 비율·점수·평가 낱말을 쓰지 않습니다.
 * "기록 없음"(NOT_OBSERVED)은 "혼자 풂"으로 쓰지 않습니다.
 * <p>문장마다 근거 문항(itemLabels)과 문장에 쓴 수(numbers)를 붙입니다. 서버는 내보내기 전에
 * {@link SummaryChecker} 로 수를 다시 대조합니다.
 *
 * <p>선택형(생활·안전) 문항의 틀린 값은 숫자 대신 보기 문장으로 씁니다({@link #choiceWrongText}).
 *
 * <p>문장 순서: 결과 → 사람의 도움(혼자 풂·말로 안내함·시범을 보임·기록 없음) → 화면 도움말 → 그림 누른 횟수
 * → (종이) 화면 기록 해당 없음 → 틀린 값 → 학생의 돌아보기.
 */
public final class SummaryWriter {

    /** 이어진 번호를 "가4~가7"처럼 묶는 최소 길이. 둘만 이어지면 "가1, 가2"처럼 쉼표가 더 읽기 쉽습니다. */
    static final int MIN_RANGE_LENGTH = 3;

    /** 요약 문장에 넣는 보기 문장의 최대 글자 수(넘으면 줄임표로 자름). 자세한 규칙은 {@link #displayOption}. */
    static final int MAX_OPTION_CHARS = 40;

    private SummaryWriter() {
    }

    /** 요약 결과: 센 수와 문장 목록. */
    public record Summary(SummaryFacts facts, List<SummarySentence> sentences) {
    }

    public static Summary write(SessionRecord record) {
        SummaryFacts facts = SummaryFacts.of(record);
        List<SummarySentence> out = new ArrayList<>();
        if (record.isPaper()) {
            paperResult(record, facts, out);
        } else {
            tabletResult(record, facts, out);
        }
        support(record, out);
        if (record.isPaper()) {
            out.add(new SummarySentence(SentenceKind.SCREEN_NOT_APPLICABLE,
                    "종이로 푼 회차라 틀린 횟수·그림 누른 횟수·화면 도움말 기록은 없습니다.", List.of(), List.of()));
        } else {
            screen(record, out);
        }
        wrongValues(record, out);
        selfReport(record, out);
        return new Summary(facts, List.copyOf(out));
    }

    // ---------- 결과 ----------

    /** 태블릿: "7문항 중 5문항에서 알맞은 답을 골랐습니다." + 아직 풀지 않은 문항이 있으면 따로 한 문장. */
    private static void tabletResult(SessionRecord record, SummaryFacts f, List<SummarySentence> out) {
        List<String> all = labels(record.items());
        int n = f.itemCount();
        int c = f.correctCount();
        if (c == n) {
            out.add(new SummarySentence(SentenceKind.RESULT, n + "문항 모두 알맞은 답을 골랐습니다.", all, List.of(n)));
        } else if (c == 0) {
            out.add(new SummarySentence(SentenceKind.RESULT, n + "문항 중 알맞은 답을 고른 문항은 없습니다.", all,
                    List.of(n)));
        } else {
            out.add(new SummarySentence(SentenceKind.RESULT, n + "문항 중 " + c + "문항에서 알맞은 답을 골랐습니다.", all,
                    List.of(n, c)));
        }
        List<ItemRecord> unfinished = record.items().stream()
                .filter(i -> i.status() == ItemResultStatus.IN_PROGRESS).toList();
        if (!unfinished.isEmpty()) {
            out.add(new SummarySentence(SentenceKind.RESULT, unfinished.size() + "문항은 아직 풀지 않았습니다.",
                    labels(unfinished), List.of(unfinished.size())));
        }
    }

    /**
     * 종이: "7문항 중 3문항에 알맞은 답을 적었고, 1문항은 다른 답을 적었으며, 3문항은 적지 않았습니다."
     * 0 인 부분은 뺍니다. 빈칸 일부만 적은 문항(적은 값은 모두 맞음)이 있으면 그 부분도 셉니다.
     */
    private static void paperResult(SessionRecord record, SummaryFacts f, List<SummarySentence> out) {
        // [센 수, "N문항에/은 …" 뒤에 오는 말(끝맺음 전)] — 각 말은 "었/았"으로 끝나 "고", "으며", "습니다"가 붙습니다.
        record Part(int count, String head, String predicate) {
        }
        List<Part> parts = new ArrayList<>();
        if (f.correctCount() > 0) {
            parts.add(new Part(f.correctCount(), "에 ", "알맞은 답을 적었"));
        }
        if (f.incorrectCount() > 0) {
            parts.add(new Part(f.incorrectCount(), "은 ", "다른 답을 적었"));
        }
        if (f.inProgressCount() > 0) {
            parts.add(new Part(f.inProgressCount(), "은 ", "빈칸 일부만 적었"));
        }
        if (f.notEnteredCount() > 0) {
            parts.add(new Part(f.notEnteredCount(), "은 ", "적지 않았"));
        }

        int n = f.itemCount();
        List<String> all = labels(record.items());
        if (parts.size() == 1) { // 한 가지뿐이면 "7문항 모두 적지 않았습니다."
            out.add(new SummarySentence(SentenceKind.RESULT, n + "문항 모두 " + parts.get(0).predicate() + "습니다.",
                    all, List.of(n)));
            return;
        }
        StringBuilder text = new StringBuilder(n + "문항 중 ");
        List<Integer> numbers = new ArrayList<>(List.of(n));
        for (int i = 0; i < parts.size(); i++) {
            Part p = parts.get(i);
            String ending = (i == parts.size() - 1) ? "습니다." : (i == 0 ? "고, " : "으며, ");
            text.append(p.count()).append("문항").append(p.head()).append(p.predicate()).append(ending);
            numbers.add(p.count());
        }
        out.add(new SummarySentence(SentenceKind.RESULT, text.toString(), all, numbers));
    }

    // ---------- 사람의 도움 ----------

    private static void support(SessionRecord record, List<SummarySentence> out) {
        supportSentence(record, SupportLevel.INDEPENDENT, SentenceKind.SUPPORT_INDEPENDENT,
                "혼자 푼 것으로 기록되었습니다.", out);
        supportSentence(record, SupportLevel.VERBAL, SentenceKind.SUPPORT_VERBAL,
                "말로 안내한 것으로 기록되었습니다.", out);
        supportSentence(record, SupportLevel.MODELED, SentenceKind.SUPPORT_MODELED,
                "시범을 보인 것으로 기록되었습니다.", out);
        // 기록 없음은 "혼자"라는 말을 쓰지 않습니다.
        supportSentence(record, SupportLevel.NOT_OBSERVED, SentenceKind.SUPPORT_NOT_OBSERVED,
                "사람의 도움 여부가 기록되지 않았습니다.", out);
    }

    private static void supportSentence(SessionRecord record, SupportLevel level, SentenceKind kind, String predicate,
            List<SummarySentence> out) {
        List<ItemRecord> items = record.items().stream().filter(i -> i.supportLevel() == level).toList();
        if (items.isEmpty()) {
            return;
        }
        out.add(new SummarySentence(kind, KoreanText.topic(joinLabels(items)) + " " + predicate, labels(items),
                List.of()));
    }

    // ---------- 화면 기록(태블릿만) ----------

    private static void screen(SessionRecord record, List<SummarySentence> out) {
        for (ItemRecord i : record.items()) {
            if (i.hintOpened()) {
                out.add(new SummarySentence(SentenceKind.SCREEN_HINT,
                        i.label() + "에서 화면 도움말이 열렸습니다(틀린 횟수 " + i.wrongCount() + "번).",
                        List.of(i.label()), List.of(i.wrongCount())));
            }
        }
        for (ItemRecord i : record.items()) {
            if (i.tapCount() > 0) {
                out.add(new SummarySentence(SentenceKind.SCREEN_TAP,
                        i.label() + "에서 그림을 " + i.tapCount() + "번 눌렀습니다.",
                        List.of(i.label()), List.of(i.tapCount())));
            }
        }
    }

    // ---------- 틀린 값 ----------

    /**
     * "가2에서 고른 5는 '하나를 덜/더 센 값'과 같습니다." 대표 이유 하나만 쓰고, 이유가 둘 이상이면 "(다른 이유도 가능)".
     * 같은 문항에서 같은 값은 한 번만 씁니다(처음 나온 것의 이유를 씀).
     */
    private static void wrongValues(SessionRecord record, List<SummarySentence> out) {
        String verb = record.isPaper() ? "적은" : "고른";
        for (ItemRecord i : record.items()) {
            Set<Integer> seen = new LinkedHashSet<>();
            for (WrongValue w : i.wrongValues()) {
                if (!seen.add(w.value())) {
                    continue;
                }
                if (i.isChoice()) {
                    // 선택형: 보기 번호(0부터)를 사람이 읽는 서수(1부터)로 바꿔 쓰고, numbers 에도 서수만 넣습니다.
                    int ordinal = w.value() + 1;
                    out.add(new SummarySentence(SentenceKind.WRONG_VALUE,
                            choiceWrongText(i.label(), record.isPaper(), ordinal, i.optionLabelAt(w.value())),
                            List.of(i.label()), List.of(ordinal)));
                } else {
                    out.add(new SummarySentence(SentenceKind.WRONG_VALUE, wrongValueText(i.label(), verb, w),
                            List.of(i.label()), List.of(w.value())));
                }
            }
        }
    }

    /**
     * 선택형 문항에서 고르거나 적은 틀린 보기를 한 문장으로. 보기 번호(0·1) 대신 보기 문장을 따옴표로 보여 줍니다.
     * <pre>
     * 태블릿: 안1에서 2번째 보기 "가스 밸브를 잠급니다"를 골랐습니다.
     * 종이  : 안1에 3번째 보기 "가스 밸브를 잠급니다"를 적었습니다.
     * 보기 문장이 없으면: 안1에서 2번째 보기를 골랐습니다.
     * </pre>
     * 판정 낱말(틀림·오답 등)은 쓰지 않고 고른 것만 말합니다. {@link SummaryChecker} 가 같은 함수로 문장을 다시 만들어 비교하므로
     * 문장 모양을 바꿀 때는 이 함수 하나만 고치면 됩니다.
     *
     * @param itemLabel   문항 번호(예: 안1)
     * @param paper       종이 회차인지(종이는 "에 … 적었습니다", 태블릿은 "에서 … 골랐습니다")
     * @param ordinal     사람이 읽는 보기 번호(1부터)
     * @param optionLabel 그 보기의 문장(없으면 null)
     */
    static String choiceWrongText(String itemLabel, boolean paper, int ordinal, String optionLabel) {
        String head = itemLabel + (paper ? "에 " : "에서 ") + ordinal + "번째 보기";
        String verb = paper ? "적었습니다." : "골랐습니다.";
        String shown = displayOption(optionLabel);
        if (shown == null) {
            return head + "를 " + verb;
        }
        return head + " " + KoreanText.object("\"" + shown + "\"") + " " + verb;
    }

    /**
     * 문장에 따옴표로 넣을 보기 문장 모양. 결정(보기 문장이 아주 길 때):
     * <ol>
     *   <li>줄바꿈·연속 공백은 공백 하나로 줄이고 앞뒤 공백을 뺍니다(문장이 두 줄로 깨지지 않게).</li>
     *   <li>{@value #MAX_OPTION_CHARS}자를 넘으면 앞의 {@code MAX_OPTION_CHARS - 1}자만 남기고 "…" 를 붙입니다.
     *       끝을 줄임표로 밝혀서 잘린 것을 읽는 사람이 알 수 있고, 학생이 본 보기 전체는 회차 상세의 optionLabels 에 그대로 있습니다.</li>
     *   <li>이 결과는 {@link SummaryChecker} 가 같은 함수로 다시 만들어 대조하므로, 잘린 모양 그대로 기록과 맞춰 볼 수 있습니다.</li>
     * </ol>
     * 비어 있으면 null(보기 문장이 없는 것으로 봄).
     */
    static String displayOption(String raw) {
        if (raw == null) {
            return null;
        }
        String text = raw.replaceAll("\\s+", " ").strip();
        if (text.isEmpty()) {
            return null;
        }
        if (text.codePointCount(0, text.length()) <= MAX_OPTION_CHARS) {
            return text;
        }
        int end = text.offsetByCodePoints(0, MAX_OPTION_CHARS - 1); // 글자(코드 포인트) 단위로 잘라 이모지가 깨지지 않게
        return text.substring(0, end).stripTrailing() + "…";
    }

    private static String wrongValueText(String label, String verb, WrongValue w) {
        String head = label + "에서 " + verb + " " + KoreanText.topic(String.valueOf(w.value())) + " ";
        ErrorReason main = w.reasons().isEmpty() ? ErrorReason.UNCLASSIFIED : w.reasons().get(0);
        if (main == ErrorReason.UNCLASSIFIED) {
            return head + "규칙으로 설명되지 않는 값입니다.";
        }
        String more = w.reasons().size() > 1 ? "(다른 이유도 가능)" : "";
        return head + KoreanText.and("'" + main.description() + "'") + " 같습니다" + more + ".";
    }

    // ---------- 학생의 돌아보기 ----------

    private static void selfReport(SessionRecord record, List<SummarySentence> out) {
        if (record.selfReport() == null) {
            return;
        }
        String choice = record.selfReport() == SelfReport.ALONE ? "혼자서 했습니다" : "도움을 받아 했습니다";
        out.add(new SummarySentence(SentenceKind.SELF_REPORT, "학생은 '" + choice + "'에 표시했습니다.", List.of(),
                List.of()));
    }

    // ---------- 문항 번호 ----------

    static List<String> labels(List<ItemRecord> items) {
        return items.stream().map(ItemRecord::label).toList();
    }

    /**
     * 문항 번호를 사람이 읽기 좋게 잇습니다. 문항 순서(seq)가 3개 이상 이어지면 "가4~가7", 나머지는 쉼표.
     * 예: 가1, 가3, 가4, 가5, 가6, 가7 → "가1, 가3~가7" / 가1, 가2 → "가1, 가2"
     */
    static String joinLabels(List<ItemRecord> items) {
        List<String> parts = new ArrayList<>();
        int start = 0;
        while (start < items.size()) {
            int end = start;
            while (end + 1 < items.size() && items.get(end + 1).seq() == items.get(end).seq() + 1) {
                end++;
            }
            if (end - start + 1 >= MIN_RANGE_LENGTH) {
                parts.add(items.get(start).label() + "~" + items.get(end).label());
            } else {
                for (int k = start; k <= end; k++) {
                    parts.add(items.get(k).label());
                }
            }
            start = end + 1;
        }
        return String.join(", ", parts);
    }
}
