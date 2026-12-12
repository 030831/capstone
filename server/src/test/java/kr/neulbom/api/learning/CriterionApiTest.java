package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 교사가 정하는 기준 API: 저장·고치기·없애기, 범위 검사, 접근 제한, 학생의 활동 목록에서 상태 문장. */
class CriterionApiTest extends CriterionTestSupport {

    private int criterionRows(long assignmentId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM assignment_criteria WHERE assignment_id = ?", Integer.class,
                assignmentId);
    }

    @Test
    @DisplayName("기준을 저장하면 활동 목록에 기준 문장이 나오고, 다시 저장하면 줄 수는 그대로 값만 바뀌며, 없애면 NO_CRITERION 이 된다")
    void 저장_수정_삭제() throws Exception {
        Assigned a = assignOnly("mult-가");

        JsonNode saved = json(putCriterion(a.teacherToken(), a.assignmentId(), "INDEPENDENT_CORRECT", 6, 2, 7)
                .andExpect(status().isOk()));
        assertThat(saved.get("assignmentId").asLong()).isEqualTo(a.assignmentId());
        assertThat(saved.get("criterion").get("basis").asString()).isEqualTo("INDEPENDENT_CORRECT");
        assertThat(saved.get("criterion").get("minItems").asInt()).isEqualTo(6);
        assertThat(saved.get("criterion").get("reviewIntervalDays").asInt()).isEqualTo(7);
        assertThat(saved.get("criterionText").asString())
                .isEqualTo("7문항 중 6문항 이상을 혼자 맞힌 회차가 2번 이어지면 닿은 것으로 봅니다.");
        assertThat(saved.get("criterionStatus").asString()).isEqualTo("NOT_ENOUGH_SESSIONS");
        assertThat(saved.get("statusText").asString()).isEqualTo("마친 회차가 없어 아직 볼 수 없습니다(2번 필요).");
        assertThat(saved.get("review").get("due").asBoolean()).isFalse();
        assertThat(saved.get("review").get("daysSince").isNull()).isTrue();
        assertThat(criterionRows(a.assignmentId())).isEqualTo(1);

        JsonNode list = studentAssignments(a.teacherToken(), a.studentId());
        assertThat(list.size()).isEqualTo(1);
        assertThat(list.get(0).get("itemCount").asInt()).isEqualTo(7);
        assertThat(list.get(0).get("itemSet").get("unitLabel").asString()).isEqualTo("가");
        assertThat(list.get(0).get("criterionText").asString()).isEqualTo(saved.get("criterionText").asString());

        // 고치기: 복습 간격을 비움(null)
        JsonNode changed = json(putCriterion(a.teacherToken(), a.assignmentId(), "CORRECT", 5, 1, null)
                .andExpect(status().isOk()));
        assertThat(changed.get("criterion").get("basis").asString()).isEqualTo("CORRECT");
        assertThat(changed.get("criterion").get("reviewIntervalDays").isNull()).isTrue();
        assertThat(changed.get("review").isNull()).isTrue();
        assertThat(criterionRows(a.assignmentId())).isEqualTo(1);

        JsonNode deleted = json(deleteCriterion(a.teacherToken(), a.assignmentId()).andExpect(status().isOk()));
        assertThat(deleted.get("criterion").isNull()).isTrue();
        assertThat(deleted.get("criterionStatus").asString()).isEqualTo("NO_CRITERION");
        assertThat(criterionRows(a.assignmentId())).isZero();
        deleteCriterion(a.teacherToken(), a.assignmentId()).andExpect(status().isOk()); // 없는 기준을 또 없애도 오류 아님
    }

    @Test
    @DisplayName("범위 밖 값은 400: minItems 0·문항 수 초과, consecutiveSessions 0·11, reviewIntervalDays 0·366, basis 없음")
    void 범위_밖_값() throws Exception {
        Assigned a = assignOnly("mult-가"); // 7문항
        String t = a.teacherToken();
        long id = a.assignmentId();
        putCriterion(t, id, "CORRECT", 0, 1, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        putCriterion(t, id, "CORRECT", 8, 1, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CRITERION_MIN_ITEMS_TOO_LARGE"));
        putCriterion(t, id, "CORRECT", 7, 0, null).andExpect(status().isBadRequest());
        putCriterion(t, id, "CORRECT", 7, 11, null).andExpect(status().isBadRequest());
        putCriterion(t, id, "CORRECT", 7, 10, 0).andExpect(status().isBadRequest());
        putCriterion(t, id, "CORRECT", 7, 10, 366).andExpect(status().isBadRequest());
        putCriterion(t, id, null, 7, 10, 365).andExpect(status().isBadRequest());
        assertThat(criterionRows(id)).isZero();
        putCriterion(t, id, "CORRECT", 7, 10, 365).andExpect(status().isOk()); // 끝값은 통과
    }

    @Test
    @DisplayName("다른 교사는 기준 저장·삭제·활동 목록이 404, 학생 토큰은 403")
    void 접근_제한() throws Exception {
        Ready r = readyStudentSession("mult-가");
        String other = newOtherTeacherToken();
        putCriterion(other, r.assignmentId(), "CORRECT", 5, 1, null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ASSIGNMENT_NOT_FOUND"));
        deleteCriterion(other, r.assignmentId()).andExpect(status().isNotFound());
        getWithToken("/api/teacher/students/" + r.studentId() + "/assignments", other).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));

        putCriterion(r.studentToken(), r.assignmentId(), "CORRECT", 5, 1, null).andExpect(status().isForbidden());
        deleteCriterion(r.studentToken(), r.assignmentId()).andExpect(status().isForbidden());
        getWithToken("/api/teacher/students/" + r.studentId() + "/assignments", r.studentToken())
                .andExpect(status().isForbidden());
        assertThat(criterionRows(r.assignmentId())).isZero();
    }

    @Test
    @DisplayName("마친 회차로 상태가 바뀐다: 혼자 맞힌 문항 6개 이상 회차가 2번 이어지면 MET, 이후 4개짜리 회차를 마치면 NOT_MET. 진행 중 회차는 세지 않고 문장에 판정 낱말·% 가 없다")
    void 상태_문장() throws Exception {
        Assigned a = assignOnly("mult-가");
        String t = a.teacherToken();
        putCriterion(t, a.assignmentId(), "INDEPENDENT_CORRECT", 6, 2, null).andExpect(status().isOk());

        long s1 = paperSession(t, a.assignmentId(), 7, 6, true);  // 맞힘 7, 혼자 맞힘 6
        paperSession(t, a.assignmentId(), 7, 7, false);           // 진행 중(세지 않음)
        JsonNode one = studentAssignments(t, a.studentId()).get(0);
        assertThat(one.get("criterionStatus").asString()).isEqualTo("NOT_ENOUGH_SESSIONS");
        assertThat(one.get("statusText").asString()).isEqualTo("마친 회차가 1번이라 아직 볼 수 없습니다(2번 필요).");
        assertThat(one.get("completedSessions").size()).isEqualTo(1);
        JsonNode first = one.get("completedSessions").get(0);
        assertThat(first.get("sessionId").asLong()).isEqualTo(s1);
        assertThat(first.get("medium").asString()).isEqualTo("PAPER");
        assertThat(first.get("correctCount").asInt()).isEqualTo(7);
        assertThat(first.get("independentCorrectCount").asInt()).isEqualTo(6);
        assertThat(first.get("countedValue").asInt()).isEqualTo(6);
        assertThat(first.get("meetsMinItems").asBoolean()).isTrue();

        paperSession(t, a.assignmentId(), 7, 7, true);
        JsonNode met = studentAssignments(t, a.studentId()).get(0);
        assertThat(met.get("criterionStatus").asString()).isEqualTo("MET");
        assertThat(met.get("statusText").asString()).isEqualTo("최근 2회차가 6문항, 7문항으로 선생님이 정한 기준에 닿았습니다.");

        paperSession(t, a.assignmentId(), 7, 4, true); // 맞힘 7 이지만 혼자 맞힘 4
        JsonNode notMet = studentAssignments(t, a.studentId()).get(0);
        assertThat(notMet.get("criterionStatus").asString()).isEqualTo("NOT_MET");
        assertThat(notMet.get("statusText").asString()).isEqualTo("최근 회차가 4문항으로 기준(6문항 이상)에 닿지 않았습니다.");

        // 같은 기록을 "맞힌 문항 수"로 세면 최근 2회차가 7, 7 → MET (기록 없음·도움 기록은 맞힌 수에는 들어감)
        JsonNode byCorrect = json(putCriterion(t, a.assignmentId(), "CORRECT", 6, 2, null).andExpect(status().isOk()));
        assertThat(byCorrect.get("criterionStatus").asString()).isEqualTo("MET");

        for (JsonNode p : new JsonNode[] {one, met, notMet, byCorrect}) {
            for (String key : new String[] {"statusText", "criterionText"}) {
                assertThat(p.get(key).asString()).doesNotContain("숙달", "통과", "미달", "%");
            }
        }
    }
}
