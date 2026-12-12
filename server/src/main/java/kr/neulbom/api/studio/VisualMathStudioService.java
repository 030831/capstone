package kr.neulbom.api.studio;

import java.time.Clock;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.studio.VisualMathStudioDtos.AttemptRecordDto;
import kr.neulbom.api.studio.VisualMathStudioDtos.SavePrescriptionRequest;
import kr.neulbom.api.studio.VisualMathStudioDtos.SaveSessionRequest;
import kr.neulbom.api.studio.VisualMathStudioDtos.SessionBriefResponse;
import kr.neulbom.api.studio.VisualMathStudioDtos.StudentStudioStateResponse;
import kr.neulbom.api.studio.VisualMathStudioDtos.StudioWorkspaceResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * 시각 수학 & 오답 원인 처방 스튜디오 영속 서비스.
 * 모든 데이터는 로그인한 교사(teacherId) 범위로 격리하며,
 * 8문항 회차 불변식(문항 수 8개, 도움 도장 합계 8개, 64자 SHA-256 해시)을 검증한 뒤 저장합니다.
 */
@Service
public class VisualMathStudioService {

    private static final int REQUIRED_ATTEMPT_COUNT = 8;
    private static final Pattern STUDENT_KEY_PATTERN = Pattern.compile("^[a-z0-9_-]{2,40}$");
    private static final Pattern SHA256_PATTERN = Pattern.compile("^[0-9a-f]{64}$");
    private static final Set<String> ALLOWED_MEDIA = Set.of("WEB", "PAPER");
    private static final Set<String> ALLOWED_THEMES = Set.of("bakery", "fruit", "stationery", "store");
    private static final Set<String> ALLOWED_STAMPS = Set.of("혼", "말", "시");

    private final VisualMathStudentStateRepository stateRepository;
    private final VisualMathSessionRepository sessionRepository;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public VisualMathStudioService(
            VisualMathStudentStateRepository stateRepository,
            VisualMathSessionRepository sessionRepository,
            ObjectMapper objectMapper,
            Clock clock) {
        this.stateRepository = stateRepository;
        this.sessionRepository = sessionRepository;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public StudioWorkspaceResponse loadWorkspace(long teacherId) {
        List<VisualMathStudentState> states = stateRepository.findByTeacherIdOrderByIdAsc(teacherId);
        List<StudentStudioStateResponse> items = states.stream()
                .map(state -> toResponse(teacherId, state))
                .toList();
        return new StudioWorkspaceResponse(items);
    }

    @Transactional
    public StudentStudioStateResponse savePrescription(long teacherId, String studentKey, SavePrescriptionRequest req) {
        validateStudentKey(studentKey);
        if (req == null) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
        validateRequestCore(req.themeId(), req.standard(), req.level(), req.favorites());

        Instant now = Instant.now(clock);
        String favoritesJson = writeJson(req.favorites());
        List<AttemptRecordDto> safeHistory = req.history() == null ? List.of() : req.history();
        if (!safeHistory.isEmpty() && safeHistory.size() != REQUIRED_ATTEMPT_COUNT) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }

        VisualMathStudentState state = stateRepository.findByTeacherIdAndStudentKey(teacherId, studentKey)
                .map(existing -> {
                    existing.updatePrescription(
                            req.alias(),
                            req.gradeLabel(),
                            req.themeId(),
                            req.standard(),
                            req.level(),
                            req.seed(),
                            req.nMax(),
                            favoritesJson,
                            now);
                    return existing;
                })
                .orElseGet(() -> stateRepository.save(new VisualMathStudentState(
                        teacherId,
                        studentKey,
                        defaultIfBlank(req.alias(), studentKey),
                        defaultIfBlank(req.gradeLabel(), "특수학급"),
                        req.themeId(),
                        req.standard(),
                        req.level(),
                        req.seed(),
                        req.nMax(),
                        favoritesJson,
                        writeJson(safeHistory),
                        safeHistory.isEmpty() ? 0 : 1,
                        now)));

        return toResponse(teacherId, state);
    }

    @Transactional
    public StudentStudioStateResponse recordSession(long teacherId, String studentKey, SaveSessionRequest req) {
        validateStudentKey(studentKey);
        if (req == null) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
        validateRequestCore(req.themeId(), req.standard(), req.level(), req.favorites());
        if (req.medium() == null || !ALLOWED_MEDIA.contains(req.medium())) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
        if (req.dslSha256() == null || !SHA256_PATTERN.matcher(req.dslSha256()).matches()) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
        if (req.attempts() == null || req.attempts().size() != REQUIRED_ATTEMPT_COUNT) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }

        int firstTryCorrect = 0;
        int solo = 0;
        int verbal = 0;
        int modeled = 0;
        for (int i = 0; i < req.attempts().size(); i++) {
            AttemptRecordDto attempt = req.attempts().get(i);
            if (attempt == null || attempt.problemIndex() != i) {
                throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
            }
            String stamp = resolveStamp(attempt);
            if ("혼".equals(stamp)) {
                solo++;
            } else if ("시".equals(stamp)) {
                modeled++;
            } else {
                verbal++;
            }
            if (attempt.errorCode() == null || attempt.errorCode().isBlank()) {
                firstTryCorrect++;
            }
        }
        if (solo + verbal + modeled != REQUIRED_ATTEMPT_COUNT) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }

        Instant now = Instant.now(clock);
        String favoritesJson = writeJson(req.favorites());
        String attemptsJson = writeJson(req.attempts());
        List<String> sentences = req.recordSentences() == null ? List.of() : req.recordSentences();
        String sentencesJson = writeJson(sentences);
        String diagnosedCause = defaultIfBlank(req.diagnosedCause(), "NONE");
        String recommendedMove = defaultIfBlank(req.recommendedMove(), "hold");

        sessionRepository.save(new VisualMathSession(
                teacherId,
                studentKey,
                req.medium(),
                req.themeId(),
                req.standard(),
                req.level(),
                req.seed(),
                req.dslSha256(),
                firstTryCorrect,
                solo,
                verbal,
                modeled,
                diagnosedCause,
                recommendedMove,
                attemptsJson,
                sentencesJson,
                now));

        VisualMathStudentState state = stateRepository.findByTeacherIdAndStudentKey(teacherId, studentKey)
                .map(existing -> {
                    existing.applyCompletedSession(
                            req.themeId(),
                            req.standard(),
                            req.level(),
                            req.seed(),
                            req.nMax(),
                            favoritesJson,
                            attemptsJson,
                            now);
                    return existing;
                })
                .orElseGet(() -> stateRepository.save(new VisualMathStudentState(
                        teacherId,
                        studentKey,
                        defaultIfBlank(req.alias(), studentKey),
                        defaultIfBlank(req.gradeLabel(), "특수학급"),
                        req.themeId(),
                        req.standard(),
                        req.level(),
                        req.seed(),
                        req.nMax(),
                        favoritesJson,
                        attemptsJson,
                        1,
                        now)));

        return toResponse(teacherId, state);
    }

    private StudentStudioStateResponse toResponse(long teacherId, VisualMathStudentState state) {
        List<String> favorites = readJson(state.getFavoritesJson(), new TypeReference<>() {
        });
        List<AttemptRecordDto> history = readJson(state.getLatestHistoryJson(), new TypeReference<>() {
        });
        List<VisualMathSession> latestFive = sessionRepository
                .findTop5ByTeacherIdAndStudentKeyOrderByIdDesc(teacherId, state.getStudentKey());
        List<SessionBriefResponse> chronological = new java.util.ArrayList<>(latestFive.stream()
                .map(s -> new SessionBriefResponse(
                        s.getId(),
                        s.getMedium(),
                        s.getStandardCode(),
                        s.getLevelNum(),
                        s.getFirstTryCorrect(),
                        s.getSoloCount(),
                        s.getVerbalCount(),
                        s.getModeledCount(),
                        s.getDiagnosedCause(),
                        s.getRecommendedMove(),
                        s.getDslSha256(),
                        s.getCreatedAt()))
                .toList());
        Collections.reverse(chronological);

        return new StudentStudioStateResponse(
                state.getStudentKey(),
                state.getAlias(),
                state.getGradeLabel(),
                state.getThemeId(),
                state.getStandardCode(),
                state.getLevelNum(),
                state.getSeedNum(),
                state.getNMax(),
                favorites,
                history,
                state.getSessionCount(),
                state.getUpdatedAt(),
                chronological);
    }

    private static void validateStudentKey(String studentKey) {
        if (studentKey == null || !STUDENT_KEY_PATTERN.matcher(studentKey).matches()) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
    }

    private static void validateRequestCore(String themeId, String standard, int level, List<String> favorites) {
        if (themeId == null || !ALLOWED_THEMES.contains(themeId)) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
        if (standard == null || standard.isBlank() || standard.length() > 30) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
        if (level < 1 || level > 3) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
        if (favorites == null || favorites.isEmpty() || favorites.size() > 10) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
        }
    }

    private static String resolveStamp(AttemptRecordDto attempt) {
        if (attempt.supportStamp() != null && ALLOWED_STAMPS.contains(attempt.supportStamp())) {
            return attempt.supportStamp();
        }
        if (attempt.promptStage() <= 0) {
            return "혼";
        }
        if (attempt.promptStage() >= 3) {
            return "시";
        }
        return "말";
    }

    private static String defaultIfBlank(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new NeulbomException(ErrorCode.INTERNAL_ERROR);
        }
    }

    private <T> T readJson(String raw, TypeReference<T> ref) {
        try {
            return objectMapper.readValue(raw, ref);
        } catch (Exception e) {
            throw new NeulbomException(ErrorCode.INTERNAL_ERROR);
        }
    }
}
