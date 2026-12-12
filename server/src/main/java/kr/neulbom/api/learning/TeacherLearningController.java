package kr.neulbom.api.learning;

import jakarta.validation.Valid;
import java.util.List;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.learning.LearningDtos.AssignRequest;
import kr.neulbom.api.learning.LearningDtos.AssignResponse;
import kr.neulbom.api.learning.LearningDtos.AssignmentResponse;
import kr.neulbom.api.learning.LearningDtos.SessionDetailResponse;
import kr.neulbom.api.learning.LearningDtos.StudentSessionSummary;
import kr.neulbom.api.learning.SummaryDtos.SummaryResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 활동 주기, 학급의 활동 목록, 회차 결과·요약, 학생의 회차 목록. */
@RestController
public class TeacherLearningController {

    private final TeacherLearningService service;
    private final SessionSummaryService summaryService;

    public TeacherLearningController(TeacherLearningService service, SessionSummaryService summaryService) {
        this.service = service;
        this.summaryService = summaryService;
    }

    @PostMapping("/api/teacher/assignments")
    public AssignResponse assign(@CurrentPrincipal AuthPrincipal me, @Valid @RequestBody AssignRequest req) {
        return service.assign(me.id(), req);
    }

    @GetMapping("/api/teacher/classrooms/{classroomId}/assignments")
    public List<AssignmentResponse> list(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId) {
        return service.listForClassroom(me.id(), classroomId);
    }

    @GetMapping("/api/teacher/sessions/{sessionId}")
    public SessionDetailResponse session(@CurrentPrincipal AuthPrincipal me, @PathVariable long sessionId) {
        return service.sessionDetail(me.id(), sessionId);
    }

    /** 회차 요약: 기록을 센 수와 사실 문장(문장마다 근거 문항과 쓰인 수). */
    @GetMapping("/api/teacher/sessions/{sessionId}/summary")
    public SummaryResponse summary(@CurrentPrincipal AuthPrincipal me, @PathVariable long sessionId) {
        return summaryService.summary(me.id(), sessionId);
    }

    @GetMapping("/api/teacher/students/{studentId}/sessions")
    public List<StudentSessionSummary> studentSessions(@CurrentPrincipal AuthPrincipal me, @PathVariable long studentId) {
        return service.studentSessions(me.id(), studentId);
    }
}
