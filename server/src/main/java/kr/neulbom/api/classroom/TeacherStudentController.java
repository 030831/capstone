package kr.neulbom.api.classroom;

import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import jakarta.validation.Valid;
import kr.neulbom.api.classroom.ClassroomDtos.StudentDetailResponse;
import kr.neulbom.api.classroom.ClassroomDtos.StudentResponse;
import kr.neulbom.api.classroom.ClassroomDtos.UpdateStudentRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 학생 한 명 보기(가명, 아바타, 학급). 교사 본인 학급의 학생이 아니면 404. */
@RestController
public class TeacherStudentController {

    private final ClassroomService classroomService;

    public TeacherStudentController(ClassroomService classroomService) {
        this.classroomService = classroomService;
    }

    @GetMapping("/api/teacher/students/{studentId}")
    public StudentDetailResponse get(@CurrentPrincipal AuthPrincipal me, @PathVariable long studentId) {
        return classroomService.getStudent(me.id(), studentId);
    }

    /** 별칭·아바타·PIN 설정/해제·보관/복원(모두 선택). */
    @PatchMapping("/api/teacher/students/{studentId}")
    public StudentResponse update(@CurrentPrincipal AuthPrincipal me, @PathVariable long studentId,
            @Valid @RequestBody UpdateStudentRequest req) {
        return classroomService.updateStudent(me.id(), studentId, req);
    }
}
