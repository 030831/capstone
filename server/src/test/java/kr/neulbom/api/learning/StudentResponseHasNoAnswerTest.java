package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashSet;
import java.util.Set;
import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class StudentResponseHasNoAnswerTest extends IntegrationTestSupport {

    /** 채점 응답에 들어가도 되는 키. 이것 말고는 아무것도 없어야 합니다. */
    private static final Set<String> SUBMIT_KEYS = Set.of("correct", "itemStatus", "currentBlank", "wrongCount", "hintOpened", "hint");

    @Test
    @DisplayName("학생용 회차 응답(라 묶음, 빈칸 3개 문항 포함) JSON 전체에 answer 키가 없고 빈칸에는 보기 값만 있다")
    void 회차_응답에_정답이_없다() throws Exception {
        Ready ready = readyStudentSession("mult-라");

        assertThat(findKeys(ready.session(), "answer")).isEmpty();
        assertThat(findKeys(ready.session(), "ans")).isEmpty();
        JsonNode firstBlank = ready.session().get("items").get(0).get("blanks").get(0);
        assertThat(keysOf(firstBlank)).containsExactlyInAnyOrder("seq", "slot", "options");
        assertThat(firstBlank.get("options").size()).isEqualTo(4);

        // 같은 회차를 다시 열 때와 내 활동 목록에도 정답 키가 없습니다.
        JsonNode reopened = json(postJson("/api/student/assignments/" + ready.assignmentId() + "/sessions",
                ready.studentToken(), null).andExpect(status().isOk()));
        assertThat(findKeys(reopened, "answer")).isEmpty();
        JsonNode myAssignments = json(mvc.perform(get("/api/student/assignments")
                .header("Authorization", "Bearer " + ready.studentToken())).andExpect(status().isOk()));
        assertThat(findKeys(myAssignments, "answer")).isEmpty();
    }

    @Test
    @DisplayName("틀린 답을 냈을 때의 응답(도움말이 열린 경우 포함)에는 정해진 키만 있고 정답 값이 필드로 들어 있지 않다")
    void 틀렸을_때_응답에_정답이_없다() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        int wrong = wrongValueOf(itemId, 0);

        JsonNode first = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, newRequestId())
                .andExpect(status().isOk()));
        JsonNode second = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, newRequestId())
                .andExpect(status().isOk()));

        for (JsonNode response : new JsonNode[] {first, second}) {
            assertThat(response.get("correct").asBoolean()).isFalse();
            assertThat(keysOf(response)).isEqualTo(SUBMIT_KEYS);
            assertThat(findKeys(response, "answer")).isEmpty();
        }
        assertThat(second.get("hint").isString()).isTrue(); // 2번째에는 도움말(글)이 옵니다.
    }

    private static Set<String> keysOf(JsonNode node) {
        Set<String> keys = new HashSet<>();
        node.properties().forEach(e -> keys.add(e.getKey()));
        return keys;
    }
}
