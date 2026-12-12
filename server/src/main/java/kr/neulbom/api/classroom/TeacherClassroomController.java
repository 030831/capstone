package kr.neulbom.api.classroom;

import jakarta.validation.Valid;
import java.util.List;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.classroom.ClassroomDtos.ClassroomResponse;
import kr.neulbom.api.classroom.ClassroomDtos.CreateClassroomRequest;
import kr.neulbom.api.classroom.ClassroomDtos.CreateStudentRequest;
import kr.neulbom.api.classroom.ClassroomDtos.StudentResponse;
import kr.neulbom.api.classroom.ClassroomDtos.UpdateClassroomRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 학급과 학생 관리. */
@RestController
@RequestMapping("/api/teacher/classrooms")
public class TeacherClassroomController {

    private final ClassroomService classroomService;

    public TeacherClassroomController(ClassroomService classroomService) {
        this.classroomService = classroomService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ClassroomResponse create(@CurrentPrincipal AuthPrincipal me, @Valid @RequestBody CreateClassroomRequest req) {
        return classroomService.create(me.id(), req);
    }

    @GetMapping
    public List<ClassroomResponse> list(@CurrentPrincipal AuthPrincipal me) {
        return classroomService.listMine(me.id());
    }

    @GetMapping("/{classroomId}")
    public ClassroomResponse get(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId) {
        return classroomService.getMine(me.id(), classroomId);
    }

    @PostMapping("/{classroomId}/students")
    @ResponseStatus(HttpStatus.CREATED)
    public StudentResponse addStudent(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId,
            @Valid @RequestBody CreateStudentRequest req) {
        return classroomService.addStudent(me.id(), classroomId, req);
    }

    /** 기본은 보관하지 않은 학생만. includeArchived=true 면 보관한 학생까지. */
    @GetMapping("/{classroomId}/students")
    public List<StudentResponse> listStudents(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId,
            @RequestParam(defaultValue = "false") boolean includeArchived) {
        return classroomService.listStudents(me.id(), classroomId, includeArchived);
    }

    @PatchMapping("/{classroomId}")
    public ClassroomResponse rename(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId,
            @RequestBody UpdateClassroomRequest req) {
        return classroomService.rename(me.id(), classroomId, req);
    }

    @PostMapping("/{classroomId}/join-code/rotate")
    public ClassroomResponse rotateJoinCode(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId) {
        return classroomService.rotateJoinCode(me.id(), classroomId);
    }
}
