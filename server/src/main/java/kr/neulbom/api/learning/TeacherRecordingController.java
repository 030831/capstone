package kr.neulbom.api.learning;

import jakarta.validation.Valid;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.learning.LearningDtos.CompleteRequest;
import kr.neulbom.api.learning.LearningDtos.CompleteResponse;
import kr.neulbom.api.learning.LearningDtos.ItemResultRow;
import kr.neulbom.api.learning.LearningDtos.PaperAnswerRequest;
import kr.neulbom.api.learning.LearningDtos.SessionDetailResponse;
import kr.neulbom.api.learning.LearningDtos.SupportLevelRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 종이 회차 만들기·값 옮겨 적기·마치기, 사람의 도움 관찰 기록. */
@RestController
public class TeacherRecordingController {

    private final TeacherRecordingService service;

    public TeacherRecordingController(TeacherRecordingService service) {
        this.service = service;
    }

    @PostMapping("/api/teacher/assignments/{assignmentId}/paper-sessions")
    @ResponseStatus(HttpStatus.CREATED)
    public SessionDetailResponse createPaperSession(@CurrentPrincipal AuthPrincipal me, @PathVariable long assignmentId) {
        return service.createPaperSession(me.id(), assignmentId);
    }

    @PutMapping("/api/teacher/sessions/{sessionId}/items/{itemId}/paper-answer")
    public ItemResultRow savePaperAnswer(@CurrentPrincipal AuthPrincipal me, @PathVariable long sessionId,
            @PathVariable long itemId, @Valid @RequestBody PaperAnswerRequest req) {
        return service.savePaperAnswer(me.id(), sessionId, itemId, req);
    }

    @PostMapping("/api/teacher/sessions/{sessionId}/complete")
    public CompleteResponse completePaperSession(@CurrentPrincipal AuthPrincipal me, @PathVariable long sessionId,
            @RequestBody(required = false) CompleteRequest req) {
        return service.completePaperSession(me.id(), sessionId, req);
    }

    @PutMapping("/api/teacher/sessions/{sessionId}/items/{itemId}/support-level")
    public ItemResultRow recordSupport(@CurrentPrincipal AuthPrincipal me, @PathVariable long sessionId,
            @PathVariable long itemId, @Valid @RequestBody SupportLevelRequest req) {
        return service.recordSupport(me.id(), sessionId, itemId, req);
    }
}
