package kr.neulbom.api.pipeline;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import kr.neulbom.api.item.Asset;
import kr.neulbom.api.item.AssetRepository;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.RuleCheckResult;
import org.springframework.stereotype.Component;

/**
 * 1차 코드 규칙 검사기(7항목).
 * <ol>
 *   <li>필수 필드·형식 검사 ({@code MISSING_REQUIRED_FIELD})</li>
 *   <li>등록된 공식 근거 {@code fact_id} 존재 여부 ({@code FACT_ID_NOT_FOUND})</li>
 *   <li>보기 개수(2~5개) 및 중복 보기 차단 ({@code INVALID_OPTION_COUNT}, {@code DUPLICATE_OPTION})</li>
 *   <li>정답 인덱스 범위 ({@code ANSWER_INDEX_OUT_OF_RANGE})</li>
 *   <li>허용 그림 태그(등록된 자산 + 근거 허용 태그 닫힌 목록) 일치 ({@code UNREGISTERED_IMAGE_TAG})</li>
 *   <li>직전 문항과의 텍스트 중복도 차단 ({@code HIGH_TEXT_DUPLICATION})</li>
 *   <li>수학 문항 산술 정답 재계산 일치 ({@code ARITHMETIC_MISMATCH})</li>
 * </ol>
 */
@Component
public class RuleStageVerifier {

    static final int MIN_OPTIONS = 2;
    static final int MAX_OPTIONS = 5;
    static final double MAX_DUPLICATION_SIMILARITY = 0.85;
    private static final Pattern INTEGER_PATTERN = Pattern.compile("-?\\d+");

    private final FactSourceRepository factSourceRepository;
    private final AssetRepository assetRepository;

    public RuleStageVerifier(FactSourceRepository factSourceRepository, AssetRepository assetRepository) {
        this.factSourceRepository = factSourceRepository;
        this.assetRepository = assetRepository;
    }

    /** DB 의 fact_sources 및 assets 표를 기준으로 7항목을 검증합니다. */
    public RuleCheckResult verify(ContentCandidate candidate) {
        long startNs = System.nanoTime();
        FactSource fact = (candidate != null && candidate.factId() != null && !candidate.factId().isBlank())
                ? factSourceRepository.findByFactId(candidate.factId().trim()).orElse(null)
                : null;
        Set<String> registeredAssetTags = assetRepository.findAll().stream()
                .map(Asset::getName)
                .collect(Collectors.toSet());
        return verifyCore(candidate, fact, registeredAssetTags, startNs);
    }

    /** 단위 테스트 및 오프라인 실행용 순수 검사 메서드. */
    public static RuleCheckResult verifyPure(ContentCandidate candidate, FactSource fact, Set<String> registeredAssetTags) {
        return verifyCore(candidate, fact, registeredAssetTags, System.nanoTime());
    }

    private static RuleCheckResult verifyCore(ContentCandidate candidate, FactSource fact,
            Set<String> registeredAssetTags, long startNs) {
        // 1) 필수 필드 / 형식
        if (candidate == null || candidate.contentType() == null) {
            return RuleCheckResult.fail("MISSING_REQUIRED_FIELD", "후보 객체 또는 콘텐츠 유형이 비어 있습니다.", elapsedMs(startNs));
        }
        if (isBlank(candidate.factId())) {
            return RuleCheckResult.fail("MISSING_REQUIRED_FIELD", "공식 근거 factId 가 비어 있습니다.", elapsedMs(startNs));
        }
        if (isBlank(candidate.questionText())) {
            return RuleCheckResult.fail("MISSING_REQUIRED_FIELD", "문항(또는 삽화 설명) 본문이 비어 있습니다.", elapsedMs(startNs));
        }
        if (isBlank(candidate.imageTag())) {
            return RuleCheckResult.fail("MISSING_REQUIRED_FIELD", "그림 태그(imageTag)가 비어 있습니다.", elapsedMs(startNs));
        }
        if (candidate.contentType() == ContentType.ILLUSTRATION) {
            if (isBlank(candidate.objectName()) || candidate.requestedCount() == null
                    || candidate.requestedCount() < 1 || candidate.requestedCount() > 20) {
                return RuleCheckResult.fail("MISSING_REQUIRED_FIELD",
                        "삽화 후보는 물건 이름과 1~20 사이의 요청 개수가 필요합니다.", elapsedMs(startNs));
            }
        } else {
            if (candidate.options() == null || candidate.answerIndex() == null) {
                return RuleCheckResult.fail("MISSING_REQUIRED_FIELD",
                        "문항 후보는 보기 목록과 정답 인덱스가 필요합니다.", elapsedMs(startNs));
            }
            for (String opt : candidate.options()) {
                if (isBlank(opt)) {
                    return RuleCheckResult.fail("MISSING_REQUIRED_FIELD", "빈 보기 항목이 포함되어 있습니다.", elapsedMs(startNs));
                }
            }
        }

        // 2) 등록된 fact_id 존재 여부
        if (fact == null) {
            return RuleCheckResult.fail("FACT_ID_NOT_FOUND",
                    "등록되지 않은 공식 근거 ID 입니다: " + candidate.factId(), elapsedMs(startNs));
        }

        // 3) 보기 개수 및 중복 보기 차단 (문항 유형)
        if (candidate.contentType() != ContentType.ILLUSTRATION) {
            List<String> options = candidate.options();
            if (options.size() < MIN_OPTIONS || options.size() > MAX_OPTIONS) {
                return RuleCheckResult.fail("INVALID_OPTION_COUNT",
                        "보기 개수는 " + MIN_OPTIONS + "~" + MAX_OPTIONS + "개여야 합니다(현재 " + options.size() + "개).",
                        elapsedMs(startNs));
            }
            Set<String> seen = new HashSet<>();
            for (String opt : options) {
                String normalized = normalizeOption(opt);
                if (!seen.add(normalized)) {
                    return RuleCheckResult.fail("DUPLICATE_OPTION",
                            "중복된 보기가 검출되었습니다: '" + opt.trim() + "'", elapsedMs(startNs));
                }
            }

            // 4) 정답 인덱스 범위
            int ansIdx = candidate.answerIndex();
            if (ansIdx < 0 || ansIdx >= options.size()) {
                return RuleCheckResult.fail("ANSWER_INDEX_OUT_OF_RANGE",
                        "정답 인덱스(" + ansIdx + ")가 보기 범위(0~" + (options.size() - 1) + ")를 벗어났습니다.",
                        elapsedMs(startNs));
            }
        }

        // 5) 허용 그림 태그(닫힌 태그 목록) 일치
        String tag = candidate.imageTag().trim();
        if (registeredAssetTags == null || !registeredAssetTags.contains(tag)) {
            return RuleCheckResult.fail("UNREGISTERED_IMAGE_TAG",
                    "등록된 자산 목록에 없는 그림 태그입니다: '" + tag + "'", elapsedMs(startNs));
        }
        List<String> allowedByFact = fact.allowedImageTagList();
        if (!allowedByFact.isEmpty() && !allowedByFact.contains(tag)) {
            return RuleCheckResult.fail("UNREGISTERED_IMAGE_TAG",
                    "근거(" + fact.getFactId() + ")의 허용 그림 태그 목록에 없는 태그입니다: '" + tag + "'",
                    elapsedMs(startNs));
        }

        // 6) 직전 문항과의 텍스트 중복도 차단
        if (!isBlank(candidate.previousQuestionText())) {
            double similarity = bigramJaccard(candidate.questionText(), candidate.previousQuestionText());
            if (similarity >= MAX_DUPLICATION_SIMILARITY) {
                return RuleCheckResult.fail("HIGH_TEXT_DUPLICATION",
                        String.format("직전 문항과 텍스트 중복도가 기준(%.0f%%)을 초과했습니다(%.1f%%).",
                                MAX_DUPLICATION_SIMILARITY * 100, similarity * 100),
                        elapsedMs(startNs));
            }
        }

        // 7) 수학 문항 산술 정답 재계산 일치
        if (candidate.contentType() == ContentType.MATH_ITEM
                && candidate.perGroup() != null && candidate.groupCount() != null) {
            Integer expected = computeExpectedMathAnswer(candidate.perGroup(), candidate.groupCount(), candidate.mathSlot());
            if (expected == null) {
                return RuleCheckResult.fail("ARITHMETIC_MISMATCH",
                        "알 수 없는 수학 슬롯 유형입니다: " + candidate.mathSlot(), elapsedMs(startNs));
            }
            String chosenOption = candidate.options().get(candidate.answerIndex());
            Optional<Integer> parsed = extractFirstInt(chosenOption);
            if (parsed.isEmpty() || !parsed.get().equals(expected)) {
                return RuleCheckResult.fail("ARITHMETIC_MISMATCH",
                        String.format("산술 재계산 불일치: 제시 정답 '%s' ≠ 계산값 %d (%d, %d, slot=%s)",
                                chosenOption, expected, candidate.perGroup(), candidate.groupCount(),
                                candidate.mathSlot() == null ? "b" : candidate.mathSlot()),
                        elapsedMs(startNs));
            }
            long matchingNumericOptions = candidate.options().stream()
                    .map(RuleStageVerifier::extractFirstInt)
                    .filter(opt -> opt.isPresent() && opt.get().equals(expected))
                    .count();
            if (matchingNumericOptions != 1) {
                return RuleCheckResult.fail("DUPLICATE_OPTION",
                        "정답 값(" + expected + ")과 같은 수치를 가진 보기가 " + matchingNumericOptions + "개입니다.",
                        elapsedMs(startNs));
            }
        }

        return RuleCheckResult.pass(elapsedMs(startNs));
    }

    static Integer computeExpectedMathAnswer(int perGroup, int groupCount, String slot) {
        String effective = (slot == null || slot.isBlank()) ? "b" : slot.trim().toLowerCase(Locale.ROOT);
        return switch (effective) {
            case "m" -> perGroup;
            case "g" -> groupCount;
            case "b" -> perGroup * groupCount;
            default -> null;
        };
    }

    static Optional<Integer> extractFirstInt(String text) {
        if (text == null) {
            return Optional.empty();
        }
        Matcher m = INTEGER_PATTERN.matcher(text);
        if (!m.find()) {
            return Optional.empty();
        }
        try {
            return Optional.of(Integer.parseInt(m.group()));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    static double bigramJaccard(String a, String b) {
        String na = normalizeText(a);
        String nb = normalizeText(b);
        if (na.equals(nb)) {
            return 1.0;
        }
        Set<String> sa = bigrams(na);
        Set<String> sb = bigrams(nb);
        if (sa.isEmpty() || sb.isEmpty()) {
            return 0.0;
        }
        int intersection = 0;
        for (String gram : sa) {
            if (sb.contains(gram)) {
                intersection++;
            }
        }
        int union = sa.size() + sb.size() - intersection;
        return union == 0 ? 0.0 : (double) intersection / union;
    }

    private static Set<String> bigrams(String s) {
        Set<String> set = new HashSet<>();
        if (s.length() < 2) {
            if (!s.isEmpty()) {
                set.add(s);
            }
            return set;
        }
        for (int i = 0; i < s.length() - 1; i++) {
            set.add(s.substring(i, i + 2));
        }
        return set;
    }

    private static String normalizeOption(String opt) {
        return opt.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static String normalizeText(String s) {
        return s.trim().replaceAll("[\\s\\p{Punct}]+", "").toLowerCase(Locale.ROOT);
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static int elapsedMs(long startNs) {
        return (int) Math.max(0, (System.nanoTime() - startNs) / 1_000_000L);
    }
}
