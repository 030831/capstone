package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * 회차 요약 API(GET /api/teacher/sessions/{id}/summary) 통합 테스트. 실제 회차를 만든 뒤,
 * 응답 문장에 쓰인 수를 DB 기록에서 SQL 로 다시 세어 대조합니다(서버 코드의 계산을 거치지 않음).
 */
class SessionSummaryApiTest extends TeacherRecordTestSupport {

    private JsonNode summary(String token, long sessionId) throws Exception {
        return json(getWithToken("/api/teacher/sessions/" + sessionId + "/summary", token).andExpect(status().isOk()));
    }

    private static List<JsonNode> sentencesOf(JsonNode summary, String kind) {
        return summary.get("sentences").valueStream().filter(s -> s.get("kind").asString().equals(kind)).toList();
    }

    private static List<Integer> ints(JsonNode array) {
        return array.valueStream().map(JsonNode::asInt).toList();
    }

    private static List<String> strings(JsonNode array) {
        return array.valueStream().map(JsonNode::asString).toList();
    }

    // ---------- DB 에서 직접 세기 ----------

    private int countResults(long sessionId, String where) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM item_results r WHERE r.session_id = ? " + where, Integer.class,
                sessionId);
    }

    private int itemColumn(long sessionId, String label, String column) {
        return jdbc.queryForObject("SELECT r." + column + " FROM item_results r JOIN items i ON r.item_id = i.id "
                + "WHERE r.session_id = ? AND i.label = ?", Integer.class, sessionId, label);
    }

    private String supportOf(long sessionId, String label) {
        return jdbc.queryForObject("SELECT r.support_level FROM item_results r JOIN items i ON r.item_id = i.id "
                + "WHERE r.session_id = ? AND i.label = ?", String.class, sessionId, label);
    }

    private List<Integer> wrongValuesInDb(long sessionId, String label, boolean paper) {
        String sql = paper
                ? "SELECT a.written_value FROM paper_answers a JOIN item_results r ON a.item_result_id = r.id "
                        + "JOIN items i ON r.item_id = i.id WHERE r.session_id = ? AND i.label = ? "
                        + "AND a.written_value IS NOT NULL AND a.correct = FALSE"
                : "SELECT s.chosen_value FROM submissions s JOIN item_results r ON s.item_result_id = r.id "
                        + "JOIN items i ON r.item_id = i.id WHERE r.session_id = ? AND i.label = ? AND s.correct = FALSE";
        return jdbc.queryForList(sql, Integer.class, sessionId, label);
    }

    /** 문장 하나의 수와 근거 문항을 DB 기록과 대조합니다. */
    private void assertMatchesDb(long sessionId, boolean paper, JsonNode sentence) {
        String kind = sentence.get("kind").asString();
        String text = sentence.get("text").asString();
        List<Integer> numbers = ints(sentence.get("numbers"));
        List<String> labels = strings(sentence.get("itemLabels"));
        switch (kind) {
            case "RESULT" -> {
                List<Integer> dbCounts = List.of(countResults(sessionId, ""),
                        countResults(sessionId, "AND r.status = 'CORRECT'"),
                        countResults(sessionId, "AND r.status = 'INCORRECT'"),
                        countResults(sessionId, "AND r.status = 'IN_PROGRESS'"),
                        paper ? countResults(sessionId, "AND r.status = 'IN_PROGRESS' AND NOT EXISTS (SELECT 1 FROM "
                                + "paper_answers a WHERE a.item_result_id = r.id AND a.written_value IS NOT NULL)") : -1);
                assertThat(dbCounts).as(text).containsAll(numbers);
                if (text.contains("문항 중") || text.contains("문항 모두")) {
                    assertThat(numbers.get(0)).as(text).isEqualTo(countResults(sessionId, ""));
                }
                if (text.contains("에서 알맞은 답을 골랐습니다")) {
                    assertThat(numbers.get(1)).as(text).isEqualTo(countResults(sessionId, "AND r.status = 'CORRECT'"));
                }
                if (text.contains("아직 풀지 않았습니다")) {
                    assertThat(numbers.get(0)).as(text).isEqualTo(countResults(sessionId, "AND r.status = 'IN_PROGRESS'"));
                }
            }
            case "SCREEN_HINT" -> {
                assertThat(itemColumn(sessionId, labels.get(0), "hint_opened")).as(text).isEqualTo(1);
                assertThat(numbers).as(text).containsExactly(itemColumn(sessionId, labels.get(0), "wrong_count"));
            }
            case "SCREEN_TAP" -> assertThat(numbers).as(text)
                    .containsExactly(itemColumn(sessionId, labels.get(0), "tap_count"));
            case "WRONG_VALUE" -> assertThat(wrongValuesInDb(sessionId, labels.get(0), paper)).as(text)
                    .contains(numbers.get(0));
            case "SUPPORT_INDEPENDENT", "SUPPORT_VERBAL", "SUPPORT_MODELED", "SUPPORT_NOT_OBSERVED" -> {
                assertThat(numbers).as(text).isEmpty();
                String level = kind.substring("SUPPORT_".length());
                for (String label : labels) {
                    assertThat(supportOf(sessionId, label)).as(text + " / " + label).isEqualTo(level);
                }
            }
            default -> assertThat(numbers).as(text).isEmpty();
        }
    }

    @Test
    @DisplayName("태블릿 회차 요약: 모든 문장의 수와 근거 문항이 DB 기록에서 다시 센 값과 같다")
    void 태블릿_요약의_수는_DB와_같다() throws Exception {
        Ready r = readyStudentSession("mult-가");
        long i0 = itemIdAt(r.session(), 0);
        long i1 = itemIdAt(r.session(), 1);
        long i2 = itemIdAt(r.session(), 2);
        // 가1: 한 번 틀린 뒤 맞힘(그림 3번), 가2: 두 번 틀려 도움말 열린 뒤 맞힘, 가3: 바로 맞힘, 나머지는 안 풂
        submit(r.studentToken(), r.sessionId(), i0, 0, wrongValueOf(i0, 0), 2, newRequestId()).andExpect(status().isOk());
        submit(r.studentToken(), r.sessionId(), i0, 0, answersOf(i0).get(0), 3, newRequestId()).andExpect(status().isOk());
        submit(r.studentToken(), r.sessionId(), i1, 0, wrongValueOf(i1, 0), 0, newRequestId()).andExpect(status().isOk());
        submit(r.studentToken(), r.sessionId(), i1, 0, wrongValueOf(i1, 0), 0, newRequestId()).andExpect(status().isOk());
        submit(r.studentToken(), r.sessionId(), i1, 0, answersOf(i1).get(0), 0, newRequestId()).andExpect(status().isOk());
        submit(r.studentToken(), r.sessionId(), i2, 0, answersOf(i2).get(0), 0, newRequestId()).andExpect(status().isOk());
        putSupportLevel(r.teacherToken(), r.sessionId(), i0, "INDEPENDENT").andExpect(status().isOk());
        putSupportLevel(r.teacherToken(), r.sessionId(), i1, "MODELED").andExpect(status().isOk());
        postJson("/api/student/sessions/" + r.sessionId() + "/complete", r.studentToken(), new SelfReportBody("HELPED"))
                .andExpect(status().isOk());

        JsonNode s = summary(r.teacherToken(), r.sessionId());

        assertThat(s.get("medium").asString()).isEqualTo("WEB");
        assertThat(s.get("notice").asString()).contains("판정하지 않습니다");
        assertThat(s.get("sentences").size()).isGreaterThan(5);
        for (JsonNode sentence : s.get("sentences")) {
            assertMatchesDb(r.sessionId(), false, sentence);
        }
        assertThat(sentencesOf(s, "RESULT").get(0).get("text").asString()).isEqualTo("7문항 중 3문항에서 알맞은 답을 골랐습니다.");
        assertThat(strings(sentencesOf(s, "SCREEN_HINT").get(0).get("itemLabels"))).containsExactly("가2");
        assertThat(sentencesOf(s, "SELF_REPORT").get(0).get("text").asString()).contains("도움을 받아 했습니다");

        JsonNode f = s.get("facts");
        assertThat(f.get("itemCount").asInt()).isEqualTo(countResults(r.sessionId(), ""));
        assertThat(f.get("correctCount").asInt()).isEqualTo(countResults(r.sessionId(), "AND r.status = 'CORRECT'"));
        assertThat(f.get("wrongCountTotal").asInt()).isEqualTo(
                jdbc.queryForObject("SELECT SUM(wrong_count) FROM item_results WHERE session_id = ?", Integer.class, r.sessionId()));
        assertThat(f.get("hintOpenedItemCount").asInt()).isEqualTo(countResults(r.sessionId(), "AND r.hint_opened = TRUE"));
        assertThat(f.get("tappedItemCount").asInt()).isEqualTo(countResults(r.sessionId(), "AND r.tap_count > 0"));
        assertThat(f.get("independentCount").asInt()).isEqualTo(1);
        assertThat(f.get("modeledCount").asInt()).isEqualTo(1);
        assertThat(f.get("notObservedCount").asInt()).isEqualTo(5);
        assertThat(f.get("incorrectCount").isNull()).isTrue();
        assertThat(f.get("selfReport").asString()).isEqualTo("HELPED");
    }

    @Test
    @DisplayName("종이 회차 요약: 태블릿 전용 문장(SCREEN_HINT, SCREEN_TAP)이 없고 SCREEN_NOT_APPLICABLE 이 있으며 수가 DB 와 같다")
    void 종이_요약() throws Exception {
        Assigned a = assignOnly("mult-가");
        JsonNode paper = newPaperSession(a.teacherToken(), a.assignmentId());
        long sessionId = paper.get("sessionId").asLong();
        long p0 = itemIdOfRow(paper, 0);
        long p1 = itemIdOfRow(paper, 1);
        long p2 = itemIdOfRow(paper, 2);
        putPaperAnswer(a.teacherToken(), sessionId, p0, answersOf(p0).get(0)).andExpect(status().isOk());
        putPaperAnswer(a.teacherToken(), sessionId, p1, answersOf(p1).get(0)).andExpect(status().isOk());
        putPaperAnswer(a.teacherToken(), sessionId, p2, answersOf(p2).get(0) - 1).andExpect(status().isOk());

        JsonNode s = summary(a.teacherToken(), sessionId);

        assertThat(s.get("medium").asString()).isEqualTo("PAPER");
        assertThat(sentencesOf(s, "SCREEN_HINT")).isEmpty();
        assertThat(sentencesOf(s, "SCREEN_TAP")).isEmpty();
        assertThat(sentencesOf(s, "SCREEN_NOT_APPLICABLE")).hasSize(1);
        assertThat(sentencesOf(s, "RESULT").get(0).get("text").asString())
                .isEqualTo("7문항 중 2문항에 알맞은 답을 적었고, 1문항은 다른 답을 적었으며, 4문항은 적지 않았습니다.");
        assertThat(sentencesOf(s, "WRONG_VALUE").get(0).get("text").asString()).startsWith("가3에서 적은 ");
        for (JsonNode sentence : s.get("sentences")) {
            assertMatchesDb(sessionId, true, sentence);
        }
        JsonNode f = s.get("facts");
        assertThat(f.get("incorrectCount").asInt()).isEqualTo(1);
        assertThat(f.get("notEnteredCount").asInt()).isEqualTo(4);
        assertThat(f.get("wrongCountTotal").isNull()).isTrue();
        assertThat(f.get("hintOpenedItemCount").isNull()).isTrue();
        assertThat(f.get("tappedItemCount").isNull()).isTrue();
    }

    @Test
    @DisplayName("화면 도움말은 안 열렸지만 \"말로 안내함\"이 기록된 문항은 말로 안내 문장에만, 도움말이 열린 문항은 도움말 문장에만 나온다")
    void 화면_도움말과_사람의_도움은_다른_문장() throws Exception {
        Ready r = readyStudentSession("mult-가");
        long i0 = itemIdAt(r.session(), 0);
        long i1 = itemIdAt(r.session(), 1);
        submit(r.studentToken(), r.sessionId(), i0, 0, answersOf(i0).get(0), 0, newRequestId()).andExpect(status().isOk());
        submit(r.studentToken(), r.sessionId(), i1, 0, wrongValueOf(i1, 0), 0, newRequestId()).andExpect(status().isOk());
        submit(r.studentToken(), r.sessionId(), i1, 0, wrongValueOf(i1, 0), 0, newRequestId()).andExpect(status().isOk());
        putSupportLevel(r.teacherToken(), r.sessionId(), i0, "VERBAL").andExpect(status().isOk());

        JsonNode s = summary(r.teacherToken(), r.sessionId());

        assertThat(sentencesOf(s, "SUPPORT_VERBAL")).singleElement()
                .satisfies(x -> assertThat(x.get("text").asString()).isEqualTo("가1은 말로 안내한 것으로 기록되었습니다."))
                .satisfies(x -> assertThat(strings(x.get("itemLabels"))).containsExactly("가1"));
        assertThat(sentencesOf(s, "SCREEN_HINT")).singleElement()
                .satisfies(x -> assertThat(strings(x.get("itemLabels"))).containsExactly("가2"));
        assertThat(strings(sentencesOf(s, "SUPPORT_NOT_OBSERVED").get(0).get("itemLabels"))).contains("가2")
                .doesNotContain("가1");
    }

    @Test
    @DisplayName("관찰 기록이 하나도 없는 회차(태블릿·종이)의 사람의 도움 문장에는 \"혼자\"라는 낱말이 없다")
    void 관찰_없는_회차에_혼자_없음() throws Exception {
        Ready r = readyStudentSession("mult-가");
        long i0 = itemIdAt(r.session(), 0);
        submit(r.studentToken(), r.sessionId(), i0, 0, answersOf(i0).get(0), 0, newRequestId()).andExpect(status().isOk());
        JsonNode paper = newPaperSession(r.teacherToken(), r.assignmentId());
        long paperId = paper.get("sessionId").asLong();
        long p0 = itemIdOfRow(paper, 0);
        putPaperAnswer(r.teacherToken(), paperId, p0, answersOf(p0).get(0)).andExpect(status().isOk());

        for (long id : new long[] {r.sessionId(), paperId}) {
            JsonNode s = summary(r.teacherToken(), id);
            List<JsonNode> support = s.get("sentences").valueStream()
                    .filter(x -> x.get("kind").asString().startsWith("SUPPORT")).toList();
            assertThat(support).hasSize(1);
            assertThat(support.get(0).get("kind").asString()).isEqualTo("SUPPORT_NOT_OBSERVED");
            assertThat(support).noneMatch(x -> x.get("text").asString().contains("혼자"));
            assertThat(s.get("facts").get("independentCount").asInt()).isZero();
        }
    }

    @Test
    @DisplayName("요약 API: 다른 교사의 회차면 404, 학생 토큰이면 403")
    void 요약_접근_제한() throws Exception {
        Ready r = readyStudentSession("mult-가");
        getWithToken("/api/teacher/sessions/" + r.sessionId() + "/summary", newOtherTeacherToken())
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SESSION_NOT_FOUND"));
        getWithToken("/api/teacher/sessions/" + r.sessionId() + "/summary", r.studentToken())
                .andExpect(status().isForbidden());
    }
}
