package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kr.neulbom.api.item.SceneTags;
import kr.neulbom.api.pipeline.CandidateGenerator.GenerationResult;
import kr.neulbom.api.pipeline.CandidateGenerator.RetryFeedback;
import kr.neulbom.api.pipeline.FactSourceLoader.FactRecord;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.CrossCheckResult;
import kr.neulbom.api.pipeline.PipelineModels.RuleCheckResult;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** DB 없이 시드 근거 50건(안전 40건)으로 결정론 생성기를 검증합니다. */
class DeterministicCandidateGeneratorTest {

    /** 허용 태그 맨 앞에 들어가야 하는 장면 태그(작업 지시서 매핑). 여기에 없는 안전 근거는 장면 태그가 없습니다. */
    private static final Map<String, List<String>> SCENES = Map.ofEntries(
            Map.entry("SAFE-FIRE-01", List.of("safety_fire_exit", "safety_fire_towel")),
            Map.entry("SAFE-FIRE-02", List.of("safety_fire_alarm", "safety_fire_exit")),
            Map.entry("SAFE-ELEC-01", List.of("safety_elec_plug")),
            Map.entry("SAFE-ELEC-02", List.of("safety_elec_multitap")),
            Map.entry("SAFE-GAS-01", List.of("safety_gas_window")),
            Map.entry("SAFE-GAS-02", List.of("safety_gas_valve")),
            Map.entry("SAFE-QUAKE-01", List.of("safety_quake_desk")),
            Map.entry("SAFE-QUAKE-02", List.of("safety_quake_park")),
            Map.entry("SAFE-BURN-01", List.of("safety_burn_water")),
            Map.entry("SAFE-BURN-02", List.of("safety_burn_water")),
            Map.entry("SAFE-CHOKE-01", List.of("safety_choke_119")),
            Map.entry("SAFE-CHOKE-02", List.of("safety_choke_chew")),
            Map.entry("SAFE-TRAFFIC-01", List.of("safety_traffic_crosswalk")),
            Map.entry("SAFE-TRAFFIC-02", List.of("safety_traffic_sidewalk")),
            Map.entry("SAFE-MED-01", List.of("safety_med_water")),
            Map.entry("SAFE-MED-02", List.of("safety_med_water")),
            Map.entry("SAFE-CHEM-01", List.of("safety_chem_bottle")),
            Map.entry("SAFE-CHEM-02", List.of("safety_chem_bottle", "safety_chem_vent")),
            Map.entry("SAFE-BLEED-01", List.of("safety_bleed_nose")),
            Map.entry("SAFE-BLEED-02", List.of("safety_bleed_gauze")),
            Map.entry("SAFE-HEAT-01", List.of("safety_heat_shade")),
            Map.entry("SAFE-HEAT-02", List.of("safety_heat_shade")),
            Map.entry("SAFE-ELEV-01", List.of("safety_elev_button")),
            Map.entry("SAFE-ELEV-02", List.of("safety_escalator_rail")),
            Map.entry("SAFE-FLOOD-01", List.of("safety_flood_high")),
            Map.entry("SAFE-FLOOD-02", List.of("safety_typhoon_indoor")),
            Map.entry("SAFE-WATER-01", List.of("safety_water_vest")),
            Map.entry("SAFE-WATER-02", List.of("safety_water_throw")),
            Map.entry("SAFE-COLD-01", List.of("safety_cold_gloves")),
            Map.entry("SAFE-COLD-02", List.of("safety_cold_warm")),
            Map.entry("SAFE-STRANGER-01", List.of("safety_missing_stop")),
            Map.entry("SAFE-STRANGER-02", List.of("safety_stranger_no")),
            Map.entry("SAFE-KITCHEN-01", List.of("safety_kitchen_microwave")),
            Map.entry("SAFE-KITCHEN-02", List.of("safety_kitchen_handle")),
            Map.entry("LIFE-WASH-01", List.of("life_hand_wash")));

    private static List<FactSource> safetyFacts;
    private static Set<String> registeredTags;

    private final DeterministicCandidateGenerator generator = new DeterministicCandidateGenerator();

    @BeforeAll
    static void loadSeed() {
        FactSourceLoader loader = new FactSourceLoader(JsonMapper.builder().build(), null, Clock.systemUTC());
        List<FactRecord> records = loader.readSeedJson();
        List<FactSource> safety = new ArrayList<>();
        Set<String> tags = new HashSet<>(SceneTags.all());
        for (FactRecord r : records) {
            tags.addAll(r.allowedImageTags());
            if ("SAFETY_LIFE".equals(r.category())) {
                safety.add(new FactSource(r.factId(), r.sourceOrg(), r.standardCode(), r.category(), r.factText(),
                        r.safeActionHint(), r.dangerActionHint(), r.riskFlag(), r.allowedImageTags(), Instant.EPOCH));
            }
        }
        safetyFacts = safety;
        registeredTags = tags;
    }

    @Test
    @DisplayName("안전 근거 40건 × 문항 유형 5종(200건) 모두 1차 코드 규칙을 통과한다")
    void 안전근거40건_유형5종_1차규칙_전부_통과() {
        assertThat(safetyFacts).hasSize(40);
        for (FactSource fact : safetyFacts) {
            for (TaskType type : TaskType.values()) {
                GenerationResult result = generator.generate(fact, type, null, List.of());
                ContentCandidate c = result.candidate();
                RuleCheckResult rule = RuleStageVerifier.verifyPure(c, fact, registeredTags);
                assertThat(rule.passed()).as("%s/%s 1차 규칙: %s %s", fact.getFactId(), type, rule.reasonCode(), rule.detail()).isTrue();
                assertThat(result.isFailure()).isFalse();
                assertThat(c.options()).as("%s/%s 보기", fact.getFactId(), type).hasSize(3).doesNotHaveDuplicates();
                assertThat(c.answerIndex()).isBetween(0, 2);
                assertThat(c.rationale()).isNotBlank();
            }
        }
    }

    @Test
    @DisplayName("같은 생성기 결과를 2차 결정론 심판에 넣어도 200건 모두 통과한다(위험 행동 고르기 문항 극성 포함)")
    void 안전근거40건_유형5종_2차_결정론심판도_통과() {
        DeterministicCrossStageVerifier cross = new DeterministicCrossStageVerifier();
        List<String> failures = new ArrayList<>();
        for (FactSource fact : safetyFacts) {
            for (TaskType type : TaskType.values()) {
                ContentCandidate c = generator.generate(fact, type, null, List.of()).candidate();
                CrossCheckResult r = cross.verify(c, fact);
                if (!r.passed()) {
                    failures.add(String.format("%s/%s %s | %s %s", fact.getFactId(), type, r.reasonCode(),
                            c.questionText(), c.options()));
                }
            }
        }
        assertThat(failures).isEmpty();
    }

    @Test
    @DisplayName("보기 균형(P4): 안전 근거 40건 × 유형 5종 전부 정답만 긴 단서가 없고(lengthCue=false) 끝맺음이 같다(endingConsistent=true)")
    void 안전근거40건_유형5종_보기균형() {
        List<String> failures = new ArrayList<>();
        int checked = 0;
        for (FactSource fact : safetyFacts) {
            for (TaskType type : TaskType.values()) {
                ContentCandidate c = generator.generate(fact, type, null, List.of()).candidate();
                OptionBalance b = OptionBalance.of(c.options(), c.answerIndex());
                checked++;
                if (b == null || b.lengthCue() || !b.endingConsistent()) {
                    failures.add(String.format("%s/%s %s ratio=%.2f %s", fact.getFactId(), type,
                            b == null ? "null" : b.status(), b == null ? 0 : b.ratio(), c.options()));
                }
                for (String option : c.options()) {
                    assertThat(option).as("%s/%s 보기 끝맺음", fact.getFactId(), type).endsWith("다.");
                }
            }
        }
        assertThat(checked).isEqualTo(200);
        assertThat(failures).as("보기 균형 실패 목록").isEmpty();
    }

    @Test
    @DisplayName("재생성(shift 1·2)으로 만든 보기도 정답만 긴 단서가 없다")
    void 재생성_보기도_균형() {
        List<String> failures = new ArrayList<>();
        for (FactSource fact : safetyFacts) {
            for (TaskType type : TaskType.values()) {
                for (int retry = 1; retry <= 2; retry++) {
                    ContentCandidate prev = generator.generate(fact, type, null, List.of()).candidate();
                    RetryFeedback fb = new RetryFeedback(retry, "CROSS", "AMBIGUOUS_MULTIPLE_ANSWERS", "t",
                            fact.allowedImageTagList(), prev);
                    ContentCandidate c = generator.generate(fact, type, fb, List.of()).candidate();
                    OptionBalance b = OptionBalance.of(c.options(), c.answerIndex());
                    if (b == null || b.lengthCue() || !b.endingConsistent()) {
                        failures.add(String.format("%s/%s retry=%d %s %s", fact.getFactId(), type, retry,
                                b == null ? "null" : b.status(), c.options()));
                    }
                }
            }
        }
        assertThat(failures).isEmpty();
    }

    @Test
    @DisplayName("보기 문장(40건 × 5종 × 재시도 0~2, 1,800개)에 같은 어절·구절이 연속 두 번 나오는 것이 0건이고, 판단 말머리(그냥/급한 마음에/괜찮겠지)를 덧붙이지 않는다")
    void 보기에_같은말_연속반복_없음() {
        List<String> repeated = new ArrayList<>();
        List<String> judgedLeads = new ArrayList<>();
        int count = 0;
        for (FactSource fact : safetyFacts) {
            String original = fact.getDangerActionHint() + "|" + fact.getSafeActionHint();
            for (TaskType type : TaskType.values()) {
                ContentCandidate first = generator.generate(fact, type, null, List.of()).candidate();
                for (int retry = 0; retry <= 2; retry++) {
                    RetryFeedback fb = retry == 0 ? null
                            : new RetryFeedback(retry, "CROSS", "AMBIGUOUS_MULTIPLE_ANSWERS", "t", fact.allowedImageTagList(), first);
                    ContentCandidate c = retry == 0 ? first : generator.generate(fact, type, fb, List.of()).candidate();
                    for (String option : c.options()) {
                        count++;
                        if (hasConsecutiveRepeat(option)) {
                            repeated.add(fact.getFactId() + "/" + type + "/" + retry + " " + option);
                        }
                        for (String lead : List.of("급한 마음에", "괜찮겠지 하고", "별일 아니라고")) {
                            if (option.contains(lead) && !original.contains(lead)) {
                                judgedLeads.add(fact.getFactId() + "/" + type + "/" + retry + " " + option);
                            }
                        }
                    }
                }
            }
        }
        assertThat(count).isEqualTo(1800);
        assertThat(repeated).as("같은 어절·구절 연속 반복").isEmpty();
        assertThat(judgedLeads).as("판단 말머리 덧붙임").isEmpty();
    }

    /** 어절 1~3개짜리 묶음이 바로 이어서 한 번 더 나오면 true("흔들릴 때 흔들릴 때", "그냥 그냥"). 문장부호·따옴표는 무시. */
    private static boolean hasConsecutiveRepeat(String text) {
        String[] w = text.replaceAll("[\"'.,!?]", " ").trim().split("\\s+");
        for (int n = 1; n <= 3; n++) {
            for (int i = 0; i + 2 * n <= w.length; i++) {
                boolean same = true;
                for (int k = 0; k < n && same; k++) {
                    same = w[i + k].equals(w[i + n + k]);
                }
                if (same) {
                    return true;
                }
            }
        }
        return false;
    }

    @Test
    @DisplayName("상황 구절이 위험 행동 문구와 겹치면 겹치는 끝 낱말을 빼고 붙인다")
    void 상황구절_겹침_처리() {
        assertThat(DeterministicCandidateGenerator.situationAlreadyIn("실내에서 지진으로 땅이 흔들릴 때", "흔들릴 때 밖으로 뛰어간다."))
                .isTrue();
        assertThat(DeterministicCandidateGenerator.overlapFreeHead("실내에서 지진으로 땅이 흔들릴 때", "흔들릴 때 밖으로 뛰어간다."))
                .isEqualTo("실내에서 지진으로 땅이");
        assertThat(DeterministicCandidateGenerator.situationAlreadyIn("횡단보도를 건널 때", "빨간불에 뛰어 건넌다.")).isFalse();
        FactSource quake = fact("SAFE-QUAKE-01");
        String stretched = DeterministicCandidateGenerator.stretchDanger(quake, "흔들릴 때 밖으로 뛰어간다", 30);
        assertThat(stretched).isEqualTo("실내에서 지진으로 땅이 흔들릴 때 밖으로 뛰어간다.");
    }

    @Test
    @DisplayName("정답 위치는 factId 해시로 정해져 같은 입력이면 항상 같고, 문항 유형별 질문 문장이 다르다")
    void 정답위치_결정론과_유형별_질문() {
        FactSource quake = fact("SAFE-QUAKE-01");
        ContentCandidate a1 = generator.generate(quake, TaskType.SAFE_ACTION, null, List.of()).candidate();
        ContentCandidate a2 = generator.generate(quake, TaskType.SAFE_ACTION, null, List.of()).candidate();
        assertThat(a1).isEqualTo(a2);
        assertThat(a1.answerIndex()).isEqualTo(Math.floorMod("SAFE-QUAKE-01".hashCode() * 31 + TaskType.SAFE_ACTION.ordinal(), 3));
        assertThat(a1.options().get(a1.answerIndex())).isEqualTo(quake.getSafeActionHint());
        assertThat(a1.questionText()).contains("올바른 행동은 무엇일까요?");

        ContentCandidate hazard = generator.generate(quake, TaskType.HAZARD_DETECT, null, List.of()).candidate();
        assertThat(hazard.questionText()).contains("하면 안 되는 행동은 무엇일까요?");
        // 보기 끝맺음을 "~다." 로 통일하므로(P4) 정답은 위험 행동 힌트에 마침표만 붙인 문장입니다.
        assertThat(quake.dangerActionHints().stream().map(h -> h + ".").toList())
                .contains(hazard.options().get(hazard.answerIndex()));
        assertThat(hazard.options()).contains(quake.getSafeActionHint());

        // 정답 위치가 한 곳에 몰리지 않는다(근거 40건 × 유형 5종에서 3개 자리를 모두 쓴다)
        Set<Integer> positions = new HashSet<>();
        for (FactSource f : safetyFacts) {
            positions.add(generator.generate(f, TaskType.SAFE_ACTION, null, List.of()).candidate().answerIndex());
        }
        assertThat(positions).containsExactlyInAnyOrder(0, 1, 2);
    }

    @Test
    @DisplayName("장면 태그가 허용 목록에 있으면 그 태그를, 없으면 허용 목록 첫 값을 고른다")
    void 장면_태그_선택() {
        int withScene = 0;
        for (FactSource fact : safetyFacts) {
            ContentCandidate c = generator.generate(fact, TaskType.SAFE_ACTION, null, List.of()).candidate();
            List<String> scenes = SCENES.get(fact.getFactId());
            if (scenes != null) {
                withScene++;
                assertThat(fact.allowedImageTagList()).as(fact.getFactId()).startsWith(scenes.toArray(String[]::new));
                assertThat(SceneTags.isScene(c.imageTag())).as(fact.getFactId()).isTrue();
                assertThat(c.imageTag()).isEqualTo(scenes.get(0));
            } else {
                assertThat(SceneTags.isScene(c.imageTag())).as(fact.getFactId()).isFalse();
                assertThat(c.imageTag()).isEqualTo(fact.allowedImageTagList().get(0));
            }
        }
        assertThat(withScene).isEqualTo(35);
        assertThat(SceneTags.all()).hasSize(33);
    }

    @Test
    @DisplayName("직전 문항과 겹치면 다른 문장 틀로 바꿔 1차 규칙의 텍스트 중복 기준(85%) 아래로 만든다")
    void 직전_문항과_겹치지_않게_다시_쓴다() {
        FactSource fact = fact("SAFE-FIRE-01");
        String first = generator.generate(fact, TaskType.SAFE_ACTION, null, List.of()).candidate().questionText();
        List<String> history = new ArrayList<>(List.of(first));
        for (int i = 0; i < 6; i++) {
            String next = generator.generate(fact, TaskType.SAFE_ACTION, null, history).candidate().questionText();
            assertThat(RuleStageVerifier.bigramJaccard(next, history.get(history.size() - 1)))
                    .as("%d번째 새 문항", i + 1).isLessThan(RuleStageVerifier.MAX_DUPLICATION_SIMILARITY);
            history.add(next);
        }
    }

    @Test
    @DisplayName("그림 태그 불합격 피드백을 받으면 근거의 다른 허용 태그로 바꾸고 문장은 그대로 둔다")
    void 재생성_피드백_그림태그() {
        FactSource fact = fact("SAFE-FIRE-01");
        ContentCandidate bad = generator.generate(fact, TaskType.SAFE_ACTION, null, List.of()).candidate();
        ContentCandidate withUnknownTag = new ContentCandidate(bad.contentType(), bad.factId(), bad.questionText(),
                bad.options(), bad.answerIndex(), "unregistered_xyz", null, null, null, null, null, null, null, null,
                bad.rationale());
        RetryFeedback feedback = new RetryFeedback(1, "RULE", "UNREGISTERED_IMAGE_TAG",
                "등록된 자산 목록에 없는 그림 태그입니다: 'unregistered_xyz'", fact.allowedImageTagList(), withUnknownTag);
        ContentCandidate fixed = generator.generate(fact, TaskType.SAFE_ACTION, feedback, List.of()).candidate();
        assertThat(fact.allowedImageTagList()).contains(fixed.imageTag());
        assertThat(fixed.imageTag()).isNotEqualTo("unregistered_xyz");
        assertThat(fixed.questionText()).isEqualTo(bad.questionText());
        assertThat(RuleStageVerifier.verifyPure(fixed, fact, registeredTags).passed()).isTrue();
    }

    @Test
    @DisplayName("2차 결정론 심판은 '하면 안 되는 행동' 문항에서 안전 행동을 정답으로 하거나 위험 보기가 둘이면 차단한다")
    void 위험행동_고르기_문항_극성_차단() {
        DeterministicCrossStageVerifier cross = new DeterministicCrossStageVerifier();
        FactSource fact = fact("SAFE-QUAKE-01");
        String stem = "지진으로 땅이 흔들릴 때 하면 안 되는 행동은 무엇일까요?";
        ContentCandidate safeAsAnswer = new ContentCandidate(ContentType.SAFETY_ITEM, "SAFE-QUAKE-01", stem,
                List.of("탁자 아래로 들어가 머리를 보호하고 흔들림이 멈추면 계단으로 대피한다.", "엘리베이터를 타고 내려간다",
                        "주변 어른에게 알리고 도움을 청한다."),
                0, "safety_quake_desk", null, null, null, null, null, null, null, null, "t");
        assertThat(cross.verify(safeAsAnswer, fact).reasonCode()).isEqualTo("FACT_CONTRADICTION");

        ContentCandidate twoDangers = new ContentCandidate(ContentType.SAFETY_ITEM, "SAFE-QUAKE-01", stem,
                List.of("엘리베이터를 타고 내려간다", "유리창 옆에 서 있는다", "주변 어른에게 알리고 도움을 청한다."),
                0, "safety_quake_desk", null, null, null, null, null, null, null, null, "t");
        assertThat(cross.verify(twoDangers, fact).reasonCode()).isEqualTo("AMBIGUOUS_MULTIPLE_ANSWERS");
    }

    @Test
    @DisplayName("오프라인 생성기는 실제 LLM 이 아니라고 스스로 밝힌다")
    void 어댑터_정보() {
        assertThat(generator.adapterName()).isEqualTo("deterministic");
        assertThat(generator.isLive()).isFalse();
    }

    private static FactSource fact(String factId) {
        return safetyFacts.stream().filter(f -> f.getFactId().equals(factId)).findFirst().orElseThrow();
    }
}
