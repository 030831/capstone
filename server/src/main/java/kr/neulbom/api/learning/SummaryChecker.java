package kr.neulbom.api.learning;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import kr.neulbom.api.learning.SessionRecord.ItemRecord;
import kr.neulbom.api.learning.SessionRecord.WrongValue;
import kr.neulbom.api.learning.SummaryDtos.SentenceKind;
import kr.neulbom.api.learning.SummaryDtos.SummaryFacts;
import kr.neulbom.api.learning.SummaryDtos.SummarySentence;

/**
 * 숫자 대조기(순수 함수): 요약 문장에 쓰인 수가 기록과 맞는지 다시 확인합니다.
 *
 * <p><b>왜 필요한가</b>: 지금 문장은 {@link SummaryWriter} 의 규칙이 만들기 때문에 어긋날 일이 없습니다.
 * 하지만 나중에 AI 가 문장을 다듬게 되면, 문장은 자연스러워져도 수가 바뀌거나(5문항 → 6문항) 기록에 없는 수가
 * 끼어들 수 있습니다. 그때도 이 대조기를 그대로 거치게 해서, 기록과 다른 수가 든 문장은 교사에게 보이지 않게 합니다.
 *
 * <p><b>확인하는 것</b>
 * <ol>
 *   <li>문장 글에서 수를 다시 뽑으면 numbers 와 같은 순서·같은 값이다. 문항 번호("가2"의 2)와 번호 범위("가4~가7")는
 *       이 회차의 실제 문항 번호를 먼저 지운 뒤 세므로 수로 치지 않습니다.</li>
 *   <li>근거 문항(itemLabels)이 모두 이 회차에 있는 문항이다.</li>
 *   <li>numbers 의 각 수가 기록에서 다시 계산한 값과 같다(문장 종류마다 기준이 다름, 아래 {@link #numbersMatchRecord}).</li>
 *   <li>사람의 도움 문장은 근거 문항의 관찰 기록이 실제로 그 종류다(예: "혼자 푼 것으로" 문장의 문항은 모두 INDEPENDENT).</li>
 * </ol>
 * <p><b>선택형(생활·안전) 문항의 틀린 값 문장</b>({@code 안1에서 2번째 보기 "…"를 골랐습니다.})은 따로 확인합니다
 * ({@link #checkChoiceWrongValue}). 따옴표 안의 보기 문장을 먼저 지우고 수를 뽑으므로 보기 문장 속 숫자("119", "30초")는
 * 수로 세지 않습니다. 그 다음 ① 서수 - 1 이 그 문항에 기록된 틀린 보기 번호인지, ② 문장 전체가 기록의 보기 문장으로
 * {@link SummaryWriter#choiceWrongText} 가 다시 만든 문장과 한 글자도 다르지 않은지(번호 바꿔치기·보기 문장 바꿔치기·지어낸 문장은
 * 모두 여기서 걸림. 긴 보기 문장은 잘린 모양 그대로 대조) 봅니다.
 *
 * <p>한계: 결과(RESULT) 문장은 각 수가 "이 회차에서 센 값 중 하나"인지까지만 봅니다. 두 수의 자리가 서로 바뀐 문장
 * (예: 맞힌 수와 틀린 수를 바꿔 씀)은 둘 다 기록에 있는 값이면 걸러지지 않습니다.
 */
public final class SummaryChecker {

    private static final Pattern NUMBER = Pattern.compile("\\d+");

    /**
     * 선택형 틀린 값 문장에서 문항 번호 뒤쪽: "에서|에 N번째 보기" 다음에 (따옴표 보기 문장 + 을/를) 이 오거나(첫째 모양),
     * 보기 문장 없이 "를" 이 옵니다(둘째 모양). 따옴표 안은 따옴표를 포함할 수 있어 끝의 `"을|를 골랐|적었습니다.` 에 맞춰 가장 길게 잡습니다.
     */
    private static final Pattern CHOICE_WRONG_TAIL = Pattern.compile(
            "^(?:에서|에) (\\d{1,9})번째 보기(?: \"(.*)\"(?:을|를)|(?:을|를)) (?:골랐|적었)습니다\\.$", Pattern.DOTALL);

    private SummaryChecker() {
    }

    /** 대조 결과. ok 가 false 면 problem 에 어긋난 까닭이 들어 있습니다(로그용). */
    public record Result(boolean ok, String problem) {

        static Result pass() {
            return new Result(true, null);
        }

        static Result fail(String problem) {
            return new Result(false, problem);
        }
    }

    public static Result check(SummarySentence sentence, SessionRecord record) {
        Map<String, ItemRecord> byLabel = record.items().stream()
                .collect(Collectors.toMap(ItemRecord::label, Function.identity(), (a, b) -> a));

        // 선택형 문항의 틀린 값 문장은 따옴표 안 보기 문장을 지우고 수를 뽑아야 해서 따로 확인합니다.
        if (sentence.kind() == SentenceKind.WRONG_VALUE && sentence.itemLabels().size() == 1) {
            ItemRecord only = byLabel.get(sentence.itemLabels().get(0));
            if (only != null && only.isChoice()) {
                return checkChoiceWrongValue(sentence, record, only, byLabel.keySet());
            }
        }
        // 1) 글에서 다시 뽑은 수 == numbers
        List<Integer> inText = numbersInText(sentence.text(), byLabel.keySet());
        if (!inText.equals(sentence.numbers())) {
            return Result.fail("글의 수 " + inText + " 와 numbers " + sentence.numbers() + " 가 다릅니다");
        }
        // 2) 근거 문항이 이 회차에 있음
        List<ItemRecord> evidence = new ArrayList<>();
        for (String label : sentence.itemLabels()) {
            ItemRecord item = byLabel.get(label);
            if (item == null) {
                return Result.fail("이 회차에 없는 문항 번호입니다: " + label);
            }
            evidence.add(item);
        }
        // 3), 4) 기록과 대조
        return numbersMatchRecord(sentence, record, evidence);
    }

    /**
     * 선택형 문항의 틀린 값 문장 확인. 문장은 {@code <문항 번호>에서|에 N번째 보기 "<보기 문장>"를 골랐|적었습니다.} 모양이어야 하고,
     * 1) 따옴표 안을 지운 글의 수가 numbers == [N] 이며 2) N-1 이 이 문항의 기록된 틀린 보기 번호이고
     * 3) 문장이 기록(보기 문장 목록)으로 다시 만든 문장과 같아야 합니다.
     */
    private static Result checkChoiceWrongValue(SummarySentence s, SessionRecord record, ItemRecord item,
            Collection<String> itemLabels) {
        String text = s.text();
        if (!text.startsWith(item.label())) {
            return Result.fail("문장이 근거 문항 번호 " + item.label() + " 로 시작하지 않습니다");
        }
        Matcher m = CHOICE_WRONG_TAIL.matcher(text.substring(item.label().length()));
        if (!m.matches()) {
            return Result.fail("선택형 틀린 값 문장 모양이 아닙니다");
        }
        // 따옴표 안 보기 문장을 지우고(보기 문장 속 숫자를 세지 않으려고) 남은 글에서 수를 뽑습니다.
        String quoted = m.group(2);
        String rest = quoted == null ? text : text.replace("\"" + quoted + "\"", " ");
        List<Integer> inText = numbersInText(rest, itemLabels);
        if (!inText.equals(s.numbers())) {
            return Result.fail("글의 수 " + inText + " 와 numbers " + s.numbers() + " 가 다릅니다");
        }
        int ordinal = Integer.parseInt(m.group(1));
        if (!s.numbers().equals(List.of(ordinal))) {
            return Result.fail("numbers " + s.numbers() + " 는 문장의 보기 번호 [" + ordinal + "] 와 같아야 합니다");
        }
        boolean recorded = item.wrongValues().stream().anyMatch(w -> w.value() == ordinal - 1);
        if (!recorded) {
            return Result.fail(ordinal + "번째 보기는 " + item.label() + " 의 틀린 값 기록에 없습니다");
        }
        String expected = SummaryWriter.choiceWrongText(item.label(), record.isPaper(), ordinal,
                item.optionLabelAt(ordinal - 1));
        if (!text.equals(expected)) {
            return Result.fail("문장이 기록의 보기 문장과 다릅니다. 기록으로 만든 문장: " + expected);
        }
        return Result.pass();
    }

    /**
     * 문장 글에서 수를 나온 순서대로 뽑습니다. 이 회차의 문항 번호(긴 것부터)를 먼저 지워서
     * "가2"의 2, "가4~가7"의 4·7 을 수로 세지 않습니다.
     */
    static List<Integer> numbersInText(String text, Collection<String> itemLabels) {
        String rest = text;
        List<String> labels = itemLabels.stream()
                .sorted(Comparator.comparingInt(String::length).reversed()) // "가12"를 "가1"보다 먼저 지움
                .toList();
        for (String label : labels) {
            rest = rest.replace(label, " ");
        }
        List<Integer> numbers = new ArrayList<>();
        Matcher m = NUMBER.matcher(rest);
        while (m.find()) {
            numbers.add(Integer.parseInt(m.group()));
        }
        return numbers;
    }

    /** 문장 종류마다 numbers 가 기록에서 다시 계산한 값과 같은지 봅니다. */
    static Result numbersMatchRecord(SummarySentence s, SessionRecord record, List<ItemRecord> evidence) {
        List<Integer> numbers = s.numbers();
        SentenceKind kind = s.kind();
        return switch (kind) {
            case RESULT -> {
                List<Integer> allowed = resultCounts(SummaryFacts.of(record));
                for (int n : numbers) {
                    if (!allowed.contains(n)) {
                        yield Result.fail("결과 문장의 수 " + n + " 는 이 회차에서 센 값 " + allowed + " 에 없습니다");
                    }
                }
                yield Result.pass();
            }
            case SCREEN_HINT -> {
                if (record.isPaper() || evidence.size() != 1 || !evidence.get(0).hintOpened()) {
                    yield Result.fail("화면 도움말이 열린 태블릿 문항 하나가 근거여야 합니다");
                }
                yield expect(numbers, List.of(evidence.get(0).wrongCount()));
            }
            case SCREEN_TAP -> {
                if (record.isPaper() || evidence.size() != 1) {
                    yield Result.fail("태블릿 문항 하나가 근거여야 합니다");
                }
                yield expect(numbers, List.of(evidence.get(0).tapCount()));
            }
            case WRONG_VALUE -> {
                if (evidence.size() == 1 && s.text().contains("번째 보기")) {
                    yield Result.fail(evidence.get(0).label() + " 는 보기 문장으로 고르는 문항이 아닙니다");
                }
                if (evidence.size() != 1 || numbers.size() != 1) {
                    yield Result.fail("문항 하나와 값 하나가 있어야 합니다");
                }
                boolean recorded = evidence.get(0).wrongValues().stream()
                        .map(WrongValue::value).anyMatch(v -> v.equals(numbers.get(0)));
                yield recorded ? Result.pass()
                        : Result.fail(numbers.get(0) + " 는 " + evidence.get(0).label() + " 의 틀린 값 기록에 없습니다");
            }
            case SUPPORT_INDEPENDENT -> supportMatches(s, evidence, SupportLevel.INDEPENDENT);
            case SUPPORT_VERBAL -> supportMatches(s, evidence, SupportLevel.VERBAL);
            case SUPPORT_MODELED -> supportMatches(s, evidence, SupportLevel.MODELED);
            case SUPPORT_NOT_OBSERVED -> supportMatches(s, evidence, SupportLevel.NOT_OBSERVED);
            case SCREEN_NOT_APPLICABLE -> record.isPaper() ? expect(numbers, List.of())
                    : Result.fail("태블릿 회차에는 쓰지 않는 문장입니다");
            case SELF_REPORT -> record.selfReport() == null ? Result.fail("돌아보기 기록이 없습니다")
                    : expect(numbers, List.of());
        };
    }

    /** 결과 문장에 나올 수 있는 값: 문항 수와 각 결과별 문항 수(해당 없는 값·0 은 뺌). */
    private static List<Integer> resultCounts(SummaryFacts f) {
        return Stream.of(f.itemCount(), f.correctCount(), f.incorrectCount(), f.notEnteredCount(),
                        f.inProgressCount())
                .filter(Objects::nonNull)
                .filter(n -> n > 0)
                .toList();
    }

    /** 사람의 도움 문장: 수가 없어야 하고, 근거 문항의 관찰 기록이 모두 그 종류여야 합니다. */
    private static Result supportMatches(SummarySentence s, List<ItemRecord> evidence, SupportLevel level) {
        if (!s.numbers().isEmpty()) {
            return Result.fail("사람의 도움 문장에는 수가 없어야 합니다: " + s.numbers());
        }
        if (evidence.isEmpty()) {
            return Result.fail("근거 문항이 없습니다");
        }
        for (ItemRecord item : evidence) {
            if (item.supportLevel() != level) {
                return Result.fail(item.label() + " 의 관찰 기록은 " + item.supportLevel() + " 입니다(문장은 " + level + ")");
            }
        }
        return Result.pass();
    }

    private static Result expect(List<Integer> actual, List<Integer> expected) {
        return actual.equals(expected) ? Result.pass()
                : Result.fail("수 " + actual + " 가 기록에서 다시 센 값 " + expected + " 와 다릅니다");
    }
}
