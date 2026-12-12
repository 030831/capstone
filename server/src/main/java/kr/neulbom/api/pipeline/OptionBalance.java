package kr.neulbom.api.pipeline;

import java.util.ArrayList;
import java.util.List;

/**
 * 보기 균형 진단(정답 보기만 길거나 보기 끝맺음이 섞여 정답 단서가 되는지). 순수 계산이며 DB·스프링을 쓰지 않습니다.
 * 교사 화면 {@code src/teacherapp/pipeline/studioLogic.js} 의 {@code optionBalance(options, answerIndex)} 와 같은
 * 알고리즘입니다(P4 계약서 1절). 두 구현은 같은 고정 예시 6개로 각각 단위 시험합니다.
 *
 * <ol>
 *   <li>글자 수: 앞뒤 공백 제거 → 끝의 문장부호·따옴표를 반복 제거 → 모든 공백 제거 → 코드포인트 수.</li>
 *   <li>ratio = 정답 글자 수 / 나머지 보기 평균(소수 둘째 자리 반올림, 평균이 0이면 1.0).</li>
 *   <li>withinBand: 모든 보기가 정답 글자 수의 ±40% 안.</li>
 *   <li>lengthCue: 정답이 유일하게 가장 길고 ratio ≥ 1.4.</li>
 *   <li>ending: 끝 부호 제거 뒤 마지막 글자 다→DA, 기→GI, 요→YO, 그 밖→OTHER. 모두 같으면 endingConsistent.</li>
 * </ol>
 */
public record OptionBalance(
        List<Integer> lengths,
        int answerLength,
        double meanOtherLength,
        double ratio,
        boolean withinBand,
        boolean lengthCue,
        List<String> endings,
        boolean endingConsistent,
        String status) {

    public static final String BALANCED = "BALANCED";
    public static final String LENGTH_CUE = "LENGTH_CUE";
    public static final String ENDING_MIXED = "ENDING_MIXED";
    public static final String LENGTH_CUE_AND_ENDING = "LENGTH_CUE_AND_ENDING";

    static final double CUE_RATIO = 1.4;
    static final double BAND = 0.4;

    private static final String TRAILING_MARKS = ".!?\"'”’。…";

    /** 보기가 없거나 정답 위치가 범위 밖이면 null. */
    public static OptionBalance of(List<String> options, Integer answerIndex) {
        if (options == null || options.isEmpty() || answerIndex == null
                || answerIndex < 0 || answerIndex >= options.size()) {
            return null;
        }
        List<Integer> lengths = new ArrayList<>(options.size());
        List<String> endings = new ArrayList<>(options.size());
        for (String o : options) {
            lengths.add(length(o));
            endings.add(ending(o));
        }
        int answerLength = lengths.get(answerIndex);
        int otherSum = 0;
        int otherCount = 0;
        boolean uniquelyLongest = true;
        boolean withinBand = true;
        for (int i = 0; i < lengths.size(); i++) {
            int len = lengths.get(i);
            if (Math.abs(len - answerLength) > BAND * answerLength) {
                withinBand = false;
            }
            if (i == answerIndex) {
                continue;
            }
            otherSum += len;
            otherCount++;
            if (len >= answerLength) {
                uniquelyLongest = false;
            }
        }
        double meanOther = otherCount == 0 ? answerLength : (double) otherSum / otherCount;
        double ratio = meanOther == 0 ? 1.0 : Math.round(answerLength / meanOther * 100.0) / 100.0;
        boolean lengthCue = uniquelyLongest && ratio >= CUE_RATIO;
        boolean endingConsistent = endings.stream().distinct().count() <= 1;
        String status;
        if (lengthCue && !endingConsistent) {
            status = LENGTH_CUE_AND_ENDING;
        } else if (lengthCue) {
            status = LENGTH_CUE;
        } else if (!endingConsistent) {
            status = ENDING_MIXED;
        } else {
            status = BALANCED;
        }
        return new OptionBalance(List.copyOf(lengths), answerLength, Math.round(meanOther * 10.0) / 10.0, ratio,
                withinBand, lengthCue, List.copyOf(endings), endingConsistent, status);
    }

    /** 1번 규칙의 글자 수(코드포인트). */
    public static int length(String s) {
        String body = stripTrailingMarks(s);
        String noSpace = body.replaceAll("\\s+", "");
        return noSpace.codePointCount(0, noSpace.length());
    }

    /** 6번 규칙의 어미 분류. */
    public static String ending(String s) {
        String body = stripTrailingMarks(s);
        if (body.isEmpty()) {
            return "OTHER";
        }
        int last = body.codePointBefore(body.length());
        return switch (last) {
            case '다' -> "DA";
            case '기' -> "GI";
            case '요' -> "YO";
            default -> "OTHER";
        };
    }

    /** 앞뒤 공백 제거 뒤 끝의 문장부호·따옴표를 반복해서 뗍니다(그 사이 공백도 함께 뗍니다). */
    static String stripTrailingMarks(String s) {
        if (s == null) {
            return "";
        }
        String body = s.strip();
        while (!body.isEmpty() && TRAILING_MARKS.indexOf(body.charAt(body.length() - 1)) >= 0) {
            body = body.substring(0, body.length() - 1).stripTrailing();
        }
        return body;
    }
}
