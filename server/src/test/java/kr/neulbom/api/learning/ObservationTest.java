package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 사람의 도움 관찰 기록(support_level). 화면 도움말(hint_opened)과 서로 다른 정보입니다. */
class ObservationTest extends TeacherRecordTestSupport {

    @Test
    @DisplayName("태블릿 회차에서 화면 도움말은 열리지 않았지만(hintOpened=false) 교사가 \"말로 안내함\"을 기록하면 두 값이 함께 남는다")
    void 화면_도움말과_사람의_도움은_따로_남는다() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long item0 = itemIdAt(ready.session(), 0);
        long item1 = itemIdAt(ready.session(), 1);
        submit(ready.studentToken(), ready.sessionId(), item0, 0, answersOf(item0).get(0), 0, newRequestId())
                .andExpect(status().isOk());

        JsonNode row = json(putSupportLevel(ready.teacherToken(), ready.sessionId(), item0, "VERBAL")
                .andExpect(status().isOk()));
        assertThat(row.get("supportLevel").asString()).isEqualTo("VERBAL");
        assertThat(row.get("hintOpened").asBoolean()).isFalse();
        assertThat(row.get("observedAt").isNull()).isFalse();

        // 반대로 문항1은 화면 도움말이 열려도(두 번 틀림) 관찰 기록은 바뀌지 않습니다.
        submit(ready.studentToken(), ready.sessionId(), item1, 0, wrongValueOf(item1, 0), 0, newRequestId()).andExpect(status().isOk());
        submit(ready.studentToken(), ready.sessionId(), item1, 0, wrongValueOf(item1, 0), 0, newRequestId()).andExpect(status().isOk());

        JsonNode detail = sessionDetail(ready.teacherToken(), ready.sessionId());
        JsonNode row0 = detail.get("items").get(0);
        JsonNode row1 = detail.get("items").get(1);
        assertThat(row0.get("hintOpened").asBoolean()).isFalse();
        assertThat(row0.get("supportLevel").asString()).isEqualTo("VERBAL");
        assertThat(row1.get("hintOpened").asBoolean()).isTrue();
        assertThat(row1.get("supportLevel").asString()).isEqualTo("NOT_OBSERVED");

        Map<String, Object> db = jdbc.queryForMap("""
                SELECT hint_opened, support_level, observed_by, observed_at FROM item_results WHERE session_id = ? AND item_id = ?
                """, ready.sessionId(), item0);
        assertThat(db.get("hint_opened")).isEqualTo(false);
        assertThat(db.get("support_level")).isEqualTo("VERBAL");
        assertThat(db.get("observed_by")).isNotNull();
        assertThat(db.get("observed_at")).isNotNull();
    }

    @Test
    @DisplayName("관찰 기록을 NOT_OBSERVED 로 되돌리면 observed_by, observed_at 이 비워진다")
    void 관찰_기록_되돌리기() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        putSupportLevel(ready.teacherToken(), ready.sessionId(), itemId, "MODELED")
                .andExpect(status().isOk()).andExpect(jsonPath("$.supportLevel").value("MODELED"));

        JsonNode row = json(putSupportLevel(ready.teacherToken(), ready.sessionId(), itemId, "NOT_OBSERVED")
                .andExpect(status().isOk()));

        assertThat(row.get("supportLevel").asString()).isEqualTo("NOT_OBSERVED");
        assertThat(row.get("observedAt").isNull()).isTrue();
        Map<String, Object> db = jdbc.queryForMap("""
                SELECT support_level, observed_by, observed_at FROM item_results WHERE session_id = ? AND item_id = ?
                """, ready.sessionId(), itemId);
        assertThat(db.get("support_level")).isEqualTo("NOT_OBSERVED");
        assertThat(db.get("observed_by")).isNull();
        assertThat(db.get("observed_at")).isNull();
    }

    @Test
    @DisplayName("관찰 기록 API: 다른 교사의 회차면 404, 학생 토큰이면 403, 값이 없으면 400")
    void 관찰_기록_거절() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);

        putSupportLevel(newOtherTeacherToken(), ready.sessionId(), itemId, "VERBAL")
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SESSION_NOT_FOUND"));
        putSupportLevel(ready.studentToken(), ready.sessionId(), itemId, "VERBAL").andExpect(status().isForbidden());
        putSupportLevel(ready.teacherToken(), ready.sessionId(), itemId, null)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertThat(jdbc.queryForObject("SELECT support_level FROM item_results WHERE session_id = ? AND item_id = ?",
                String.class, ready.sessionId(), itemId)).isEqualTo("NOT_OBSERVED");
    }
}
