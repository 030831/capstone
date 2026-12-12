package kr.neulbom.api.learning;

import java.util.List;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.learning.LiveDtos.LiveResponse;
import kr.neulbom.api.learning.LiveDtos.StudentRecordRow;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 수업 중 화면(학급의 지금 상황)과 학생 목록의 최근 회차 요약. */
@RestController
public class TeacherClassroomLiveController {

    private final ClassroomLiveService service;

    public TeacherClassroomLiveController(ClassroomLiveService service) {
        this.service = service;
    }

    @GetMapping("/api/teacher/classrooms/{classroomId}/live")
    public LiveResponse live(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId) {
        return service.live(me.id(), classroomId);
    }

    @GetMapping("/api/teacher/classrooms/{classroomId}/student-records")
    public List<StudentRecordRow> studentRecords(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId) {
        return service.studentRecords(me.id(), classroomId);
    }
}
