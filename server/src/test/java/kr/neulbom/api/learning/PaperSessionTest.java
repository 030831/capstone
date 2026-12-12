package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 종이로 푼 결과 입력(종이 회차 만들기, 빈칸별 값 옮겨 적기, 마치기)과 학생의 회차 목록. */
class PaperSessionTest extends TeacherRecordTestSupport {

    @Test
    @DisplayName("종이 회차에서 답이 맞고 관찰을 입력하지 않으면 CORRECT 로 집계되고 supportLevel 은 NOT_OBSERVED 이다(혼자 풂으로 세지 않음)")
    void 맞았지만_관찰_없음은_혼자_풂이_아니다() throws Exception {
        Assigned a = assignOnly("mult-가");
        JsonNode paper = newPaperSession(a.teacherToken(), a.assignmentId());
        long sessionId = paper.get("sessionId").asLong();
        long itemId = itemIdOfRow(paper, 0);

        JsonNode row = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, answersOf(itemId).get(0))
                .andExpect(status().isOk()));

        assertThat(row.get("status").asString()).isEqualTo("CORRECT");
        assertThat(row.get("supportLevel").asString()).isEqualTo("NOT_OBSERVED");
        assertThat(row.get("observedAt").isNull()).isTrue();

        JsonNode summary = json(getWithToken("/api/teacher/students/" + a.studentId() + "/sessions", a.teacherToken())
                .andExpect(status().isOk())).get(0);
        assertThat(summary.get("correctItemCount").asInt()).isEqualTo(1);
        assertThat(summary.get("supportCounts").get("independent").asInt()).isZero();
        assertThat(summary.get("supportCounts").get("notObserved").asInt()).isEqualTo(7);
    }

    @Test
    @DisplayName("같은 종이 문항의 답을 고치면 paper_answers 줄 수는 그대로이고 값과 문항 상태만 바뀐다(틀림→맞음, 맞음→틀림, 마친 뒤 정정)")
    void 답을_고치면_줄은_그대로_값만_바뀐다() throws Exception {
        Assigned a = assignOnly("mult-라");
        JsonNode paper = newPaperSession(a.teacherToken(), a.assignmentId());
        long sessionId = paper.get("sessionId").asLong();
        long itemId = itemIdOfRow(paper, 0);
        List<Integer> ans = answersOf(itemId); // 빈칸 3개

        // 1) 틀림: 마지막 빈칸을 틀리게
        JsonNode wrong = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, ans.get(0), ans.get(1), ans.get(2) + 1)
                .andExpect(status().isOk()));
        assertThat(wrong.get("status").asString()).isEqualTo("INCORRECT");
        assertThat(paperAnswerRows(sessionId, itemId)).isEqualTo(3);

        // 2) 틀림 → 맞음
        JsonNode right = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, ans.get(0), ans.get(1), ans.get(2))
                .andExpect(status().isOk()));
        assertThat(right.get("status").asString()).isEqualTo("CORRECT");
        assertThat(right.get("currentBlank").asInt()).isEqualTo(3);
        assertThat(paperAnswerRows(sessionId, itemId)).isEqualTo(3);
        assertThat(right.get("paperAnswers").get(2).get("writtenValue").asInt()).isEqualTo(ans.get(2));

        // 3) 맞음 → 틀림(첫 빈칸)
        JsonNode wrongAgain = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, ans.get(0) + 1, ans.get(1), ans.get(2))
                .andExpect(status().isOk()));
        assertThat(wrongAgain.get("status").asString()).isEqualTo("INCORRECT");
        assertThat(wrongAgain.get("paperAnswers").get(0).get("correct").asBoolean()).isFalse();
        assertThat(paperAnswerRows(sessionId, itemId)).isEqualTo(3);

        // 4) 일부만 적었고 적은 것은 다 맞음 → IN_PROGRESS, 적지 않은 빈칸은 writtenValue null
        JsonNode partial = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, ans.get(0), null, null)
                .andExpect(status().isOk()));
        assertThat(partial.get("status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(partial.get("paperAnswers").get(1).get("writtenValue").isNull()).isTrue();
        assertThat(paperAnswerRows(sessionId, itemId)).isEqualTo(3);

        // 5) 회차를 마친 뒤에도 고칠 수 있습니다(교사가 나중에 정정).
        postJson("/api/teacher/sessions/" + sessionId + "/complete", a.teacherToken(), new SelfReportBody("ALONE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.selfReport").value("ALONE"));
        JsonNode fixed = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, ans.get(0), ans.get(1), ans.get(2))
                .andExpect(status().isOk()));
        assertThat(fixed.get("status").asString()).isEqualTo("CORRECT");
        assertThat(paperAnswerRows(sessionId, itemId)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT status FROM item_results WHERE session_id = ? AND item_id = ?",
                String.class, sessionId, itemId)).isEqualTo("CORRECT");
    }

    @Test
    @DisplayName("종이 회차의 교사용 응답에서 wrongCount, tapCount, hintOpened 는 null 이다(태블릿 회차는 값이 있음)")
    void 종이_회차는_해당_없음이_null() throws Exception {
        Assigned a = assignOnly("mult-가");
        JsonNode paper = newPaperSession(a.teacherToken(), a.assignmentId());
        long sessionId = paper.get("sessionId").asLong();
        putPaperAnswer(a.teacherToken(), sessionId, itemIdOfRow(paper, 0), 999).andExpect(status().isOk());

        JsonNode detail = sessionDetail(a.teacherToken(), sessionId);
        assertThat(detail.get("medium").asString()).isEqualTo("PAPER");
        for (JsonNode row : detail.get("items")) {
            assertThat(row.get("wrongCount").isNull()).isTrue();
            assertThat(row.get("tapCount").isNull()).isTrue();
            assertThat(row.get("hintOpened").isNull()).isTrue();
            assertThat(row.get("wrongChoices").isNull()).isTrue();
        }
        assertThat(detail.get("items").get(1).get("paperAnswers").size()).isZero(); // 아직 입력 안 한 문항

        // 비교: 태블릿 회차는 0/false 가 숫자·참거짓으로 나옵니다.
        Ready web = readyStudentSession("mult-가");
        JsonNode webRow = sessionDetail(web.teacherToken(), web.sessionId()).get("items").get(0);
        assertThat(webRow.get("wrongCount").isNumber()).isTrue();
        assertThat(webRow.get("tapCount").isNumber()).isTrue();
        assertThat(webRow.get("hintOpened").isBoolean()).isTrue();
        assertThat(webRow.get("paperAnswers").isNull()).isTrue();
    }

    @Test
    @DisplayName("종이 입력 API: 태블릿 회차면 409, 값 개수가 빈칸 수와 다르면 400, 다른 교사의 회차면 404, 학생 토큰이면 403")
    void 종이_입력_거절() throws Exception {
        Ready web = readyStudentSession("mult-라");
        long webItem = itemIdAt(web.session(), 0);
        putPaperAnswer(web.teacherToken(), web.sessionId(), webItem, 1, 2, 3)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NOT_PAPER_SESSION"));

        JsonNode paper = newPaperSession(web.teacherToken(), web.assignmentId());
        long sessionId = paper.get("sessionId").asLong();
        long itemId = itemIdOfRow(paper, 0); // 빈칸 3개
        putPaperAnswer(web.teacherToken(), sessionId, itemId, 1, 2)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PAPER_VALUE_COUNT_MISMATCH"));
        putPaperAnswer(web.teacherToken(), sessionId, itemId, 1, 2, 10000)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        String other = newOtherTeacherToken();
        putPaperAnswer(other, sessionId, itemId, 1, 2, 3)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SESSION_NOT_FOUND"));
        createPaperSession(other, web.assignmentId())
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ASSIGNMENT_NOT_FOUND"));

        putPaperAnswer(web.studentToken(), sessionId, itemId, 1, 2, 3).andExpect(status().isForbidden());
        assertThat(paperAnswerRows(sessionId, itemId)).isZero(); // 거절된 요청은 저장하지 않습니다.
    }

    @Test
    @DisplayName("종이 회차는 교사만 마치고(태블릿 회차를 교사가 마치면 409), 학생은 종이 회차에 답을 내거나 마칠 수 없다(409)")
    void 마치기는_매체별로_정해진_사람만() throws Exception {
        Ready web = readyStudentSession("mult-가");
        postJson("/api/teacher/sessions/" + web.sessionId() + "/complete", web.teacherToken(), null)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NOT_PAPER_SESSION"));

        JsonNode paper = newPaperSession(web.teacherToken(), web.assignmentId());
        long sessionId = paper.get("sessionId").asLong();
        long itemId = itemIdOfRow(paper, 0);
        submit(web.studentToken(), sessionId, itemId, 0, answersOf(itemId).get(0), 0, newRequestId())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NOT_WEB_SESSION"));
        postJson("/api/student/sessions/" + sessionId + "/complete", web.studentToken(), null)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NOT_WEB_SESSION"));

        postJson("/api/teacher/sessions/" + sessionId + "/complete", web.teacherToken(), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("COMPLETED"));
        postJson("/api/teacher/sessions/" + sessionId + "/complete", web.teacherToken(), null)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SESSION_COMPLETED"));
    }

    @Test
    @DisplayName("종이 회차를 만들 때마다 별도 회차가 생기고, 학생의 회차 목록에 태블릿·종이 회차가 최신순으로 함께 나오며 집계 수가 맞다")
    void 학생_회차_목록() throws Exception {
        // 태블릿 회차: 문항0 한 번 틀린 뒤 맞힘, 문항1 두 번 틀려 도움말 열림 → 맞힌 문항 1, 틀린 횟수 3, 도움말 문항 1
        Ready web = readyStudentSession("mult-가");
        long w0 = itemIdAt(web.session(), 0);
        long w1 = itemIdAt(web.session(), 1);
        submit(web.studentToken(), web.sessionId(), w0, 0, wrongValueOf(w0, 0), 0, newRequestId()).andExpect(status().isOk());
        submit(web.studentToken(), web.sessionId(), w0, 0, answersOf(w0).get(0), 0, newRequestId()).andExpect(status().isOk());
        submit(web.studentToken(), web.sessionId(), w1, 0, wrongValueOf(w1, 0), 0, newRequestId()).andExpect(status().isOk());
        submit(web.studentToken(), web.sessionId(), w1, 0, wrongValueOf(w1, 0), 0, newRequestId()).andExpect(status().isOk());

        // 종이 회차 2개: 첫 번째는 문항0 맞음 + "말로 안내함", 문항1 틀림. 두 번째는 아무것도 입력하지 않음.
        JsonNode p1 = newPaperSession(web.teacherToken(), web.assignmentId());
        long p1Id = p1.get("sessionId").asLong();
        long p1Item0 = itemIdOfRow(p1, 0);
        putPaperAnswer(web.teacherToken(), p1Id, p1Item0, answersOf(p1Item0).get(0)).andExpect(status().isOk());
        putPaperAnswer(web.teacherToken(), p1Id, itemIdOfRow(p1, 1), 999).andExpect(status().isOk());
        putSupportLevel(web.teacherToken(), p1Id, p1Item0, "VERBAL").andExpect(status().isOk());
        JsonNode p2 = newPaperSession(web.teacherToken(), web.assignmentId());
        long p2Id = p2.get("sessionId").asLong();
        assertThat(p2Id).isNotEqualTo(p1Id);

        JsonNode list = json(getWithToken("/api/teacher/students/" + web.studentId() + "/sessions", web.teacherToken())
                .andExpect(status().isOk()));

        assertThat(list.size()).isEqualTo(3);
        assertThat(list.valueStream().map(s -> s.get("sessionId").asLong()).toList())
                .containsExactly(p2Id, p1Id, web.sessionId());

        JsonNode newest = list.get(0);
        assertThat(newest.get("medium").asString()).isEqualTo("PAPER");
        assertThat(newest.get("itemSetCode").asString()).isEqualTo("mult-가");
        assertThat(newest.get("itemCount").asInt()).isEqualTo(7);
        assertThat(newest.get("correctItemCount").asInt()).isZero();

        JsonNode firstPaper = list.get(1);
        assertThat(firstPaper.get("status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(firstPaper.get("correctItemCount").asInt()).isEqualTo(1);
        assertThat(firstPaper.get("supportCounts").get("verbal").asInt()).isEqualTo(1);
        assertThat(firstPaper.get("supportCounts").get("independent").asInt()).isZero();
        assertThat(firstPaper.get("supportCounts").get("modeled").asInt()).isZero();
        assertThat(firstPaper.get("supportCounts").get("notObserved").asInt()).isEqualTo(6);
        assertThat(firstPaper.get("wrongCountTotal").isNull()).isTrue();
        assertThat(firstPaper.get("hintOpenedItemCount").isNull()).isTrue();

        JsonNode tablet = list.get(2);
        assertThat(tablet.get("medium").asString()).isEqualTo("WEB");
        assertThat(tablet.get("correctItemCount").asInt()).isEqualTo(1);
        assertThat(tablet.get("wrongCountTotal").asInt()).isEqualTo(3);
        assertThat(tablet.get("hintOpenedItemCount").asInt()).isEqualTo(1);
        assertThat(tablet.get("supportCounts").get("notObserved").asInt()).isEqualTo(7);

        // 다른 교사는 이 학생의 회차 목록을 볼 수 없습니다.
        getWithToken("/api/teacher/students/" + web.studentId() + "/sessions", newOtherTeacherToken())
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
    }
}
