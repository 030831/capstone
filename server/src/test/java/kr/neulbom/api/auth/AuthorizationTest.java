package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class AuthorizationTest extends IntegrationTestSupport {

    @Test
    @DisplayName("토큰 없이 교사·학생 API 를 부르면 401")
    void 토큰_없으면_401() throws Exception {
        mvc.perform(get("/api/teacher/classrooms")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(get("/api/student/assignments")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/teacher/classrooms").header("Authorization", "Bearer not-a-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("학생 토큰으로 교사 API 를 부르면 403, 교사 토큰으로 학생 API 를 부르면 403")
    void 역할이_다르면_403() throws Exception {
        Ready ready = readyStudentSession("mult-가");

        mvc.perform(get("/api/teacher/item-sets").header("Authorization", "Bearer " + ready.studentToken()))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get("/api/student/assignments").header("Authorization", "Bearer " + ready.teacherToken()))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("다른 학생의 회차·활동에 접근하면 404")
    void 다른_학생의_회차는_404() throws Exception {
        Ready mine = readyStudentSession("mult-가");
        Ready other = readyStudentSession("mult-가");
        long itemId = itemIdAt(other.session(), 0);

        submit(mine.studentToken(), other.sessionId(), itemId, 0, answersOf(itemId).get(0), 0, newRequestId())
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SESSION_NOT_FOUND"));
        postJson("/api/student/sessions/" + other.sessionId() + "/complete", mine.studentToken(), null)
                .andExpect(status().isNotFound());
        postJson("/api/student/assignments/" + other.assignmentId() + "/sessions", mine.studentToken(), null)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ASSIGNMENT_NOT_FOUND"));
        assertThat(submissionCount(other.sessionId())).isZero();
    }

    @Test
    @DisplayName("다른 교사의 학급·학생·회차에 접근하면 404")
    void 다른_교사의_학급은_404() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long classroomId = jdbc.queryForObject("SELECT classroom_id FROM students WHERE id = ?", Long.class, ready.studentId());
        String otherTeacher = newOtherTeacherToken();

        mvc.perform(get("/api/teacher/classrooms/" + classroomId + "/students").header("Authorization", "Bearer " + otherTeacher))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        mvc.perform(get("/api/teacher/classrooms/" + classroomId + "/assignments").header("Authorization", "Bearer " + otherTeacher))
                .andExpect(status().isNotFound());
        postJson("/api/teacher/classrooms/" + classroomId + "/students", otherTeacher, new NewStudent("침입", "cat", null))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/teacher/sessions/" + ready.sessionId()).header("Authorization", "Bearer " + otherTeacher))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SESSION_NOT_FOUND"));
        postJson("/api/teacher/assignments", otherTeacher, new Assign(itemSetId("mult-나"), java.util.List.of(ready.studentId())))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));

        // 다른 교사의 학급 목록에는 이 학급이 보이지 않습니다.
        JsonNode list = json(mvc.perform(get("/api/teacher/classrooms").header("Authorization", "Bearer " + otherTeacher))
                .andExpect(status().isOk()));
        assertThat(list.size()).isZero();
    }

    @Test
    @DisplayName("교사 가입(/api/auth/teacher/signup)은 토큰 없이 열려 있지만, 흔한 비밀번호(password123)는 400 WEAK_PASSWORD 이고 계정이 생기지 않는다")
    void 가입은_열려_있지만_약한_비밀번호는_계정을_만들지_않는다() throws Exception {
        // P1 에서 공개 가입이 생겼습니다. 이 테스트는 "검사를 통과하지 못한 요청으로는 계정이 생기지 않는다"는 원래 의도를 지킵니다.
        long before = teacherRepository.count();

        postJson("/api/auth/teacher/signup", null, new Signup("new@test.kr", "password123", "새교사"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("WEAK_PASSWORD"));

        assertThat(teacherRepository.count()).isEqualTo(before);
        assertThat(teacherRepository.existsByEmail("new@test.kr")).isFalse();
    }

    @Test
    @DisplayName("PIN 이 있는 학생은 맞는 PIN 으로만 로그인되고, 학급 코드로 본 목록에 PIN 유무가 나온다")
    void 학생_PIN_로그인() throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        long studentId = addStudent(teacher, classroom.get("id").asLong(), "4321");
        String joinCode = classroom.get("joinCode").asString();

        mvc.perform(get("/api/public/classrooms/" + joinCode + "/students")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(studentId))
                .andExpect(jsonPath("$[0].hasPin").value(true));
        postJson("/api/auth/student/login", null, new StudentLogin(joinCode, studentId, "0000"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_STUDENT_LOGIN"));
        assertThat(loginStudent(joinCode, studentId, "4321")).isNotBlank();
    }

    record Signup(String email, String password, String name) {
    }
}
