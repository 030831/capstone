package kr.neulbom.api.pipeline;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import kr.neulbom.api.item.SceneTags;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * 오프라인 기본 생성기(LLM 이 아닙니다). 근거의 {@code safeActionHint} 와 {@code dangerActionHint}(| 구분)로
 * 보기 3개짜리 문항을 규칙대로 조립합니다. 같은 근거·같은 유형이면 같은 결과가 나오며(정답 위치는 factId 해시),
 * 직전 문항과 겹치면 다른 문장 틀로 바꿉니다. 재생성 피드백을 받으면 그 사유를 풀도록 다시 만듭니다.
 * 이 생성기의 결과를 "AI 생성 성능"으로 말하면 안 됩니다.
 *
 * <p>보기 균형(P4): 정답만 길거나 자세해서 정답이 티 나지 않게, 오답 보기를 정답 글자 수에 가깝게 맞춥니다.
 * 위험 행동 힌트가 정답보다 많이 짧으면 뜻은 그대로 둔 채 상황 구절("…할 때")을 앞에 붙여 늘리고(힌트에 이미 그 상황
 * 구절이나 끝 낱말이 있으면 붙이지 않음), 그래도 모자라면 중립 말머리("바로", "그 자리에서")를 붙이며, 일반 오답은 길이별 후보 중 가장 가까운 것을 고릅니다. 모든 보기는 "~다." 로
 * 끝납니다. 목표는 안전 근거 40개 × 문항 유형 5종 전부에서 {@link OptionBalance#lengthCue()} 가 false,
 * {@link OptionBalance#endingConsistent()} 가 true 인 것입니다(DeterministicCandidateGeneratorTest 가 강제).
 * 위험 행동 힌트 문구 자체는 바꾸지 않고 앞에만 덧붙이므로 2차 결정론 심판의 위험 보기 판정(힌트 포함 여부)은 그대로입니다.
 */
@Component
@ConditionalOnProperty(name = "neulbom.pipeline.gen-adapter", havingValue = "deterministic", matchIfMissing = true)
public class DeterministicCandidateGenerator implements CandidateGenerator {

    public static final String ADAPTER_NAME = "deterministic";

    /** 직전 문항과의 글자쌍 유사도가 이 값 이상이면 다른 문장 틀을 씁니다(1차 규칙 기준 0.85 보다 여유 있게 낮춤). */
    private static final double AVOID_SIMILARITY = 0.7;
    private static final String FALLBACK_TAG = "mascot_point";

    /** 일반 오답(위험 행동 힌트가 모자랄 때). 정답 길이에 가장 가까운 것을 고르도록 길이가 다양합니다. */
    private static final List<String> WRONG_FILLERS = List.of(
            "아무 말 없이 그냥 기다린다.",
            "모른 척하고 그냥 지나간다.",
            "혼자서 마음대로 해 본다.",
            "무엇을 해야 할지 몰라 가만히 서 있는다.",
            "다른 사람이 하겠지 하고 모른 척 지나간다.",
            "어떻게 될지 궁금해서 혼자 마음대로 해 본다.",
            "아무에게도 묻지 않고 하고 싶은 대로 마음대로 해 본다.");
    /**
     * 짧은 위험 행동 힌트 앞에 붙여 길이를 맞추는 중립 말머리. "그냥/급한 마음에"처럼 잘못된 판단을 드러내는 말은
     * 오답에만 붙어 정답 단서가 되므로 쓰지 않습니다("그 자리에서"는 안전 행동 문장에도 나오는 말입니다).
     * 상황 구절만으로 모자랄 때에만 씁니다.
     */
    private static final List<String> DANGER_LEADS = List.of(
            "바로 ",
            "그 자리에서 ",
            "그 자리에서 바로 ");
    private static final List<String> SAFE_FILLERS = List.of(
            "주변 어른에게 알리고 도움을 청한다.",
            "선생님이나 보호자의 말을 잘 듣고 따른다.");
    private static final List<String> PEER_WRONG_FILLERS = List.of(
            "친구에게 아무 말도 하지 않는다.",
            "친구에게 모른 척하라고 알려 준다.");
    private static final String FALLBACK_DANGER = "어른에게 알리지 않고 혼자 마음대로 한다.";

    private static final List<String> LEADS = List.of(
            "", "잘 생각해 봐요. ", "그림을 보고 생각해 봐요. ", "친구와 함께 생각해 봐요. ");

    private static final Map<TaskType, List<String>> TEMPLATES = Map.of(
            TaskType.SAFE_ACTION, List.of(
                    "%s 올바른 행동은 무엇일까요?",
                    "%s 어떻게 하면 안전할까요?",
                    "%s 안전하게 행동하는 방법을 골라 보세요."),
            // 아래 "하면 안 되는 / 위험한 행동" 표현은 DeterministicCrossStageVerifier 가 '위험 행동을 고르는 문항'으로 인식하는 표지이기도 합니다.
            TaskType.HAZARD_DETECT, List.of(
                    "%s 하면 안 되는 행동은 무엇일까요?",
                    "%s 위험한 행동은 무엇일까요?",
                    "%s 절대 하면 안 되는 행동을 골라 보세요."),
            TaskType.PEER_GUIDE, List.of(
                    "%s 친구가 어떻게 해야 할지 몰라요. 친구에게 어떤 말을 해 주면 좋을까요?",
                    "%s 친구가 걱정돼요. 친구에게 알려 줄 올바른 말은 무엇일까요?",
                    "%s 친구에게 알려 주고 싶어요. 어떤 말이 알맞을까요?"),
            TaskType.STEP_ORDER, List.of(
                    "%s 가장 먼저 해야 할 행동은 무엇일까요?",
                    "%s 제일 먼저 해야 하는 일을 골라 보세요.",
                    "%s 첫 번째로 해야 할 행동은 무엇일까요?"),
            TaskType.MISCONCEPTION, List.of(
                    "%s 흔히 하는 틀린 생각에 속지 말고 맞는 행동을 골라 보세요.",
                    "%s 사실과 맞는 행동은 무엇일까요?",
                    "%s 틀린 상식이 아니라 맞는 행동은 무엇일까요?"));

    /** 질문 앞부분에 붙는 상황 문구(모두 "…때"로 끝남). 근거 factText 의 상황을 쉬운 말로 적었습니다. */
    private static final Map<String, String> SITUATIONS = Map.ofEntries(
            Map.entry("SAFE-CHOKE-01", "음식이 목에 걸려 숨쉬기 힘들 때"),
            Map.entry("SAFE-CHOKE-02", "음식을 먹을 때"),
            Map.entry("SAFE-FIRE-01", "건물에 불이 나서 연기가 찰 때"),
            Map.entry("SAFE-FIRE-02", "불이 난 것을 처음 발견했을 때"),
            Map.entry("SAFE-ELEC-01", "전기 플러그를 뽑거나 꽂을 때"),
            Map.entry("SAFE-ELEC-02", "멀티탭을 사용할 때"),
            Map.entry("SAFE-GAS-01", "집에서 가스 냄새가 날 때"),
            Map.entry("SAFE-GAS-02", "가스레인지를 다 사용했을 때"),
            Map.entry("SAFE-QUAKE-01", "실내에서 지진으로 땅이 흔들릴 때"),
            Map.entry("SAFE-QUAKE-02", "밖에서 지진으로 땅이 흔들릴 때"),
            Map.entry("SAFE-BURN-01", "뜨거운 물에 데었을 때"),
            Map.entry("SAFE-BURN-02", "뜨거운 물에 데어 옷이 피부에 달라붙었을 때"),
            Map.entry("SAFE-TRAFFIC-01", "횡단보도를 건널 때"),
            Map.entry("SAFE-TRAFFIC-02", "길을 걸을 때"),
            Map.entry("SAFE-MED-01", "약을 먹어야 할 때"),
            Map.entry("SAFE-MED-02", "약을 삼킬 때"),
            Map.entry("SAFE-CHEM-01", "청소 약품이 눈에 띌 때"),
            Map.entry("SAFE-CHEM-02", "청소 세제를 사용할 때"),
            Map.entry("SAFE-BLEED-01", "코피가 날 때"),
            Map.entry("SAFE-BLEED-02", "상처에서 피가 날 때"),
            Map.entry("SAFE-HEAT-01", "날씨가 아주 더울 때"),
            Map.entry("SAFE-HEAT-02", "더위로 몸이 아프거나 쓰러진 사람을 봤을 때"),
            Map.entry("SAFE-ELEV-01", "엘리베이터가 멈추고 문이 열리지 않을 때"),
            Map.entry("SAFE-ELEV-02", "에스컬레이터를 탈 때"),
            Map.entry("SAFE-FLOOD-01", "큰비가 와서 개울물이 불어날 때"),
            Map.entry("SAFE-FLOOD-02", "태풍이 와서 바람이 세게 불 때"),
            Map.entry("SAFE-WATER-01", "물놀이를 하러 갈 때"),
            Map.entry("SAFE-WATER-02", "친구가 물에 빠진 것을 봤을 때"),
            Map.entry("SAFE-COLD-01", "눈이 오거나 길이 얼어 미끄러울 때"),
            Map.entry("SAFE-COLD-02", "추위에 손발이 얼었을 때"),
            Map.entry("SAFE-STRANGER-01", "마트에서 보호자를 잃어버렸을 때"),
            Map.entry("SAFE-STRANGER-02", "모르는 사람이 같이 가자고 할 때"),
            Map.entry("SAFE-KITCHEN-01", "전자레인지로 음식을 데울 때"),
            Map.entry("SAFE-KITCHEN-02", "칼을 써야 할 때"),
            Map.entry("LIFE-WASH-01", "화장실에 다녀온 뒤나 밥을 먹기 전에 손을 씻어야 할 때"),
            Map.entry("LIFE-WASH-02", "기침이나 재채기가 나올 때"),
            Map.entry("LIFE-FOOD-01", "소비기한이 지났거나 냄새가 이상한 음식을 발견했을 때"),
            Map.entry("LIFE-FOOD-02", "상하기 쉬운 음식을 보관할 때"),
            Map.entry("LIFE-STORE-01", "가게에서 물건을 사려고 할 때"),
            Map.entry("LIFE-STORE-02", "물건값을 계산하고 나올 때"));

    @Override
    public String adapterName() {
        return ADAPTER_NAME;
    }

    @Override
    public boolean isLive() {
        return false;
    }

    @Override
    public GenerationResult generate(FactSource fact, TaskType taskType, RetryFeedback feedback,
            List<String> previousQuestionTexts) {
        long startNs = System.nanoTime();
        TaskType type = taskType == null ? TaskType.SAFE_ACTION : taskType;
        int shift = feedback == null ? 0 : Math.max(0, feedback.retryAttemptNo());
        List<String> previous = previousQuestionTexts == null ? List.of() : previousQuestionTexts;

        String question = questionFor(fact, type, shift, previous, feedback);
        List<String> options = new ArrayList<>(3);
        int answerIndex = buildOptions(fact, type, shift, options);

        ContentCandidate candidate = new ContentCandidate(
                ContentType.SAFETY_ITEM, fact.getFactId(), question, List.copyOf(options), answerIndex,
                pickImageTag(fact, feedback), null, null, null, null, null, null, null, null,
                truncate(fact.getFactText(), 500));
        return GenerationResult.success(candidate, elapsedMs(startNs));
    }

    // ---------- 질문 ----------

    private static String questionFor(FactSource fact, TaskType type, int shift, List<String> previous,
            RetryFeedback feedback) {
        // 그림 태그만 고치면 되는 불합격이면 문장은 그대로 둡니다.
        if (feedback != null && "UNREGISTERED_IMAGE_TAG".equals(feedback.reasonCode())
                && feedback.previous() != null && feedback.previous().questionText() != null
                && !feedback.previous().questionText().isBlank()) {
            return feedback.previous().questionText();
        }
        String situation = SITUATIONS.getOrDefault(fact.getFactId(),
                "'" + FactTopics.topicOf(fact.getFactId()) + "' 상황일 때");
        List<String> templates = TEMPLATES.get(type);
        String best = null;
        double bestSim = Double.MAX_VALUE;
        for (String lead : LEADS) {
            for (int i = 0; i < templates.size(); i++) {
                String candidate = lead + String.format(templates.get((i + shift) % templates.size()), situation);
                double sim = maxSimilarity(candidate, previous);
                if (sim < AVOID_SIMILARITY) {
                    return candidate;
                }
                if (sim < bestSim) {
                    bestSim = sim;
                    best = candidate;
                }
            }
        }
        return best;
    }

    private static double maxSimilarity(String text, List<String> previous) {
        double max = 0.0;
        for (String p : previous) {
            if (p != null && !p.isBlank()) {
                max = Math.max(max, RuleStageVerifier.bigramJaccard(text, p));
            }
        }
        return max;
    }

    // ---------- 보기 ----------

    /** 보기 3개를 {@code out} 에 채우고 정답 위치를 돌려줍니다. 모든 보기는 "~다." 로 끝납니다. */
    private static int buildOptions(FactSource fact, TaskType type, int shift, List<String> out) {
        String safe = withPeriod(safeAction(fact));
        List<String> dangers = distinctDangers(fact);
        int hash = Math.floorMod(fact.getFactId().hashCode() * 31 + type.ordinal(), 3);
        int offset = hash + shift;
        int safeLength = OptionBalance.length(safe);

        String answer;
        List<String> wrongs = new ArrayList<>(2);
        switch (type) {
            case HAZARD_DETECT -> {
                // 정답(위험 행동)은 힌트 그대로 둡니다. 오답(안전 행동)이 정답보다 길어도 "정답만 긴" 단서는 아닙니다.
                answer = withPeriod(dangers.isEmpty() ? FALLBACK_DANGER : dangers.get(Math.floorMod(offset, dangers.size())));
                addWrong(wrongs, answer, safe);
                addAllFrom(wrongs, answer, SAFE_FILLERS, offset);
            }
            case PEER_GUIDE -> {
                answer = peerSpeech(safe);
                for (int i = 0; i < dangers.size() && wrongs.size() < 2; i++) {
                    String d = dangers.get(Math.floorMod(offset + i, dangers.size()));
                    addWrong(wrongs, answer, peerSpeech(stretchDanger(fact, d, safeLength)));
                }
                addClosest(wrongs, answer, peerFillers(), OptionBalance.length(answer));
            }
            default -> {
                answer = safe;
                for (int i = 0; i < dangers.size() && wrongs.size() < 2; i++) {
                    String d = dangers.get(Math.floorMod(offset + i, dangers.size()));
                    addWrong(wrongs, answer, stretchDanger(fact, d, safeLength));
                }
                addClosest(wrongs, answer, WRONG_FILLERS, safeLength);
            }
        }
        // 후보가 모자라도 보기가 3개가 되도록 마지막으로 일반 오답을 채웁니다.
        addClosest(wrongs, answer, WRONG_FILLERS, OptionBalance.length(answer));
        while (wrongs.size() < 2) {
            wrongs.add("보기 " + (wrongs.size() + 2) + ": 알맞지 않은 행동을 한다.");
        }

        int answerIndex = hash;
        int w = 0;
        for (int i = 0; i < 3; i++) {
            out.add(i == answerIndex ? answer : wrongs.get(w++));
        }
        return answerIndex;
    }

    /** 늘린 오답이 이 비율(정답 글자 수 대비) 이상이면 더 늘리지 않습니다. 두 오답이 모두 넘으면 비율은 1.33 이하입니다. */
    private static final double ENOUGH_LENGTH = 0.75;
    /** 오답이 정답보다 이 비율을 넘게 길어지면(거꾸로 된 길이 단서) 그 꼴은 쓰지 않습니다. */
    private static final double TOO_LONG = 1.4;

    /**
     * 위험 행동 힌트를 정답 글자 수(target)에 가깝게 늘립니다. 힌트 문구는 그대로 두고 앞에만 덧붙입니다.
     * 덧붙이는 말 자체가 "틀린 보기" 표지가 되지 않게, 덜 덧붙인 것부터 차례로 보고(그대로 → 상황 구절 → 중립 말머리 →
     * 상황 구절 + 중립 말머리 …) 알맞은 길이(target 의 75%~140%)가 되면 거기서 멈춥니다. 그런 꼴이 없으면 target 에 가장 가까운 것.
     */
    static String stretchDanger(FactSource fact, String danger, int target) {
        String base = withPeriod(danger.trim());
        String situation = SITUATIONS.get(fact.getFactId());
        // 상황 구절을 붙일 앞머리. 힌트에 이미 그 상황(또는 끝 낱말)이 있으면 같은 말이 겹치지 않게 겹치는 부분을 뺀
        // 앞부분만 붙이거나("실내에서 지진으로 땅이" + "흔들릴 때 밖으로 뛰어간다."), 그럴 수 없으면 붙이지 않습니다.
        String head = situation == null ? null
                : situationAlreadyIn(situation, base) ? overlapFreeHead(situation, base) : situation;
        List<String> variants = new ArrayList<>();
        variants.add(base);
        if (head != null) {
            variants.add(head + " " + base);
        }
        for (String lead : DANGER_LEADS) {
            variants.add(lead + base);
            if (head != null) {
                variants.add(head + " " + lead + base);
            }
        }
        String best = base;
        int bestGap = Integer.MAX_VALUE;
        for (String v : variants) {
            int len = OptionBalance.length(v);
            if (len >= ENOUGH_LENGTH * target && len <= TOO_LONG * target) {
                return v;
            }
            int gap = Math.abs(len - target);
            if (gap < bestGap) {
                bestGap = gap;
                best = v;
            }
        }
        return best;
    }

    /**
     * 위험 행동 문구에 상황 구절이 이미 들어 있는지: 상황 구절 전체, 또는 그 끝 낱말("때" 를 뺀 마지막 어절, 2글자 이상)이
     * 문구 안에 있으면 true.
     */
    static boolean situationAlreadyIn(String situation, String danger) {
        String squashedDanger = danger.replaceAll("\\s+", "");
        if (squashedDanger.contains(situation.replaceAll("\\s+", ""))) {
            return true;
        }
        String[] words = situation.trim().split("\\s+");
        for (int i = words.length - 1; i >= 0; i--) {
            String w = words[i];
            if (w.equals("때")) {
                continue;
            }
            return w.length() >= 2 && danger.contains(w);
        }
        return false;
    }

    /**
     * 힌트가 상황 구절의 끝 낱말로 시작하면(예: 상황 "실내에서 지진으로 땅이 흔들릴 때", 힌트 "흔들릴 때 밖으로 뛰어간다.")
     * 끝 낱말 앞까지만 돌려줍니다("실내에서 지진으로 땅이"). 그 밖에는 null(상황 구절을 붙이지 않음).
     */
    static String overlapFreeHead(String situation, String danger) {
        String[] words = situation.trim().split("\\s+");
        int last = words.length - 1;
        while (last >= 0 && words[last].equals("때")) {
            last--;
        }
        if (last <= 0 || words[last].length() < 2 || !danger.startsWith(words[last])) {
            return null;
        }
        String head = String.join(" ", java.util.Arrays.copyOfRange(words, 0, last));
        return situationAlreadyIn(head, danger) ? null : head;
    }

    /** {@code pool} 에서 target 글자 수에 가장 가까운 것부터 겹치지 않는 것을 2개가 될 때까지 담습니다. */
    private static void addClosest(List<String> wrongs, String answer, List<String> pool, int target) {
        List<String> sorted = new ArrayList<>(pool);
        sorted.sort(java.util.Comparator.comparingInt(o -> Math.abs(OptionBalance.length(o) - target)));
        for (String candidate : sorted) {
            if (wrongs.size() >= 2) {
                return;
            }
            addWrong(wrongs, answer, candidate);
        }
    }

    private static List<String> peerFillers() {
        List<String> pool = new ArrayList<>(PEER_WRONG_FILLERS);
        for (String f : WRONG_FILLERS) {
            pool.add(peerSpeech(f));
        }
        return pool;
    }

    /** 끝 문장부호를 "다." 하나로 맞춥니다(힌트는 마침표 없이 저장된 것도 있음). */
    private static String withPeriod(String s) {
        String body = s.trim();
        while (body.endsWith(".") || body.endsWith("。")) {
            body = body.substring(0, body.length() - 1).trim();
        }
        return body + ".";
    }

    private static void addWrong(List<String> wrongs, String answer, String candidate) {
        if (wrongs.size() >= 2 || candidate == null || candidate.isBlank()) {
            return;
        }
        String n = norm(candidate);
        if (isNear(n, norm(answer))) {
            return;
        }
        for (String w : wrongs) {
            if (isNear(n, norm(w))) {
                return;
            }
        }
        wrongs.add(candidate);
    }

    /** {@code pool} 을 offset 부터 돌며 겹치지 않는 것을 2개가 될 때까지 담습니다. */
    private static void addAllFrom(List<String> wrongs, String answer, List<String> pool, int offset) {
        for (int i = 0; i < pool.size() && wrongs.size() < 2; i++) {
            addWrong(wrongs, answer, pool.get(Math.floorMod(offset + i, pool.size())));
        }
    }

    private static boolean isNear(String a, String b) {
        return a.equals(b) || a.contains(b) || b.contains(a);
    }

    private static String norm(String s) {
        return s.trim().replaceAll("[\\s\\p{Punct}]+", "").toLowerCase(Locale.ROOT);
    }

    private static String safeAction(FactSource fact) {
        String hint = fact.getSafeActionHint();
        if (hint != null && !hint.isBlank()) {
            return hint.trim();
        }
        String text = fact.getFactText().trim();
        int cut = text.indexOf('.');
        return truncate(cut > 0 ? text.substring(0, cut + 1) : text, 255);
    }

    private static List<String> distinctDangers(FactSource fact) {
        List<String> distinct = new ArrayList<>();
        for (String d : fact.dangerActionHints()) {
            String n = norm(d);
            boolean near = false;
            for (String existing : distinct) {
                if (isNear(n, norm(existing))) {
                    near = true;
                    break;
                }
            }
            if (!near) {
                distinct.add(d);
            }
        }
        return distinct;
    }

    private static String peerSpeech(String action) {
        String body = action.trim();
        while (body.endsWith(".") || body.endsWith("。")) {
            body = body.substring(0, body.length() - 1);
        }
        return "친구에게 \"" + body + "\"라고 알려 준다.";
    }

    // ---------- 그림 태그 ----------

    /** 허용 목록에 장면 태그가 있으면 그것, 없으면 허용 목록 첫 값. 그림 태그 불합격 피드백이면 다른 허용 태그로 바꿉니다. */
    private static String pickImageTag(FactSource fact, RetryFeedback feedback) {
        List<String> allowed = fact.allowedImageTagList();
        if (feedback != null && "UNREGISTERED_IMAGE_TAG".equals(feedback.reasonCode())) {
            List<String> hint = feedback.allowedImageTags() == null || feedback.allowedImageTags().isEmpty()
                    ? allowed : feedback.allowedImageTags();
            String failed = feedback.previous() == null ? null : feedback.previous().imageTag();
            int from = failed == null ? -1 : hint.indexOf(failed);
            for (int i = 1; i <= hint.size(); i++) {
                String next = hint.get(Math.floorMod(from + i, hint.size()));
                if (!next.equals(failed)) {
                    return next;
                }
            }
        }
        for (String tag : allowed) {
            if (SceneTags.isScene(tag)) {
                return tag;
            }
        }
        return allowed.isEmpty() ? FALLBACK_TAG : allowed.get(0);
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return null;
        }
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }

    private static int elapsedMs(long startNs) {
        return (int) Math.max(0, (System.nanoTime() - startNs) / 1_000_000L);
    }
}
