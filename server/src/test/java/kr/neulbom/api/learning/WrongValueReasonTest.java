package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 교사용 회차 결과에서 틀린 값마다 "가능한 이유"가 붙어 나오는지 확인합니다. */
class WrongValueReasonTest extends TeacherRecordTestSupport {

    @Test
    @DisplayName("종이에 적은 틀린 값(보기에 없는 수 포함)에 가능한 이유가 붙어 나온다")
    void 종이에_적은_틀린_값의_이유() throws Exception {
        // 라1: 4개씩 2줄(m=4, g=2, 정답 4·2·8). 보기에 없는 6(=4+2)을 자리 b 에 적습니다.
        Assigned a = assignOnly("mult-라");
        JsonNode paper = newPaperSession(a.teacherToken(), a.assignmentId());
        long sessionId = paper.get("sessionId").asLong();
        long itemId = itemIdOfRow(paper, 0);
        assertThat(answersOf(itemId)).containsExactly(4, 2, 8);
        assertThat(optionsOf(itemId, 2)).doesNotContain(6);

        JsonNode row = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, 4, 4, 6).andExpect(status().isOk()));

        assertThat(row.get("status").asString()).isEqualTo("INCORRECT");
        JsonNode answers = row.get("paperAnswers");
        assertThat(answers.get(0).get("correct").asBoolean()).isTrue();
        assertThat(answers.get(0).get("reasons").size()).isZero(); // 맞은 값에는 이유가 없습니다.
        assertThat(codesOf(answers.get(1).get("reasons"))).containsExactly("SWAPPED_FACTORS"); // 자리 g 에 m 을 씀
        List<String> totalReasons = codesOf(answers.get(2).get("reasons"));
        assertThat(totalReasons.get(0)).isEqualTo("ADDED_INSTEAD");
        assertThat(totalReasons).contains("NEIGHBOR_TIMES", "COUNT_OFF_BY_TWO"); // 6 = 3×2 = 8−2 이기도 함
        assertThat(answers.get(2).get("reasons").get(0).get("description").asString()).isEqualTo("곱하지 않고 두 수를 더한 값");

        // 회차 결과 표(GET)에도 같은 값이 나옵니다. 교사용이므로 빈칸별 정답과 문항 글이 있습니다.
        JsonNode detailRow = sessionDetail(a.teacherToken(), sessionId).get("items").get(0);
        assertThat(detailRow.get("paperAnswers")).isEqualTo(answers);
        assertThat(detailRow.get("blanks").get(2).get("answer").asInt()).isEqualTo(8);
        assertThat(detailRow.get("text").asString()).contains("4개씩");
    }

    @Test
    @DisplayName("태블릿 회차에서 틀리게 고른 값에도 낸 순서대로 가능한 이유가 붙어 나오고, 대표 이유는 저장된 error_code 와 같다")
    void 태블릿에서_고른_틀린_값의_이유() throws Exception {
        // 가1: 세는 문제, 2개씩 2봉지(정답 4), 보기 2·3·4·6
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        assertThat(answersOf(itemId)).containsExactly(4);
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, 3, 0, newRequestId()).andExpect(status().isOk());
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, 6, 0, newRequestId()).andExpect(status().isOk());
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, 4, 0, newRequestId()).andExpect(status().isOk());

        JsonNode row = sessionDetail(ready.teacherToken(), ready.sessionId()).get("items").get(0);
        JsonNode wrong = row.get("wrongChoices");

        assertThat(wrong.size()).isEqualTo(2); // 맞힌 4 는 들어가지 않습니다.
        assertThat(wrong.get(0).get("value").asInt()).isEqualTo(3);
        assertThat(wrong.get(0).get("blankSeq").asInt()).isZero();
        assertThat(codesOf(wrong.get(0).get("reasons")).get(0)).isEqualTo("COUNT_OFF_BY_ONE"); // 세는 문제라 하나 덜 셈이 대표
        assertThat(wrong.get(1).get("value").asInt()).isEqualTo(6);
        assertThat(codesOf(wrong.get(1).get("reasons")).get(0)).isEqualTo("ONE_GROUP_MORE");
        for (JsonNode w : wrong) {
            assertThat(codesOf(w.get("reasons")).get(0)).isEqualTo(storedErrorCode(itemId, 0, w.get("value").asInt()));
        }
        assertThat(row.get("paperAnswers").isNull()).isTrue();
    }

    private List<Integer> optionsOf(long itemId, int blankSeq) {
        return jdbc.queryForList("""
                SELECT o.value FROM item_blank_options o JOIN item_blanks b ON o.blank_id = b.id
                WHERE b.item_id = ? AND b.seq = ? ORDER BY o.seq
                """, Integer.class, itemId, blankSeq);
    }

    private String storedErrorCode(long itemId, int blankSeq, int value) {
        return jdbc.queryForObject("""
                SELECT o.error_code FROM item_blank_options o JOIN item_blanks b ON o.blank_id = b.id
                WHERE b.item_id = ? AND b.seq = ? AND o.value = ?
                """, String.class, itemId, blankSeq, value);
    }
}
