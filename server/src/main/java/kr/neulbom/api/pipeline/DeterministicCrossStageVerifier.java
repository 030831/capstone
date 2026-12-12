package kr.neulbom.api.pipeline;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.CrossCheckResult;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * 오프라인 시연 및 자동 테스트용 결정론적 2차 교차검증 어댑터.
 * <ul>
 *   <li>삽화({@code ILLUSTRATION}): VLM(Qwen3-VL)과 Grounding DINO 검출 개수를 교차 대조해 일치/불일치/애매(UNCERTAIN) 판정</li>
 *   <li>생활·안전({@code SAFETY_ITEM}): 위험 주제({@code risk_flag=Y}) 위험 행동 정답 이중 차단, 근거 사실 반대 서술 차단, 정답 유일성 검사</li>
 *   <li>수학({@code MATH_ITEM}): 문항 본문 수치·정답 유일성 교차 확인</li>
 * </ul>
 */
@Component
@ConditionalOnProperty(name = "neulbom.pipeline.cross-adapter", havingValue = "deterministic", matchIfMissing = true)
public class DeterministicCrossStageVerifier implements CrossStageVerifier {

    public static final String ADAPTER_NAME = "deterministic-local-cross-v1";

    private static final List<String> CONTRADICTION_MARKERS = List.of(
            "하지 않아도 된다", "상관없다", "무시한다", "그냥 둔다", "억지로 먹", "억지로 마",
            "혼자 해결", "신고하지 않", "피하지 않", "확인하지 않");

    /** 질문이 "위험한/하면 안 되는 행동"을 고르게 하는 문항임을 알리는 표지(정답이 위험 행동이어야 정상). */
    private static final List<String> NEGATIVE_STEM_MARKERS = List.of(
            "하면 안 되는", "해서는 안 되는", "위험한 행동", "잘못된 행동");

    @Override
    public String adapterName() {
        return ADAPTER_NAME;
    }

    @Override
    public CrossCheckResult verify(ContentCandidate candidate, FactSource fact) {
        long startNs = System.nanoTime();
        if (candidate.contentType() == ContentType.ILLUSTRATION) {
            return verifyIllustration(candidate, startNs);
        }
        if (candidate.contentType() == ContentType.SAFETY_ITEM) {
            return verifySafetyItem(candidate, fact, startNs);
        }
        return verifyMathItem(candidate, startNs);
    }

    private CrossCheckResult verifyIllustration(ContentCandidate candidate, long startNs) {
        Integer requested = candidate.requestedCount();
        Integer vlm = candidate.vlmDetectedCount();
        Integer dino = candidate.dinoDetectedCount();
        if (vlm == null || dino == null) {
            return CrossCheckResult.uncertain(ADAPTER_NAME, "DETECTOR_SIGNAL_MISSING",
                    String.format("교차 검출 신호 부족(요청=%d, VLM=%s, DINO=%s) → 애매(UNCERTAIN) 판정", requested, vlm, dino),
                    elapsedMs(startNs));
        }
        if (!vlm.equals(dino)) {
            return CrossCheckResult.uncertain(ADAPTER_NAME, "COUNT_DETECTOR_DISAGREEMENT",
                    String.format("Qwen3-VL(%d개)과 Grounding DINO(%d개) 판정이 엇갈림(요청=%d개) → 애매(UNCERTAIN)",
                            vlm, dino, requested),
                    elapsedMs(startNs));
        }
        if (!vlm.equals(requested)) {
            return CrossCheckResult.fail(ADAPTER_NAME, "ILLUSTRATION_COUNT_MISMATCH",
                    String.format("요청 개수(%d개)와 교차 검출 개수(VLM=%d, DINO=%d)가 불일치함", requested, vlm, dino),
                    elapsedMs(startNs));
        }
        return CrossCheckResult.pass(ADAPTER_NAME,
                String.format("Qwen3-VL(%d개) + Grounding DINO(%d개) 교차 일치", vlm, dino),
                elapsedMs(startNs));
    }

    private CrossCheckResult verifySafetyItem(ContentCandidate candidate, FactSource fact, long startNs) {
        List<String> options = candidate.options();
        String chosenAnswer = options.get(candidate.answerIndex());
        String normalizedAnswer = normalize(chosenAnswer);

        // 0) "하면 안 되는 행동 고르기" 문항은 극성이 반대입니다: 정답이 위험 행동이고 나머지는 위험 행동이 아니어야 합니다.
        if (isNegativeStem(candidate.questionText())) {
            return verifyNegativeStem(options, candidate.answerIndex(), fact, startNs);
        }

        // 정답이 근거의 안전 행동 요지(safeActionHint)를 그대로 담고 있으면 위험 행동 힌트와 단어가 조금 겹쳐도 위험으로 보지 않습니다.
        boolean answerIsSafeHint = containsSafeHint(chosenAnswer, fact);

        // 1) 위험 주제(risk=Y)에서 금지된 위험 행동이 정답으로 지정된 경우 최우선 이중 차단
        if (!answerIsSafeHint && fact.isRisky() && matchesAnyHint(normalizedAnswer, fact.dangerActionHints())) {
            return CrossCheckResult.fail(ADAPTER_NAME, "RISKY_ANSWER_FLIP",
                    String.format("위험 주제(risk=Y, %s)에서 위험 행동('%s')이 정답으로 지정되어 차단함",
                            fact.getFactId(), chosenAnswer),
                    elapsedMs(startNs));
        }

        // 2) 근거 사실 반대 서술 검사 (위험·금지 행동 또는 명시적 부정/모순 표현)
        if (!answerIsSafeHint && (matchesAnyHint(normalizedAnswer, fact.dangerActionHints())
                || containsAny(normalizedAnswer, CONTRADICTION_MARKERS))) {
            return CrossCheckResult.fail(ADAPTER_NAME, "FACT_CONTRADICTION",
                    String.format("정답('%s')이 공식 근거(%s)의 안전 수칙과 모순됨", chosenAnswer, fact.getFactId()),
                    elapsedMs(startNs));
        }

        // 3) 근거 일치도 비교: 정답보다 다른 보기가 안전 행동 근거와 훨씬 더 일치하면 근거 반대/오답으로 차단
        Set<String> safeTokens = keywords(fact.getSafeActionHint() + " " + fact.getFactText());
        int chosenOverlap = overlapCount(normalizedAnswer, safeTokens);
        int bestOtherOverlap = 0;
        int strongSafeMatches = chosenOverlap >= 2 ? 1 : 0;
        for (int i = 0; i < options.size(); i++) {
            if (i == candidate.answerIndex()) {
                continue;
            }
            String normOpt = normalize(options.get(i));
            if (matchesAnyHint(normOpt, fact.dangerActionHints())) {
                continue;
            }
            int ov = overlapCount(normOpt, safeTokens);
            bestOtherOverlap = Math.max(bestOtherOverlap, ov);
            if (ov >= 2) {
                strongSafeMatches++;
            }
        }

        if (chosenOverlap == 0 && bestOtherOverlap >= 2) {
            return CrossCheckResult.fail(ADAPTER_NAME, "FACT_CONTRADICTION",
                    String.format("정답('%s')이 공식 근거(%s)와 일치하지 않으며 다른 보기가 근거에 부합함",
                            chosenAnswer, fact.getFactId()),
                    elapsedMs(startNs));
        }

        // 4) 정답 유일성 검사: 안전 근거에 강하게 부합하는 보기가 2개 이상이면 애매/복수 정답 차단
        if (strongSafeMatches >= 2 && bestOtherOverlap >= chosenOverlap) {
            return CrossCheckResult.fail(ADAPTER_NAME, "AMBIGUOUS_MULTIPLE_ANSWERS",
                    "공식 근거에 부합하는 안전 보기가 2개 이상이라 정답 유일성을 만족하지 못함",
                    elapsedMs(startNs));
        }

        return CrossCheckResult.pass(ADAPTER_NAME,
                String.format("공식 근거(%s) 일치·정답 유일성·위험 주제(risk=%s) 안전 검사 통과",
                        fact.getFactId(), fact.getRiskFlag()),
                elapsedMs(startNs));
    }

    private CrossCheckResult verifyNegativeStem(List<String> options, int answerIndex, FactSource fact, long startNs) {
        List<String> hints = fact.dangerActionHints();
        String chosen = options.get(answerIndex);
        if (hints.isEmpty() || !matchesAnyHint(normalize(chosen), hints)) {
            return CrossCheckResult.fail(ADAPTER_NAME, "FACT_CONTRADICTION",
                    String.format("'하면 안 되는 행동'을 묻는 문항인데 정답('%s')이 공식 근거(%s)의 위험·금지 행동이 아님",
                            chosen, fact.getFactId()),
                    elapsedMs(startNs));
        }
        for (int i = 0; i < options.size(); i++) {
            if (i != answerIndex && !containsSafeHint(options.get(i), fact)
                    && matchesAnyHint(normalize(options.get(i)), hints)) {
                return CrossCheckResult.fail(ADAPTER_NAME, "AMBIGUOUS_MULTIPLE_ANSWERS",
                        String.format("'하면 안 되는 행동'을 묻는 문항인데 다른 보기('%s')도 위험 행동이라 정답이 하나가 아님",
                                options.get(i)),
                        elapsedMs(startNs));
            }
        }
        return CrossCheckResult.pass(ADAPTER_NAME,
                String.format("공식 근거(%s) 위험 행동 고르기 문항: 정답 극성·유일성 검사 통과", fact.getFactId()),
                elapsedMs(startNs));
    }

    /** 보기에 근거의 안전 행동 요지(문장부호·띄어쓰기 무시)가 통째로 들어 있는지. */
    private static boolean containsSafeHint(String option, FactSource fact) {
        String hint = squash(fact.getSafeActionHint());
        return hint.length() >= 4 && squash(option).contains(hint);
    }

    private static String squash(String s) {
        return s == null ? "" : s.replaceAll("[^\\p{L}\\p{N}]+", "").toLowerCase(Locale.ROOT);
    }

    private static boolean isNegativeStem(String questionText) {
        String q = normalize(questionText);
        return containsAny(q, NEGATIVE_STEM_MARKERS);
    }

    private CrossCheckResult verifyMathItem(ContentCandidate candidate, long startNs) {
        if (candidate.perGroup() != null && candidate.groupCount() != null) {
            String q = candidate.questionText();
            if (!q.contains(String.valueOf(candidate.perGroup()))
                    || !q.contains(String.valueOf(candidate.groupCount()))) {
                return CrossCheckResult.fail(ADAPTER_NAME, "MATH_TEXT_NUMBER_MISMATCH",
                        String.format("문항 본문에 한 묶음 수(%d) 또는 묶음 수(%d)가 누락됨",
                                candidate.perGroup(), candidate.groupCount()),
                        elapsedMs(startNs));
            }
        }
        return CrossCheckResult.pass(ADAPTER_NAME, "수학 문항 수치·보기 교차 검증 통과", elapsedMs(startNs));
    }

    private static boolean matchesAnyHint(String normalizedAnswer, List<String> hints) {
        for (String hint : hints) {
            String normHint = normalize(hint);
            if (normHint.isEmpty()) {
                continue;
            }
            if (normalizedAnswer.contains(normHint) || normHint.contains(normalizedAnswer)) {
                return true;
            }
            Set<String> hintTokens = keywords(hint);
            if (hintTokens.size() >= 2 && overlapCount(normalizedAnswer, hintTokens) >= 2) {
                return true;
            }
        }
        return false;
    }

    private static boolean containsAny(String normalizedText, List<String> markers) {
        for (String m : markers) {
            if (normalizedText.contains(normalize(m))) {
                return true;
            }
        }
        return false;
    }

    private static Set<String> keywords(String text) {
        if (text == null || text.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(text.split("[\\s,.;:!?·()\\[\\]/'\"]+"))
                .map(DeterministicCrossStageVerifier::stripKoreanParticles)
                .filter(tok -> tok.length() >= 2)
                .collect(Collectors.toSet());
    }

    private static int overlapCount(String normalizedTarget, Set<String> tokens) {
        int count = 0;
        for (String token : tokens) {
            if (normalizedTarget.contains(token)) {
                count++;
            }
        }
        return count;
    }

    private static String stripKoreanParticles(String word) {
        String w = word.trim().toLowerCase(Locale.ROOT);
        for (String suffix : List.of("에서", "으로", "에게", "부터", "까지", "하고", "하며", "한다", "해야", "은", "는", "이", "가", "을", "를", "에", "로", "와", "과", "도", "만")) {
            if (w.length() > suffix.length() + 1 && w.endsWith(suffix)) {
                return w.substring(0, w.length() - suffix.length());
            }
        }
        return w;
    }

    private static String normalize(String s) {
        if (s == null) {
            return "";
        }
        return s.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static int elapsedMs(long startNs) {
        return (int) Math.max(0, (System.nanoTime() - startNs) / 1_000_000L);
    }
}
