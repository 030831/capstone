package kr.neulbom.api.studio;

import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.studio.VisualMathStudioDtos.SavePrescriptionRequest;
import kr.neulbom.api.studio.VisualMathStudioDtos.SaveSessionRequest;
import kr.neulbom.api.studio.VisualMathStudioDtos.StudentStudioStateResponse;
import kr.neulbom.api.studio.VisualMathStudioDtos.StudioWorkspaceResponse;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 시각 수학 & 오답 원인 처방 스튜디오 상태 조회·출제 조건 저장·완료 회차 영속 API. */
@RestController
@RequestMapping("/api/teacher/visual-math")
public class TeacherVisualMathStudioController {

    private final VisualMathStudioService service;

    public TeacherVisualMathStudioController(VisualMathStudioService service) {
        this.service = service;
    }

    @GetMapping("/state")
    public StudioWorkspaceResponse getWorkspace(@CurrentPrincipal AuthPrincipal me) {
        return service.loadWorkspace(me.id());
    }

    @PutMapping("/students/{studentKey}/prescription")
    public StudentStudioStateResponse savePrescription(
            @CurrentPrincipal AuthPrincipal me,
            @PathVariable String studentKey,
            @RequestBody SavePrescriptionRequest req) {
        return service.savePrescription(me.id(), studentKey, req);
    }

    @PostMapping("/students/{studentKey}/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    public StudentStudioStateResponse recordSession(
            @CurrentPrincipal AuthPrincipal me,
            @PathVariable String studentKey,
            @RequestBody SaveSessionRequest req) {
        return service.recordSession(me.id(), studentKey, req);
    }
}
