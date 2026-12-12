package kr.neulbom.api.note;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import kr.neulbom.api.AuthFlowTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 관찰 한 줄 메모: 쓰기·목록·삭제와 소유권. 메모는 교사 전용이라 학생 앱 응답에 나오지 않습니다. */
class ObservationNoteApiTest extends AuthFlowTestSupport {

    private record Setup(Device teacher, long classroomId, long studentId, long assignmentId, String studentToken,
            long sessionId, long itemId, long otherStudentSessionId) {
    }

    private Setup setup() throws Exception {
        Device d = signupTeacher("메모반");
        long cid = d.body().get("classroom").get("id").asLong();
        String joinCode = d.body().get("classroom").get("joinCode").asString();
        long studentId = addStudent(d.accessToken(), cid, null);
        long assignmentId = assign(d.accessToken(), itemSetId("mult-가"), studentId);
        String studentToken = loginStudent(joinCode, studentId, null);
        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", studentToken, null)
                .andExpect(status().isOk()));
        // 같은 학급의 다른 학생 회차(그 학생의 회차를 메모에 붙일 수 없음을 확인)
        long other = addStudent(d.accessToken(), cid, null);
        long otherAssignment = assign(d.accessToken(), itemSetId("mult-가"), other);
        String otherToken = loginStudent(joinCode, other, null);
        long otherSession = json(postJson("/api/student/assignments/" + otherAssignment + "/sessions", otherToken, null)
                .andExpect(status().isOk())).get("sessionId").asLong();
        return new Setup(d, cid, studentId, assignmentId, studentToken, session.get("sessionId").asLong(),
                session.get("items").get(0).get("itemId").asLong(), otherSession);
    }

    private org.springframework.test.web.servlet.ResultActions postNote(Setup s, Map<String, Object> body) throws Exception {
        return postJson("/api/teacher/students/" + s.studentId() + "/notes", s.teacher().accessToken(), body);
    }

    @Test
    @DisplayName("메모 쓰기: 201 { id, studentId, sessionId, itemId, itemLabel, text, createdAt }, 앞뒤 공백 제거")
    void 메모_쓰기() throws Exception {
        Setup s = setup();
        Map<String, Object> body = new HashMap<>();
        body.put("text", "  친구 도움 없이 끝까지 풀었다  ");
        body.put("sessionId", s.sessionId());
        body.put("itemId", s.itemId());
        JsonNode n = json(postNote(s, body).andExpect(status().isCreated()));
        assertThat(n.get("id").asLong()).isPositive();
        assertThat(n.get("studentId").asLong()).isEqualTo(s.studentId());
        assertThat(n.get("sessionId").asLong()).isEqualTo(s.sessionId());
        assertThat(n.get("itemId").asLong()).isEqualTo(s.itemId());
        assertThat(n.get("itemLabel").asString()).isEqualTo(
                jdbc.queryForObject("SELECT label FROM items WHERE id = ?", String.class, s.itemId()));
        assertThat(n.get("text").asString()).isEqualTo("친구 도움 없이 끝까지 풀었다");
        assertThat(n.get("createdAt").asString()).contains("T");
        // 회차·문항 없이도 쓸 수 있다
        JsonNode plain = json(postNote(s, Map.of("text", "오늘 컨디션이 좋았다")).andExpect(status().isCreated()));
        assertThat(plain.get("sessionId").isNull()).isTrue();
        assertThat(plain.get("itemLabel").isNull()).isTrue();
    }

    @Test
    @DisplayName("입력 검사: 빈 문자열·공백만·201자는 400, 200자는 통과, 문항만 주면 400")
    void 메모_입력_검사() throws Exception {
        Setup s = setup();
        postNote(s, Map.of("text", "")).andExpect(status().isBadRequest());
        postNote(s, Map.of("text", "   ")).andExpect(status().isBadRequest());
        postNote(s, Map.of("text", "가".repeat(201))).andExpect(status().isBadRequest());
        postNote(s, Map.of("text", "가".repeat(200))).andExpect(status().isCreated());
        postNote(s, Map.of("text", " " + "나".repeat(200) + " ")).andExpect(status().isCreated()); // 공백 뗀 뒤 200자
        postNote(s, Map.of("text", "문항만", "itemId", s.itemId())).andExpect(status().isBadRequest());
        postNote(s, Map.of()).andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("다른 학생의 회차나 그 회차 묶음에 없는 문항을 붙이면 404")
    void 메모_연결_검사() throws Exception {
        Setup s = setup();
        postNote(s, Map.of("text", "x", "sessionId", s.otherStudentSessionId())).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SESSION_NOT_FOUND"));
        postNote(s, Map.of("text", "x", "sessionId", 999999999L)).andExpect(status().isNotFound());
        long foreignItem = jdbc.queryForObject("""
                SELECT i.id FROM items i JOIN item_sets st ON i.item_set_id = st.id
                WHERE st.code <> 'mult-가' ORDER BY i.id LIMIT 1
                """, Long.class);
        postNote(s, Map.of("text", "x", "sessionId", s.sessionId(), "itemId", foreignItem)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ITEM_NOT_FOUND"));
    }

    @Test
    @DisplayName("목록: 최신순, limit(기본 20, 1~100), 삭제한 것 제외, from/to 날짜(서울 기준, 양 끝 포함)")
    void 메모_목록() throws Exception {
        Setup s = setup();
        for (int i = 1; i <= 25; i++) {
            postNote(s, Map.of("text", "메모 " + i)).andExpect(status().isCreated());
        }
        String url = "/api/teacher/students/" + s.studentId() + "/notes";
        String token = s.teacher().accessToken();
        JsonNode def = json(getWithToken(url, token).andExpect(status().isOk()));
        assertThat(def.size()).isEqualTo(20);
        assertThat(def.get(0).get("text").asString()).isEqualTo("메모 25");
        assertThat(def.get(19).get("text").asString()).isEqualTo("메모 6");
        assertThat(json(getWithToken(url + "?limit=3", token)).size()).isEqualTo(3);
        assertThat(json(getWithToken(url + "?limit=100", token)).size()).isEqualTo(25);
        getWithToken(url + "?limit=0", token).andExpect(status().isBadRequest());
        getWithToken(url + "?limit=101", token).andExpect(status().isBadRequest());
        getWithToken(url + "?from=2026-13-40", token).andExpect(status().isBadRequest());

        LocalDate today = LocalDate.now(java.time.ZoneId.of("Asia/Seoul"));
        assertThat(json(getWithToken(url + "?from=" + today + "&to=" + today + "&limit=100", token)).size()).isEqualTo(25);
        assertThat(json(getWithToken(url + "?to=" + today.minusDays(1), token)).size()).isZero();
        assertThat(json(getWithToken(url + "?from=" + today.plusDays(1), token)).size()).isZero();
        getWithToken(url + "?from=" + today.plusDays(1) + "&to=" + today, token).andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("삭제: 작성 교사 본인만 204(소프트 삭제), 목록에서 사라지고 DB 행은 남으며, 두 번째 삭제는 404")
    void 메모_삭제() throws Exception {
        Setup s = setup();
        long id = json(postNote(s, Map.of("text", "지울 메모")).andExpect(status().isCreated())).get("id").asLong();
        String token = s.teacher().accessToken();
        deleteWithToken("/api/teacher/notes/" + id, token).andExpect(status().isNoContent());
        assertThat(json(getWithToken("/api/teacher/students/" + s.studentId() + "/notes", token))).isEmpty();
        assertThat(jdbc.queryForObject("SELECT deleted_at IS NOT NULL FROM observation_notes WHERE id = ?", Boolean.class, id))
                .isTrue();
        deleteWithToken("/api/teacher/notes/" + id, token).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOTE_NOT_FOUND"));
        deleteWithToken("/api/teacher/notes/987654321", token).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("소유권: 다른 교사는 내 학생에게 메모를 쓰거나 읽을 수 없고(404), 내 메모를 지울 수 없다(404, 그대로 남음)")
    void 메모_소유권() throws Exception {
        Setup s = setup();
        Device other = signupTeacher("남의반");
        long id = json(postNote(s, Map.of("text", "내 메모")).andExpect(status().isCreated())).get("id").asLong();
        String url = "/api/teacher/students/" + s.studentId() + "/notes";
        postJson(url, other.accessToken(), Map.of("text", "침입")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
        getWithToken(url, other.accessToken()).andExpect(status().isNotFound());
        deleteWithToken("/api/teacher/notes/" + id, other.accessToken()).andExpect(status().isNotFound());
        assertThat(json(getWithToken(url, s.teacher().accessToken()))).hasSize(1);
        assertThat(jdbc.queryForObject("SELECT deleted_at IS NULL FROM observation_notes WHERE id = ?", Boolean.class, id))
                .isTrue();
        // 로그인 없이
        getWithToken(url, "bad.token.value").andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("메모는 학생 앱 응답(활동·회차·제출)에 나오지 않는다")
    void 메모는_학생에게_안_보인다() throws Exception {
        Setup s = setup();
        postNote(s, Map.of("text", "교사만 보는 비밀 문장", "sessionId", s.sessionId())).andExpect(status().isCreated());
        List<String> studentUrls = List.of("/api/student/assignments");
        for (String u : studentUrls) {
            assertThat(getWithToken(u, s.studentToken()).andReturn().getResponse().getContentAsString())
                    .doesNotContain("비밀 문장");
        }
        String again = postJson("/api/student/assignments/" + s.assignmentId() + "/sessions", s.studentToken(), null)
                .andReturn().getResponse().getContentAsString();
        assertThat(again).doesNotContain("비밀 문장");
        // 학생 토큰으로 교사 메모 API 는 403
        getWithToken("/api/teacher/students/" + s.studentId() + "/notes", s.studentToken()).andExpect(status().isForbidden());
    }
}
