package kr.neulbom.api.item;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** 실제 문항 데이터(보기 964개)에 가능한 이유가 채워졌는지, 학생에게는 보이지 않는지 확인합니다. */
class ErrorReasonDataTest extends IntegrationTestSupport {

    @Autowired
    ErrorCodeFiller errorCodeFiller;

    @Test
    @DisplayName("틀린 보기 723개는 모두 error_code 가 있고 정답 보기 241개는 NULL 이다")
    void 틀린_보기에만_이유가_있다() {
        assertThat(countOptions("o.value <> b.answer AND o.error_code IS NOT NULL")).isEqualTo(723);
        assertThat(countOptions("o.value <> b.answer AND o.error_code IS NULL")).isZero();
        assertThat(countOptions("o.value = b.answer AND o.error_code IS NULL")).isEqualTo(241);
        assertThat(countOptions("o.value = b.answer AND o.error_code IS NOT NULL")).isZero();
    }

    @Test
    @DisplayName("규칙으로 설명되지 않는 틀린 보기(UNCLASSIFIED)는 15% 이하이다")
    void 설명되지_않는_보기_비율() {
        int unclassified = countOptions("o.error_code = 'UNCLASSIFIED'");
        assertThat(unclassified).isLessThanOrEqualTo(723 * 15 / 100);
    }

    @Test
    @DisplayName("저장된 error_code 는 규칙 함수의 대표 이유(목록의 첫 번째)와 같다")
    void 저장된_값은_규칙의_대표_이유() {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT b.slot, i.kind, i.per_group, i.group_count, i.distractor_note, o.value, o.error_code
                FROM item_blank_options o JOIN item_blanks b ON o.blank_id = b.id JOIN items i ON b.item_id = i.id
                WHERE o.value <> b.answer
                """);
        for (Map<String, Object> r : rows) {
            ErrorReason expected = ErrorReasonRules.reasonsFor((String) r.get("slot"), (String) r.get("kind"),
                    (Integer) r.get("per_group"), (Integer) r.get("group_count"),
                    ErrorReasonRules.extraNumbersOf((String) r.get("distractor_note")), (Integer) r.get("value")).get(0);
            assertThat(r.get("error_code")).as("보기 %s", r).isEqualTo(expected.name());
        }
    }

    @Test
    @DisplayName("error_code 가 비어 있는 DB(이 기능 전에 넣은 데이터)도 시작 시 채우기로 같은 값이 되고, 다시 불러도 바뀌지 않는다")
    void 비어_있는_DB_도_채워진다() {
        List<Map<String, Object>> before = jdbc.queryForList("SELECT id, error_code FROM item_blank_options ORDER BY id");
        try {
            jdbc.update("UPDATE item_blank_options SET error_code = NULL");

            int filled = errorCodeFiller.fillMissing();
            int filledAgain = errorCodeFiller.fillMissing();

            assertThat(filled).isEqualTo(723);
            assertThat(filledAgain).isZero();
            assertThat(jdbc.queryForList("SELECT id, error_code FROM item_blank_options ORDER BY id")).isEqualTo(before);
        } finally {
            errorCodeFiller.fillMissing(); // 실패하더라도 다른 테스트가 채워진 DB 를 쓰도록
        }
    }

    @Test
    @DisplayName("학생용 회차 응답 JSON 에는 errorCode, reason 같은 키가 없다")
    void 학생_응답에_이유가_없다() throws Exception {
        Ready ready = readyStudentSession("mult-라");

        for (String key : List.of("errorCode", "error_code", "reason", "reasons", "description")) {
            assertThat(findKeys(ready.session(), key)).as(key).isEmpty();
        }
        // 틀린 답을 낸 뒤 다시 열어도(이어 하기) 없습니다.
        long itemId = itemIdAt(ready.session(), 0);
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrongValueOf(itemId, 0), 0, newRequestId())
                .andExpect(status().isOk());
        JsonNode reopened = json(postJson("/api/student/assignments/" + ready.assignmentId() + "/sessions",
                ready.studentToken(), null).andExpect(status().isOk()));
        for (String key : List.of("errorCode", "error_code", "reason", "reasons", "description")) {
            assertThat(findKeys(reopened, key)).as(key).isEmpty();
        }
    }

    private int countOptions(String where) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM item_blank_options o JOIN item_blanks b ON o.blank_id = b.id WHERE "
                + where, Integer.class);
    }
}
