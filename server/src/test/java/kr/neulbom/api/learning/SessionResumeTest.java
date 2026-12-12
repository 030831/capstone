package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class SessionResumeTest extends IntegrationTestSupport {

    @Test
    @DisplayName("회차 시작 API 를 다시 부르면 같은 회차와 이전 결과가 그대로 온다")
    void 회차를_다시_열면_이어서_한다() throws Exception {
        Ready ready = readyStudentSession("mult-라");
        long itemId = itemIdAt(ready.session(), 0);
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, answersOf(itemId).get(0), 4, newRequestId())
                .andExpect(status().isOk());
        submit(ready.studentToken(), ready.sessionId(), itemId, 1, wrongValueOf(itemId, 1), 4, newRequestId())
                .andExpect(status().isOk());

        JsonNode reopened = json(postJson("/api/student/assignments/" + ready.assignmentId() + "/sessions",
                ready.studentToken(), null).andExpect(status().isOk()));

        assertThat(reopened.get("sessionId").asLong()).isEqualTo(ready.sessionId());
        JsonNode first = reopened.get("results").get(0);
        assertThat(first.get("itemId").asLong()).isEqualTo(itemId);
        assertThat(first.get("status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(first.get("currentBlank").asInt()).isEqualTo(1);
        assertThat(first.get("wrongCount").asInt()).isEqualTo(1);
        assertThat(first.get("tapCount").asInt()).isEqualTo(4);
        // 문항 순서는 항상 seq 순서입니다.
        assertThat(reopened.get("items").get(0).get("seq").asInt()).isZero();
        assertThat(reopened.get("items").get(6).get("seq").asInt()).isEqualTo(6);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM attempt_sessions WHERE assignment_id = ?", Integer.class,
                ready.assignmentId())).isEqualTo(1);
    }

    @Test
    @DisplayName("이어 하기 응답에 맞힌 값과 지금 빈칸에서 틀린 값이 있고, 아직 안 푼 빈칸의 정답은 없다")
    void 이어_하기에_맞힌_값과_틀린_값이_온다() throws Exception {
        Ready ready = readyStudentSession("mult-라");
        long first = itemIdAt(ready.session(), 0);   // 빈칸 3개(□ × □ = □)
        long second = itemIdAt(ready.session(), 1);
        List<Integer> firstAnswers = answersOf(first);
        List<Integer> wrongs = twoWrongValuesOf(first, 1);

        // 1번: 빈칸0 맞힘 → 빈칸1 에서 서로 다른 오답 2번(같은 오답을 한 번 더 내도 목록에는 한 번만)
        submit(ready.studentToken(), ready.sessionId(), first, 0, firstAnswers.get(0), 2, newRequestId()).andExpect(status().isOk());
        submit(ready.studentToken(), ready.sessionId(), first, 1, wrongs.get(0), 3, newRequestId()).andExpect(status().isOk());
        submit(ready.studentToken(), ready.sessionId(), first, 1, wrongs.get(1), 3, newRequestId()).andExpect(status().isOk());
        submit(ready.studentToken(), ready.sessionId(), first, 1, wrongs.get(0), 3, newRequestId()).andExpect(status().isOk());
        // 2번: 빈칸을 모두 순서대로 맞힘
        List<Integer> secondAnswers = answersOf(second);
        for (int b = 0; b < secondAnswers.size(); b++) {
            submit(ready.studentToken(), ready.sessionId(), second, b, secondAnswers.get(b), 0, newRequestId())
                    .andExpect(status().isOk());
        }

        JsonNode reopened = json(postJson("/api/student/assignments/" + ready.assignmentId() + "/sessions",
                ready.studentToken(), null).andExpect(status().isOk()));

        JsonNode r1 = reopened.get("results").get(0);
        assertThat(r1.get("currentBlank").asInt()).isEqualTo(1);
        assertThat(intsOf(r1.get("solvedValues"))).containsExactly(firstAnswers.get(0));
        assertThat(intsOf(r1.get("triedValues"))).containsExactly(wrongs.get(0), wrongs.get(1));
        assertThat(r1.get("hintOpened").asBoolean()).isTrue();
        assertThat(r1.get("tapCount").asInt()).isEqualTo(3);

        JsonNode r2 = reopened.get("results").get(1);
        assertThat(r2.get("status").asString()).isEqualTo("CORRECT");
        assertThat(intsOf(r2.get("solvedValues"))).containsExactlyElementsOf(secondAnswers);
        assertThat(intsOf(r2.get("triedValues"))).isEmpty();

        // 아직 안 푼 문항은 두 목록이 모두 비어 있습니다.
        JsonNode r3 = reopened.get("results").get(2);
        assertThat(intsOf(r3.get("solvedValues"))).isEmpty();
        assertThat(intsOf(r3.get("triedValues"))).isEmpty();

        // 정답 키가 어디에도 없습니다. 1번의 맞힌 값 목록은 맞힌 빈칸 수(1개)만큼만 있습니다.
        assertThat(findKeys(reopened, "answer")).isEmpty();
        assertThat(findKeys(reopened, "ans")).isEmpty();
        assertThat(r1.get("solvedValues").size()).isEqualTo(1);

        // 화면이 쓰는 값: 묶음의 단·변형, 문항의 role
        assertThat(reopened.get("dan").isNull()).isTrue();
        assertThat(reopened.get("variant").asBoolean()).isFalse();
        assertThat(reopened.get("items").get(0).get("role").asString()).isNotBlank();
    }

    @Test
    @DisplayName("회차를 마친 뒤 시작 API 를 부르면 새 회차가 생긴다")
    void 마친_뒤에는_새_회차() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        postJson("/api/student/sessions/" + ready.sessionId() + "/complete", ready.studentToken(), null)
                .andExpect(status().isOk());

        JsonNode next = json(postJson("/api/student/assignments/" + ready.assignmentId() + "/sessions",
                ready.studentToken(), null).andExpect(status().isOk()));

        assertThat(next.get("sessionId").asLong()).isNotEqualTo(ready.sessionId());
        assertThat(next.get("results").get(0).get("wrongCount").asInt()).isZero();
    }

    /** 그 빈칸의 보기 중 정답이 아닌 값 두 개(보기 순서). */
    private List<Integer> twoWrongValuesOf(long itemId, int blankSeq) {
        return jdbc.queryForList("""
                SELECT o.value FROM item_blank_options o JOIN item_blanks b ON o.blank_id = b.id
                WHERE b.item_id = ? AND b.seq = ? AND o.value <> b.answer ORDER BY o.seq LIMIT 2
                """, Integer.class, itemId, blankSeq);
    }

    private static List<Integer> intsOf(JsonNode array) {
        List<Integer> values = new ArrayList<>();
        array.forEach(v -> values.add(v.asInt()));
        return values;
    }
}
