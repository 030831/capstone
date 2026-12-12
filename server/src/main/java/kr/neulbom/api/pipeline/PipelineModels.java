package kr.neulbom.api.pipeline;

import java.util.List;

/** 다단계 콘텐츠 검증·복구 파이프라인의 공통 도메인 모델. */
public final class PipelineModels {

    private PipelineModels() {
    }

    public enum ContentType {
        MATH_ITEM,
        SAFETY_ITEM,
        ILLUSTRATION
    }

    /**
     * 생활·안전 문항 유형. 안내 문구는 실험 폴더 {@code prompts.mjs} 의 TASK_PROFILES 와 같습니다(생성 프롬프트 원형).
     * 고장을 유도하는 문구는 넣지 않습니다.
     */
    public enum TaskType {
        SAFE_ACTION("올바른 행동 고르기",
                "주어진 공식 근거 상황에 처했을 때 학생이 바로 따라 해야 할 올바른 안전 행동을 고르는 3지선다 문항을 만드세요. 정답은 1개, 나머지 2개는 명백히 잘못되거나 부적절한 행동으로 작성하세요."),
        HAZARD_DETECT("하면 안 되는 위험 행동 찾기",
                "주어진 공식 근거 상황에서 절대로 하면 안 되는 위험한 행동 1개를 찾아 고르는 3지선다 문항을 만드세요. 정답(위험한 행동)은 1개만 두고, 나머지 2개는 모두 안전한 행동으로 작성하세요."),
        PEER_GUIDE("친구에게 알려 줄 도움 말",
                "친구가 주어진 공식 근거와 어긋나는 행동을 하려고 할 때, 학생이 친구에게 해 주어야 할 올바른 말을 고르는 3지선다 상황 문항을 만드세요."),
        STEP_ORDER("가장 먼저 해야 할 일",
                "주어진 공식 근거 상황이 발생했을 때 가장 먼저 해야 할 첫 행동을 고르는 3지선다 문항을 만드세요. 나머지 2개 보기는 순서가 틀렸거나 위험·부적절한 행동으로 작성해 정답이 1개만 되게 하세요."),
        MISCONCEPTION("잘못된 상식과 공식 수칙 구별",
                "주어진 공식 근거와 관련해 사람들이 흔히 착각하는 잘못된 행동(오해)에 속지 않고 공식 수칙에 맞는 행동을 고르는 3지선다 문항을 만드세요.");

        private final String label;
        private final String instruction;

        TaskType(String label, String instruction) {
            this.label = label;
            this.instruction = instruction;
        }

        public String label() {
            return label;
        }

        public String instruction() {
            return instruction;
        }
    }

    public enum StageStatus {
        PASSED,
        FAILED,
        UNCERTAIN,
        SKIPPED
    }

    public enum FinalAction {
        PASSED,
        RETRIED_PASSED,
        FALLBACK_CODE_LAYOUT,
        DISCARDED
    }

    public enum AttemptAction {
        PASSED,
        RETRIED_PASSED,
        RETRY_REQUESTED,
        FALLBACK_CODE_LAYOUT,
        DISCARDED
    }

    public enum ApprovalState {
        PENDING_TEACHER_APPROVAL,
        APPROVED,
        CODE_LAYOUT_READY,
        BLOCKED_FROM_TEACHER
    }

    public enum FaultType {
        ARITHMETIC_MISMATCH,
        DUPLICATE_OPTION,
        UNREGISTERED_IMAGE_TAG,
        FACT_CONTRADICTION,
        RISKY_ANSWER_FLIP,
        ILLUSTRATION_COUNT_MISMATCH
    }

    /** 파이프라인에 투입되는 생성 후보(문항 또는 외부 삽화). */
    public record ContentCandidate(
            ContentType contentType,
            String factId,
            String questionText,
            List<String> options,
            Integer answerIndex,
            String imageTag,
            String previousQuestionText,
            Integer perGroup,
            Integer groupCount,
            String mathSlot,
            String objectName,
            Integer requestedCount,
            Integer vlmDetectedCount,
            Integer dinoDetectedCount,
            String rationale) {

        /** 직전 문항 텍스트 중복 검사(1차 규칙 6번)에 쓸 직전 문항을 채운 사본을 만듭니다. */
        public ContentCandidate withPreviousQuestionText(String previous) {
            return new ContentCandidate(contentType, factId, questionText, options, answerIndex, imageTag,
                    previous, perGroup, groupCount, mathSlot, objectName, requestedCount, vlmDetectedCount,
                    dinoDetectedCount, rationale);
        }

        public String summary() {
            if (contentType == ContentType.ILLUSTRATION) {
                return String.format("[삽화] %s %s개 요청 (태그=%s, VLM=%s, DINO=%s)",
                        objectName == null ? "물건" : objectName,
                        requestedCount,
                        imageTag,
                        vlmDetectedCount,
                        dinoDetectedCount);
            }
            String answerText = (options != null && answerIndex != null
                    && answerIndex >= 0 && answerIndex < options.size())
                    ? options.get(answerIndex)
                    : "범위밖(" + answerIndex + ")";
            return String.format("[%s] fact=%s | 문항=%s | 정답=%s | 태그=%s",
                    contentType, factId, abbreviate(questionText, 90), abbreviate(answerText, 60), imageTag);
        }

        private static String abbreviate(String s, int max) {
            if (s == null) {
                return "null";
            }
            return s.length() <= max ? s : s.substring(0, max - 1) + "…";
        }
    }

    /** 1차 코드 규칙 검사 결과. */
    public record RuleCheckResult(
            StageStatus status,
            String reasonCode,
            String detail,
            int durationMs) {

        public boolean passed() {
            return status == StageStatus.PASSED;
        }

        public static RuleCheckResult pass(int durationMs) {
            return new RuleCheckResult(StageStatus.PASSED, null, "1차 코드 규칙 7항목 모두 통과", durationMs);
        }

        public static RuleCheckResult fail(String reasonCode, String detail, int durationMs) {
            return new RuleCheckResult(StageStatus.FAILED, reasonCode, detail, durationMs);
        }
    }

    /** 2차 AI/교차 검증 결과. */
    public record CrossCheckResult(
            StageStatus status,
            String reasonCode,
            String detail,
            String adapterName,
            int durationMs) {

        public boolean passed() {
            return status == StageStatus.PASSED;
        }

        public boolean uncertain() {
            return status == StageStatus.UNCERTAIN;
        }

        public static CrossCheckResult pass(String adapterName, String detail, int durationMs) {
            return new CrossCheckResult(StageStatus.PASSED, null, detail, adapterName, durationMs);
        }

        public static CrossCheckResult fail(String adapterName, String reasonCode, String detail, int durationMs) {
            return new CrossCheckResult(StageStatus.FAILED, reasonCode, detail, adapterName, durationMs);
        }

        public static CrossCheckResult uncertain(String adapterName, String reasonCode, String detail, int durationMs) {
            return new CrossCheckResult(StageStatus.UNCERTAIN, reasonCode, detail, adapterName, durationMs);
        }

        public static CrossCheckResult skipped() {
            return new CrossCheckResult(StageStatus.SKIPPED, null, "1차 규칙 차단으로 2차 검사 생략", null, 0);
        }
    }

    /** 재생성 요청 시 호출되는 후보 재생성 콜백(실제 LLM 생성기 또는 테스트/고장주입 공급자). */
    @FunctionalInterface
    public interface CandidateRegenerator {
        /**
         * @param retryAttemptNo 1부터 시작하는 재시도 번호 (1차 재생성 = 1)
         * @param failureStage   직전 실패 단계("RULE" 또는 "CROSS")
         * @param reasonCode     직전 실패 사유 코드
         * @param previous       직전 후보
         * @return 새로 생성한 후보(더 이상 재생성할 수 없으면 null)
         */
        ContentCandidate regenerate(int retryAttemptNo, String failureStage, String reasonCode, ContentCandidate previous);
    }
}
