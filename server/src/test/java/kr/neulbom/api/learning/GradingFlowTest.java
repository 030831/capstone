package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class GradingFlowTest extends IntegrationTestSupport {

    @Test
    @DisplayName("빈칸 1개 문항에 정답을 내면 바로 CORRECT 가 되고, 다시 내면 409")
    void 빈칸_1개_문항_정답() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        int answer = answersOf(itemId).get(0);

        JsonNode res = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, answer, 3, newRequestId())
                .andExpect(status().isOk()));

        assertThat(res.get("correct").asBoolean()).isTrue();
        assertThat(res.get("itemStatus").asString()).isEqualTo("CORRECT");
        assertThat(res.get("currentBlank").asInt()).isEqualTo(1);
        assertThat(res.get("wrongCount").asInt()).isZero();

        submit(ready.studentToken(), ready.sessionId(), itemId, 0, answer, 3, newRequestId())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ITEM_ALREADY_CORRECT"));
    }

    @Test
    @DisplayName("빈칸 3개 문항(라 묶음)을 순서대로 맞히면 마지막 빈칸에서 CORRECT 가 된다")
    void 빈칸_3개_문항을_순서대로_맞힌다() throws Exception {
        Ready ready = readyStudentSession("mult-라");
        long itemId = itemIdAt(ready.session(), 0);
        List<Integer> answers = answersOf(itemId);
        assertThat(answers).hasSize(3);

        for (int blank = 0; blank < 3; blank++) {
            JsonNode res = json(submit(ready.studentToken(), ready.sessionId(), itemId, blank, answers.get(blank), 0,
                    newRequestId()).andExpect(status().isOk()));
            assertThat(res.get("correct").asBoolean()).isTrue();
            assertThat(res.get("currentBlank").asInt()).isEqualTo(blank + 1);
            assertThat(res.get("itemStatus").asString()).isEqualTo(blank < 2 ? "IN_PROGRESS" : "CORRECT");
        }
    }

    @Test
    @DisplayName("빈칸 순서를 건너뛰면 409, 보기에 없는 값이면 400, 회차 묶음에 없는 문항이면 404")
    void 잘못된_제출() throws Exception {
        Ready ready = readyStudentSession("mult-라");
        long itemId = itemIdAt(ready.session(), 0);

        submit(ready.studentToken(), ready.sessionId(), itemId, 1, answersOf(itemId).get(1), 0, newRequestId())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("WRONG_BLANK_ORDER"));
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, 999, 0, newRequestId())
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("NOT_AN_OPTION"));

        long otherSetItem = jdbc.queryForObject("""
                SELECT i.id FROM items i JOIN item_sets s ON i.item_set_id = s.id WHERE s.code = 'mult-나' AND i.seq = 0
                """, Long.class);
        submit(ready.studentToken(), ready.sessionId(), otherSetItem, 0, 1, 0, newRequestId())
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ITEM_NOT_FOUND"));
        assertThat(submissionCount(ready.sessionId())).isZero(); // 거절된 요청은 기록하지 않습니다.
    }

    @Test
    @DisplayName("같은 빈칸에서 2번 틀리면 hintOpened 가 true 가 되고 그 빈칸의 도움말이 온다")
    void 두_번_틀리면_도움말() throws Exception {
        Ready ready = readyStudentSession("mult-라");
        long itemId = itemIdAt(ready.session(), 0);
        int wrong = wrongValueOf(itemId, 0);

        JsonNode first = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, newRequestId())
                .andExpect(status().isOk()));
        assertThat(first.get("hintOpened").asBoolean()).isFalse();
        assertThat(first.get("hint").isNull()).isTrue();

        JsonNode second = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, newRequestId())
                .andExpect(status().isOk()));
        assertThat(second.get("hintOpened").asBoolean()).isTrue();
        assertThat(second.get("hint").asString()).isEqualTo(helpsOf(itemId).get(0));
        assertThat(second.get("wrongCount").asInt()).isEqualTo(2);
    }

    @Test
    @DisplayName("3번 넘게 틀려도 계속 낼 수 있고, 그 뒤 정답을 내면 맞힌다")
    void 시도_횟수_제한이_없다() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        int wrong = wrongValueOf(itemId, 0);

        for (int i = 1; i <= 5; i++) {
            JsonNode res = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, newRequestId())
                    .andExpect(status().isOk()));
            assertThat(res.get("wrongCount").asInt()).isEqualTo(i);
        }
        JsonNode last = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, answersOf(itemId).get(0), 0,
                newRequestId()).andExpect(status().isOk()));
        assertThat(last.get("itemStatus").asString()).isEqualTo("CORRECT");
        assertThat(last.get("wrongCount").asInt()).isEqualTo(5);
        assertThat(submissionCount(ready.sessionId())).isEqualTo(6);
    }

    @Test
    @DisplayName("그림 누른 횟수는 지금 값보다 큰 값만 저장하고, 교사 회차 결과 표에 문항별로 나온다")
    void 교사_회차_결과_표() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        int wrong = wrongValueOf(itemId, 0);
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 5, newRequestId()).andExpect(status().isOk());
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, answersOf(itemId).get(0), 3, newRequestId())
                .andExpect(status().isOk());

        JsonNode detail = json(mvc.perform(get("/api/teacher/sessions/" + ready.sessionId())
                .header("Authorization", "Bearer " + ready.teacherToken())).andExpect(status().isOk()));

        JsonNode row = detail.get("items").get(0);
        assertThat(row.get("label").asString()).isEqualTo("가1");
        assertThat(row.get("status").asString()).isEqualTo("CORRECT");
        assertThat(row.get("wrongCount").asInt()).isEqualTo(1);
        assertThat(row.get("tapCount").asInt()).isEqualTo(5);
        assertThat(row.get("hintOpened").asBoolean()).isFalse();
        assertThat(row.get("supportLevel").asString()).isEqualTo("NOT_OBSERVED");
        assertThat(detail.get("items").size()).isEqualTo(7);
        assertThat(detail.get("items").get(1).get("status").asString()).isEqualTo("IN_PROGRESS");
    }

    @Test
    @DisplayName("회차를 마치면 COMPLETED 가 되고, 마친 회차에는 더 낼 수 없다(409)")
    void 회차_마치기() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);

        postJson("/api/student/sessions/" + ready.sessionId() + "/complete", ready.studentToken(), new SelfReportBody("HELPED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.selfReport").value("HELPED"));

        submit(ready.studentToken(), ready.sessionId(), itemId, 0, answersOf(itemId).get(0), 0, newRequestId())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SESSION_COMPLETED"));
    }

    record SelfReportBody(String selfReport) {
    }
}
