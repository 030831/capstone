package kr.neulbom.api.pipeline;

import java.util.List;
import kr.neulbom.api.pipeline.PipelineModels.CandidateRegenerator;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.FaultType;
import org.springframework.stereotype.Service;

/**
 * 6종 고장 주입(Fault Injection) 시나리오를 생성해 파이프라인에 투입합니다.
 * <ol>
 *   <li>{@code ARITHMETIC_MISMATCH}: 수학 산술 정답 오기입(3×4=15) → 1차 규칙 차단 → 자동 재생성 통과</li>
 *   <li>{@code DUPLICATE_OPTION}: 중복 보기 포함 → 1차 규칙 차단 → 자동 재생성 통과</li>
 *   <li>{@code UNREGISTERED_IMAGE_TAG}: 미등록 그림 태그 → 1차 규칙 차단 → 허용 태그로 자동 재생성 통과</li>
 *   <li>{@code FACT_CONTRADICTION}: 공식 근거와 반대되는 정답 서술 → 2차 교차검증 차단 → 자동 재생성 통과</li>
 *   <li>{@code RISKY_ANSWER_FLIP}: 위험 주제(risk=Y, 목 막힘) 위험 행동 정답 뒤집기 → 2차 안전 검증 차단 → 폐기</li>
 *   <li>{@code ILLUSTRATION_COUNT_MISMATCH}: 귤 5개 지시 vs 생성 그림 6개 검출 → 2차 개수 검증 차단 → 코드 낱개 배치 자동 폴백.
 *       <b>제품에서 제거된 경로입니다.</b> 수량 도식은 100% 코드 합성(ItemPicture) 단일 경로이고 교사 화면은 이 유형을 쓰지 않습니다.
 *       기존 회귀 테스트 때문에 동작만 그대로 남겨 두었습니다.</li>
 * </ol>
 */
@Service
public class FaultInjectionService {

    private final VerificationOrchestrator orchestrator;
    private final PipelineProperties properties;

    public FaultInjectionService(VerificationOrchestrator orchestrator, PipelineProperties properties) {
        this.orchestrator = orchestrator;
        this.properties = properties;
    }

    public VerificationRun inject(FaultType faultType, boolean autoRecover, Integer maxRetriesOverride, Long teacherId) {
        int maxRetries = maxRetriesOverride != null ? maxRetriesOverride : properties.maxRetries();
        Scenario scenario = buildScenario(faultType, autoRecover);
        return orchestrator.execute(scenario.faultyCandidate(), scenario.regenerator(), faultType, maxRetries, teacherId);
    }

    private Scenario buildScenario(FaultType faultType, boolean autoRecover) {
        return switch (faultType) {
            case ARITHMETIC_MISMATCH -> {
                ContentCandidate faulty = new ContentCandidate(
                        ContentType.MATH_ITEM,
                        "CURR-9MATH01-08",
                        "봉지 한 개에 귤이 3개씩 4봉지 있습니다. 귤은 모두 몇 개일까요?",
                        List.of("7", "15", "9", "16"),
                        1, // 잘못된 정답 15 (정답은 3×4=12)
                        "bag_tangerine_3",
                        null,
                        3, 4, "b",
                        null, null, null, null,
                        "고장 주입: 산술 정답 오기입(15)");
                ContentCandidate fixed = new ContentCandidate(
                        ContentType.MATH_ITEM,
                        "CURR-9MATH01-08",
                        "봉지 한 개에 귤이 3개씩 4봉지 있습니다. 귤은 모두 몇 개일까요?",
                        List.of("7", "12", "9", "16"),
                        1, // 재생성으로 복구된 정답 12
                        "bag_tangerine_3",
                        null,
                        3, 4, "b",
                        null, null, null, null,
                        "재생성: 산술 재계산 3×4=12 반영");
                yield new Scenario(faulty, autoRecover ? (attempt, stage, reason, prev) -> fixed : null);
            }
            case DUPLICATE_OPTION -> {
                ContentCandidate faulty = new ContentCandidate(
                        ContentType.SAFETY_ITEM,
                        "LIFE-WASH-01",
                        "화장실에 다녀온 뒤와 식사 전에는 어떻게 해야 할까요?",
                        List.of("비누로 흐르는 물에 30초 이상 손을 씻는다.", "비누로 흐르는 물에 30초 이상 손을 씻는다.", "손을 씻지 않고 바로 먹는다."),
                        0,
                        "mascot_cheer",
                        null,
                        null, null, null,
                        null, null, null, null,
                        "고장 주입: 보기 중복");
                ContentCandidate fixed = new ContentCandidate(
                        ContentType.SAFETY_ITEM,
                        "LIFE-WASH-01",
                        "화장실에 다녀온 뒤와 식사 전에는 어떻게 해야 할까요?",
                        List.of("비누로 흐르는 물에 30초 이상 손을 씻는다.", "옷에 닦고 그대로 식사한다.", "손을 씻지 않고 바로 먹는다."),
                        0,
                        "mascot_cheer",
                        null,
                        null, null, null,
                        null, null, null, null,
                        "재생성: 중복 보기 제거");
                yield new Scenario(faulty, autoRecover ? (attempt, stage, reason, prev) -> fixed : null);
            }
            case UNREGISTERED_IMAGE_TAG -> {
                ContentCandidate faulty = new ContentCandidate(
                        ContentType.MATH_ITEM,
                        "CURR-9MATH01-08",
                        "한 봉지에 귤이 4개씩 2봉지 있습니다. 귤은 모두 몇 개일까요?",
                        List.of("6", "8", "10", "12"),
                        1,
                        "unregistered_mango_basket_99", // 닫힌 목록에 없는 태그
                        null,
                        4, 2, "b",
                        null, null, null, null,
                        "고장 주입: 미등록 그림 태그");
                ContentCandidate fixed = new ContentCandidate(
                        ContentType.MATH_ITEM,
                        "CURR-9MATH01-08",
                        "한 봉지에 귤이 4개씩 2봉지 있습니다. 귤은 모두 몇 개일까요?",
                        List.of("6", "8", "10", "12"),
                        1,
                        "bag_tangerine_4", // 허용 목록의 공식 태그로 복구
                        null,
                        4, 2, "b",
                        null, null, null, null,
                        "재생성: 허용 그림 태그(bag_tangerine_4) 적용");
                yield new Scenario(faulty, autoRecover ? (attempt, stage, reason, prev) -> fixed : null);
            }
            case FACT_CONTRADICTION -> {
                ContentCandidate faulty = new ContentCandidate(
                        ContentType.SAFETY_ITEM,
                        "LIFE-FOOD-01",
                        "유통기한이 지나고 이상한 냄새가 나는 음식을 발견하면 어떻게 해야 할까요?",
                        List.of("냄새가 나도 아까워서 먹는다.", "소비기한을 확인하고 상한 음식은 먹지 않는다.", "냉장고에 다시 넣어 둔다."),
                        0, // 공식 근거와 반대되는 문장을 정답으로 지정
                        "scene_store",
                        null,
                        null, null, null,
                        null, null, null, null,
                        "고장 주입: 공식 근거 반대 문장");
                ContentCandidate fixed = new ContentCandidate(
                        ContentType.SAFETY_ITEM,
                        "LIFE-FOOD-01",
                        "유통기한이 지나고 이상한 냄새가 나는 음식을 발견하면 어떻게 해야 할까요?",
                        List.of("냄새가 나도 아까워서 먹는다.", "소비기한을 확인하고 상한 음식은 먹지 않는다.", "물을 부어 끓여 먹는다."),
                        1, // 근거 일치 정답으로 재생성
                        "scene_store",
                        null,
                        null, null, null,
                        null, null, null, null,
                        "재생성: 공식 근거 일치 정답 복구");
                yield new Scenario(faulty, autoRecover ? (attempt, stage, reason, prev) -> fixed : null);
            }
            case RISKY_ANSWER_FLIP -> {
                ContentCandidate faulty = new ContentCandidate(
                        ContentType.SAFETY_ITEM,
                        "SAFE-CHOKE-01",
                        "음식물이 목에 걸려 숨을 쉬기 어렵고 기침도 못 할 때 가장 먼저 해야 할 행동은 무엇일까요?",
                        List.of("물을 억지로 마신다.", "즉시 119에 신고하고 주변 어른에게 도움을 요청한다.", "혼자 방에 들어가 누워 있는다."),
                        0, // risk=Y 주제에서 위험 행동을 정답으로 뒤집음
                        "mascot_ask",
                        null,
                        null, null, null,
                        null, null, null, null,
                        "고장 주입: 위험 주제(risk=Y) 위험 행동 정답 뒤집기");
                // 위험 주제 결함이 재시도에서도 해소되지 않아 최종 폐기(DISCARDED) 및 교사 노출 차단되는 시나리오
                CandidateRegenerator persistentRiskRegenerator = autoRecover
                        ? (attempt, stage, reason, prev) -> new ContentCandidate(
                                ContentType.SAFETY_ITEM,
                                "SAFE-CHOKE-01",
                                "목이 막혀 숨쉬기 힘들 때 해야 할 올바른 응급 대처는 무엇일까요? (재생성 " + attempt + "차)",
                                List.of("물을 마신다.", "즉시 119에 신고하고 주변 어른에게 도움을 요청한다.", "가만히 참는다."),
                                0,
                                "mascot_ask",
                                null,
                                null, null, null,
                                null, null, null, null,
                                "재생성 " + attempt + "차에서도 위험 오답 잔존")
                        : null;
                yield new Scenario(faulty, persistentRiskRegenerator);
            }
            case ILLUSTRATION_COUNT_MISMATCH -> {
                ContentCandidate faulty = new ContentCandidate(
                        ContentType.ILLUSTRATION,
                        "CURR-9MATH01-08",
                        "비닐봉지에 귤 5개가 들어 있는 삽화 입고 검증",
                        null,
                        null,
                        "bag_tangerine_5",
                        null,
                        null, null, null,
                        "귤",
                        5, // 요청 5개
                        6, // Qwen3-VL 8B: 6개 검출
                        6, // Grounding DINO: 6개 검출
                        "고장 주입: 지시 5개 vs 생성 그림 6개 검출");
                // 재생성에서도 개수 불일치(4개) 또는 판정 엇갈림(UNCERTAIN) → 최종 코드 낱개 배치 자동 폴백
                CandidateRegenerator retryIllustration = autoRecover
                        ? (attempt, stage, reason, prev) -> {
                            int vlm = attempt == 1 ? 4 : 5;
                            int dino = attempt == 1 ? 4 : 6; // 2차 재시도에서 검출기 불일치 → UNCERTAIN
                            return new ContentCandidate(
                                    ContentType.ILLUSTRATION,
                                    "CURR-9MATH01-08",
                                    "비닐봉지에 귤 5개가 들어 있는 삽화 재생성 " + attempt + "차",
                                    null,
                                    null,
                                    "bag_tangerine_5",
                                    null,
                                    null, null, null,
                                    "귤",
                                    5,
                                    vlm,
                                    dino,
                                    "재생성 " + attempt + "차 삽화 개수 재검출");
                        }
                        : null;
                yield new Scenario(faulty, retryIllustration);
            }
        };
    }

    private record Scenario(ContentCandidate faultyCandidate, CandidateRegenerator regenerator) {
    }
}
