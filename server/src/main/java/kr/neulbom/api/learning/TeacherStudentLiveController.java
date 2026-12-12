package kr.neulbom.api.learning;

import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.learning.LiveDtos.StudentLiveResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 학생 한 명의 지금 태블릿 화면(미러링). 교사 본인 학급의 학생이 아니면 404. */
@RestController
public class TeacherStudentLiveController {

    private final StudentLiveService service;

    public TeacherStudentLiveController(StudentLiveService service) {
        this.service = service;
    }

    @GetMapping("/api/teacher/students/{studentId}/live")
    public StudentLiveResponse live(@CurrentPrincipal AuthPrincipal me, @PathVariable long studentId) {
        return service.studentLive(me.id(), studentId);
    }
}
