package kr.neulbom.api.classroom;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import kr.neulbom.api.AuthFlowTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

/**
 * 학급 이름 변경·입장 코드 재발급(감사 로그), 학생 수정(별칭·아바타 12종·PIN·보관/복원), includeArchived 목록,
 * 보관 학생의 학생 앱 차단, 시연 계정 보호(409). 시험 환경의 시연 계정은 teacher@test.kr 입니다.
 */
class ClassroomManagementApiTest extends AuthFlowTestSupport {

    private static final String DEMO_CLASS = "시연반";

    private String cUrl(long id) {
        return "/api/teacher/classrooms/" + id;
    }

    private String sUrl(long id) {
        return "/api/teacher/students/" + id;
    }

    private ResultActions patch(String url, String token, Map<String, ?> body) throws Exception {
        return patchJson(url, token, body);
    }

    private JsonNode newClassroomAs(String token, String name) throws Exception {
        return json(postJson("/api/teacher/classrooms", token, new Name(name)).andExpect(status().isCreated()));
    }

    private long newStudent(String token, long classroomId, String alias, String avatar, String pin) throws Exception {
        return json(postJson(cUrl(classroomId) + "/students", token, new NewStudent(alias, avatar, pin))
                .andExpect(status().isCreated())).get("id").asLong();
    }

    // ---------- 학급 ----------

    @Test
    @DisplayName("학급 이름 변경: 앞뒤 공백 제거, ClassroomResponse 반환, 빈 이름·51자는 400, 남의 학급은 404")
    void 학급_이름_변경() throws Exception {
        Device a = signupTeacher("옛이름");
        Device b = signupTeacher("남의반");
        long cid = a.body().get("classroom").get("id").asLong();
        JsonNode res = json(patch(cUrl(cid), a.accessToken(), Map.of("name", "  새 이름  ")).andExpect(status().isOk()));
        assertThat(res.get("id").asLong()).isEqualTo(cid);
        assertThat(res.get("name").asString()).isEqualTo("새 이름");
        assertThat(res.get("joinCode").asString()).isEqualTo(a.body().get("classroom").get("joinCode").asString());
        assertThat(res.has("createdAt")).isTrue();
        assertThat(json(getWithToken(cUrl(cid), a.accessToken())).get("name").asString()).isEqualTo("새 이름");

        patch(cUrl(cid), a.accessToken(), Map.of("name", "   ")).andExpect(status().isBadRequest());
        patch(cUrl(cid), a.accessToken(), Map.of("name", "가".repeat(51))).andExpect(status().isBadRequest());
        patch(cUrl(cid), a.accessToken(), Map.of("name", "가".repeat(50))).andExpect(status().isOk());
        patch(cUrl(cid), b.accessToken(), Map.of("name", "침입")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        assertThat(jdbc.queryForObject("SELECT name FROM classrooms WHERE id = ?", String.class, cid)).isEqualTo("가".repeat(50));
    }

    @Test
    @DisplayName("입장 코드 재발급: 새 코드로 바뀌고 옛 코드는 못 쓰며, 감사 로그 CLASSROOM_JOIN_CODE_ROTATED 에 학급 번호만 남는다")
    void 코드_재발급() throws Exception {
        Device a = signupTeacher("코드반");
        long cid = a.body().get("classroom").get("id").asLong();
        String oldCode = a.body().get("classroom").get("joinCode").asString();
        long studentId = addStudent(a.accessToken(), cid, null);
        assertThat(auditCount(a.teacherId(), "CLASSROOM_JOIN_CODE_ROTATED")).isZero();

        JsonNode res = json(postJson(cUrl(cid) + "/join-code/rotate", a.accessToken(), null).andExpect(status().isOk()));
        String newCode = res.get("joinCode").asString();
        assertThat(newCode).hasSize(6).isNotEqualTo(oldCode);
        assertThat(res.get("id").asLong()).isEqualTo(cid);
        assertThat(res.get("name").asString()).isEqualTo("코드반");

        // 옛 코드: 학생 목록 404, 로그인 401 / 새 코드: 둘 다 됨
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                "/api/public/classrooms/" + oldCode + "/students")).andExpect(status().isNotFound());
        postJson("/api/auth/student/login", null, new StudentLogin(oldCode, studentId, null)).andExpect(status().isUnauthorized());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                "/api/public/classrooms/" + newCode + "/students")).andExpect(status().isOk());
        assertThat(loginStudent(newCode, studentId, null)).isNotBlank();

        assertThat(auditCount(a.teacherId(), "CLASSROOM_JOIN_CODE_ROTATED")).isEqualTo(1);
        String detail = jdbc.queryForObject("SELECT detail FROM security_audit_logs WHERE actor_id = ? "
                + "AND event_type = 'CLASSROOM_JOIN_CODE_ROTATED'", String.class, a.teacherId());
        assertThat(detail).contains(String.valueOf(cid)).doesNotContain(newCode).doesNotContain(oldCode);
        postJson(cUrl(cid) + "/join-code/rotate", a.accessToken(), null).andExpect(status().isOk());
        assertThat(auditCount(a.teacherId(), "CLASSROOM_JOIN_CODE_ROTATED")).isEqualTo(2);

        Device b = signupTeacher("남");
        postJson(cUrl(cid) + "/join-code/rotate", b.accessToken(), null).andExpect(status().isNotFound());
        assertThat(auditCount(b.teacherId(), "CLASSROOM_JOIN_CODE_ROTATED")).isZero();
    }

    // ---------- 시연 보호 ----------

    @Test
    @DisplayName("시연 계정의 '시연반'은 이름 변경·코드 재발급이 409 DEMO_CLASSROOM_PROTECTED 이고 값·감사 로그가 그대로")
    void 시연반_보호() throws Exception {
        String demo = teacherToken();
        JsonNode room = newClassroomAs(demo, DEMO_CLASS);
        long cid = room.get("id").asLong();
        long demoId = jdbc.queryForObject("SELECT teacher_id FROM classrooms WHERE id = ?", Long.class, cid);
        int auditBefore = auditCount(demoId, "CLASSROOM_JOIN_CODE_ROTATED");

        patch(cUrl(cid), demo, Map.of("name", "다른 이름")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DEMO_CLASSROOM_PROTECTED"))
                .andExpect(jsonPath("$.detail").value("시연반은 발표 안내와 맞추기 위해 이름과 입장 코드를 바꿀 수 없습니다. 새 학급을 만들어 시험해 보세요."));
        postJson(cUrl(cid) + "/join-code/rotate", demo, null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DEMO_CLASSROOM_PROTECTED"));
        assertThat(jdbc.queryForObject("SELECT name FROM classrooms WHERE id = ?", String.class, cid)).isEqualTo(DEMO_CLASS);
        assertThat(jdbc.queryForObject("SELECT join_code FROM classrooms WHERE id = ?", String.class, cid))
                .isEqualTo(room.get("joinCode").asString());
        assertThat(auditCount(demoId, "CLASSROOM_JOIN_CODE_ROTATED")).isEqualTo(auditBefore);

        // 시연 계정의 다른 이름 학급은 바꿀 수 있고, 시연 계정이 아닌 교사의 '시연반'도 바꿀 수 있다
        JsonNode other = newClassroomAs(demo, "연습반");
        patch(cUrl(other.get("id").asLong()), demo, Map.of("name", "연습반2")).andExpect(status().isOk());
        postJson(cUrl(other.get("id").asLong()) + "/join-code/rotate", demo, null).andExpect(status().isOk());
        Device normal = signupTeacher(DEMO_CLASS);
        long normalCid = normal.body().get("classroom").get("id").asLong();
        patch(cUrl(normalCid), normal.accessToken(), Map.of("name", "우리반")).andExpect(status().isOk());
    }

    @Test
    @DisplayName("시연반 기본 학생 4명(별님·하늘·바다·구름): 별칭 변경·보관은 409 DEMO_STUDENT_PROTECTED, 아바타·PIN 변경과 복원은 허용")
    void 시연_학생_보호() throws Exception {
        String demo = teacherToken();
        long cid = newClassroomAs(demo, DEMO_CLASS).get("id").asLong();
        long star = newStudent(demo, cid, "별님", "rabbit", null);
        long cloud = newStudent(demo, cid, "구름", "turtle", "1234");

        patch(sUrl(star), demo, Map.of("alias", "별빛")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DEMO_STUDENT_PROTECTED"));
        patch(sUrl(star), demo, Map.of("active", false)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DEMO_STUDENT_PROTECTED"));
        assertThat(jdbc.queryForObject("SELECT CONCAT(alias, active) FROM students WHERE id = ?", String.class, star))
                .isEqualTo("별님1");
        // 같은 별칭을 그대로 보내거나 이미 활성인 학생에게 active=true 는 변경이 아니므로 통과
        patch(sUrl(star), demo, Map.of("alias", "별님", "active", true, "avatar", "bear")).andExpect(status().isOk())
                .andExpect(jsonPath("$.avatar").value("bear"));
        // PIN 설정·해제 허용
        patch(sUrl(cloud), demo, Map.of("clearPin", true)).andExpect(status().isOk()).andExpect(jsonPath("$.hasPin").value(false));
        patch(sUrl(cloud), demo, Map.of("pin", "1234")).andExpect(status().isOk()).andExpect(jsonPath("$.hasPin").value(true));

        // 시연 계정의 다른 학급에서는 같은 이름이어도 보호하지 않음
        long other = newClassroomAs(demo, "연습반").get("id").asLong();
        long star2 = newStudent(demo, other, "별님", "cat", null);
        patch(sUrl(star2), demo, Map.of("alias", "별이")).andExpect(status().isOk());
        patch(sUrl(star2), demo, Map.of("active", false)).andExpect(status().isOk());
        // 시연 계정이 아닌 교사의 '시연반'은 보호 대상이 아님
        Device normal = signupTeacher(DEMO_CLASS);
        long normalCid = normal.body().get("classroom").get("id").asLong();
        long star3 = newStudent(normal.accessToken(), normalCid, "별님", "rabbit", null);
        patch(sUrl(star3), normal.accessToken(), Map.of("alias", "달님", "active", false)).andExpect(status().isOk());
    }

    // ---------- 학생 수정 ----------

    @Test
    @DisplayName("학생 수정: 별칭(공백 제거·중복 409·31자 400·빈 문자열 400), 변경 없는 빈 본문은 그대로 200")
    void 학생_별칭() throws Exception {
        Device a = signupTeacher("별칭반");
        long cid = a.body().get("classroom").get("id").asLong();
        long s1 = newStudent(a.accessToken(), cid, "가나", "rabbit", null);
        newStudent(a.accessToken(), cid, "다라", "bear", null);
        JsonNode res = json(patch(sUrl(s1), a.accessToken(), Map.of("alias", "  마바  ")).andExpect(status().isOk()));
        assertThat(res.get("alias").asString()).isEqualTo("마바");
        assertThat(res.propertyNames()).containsExactlyInAnyOrder("id", "alias", "avatar", "hasPin", "active");
        patch(sUrl(s1), a.accessToken(), Map.of("alias", "다라")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALIAS_ALREADY_EXISTS"));
        patch(sUrl(s1), a.accessToken(), Map.of("alias", "가".repeat(31))).andExpect(status().isBadRequest());
        patch(sUrl(s1), a.accessToken(), Map.of("alias", "  ")).andExpect(status().isBadRequest());
        JsonNode same = json(patch(sUrl(s1), a.accessToken(), Map.of()).andExpect(status().isOk()));
        assertThat(same.get("alias").asString()).isEqualTo("마바");
        assertThat(same.get("avatar").asString()).isEqualTo("rabbit");
    }

    @Test
    @DisplayName("아바타 12종만 허용(신규 4종 포함), 목록 밖은 400 AVATAR_INVALID — 학생 추가·수정 모두")
    void 아바타_12종() throws Exception {
        Device a = signupTeacher("아바타반");
        long cid = a.body().get("classroom").get("id").asLong();
        List<String> twelve = List.of("rabbit", "bear", "cat", "dog", "bird", "fish", "turtle", "squirrel", "penguin", "frog",
                "owl", "deer");
        long first = 0;
        for (String avatar : twelve) {
            long id = newStudent(a.accessToken(), cid, "a-" + avatar, avatar, null);
            first = first == 0 ? id : first;
        }
        for (String avatar : List.of("penguin", "frog", "owl", "deer", "dog")) {
            patch(sUrl(first), a.accessToken(), Map.of("avatar", avatar)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.avatar").value(avatar));
        }
        for (String bad : List.of("ufo", "Rabbit", "dragon", "rabbit ", "../cat")) {
            postJson(cUrl(cid) + "/students", a.accessToken(), new NewStudent("bad-" + UUID.randomUUID().toString().substring(0, 4), bad, null))
                    .andExpect(bad.equals("rabbit ") ? status().isCreated() : status().isBadRequest());
        }
        patch(sUrl(first), a.accessToken(), Map.of("avatar", "ufo")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("AVATAR_INVALID"));
        patch(sUrl(first), a.accessToken(), Map.of("avatar", "")).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT avatar FROM students WHERE id = ?", String.class, first)).isEqualTo("dog");
    }

    @Test
    @DisplayName("PIN: 설정(BCrypt 저장)·변경·해제, 숫자 4자리가 아니면 400, pin 과 clearPin=true 를 함께 주면 400, 로그인에 반영")
    void 학생_PIN() throws Exception {
        Device a = signupTeacher("PIN반");
        String token = a.accessToken();
        long cid = a.body().get("classroom").get("id").asLong();
        String joinCode = a.body().get("classroom").get("joinCode").asString();
        long s = newStudent(token, cid, "핀학생", "cat", null);
        assertThat(loginStudent(joinCode, s, null)).isNotBlank();

        patch(sUrl(s), token, Map.of("pin", "4821")).andExpect(status().isOk()).andExpect(jsonPath("$.hasPin").value(true));
        String hash = jdbc.queryForObject("SELECT pin_hash FROM students WHERE id = ?", String.class, s);
        assertThat(hash).startsWith("$2").doesNotContain("4821");
        postJson("/api/auth/student/login", null, new StudentLogin(joinCode, s, null)).andExpect(status().isUnauthorized());
        postJson("/api/auth/student/login", null, new StudentLogin(joinCode, s, "0000")).andExpect(status().isUnauthorized());
        assertThat(loginStudent(joinCode, s, "4821")).isNotBlank();

        patch(sUrl(s), token, Map.of("pin", "9999")).andExpect(status().isOk());
        assertThat(loginStudent(joinCode, s, "9999")).isNotBlank();
        postJson("/api/auth/student/login", null, new StudentLogin(joinCode, s, "4821")).andExpect(status().isUnauthorized());

        for (String bad : List.of("123", "12345", "abcd", "12 4", "")) {
            patch(sUrl(s), token, Map.of("pin", bad)).andExpect(status().isBadRequest());
        }
        patch(sUrl(s), token, Map.of("pin", "1111", "clearPin", true)).andExpect(status().isBadRequest());
        assertThat(loginStudent(joinCode, s, "9999")).isNotBlank(); // 400 이면 PIN 이 그대로

        patch(sUrl(s), token, Map.of("clearPin", true)).andExpect(status().isOk()).andExpect(jsonPath("$.hasPin").value(false));
        assertThat(jdbc.queryForObject("SELECT pin_hash FROM students WHERE id = ?", String.class, s)).isNull();
        assertThat(loginStudent(joinCode, s, null)).isNotBlank();
        // clearPin=false 는 아무것도 안 함, pin 과 함께여도 허용
        patch(sUrl(s), token, Map.of("pin", "2222", "clearPin", false)).andExpect(status().isOk())
                .andExpect(jsonPath("$.hasPin").value(true));
    }

    @Test
    @DisplayName("보관/복원: 목록은 기본 제외·includeArchived=true 포함, 학생 앱 고르기 목록·로그인에서 빠지고, 복원하면 돌아오며 기록·배정은 그대로")
    void 보관과_복원() throws Exception {
        Device a = signupTeacher("보관반");
        String token = a.accessToken();
        long cid = a.body().get("classroom").get("id").asLong();
        String joinCode = a.body().get("classroom").get("joinCode").asString();
        long stay = newStudent(token, cid, "남는학생", "rabbit", null);
        long leave = newStudent(token, cid, "보관학생", "bear", null);
        long assignmentId = assign(token, itemSetId("mult-가"), leave);
        String studentToken = loginStudent(joinCode, leave, null);
        postJson("/api/student/assignments/" + assignmentId + "/sessions", studentToken, null).andExpect(status().isOk());

        patch(sUrl(leave), token, Map.of("active", false)).andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));

        List<Long> defaultIds = idsOf(json(getWithToken(cUrl(cid) + "/students", token)));
        assertThat(defaultIds).containsExactly(stay);
        assertThat(idsOf(json(getWithToken(cUrl(cid) + "/students?includeArchived=true", token)))).containsExactly(stay, leave);
        assertThat(idsOf(json(getWithToken(cUrl(cid) + "/students?includeArchived=false", token)))).containsExactly(stay);

        // 학생 앱: 고르기 목록에서 빠지고 로그인 401
        JsonNode publicList = json(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                "/api/public/classrooms/" + joinCode + "/students")).andExpect(status().isOk()));
        assertThat(idsOf(publicList)).containsExactly(stay);
        postJson("/api/auth/student/login", null, new StudentLogin(joinCode, leave, null)).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_STUDENT_LOGIN"));

        // 기록·배정은 그대로
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assignments WHERE student_id = ?", Integer.class, leave)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM attempt_sessions WHERE student_id = ?", Integer.class, leave)).isEqualTo(1);

        patch(sUrl(leave), token, Map.of("active", true)).andExpect(status().isOk()).andExpect(jsonPath("$.active").value(true));
        assertThat(idsOf(json(getWithToken(cUrl(cid) + "/students", token)))).containsExactly(stay, leave);
        assertThat(loginStudent(joinCode, leave, null)).isNotBlank();
    }

    @Test
    @DisplayName("다른 교사는 내 학생을 수정할 수 없고(404) 값이 그대로 남는다")
    void 학생_수정_소유권() throws Exception {
        Device a = signupTeacher("가반");
        Device b = signupTeacher("나반");
        long cid = a.body().get("classroom").get("id").asLong();
        long s = newStudent(a.accessToken(), cid, "내학생", "rabbit", "1234");
        patch(sUrl(s), b.accessToken(), Map.of("alias", "탈취", "avatar", "owl", "clearPin", true, "active", false))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
        assertThat(jdbc.queryForObject("SELECT CONCAT(alias, avatar, active, pin_hash IS NOT NULL) FROM students WHERE id = ?",
                String.class, s)).isEqualTo("내학생rabbit11");
        getWithToken(cUrl(cid) + "/students?includeArchived=true", b.accessToken()).andExpect(status().isNotFound());
    }

    private static List<Long> idsOf(JsonNode array) {
        return array.valueStream().map(n -> n.get("id").asLong()).toList();
    }
}
