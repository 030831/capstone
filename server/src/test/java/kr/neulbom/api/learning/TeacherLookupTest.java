package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 교사 화면 보완: 학급 하나·학생 하나 보기, 회차 결과에 학급·묶음·문항 식 정보. */
class TeacherLookupTest extends TeacherRecordTestSupport {

    @Test
    @DisplayName("학급 하나·학생 하나를 볼 수 있고(학생은 학급 이름 포함), 다른 교사는 404")
    void 학급과_학생_하나() throws Exception {
        Ready r = readyStudentSession("mult-가");
        long classroomId = jdbc.queryForObject("SELECT classroom_id FROM students WHERE id = ?", Long.class, r.studentId());

        JsonNode classroom = json(getWithToken("/api/teacher/classrooms/" + classroomId, r.teacherToken())
                .andExpect(status().isOk()));
        assertThat(classroom.get("id").asLong()).isEqualTo(classroomId);
        assertThat(classroom.get("name").asString()).isEqualTo("테스트반");
        assertThat(classroom.get("joinCode").asString()).hasSize(6);

        JsonNode student = json(getWithToken("/api/teacher/students/" + r.studentId(), r.teacherToken())
                .andExpect(status().isOk()));
        assertThat(student.get("alias").asString()).startsWith("학생-");
        assertThat(student.get("avatar").asString()).isEqualTo("rabbit");
        assertThat(student.get("classroomId").asLong()).isEqualTo(classroomId);
        assertThat(student.get("classroomName").asString()).isEqualTo("테스트반");

        String other = newOtherTeacherToken();
        getWithToken("/api/teacher/classrooms/" + classroomId, other).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        getWithToken("/api/teacher/students/" + r.studentId(), other).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
        getWithToken("/api/teacher/students/" + r.studentId(), r.studentToken()).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("회차 결과에 classroomId, 묶음 정보(unit 번호·제목·장소, 단, 변형)와 문항별 kind·form·perGroup·groupCount 가 있다")
    void 회차_결과_보완() throws Exception {
        Ready r = readyStudentSession("mult-라");
        JsonNode detail = sessionDetail(r.teacherToken(), r.sessionId());
        long classroomId = jdbc.queryForObject("SELECT classroom_id FROM students WHERE id = ?", Long.class, r.studentId());

        assertThat(detail.get("classroomId").asLong()).isEqualTo(classroomId);
        JsonNode set = detail.get("itemSet");
        assertThat(set.get("code").asString()).isEqualTo("mult-라");
        assertThat(set.get("unitLabel").asString()).isEqualTo("라");
        assertThat(set.get("unitTitle").asString()).isNotBlank();
        assertThat(set.get("unitPlace").asString()).isNotBlank();
        assertThat(set.get("dan").isNull()).isTrue();
        assertThat(set.get("variant").asBoolean()).isFalse();

        JsonNode row = detail.get("items").get(0);
        long itemId = row.get("itemId").asLong();
        var db = jdbc.queryForMap("SELECT kind, form, per_group, group_count FROM items WHERE id = ?", itemId);
        assertThat(row.get("kind").asString()).isEqualTo(db.get("kind"));
        assertThat(row.get("perGroup").asInt()).isEqualTo(db.get("per_group"));
        assertThat(row.get("groupCount").asInt()).isEqualTo(db.get("group_count"));
        assertThat(row.has("form")).isTrue();
    }
}
