package kr.neulbom.api.studio;

import java.time.Instant;
import java.util.List;

/** 시각 수학 스튜디오 상태·회차 영속 API 요청 및 응답 DTO. */
public final class VisualMathStudioDtos {

    private VisualMathStudioDtos() {
    }

    public record TapRecordDto(int taps, int expected) {
    }

    public record AttemptRecordDto(
            int problemIndex,
            String form,
            String ask,
            String errorCode,
            int promptStage,
            String sceneLayout,
            String supportStamp,
            int n,
            TapRecordDto countTaps) {
    }

    public record SavePrescriptionRequest(
            String alias,
            String gradeLabel,
            String themeId,
            String standard,
            int level,
            int seed,
            Integer nMax,
            List<String> favorites,
            List<AttemptRecordDto> history) {
    }

    public record SaveSessionRequest(
            String alias,
            String gradeLabel,
            String medium,
            String themeId,
            String standard,
            int level,
            int seed,
            Integer nMax,
            List<String> favorites,
            String dslSha256,
            List<AttemptRecordDto> attempts,
            String diagnosedCause,
            String recommendedMove,
            List<String> recordSentences) {
    }

    public record SessionBriefResponse(
            long sessionId,
            String medium,
            String standard,
            int level,
            int firstTryCorrect,
            int soloCount,
            int verbalCount,
            int modeledCount,
            String diagnosedCause,
            String recommendedMove,
            String dslSha256,
            Instant createdAt) {
    }

    public record StudentStudioStateResponse(
            String studentKey,
            String alias,
            String gradeLabel,
            String themeId,
            String standard,
            int level,
            int seed,
            Integer nMax,
            List<String> favorites,
            List<AttemptRecordDto> latestHistory,
            int sessionCount,
            Instant updatedAt,
            List<SessionBriefResponse> recentSessions) {
    }

    public record StudioWorkspaceResponse(
            List<StudentStudioStateResponse> students) {
    }
}
