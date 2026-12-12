package kr.neulbom.api.learning;

import jakarta.validation.Valid;
import java.util.List;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.learning.LearningDtos.CompleteRequest;
import kr.neulbom.api.learning.LearningDtos.CompleteResponse;
import kr.neulbom.api.learning.LearningDtos.StudentAssignmentResponse;
import kr.neulbom.api.learning.LearningDtos.StudentSessionResponse;
import kr.neulbom.api.learning.LearningDtos.SubmitRequest;
import kr.neulbom.api.learning.LearningDtos.SubmitResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** 학생: 내 활동, 회차 시작, 답 제출, 회차 마치기. */
@RestController
public class StudentLearningController {

    private final StudentLearningService learningService;
    private final SubmissionService submissionService;

    public StudentLearningController(StudentLearningService learningService, SubmissionService submissionService) {
        this.learningService = learningService;
        this.submissionService = submissionService;
    }

    @GetMapping("/api/student/assignments")
    public List<StudentAssignmentResponse> myAssignments(@CurrentPrincipal AuthPrincipal me) {
        return learningService.myAssignments(me.id());
    }

    @PostMapping("/api/student/assignments/{assignmentId}/sessions")
    public StudentSessionResponse startOrResume(@CurrentPrincipal AuthPrincipal me, @PathVariable long assignmentId) {
        return learningService.startOrResume(me.id(), assignmentId);
    }

    @PostMapping("/api/student/sessions/{sessionId}/items/{itemId}/submissions")
    public SubmitResponse submit(@CurrentPrincipal AuthPrincipal me, @PathVariable long sessionId,
            @PathVariable long itemId, @Valid @RequestBody SubmitRequest req) {
        return submissionService.submit(me.id(), sessionId, itemId, req);
    }

    @PostMapping("/api/student/sessions/{sessionId}/complete")
    public CompleteResponse complete(@CurrentPrincipal AuthPrincipal me, @PathVariable long sessionId,
            @RequestBody(required = false) CompleteRequest req) {
        return learningService.complete(me.id(), sessionId, req);
    }
}
