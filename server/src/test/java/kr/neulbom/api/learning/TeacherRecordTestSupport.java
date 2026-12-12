package kr.neulbom.api.learning;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Arrays;
import java.util.List;
import kr.neulbom.api.IntegrationTestSupport;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

/** 종이 회차·관찰 기록 테스트가 같이 쓰는 준비 과정과 요청. */
abstract class TeacherRecordTestSupport extends IntegrationTestSupport {

    /** 교사 로그인 → 학급 → 학생 → 활동 주기까지(학생은 아직 회차를 시작하지 않음). */
    protected Assigned assignOnly(String itemSetCode) throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        long studentId = addStudent(teacher, classroom.get("id").asLong(), null);
        long assignmentId = assign(teacher, itemSetId(itemSetCode), studentId);
        return new Assigned(teacher, classroom.get("joinCode").asString(), studentId, assignmentId);
    }

    protected ResultActions createPaperSession(String teacherToken, long assignmentId) throws Exception {
        return postJson("/api/teacher/assignments/" + assignmentId + "/paper-sessions", teacherToken, null);
    }

    /** 종이 회차를 만들고 응답(회차 결과 표)을 돌려줍니다. */
    protected JsonNode newPaperSession(String teacherToken, long assignmentId) throws Exception {
        return json(createPaperSession(teacherToken, assignmentId).andExpect(status().isCreated()));
    }

    /** values 에 null 을 넣으면 "적지 않음"입니다. */
    protected ResultActions putPaperAnswer(String token, long sessionId, long itemId, Integer... values) throws Exception {
        return putJson("/api/teacher/sessions/" + sessionId + "/items/" + itemId + "/paper-answer", token,
                new PaperValues(Arrays.asList(values)));
    }

    protected ResultActions putSupportLevel(String token, long sessionId, long itemId, String level) throws Exception {
        return putJson("/api/teacher/sessions/" + sessionId + "/items/" + itemId + "/support-level", token,
                new SupportBody(level));
    }

    protected JsonNode sessionDetail(String teacherToken, long sessionId) throws Exception {
        return json(getWithToken("/api/teacher/sessions/" + sessionId, teacherToken).andExpect(status().isOk()));
    }

    protected int paperAnswerRows(long sessionId, long itemId) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM paper_answers a JOIN item_results r ON a.item_result_id = r.id
                WHERE r.session_id = ? AND r.item_id = ?
                """, Integer.class, sessionId, itemId);
    }

    protected static long itemIdOfRow(JsonNode detail, int index) {
        return detail.get("items").get(index).get("itemId").asLong();
    }

    protected static List<String> codesOf(JsonNode reasons) {
        return reasons.valueStream().map(r -> r.get("code").asString()).toList();
    }

    public record Assigned(String teacherToken, String joinCode, long studentId, long assignmentId) {
    }

    public record PaperValues(List<Integer> values) {
    }

    public record SupportBody(String supportLevel) {
    }

    public record SelfReportBody(String selfReport) {
    }
}
