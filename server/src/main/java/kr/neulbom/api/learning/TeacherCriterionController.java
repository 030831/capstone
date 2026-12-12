package kr.neulbom.api.learning;

import jakarta.validation.Valid;
import java.util.List;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.learning.CriterionDtos.AssignmentProgress;
import kr.neulbom.api.learning.CriterionDtos.CriterionRequest;
import kr.neulbom.api.learning.CriterionDtos.OverviewResponse;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 활동마다 기준 정하기·없애기, 학생이 받은 활동과 기준 상태·복습 안내, 학급의 "살펴볼 것". */
@RestController
public class TeacherCriterionController {

    private final CriterionService criterionService;
    private final ClassroomOverviewService overviewService;

    public TeacherCriterionController(CriterionService criterionService, ClassroomOverviewService overviewService) {
        this.criterionService = criterionService;
        this.overviewService = overviewService;
    }

    @PutMapping("/api/teacher/assignments/{assignmentId}/criterion")
    public AssignmentProgress save(@CurrentPrincipal AuthPrincipal me, @PathVariable long assignmentId,
            @Valid @RequestBody CriterionRequest req) {
        return criterionService.saveCriterion(me.id(), assignmentId, req);
    }

    @DeleteMapping("/api/teacher/assignments/{assignmentId}/criterion")
    public AssignmentProgress delete(@CurrentPrincipal AuthPrincipal me, @PathVariable long assignmentId) {
        return criterionService.deleteCriterion(me.id(), assignmentId);
    }

    @GetMapping("/api/teacher/students/{studentId}/assignments")
    public List<AssignmentProgress> studentAssignments(@CurrentPrincipal AuthPrincipal me, @PathVariable long studentId) {
        return criterionService.studentAssignments(me.id(), studentId);
    }

    @GetMapping("/api/teacher/classrooms/{classroomId}/overview")
    public OverviewResponse overview(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId) {
        return overviewService.overview(me.id(), classroomId);
    }
}
