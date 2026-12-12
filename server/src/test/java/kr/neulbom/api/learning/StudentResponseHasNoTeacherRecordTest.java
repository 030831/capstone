package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 요약·기준·복습·살펴볼 것은 교사용입니다. 학생용 응답에 그 값이 하나도 없고, 학생은 교사용 주소를 부를 수 없습니다. */
class StudentResponseHasNoTeacherRecordTest extends CriterionTestSupport {

    /** 이번 작업에서 생긴 교사용 키. 학생용 응답 어디에도(깊이 상관없이) 없어야 합니다. */
    private static final List<String> TEACHER_ONLY_KEYS = List.of("summary", "sentences", "facts", "notice",
            "criterion", "criterionStatus", "criterionText", "statusText", "completedSessions", "countedValue",
            "meetsMinItems", "independentCorrectCount", "review", "daysSince", "due", "intervalDays", "overview");

    private static void assertNoTeacherKeys(JsonNode response, String where) {
        for (String key : TEACHER_ONLY_KEYS) {
            // 묶음 설명(unit)의 summary 는 이번 작업 전부터 있던 학생 화면용 글(묶음 소개)이라 뺍니다.
            List<String> found = findKeys(response, key).stream().filter(p -> !p.endsWith(".unit.summary")).toList();
            assertThat(found).as(where + " 에 " + key).isEmpty();
        }
    }

    @Test
    @DisplayName("기준·복습 간격을 정하고 회차를 마친 뒤에도 학생용 응답(내 활동, 회차 시작, 답 제출, 마치기)에 교사용 키가 없다")
    void 학생_응답에_교사용_값이_없다() throws Exception {
        Ready r = readyStudentSession("mult-가");
        putCriterion(r.teacherToken(), r.assignmentId(), "CORRECT", 1, 1, 7).andExpect(status().isOk());
        long itemId = itemIdAt(r.session(), 0);
        assertNoTeacherKeys(r.session(), "회차 시작");

        JsonNode submitted = json(submit(r.studentToken(), r.sessionId(), itemId, 0, answersOf(itemId).get(0), 1,
                newRequestId()).andExpect(status().isOk()));
        assertNoTeacherKeys(submitted, "답 제출");
        JsonNode completed = json(postJson("/api/student/sessions/" + r.sessionId() + "/complete", r.studentToken(),
                new SelfReportBody("ALONE")).andExpect(status().isOk()));
        assertNoTeacherKeys(completed, "마치기");
        JsonNode mine = json(getWithToken("/api/student/assignments", r.studentToken()).andExpect(status().isOk()));
        assertNoTeacherKeys(mine, "내 활동");
        JsonNode next = json(postJson("/api/student/assignments/" + r.assignmentId() + "/sessions", r.studentToken(), null)
                .andExpect(status().isOk()));
        assertNoTeacherKeys(next, "다음 회차 시작");

        // 같은 시점에 교사용 응답에는 값이 있습니다(대조).
        assertThat(studentAssignments(r.teacherToken(), r.studentId()).get(0).get("criterionStatus").asString())
                .isEqualTo("MET");

        // 학생 토큰으로 교사용 주소를 부르면 403
        long classroomId = jdbc.queryForObject("SELECT classroom_id FROM students WHERE id = ?", Long.class, r.studentId());
        for (String url : List.of("/api/teacher/sessions/" + r.sessionId() + "/summary",
                "/api/teacher/students/" + r.studentId() + "/assignments",
                "/api/teacher/classrooms/" + classroomId + "/overview")) {
            getWithToken(url, r.studentToken()).andExpect(status().isForbidden());
        }
    }
}
