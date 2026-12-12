package kr.neulbom.api.classroom;

import java.util.List;
import kr.neulbom.api.classroom.ClassroomDtos.PublicStudentResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 로그인 전 학생 접속 화면: 학급 코드를 넣으면 고를 수 있는 학생 목록을 보여 줍니다. */
@RestController
@RequestMapping("/api/public/classrooms")
public class PublicClassroomController {

    private final ClassroomService classroomService;

    public PublicClassroomController(ClassroomService classroomService) {
        this.classroomService = classroomService;
    }

    @GetMapping("/{joinCode}/students")
    public List<PublicStudentResponse> students(@PathVariable String joinCode) {
        return classroomService.listStudentsByJoinCode(joinCode);
    }
}
