package kr.neulbom.api.live;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import kr.neulbom.api.classroom.ClassroomRepository;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.learning.AttemptSessionRepository;
import kr.neulbom.api.learning.Medium;
import kr.neulbom.api.learning.SessionStatus;
import kr.neulbom.api.pipeline.PipelineModels.ApprovalState;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import kr.neulbom.api.pipeline.VerificationRunRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 교사: 오늘 요약 카드. 서울 날짜 기준이고, 보관한 학생은 세지 않습니다. 읽기만 합니다. */
@Service
@Transactional(readOnly = true)
public class TodaySummaryService {

    public record TodaySummary(long classroomId, String date, long activeNow, long completedToday, long pendingApprovals) {
    }

    private final ClassroomRepository classroomRepository;
    private final AttemptSessionRepository sessionRepository;
    private final VerificationRunRepository runRepository;
    private final Clock clock;

    public TodaySummaryService(ClassroomRepository classroomRepository, AttemptSessionRepository sessionRepository,
            VerificationRunRepository runRepository, Clock clock) {
        this.classroomRepository = classroomRepository;
        this.sessionRepository = sessionRepository;
        this.runRepository = runRepository;
        this.clock = clock;
    }

    public TodaySummary today(long teacherId, long classroomId) {
        classroomRepository.findByIdAndTeacherId(classroomId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
        ZoneId zone = clock.getZone();
        LocalDate today = LocalDate.now(clock);
        long active = sessionRepository.countActiveStudentsWithSession(classroomId, SessionStatus.IN_PROGRESS, Medium.WEB);
        long completed = sessionRepository.countCompletedBetween(classroomId, SessionStatus.COMPLETED,
                today.atStartOfDay(zone).toInstant(), today.plusDays(1).atStartOfDay(zone).toInstant());
        long pending = runRepository.countApprovableByTeacher(teacherId, ApprovalState.PENDING_TEACHER_APPROVAL,
                ContentType.SAFETY_ITEM, FinalAction.DISCARDED);
        return new TodaySummary(classroomId, today.toString(), active, completed, pending);
    }
}
