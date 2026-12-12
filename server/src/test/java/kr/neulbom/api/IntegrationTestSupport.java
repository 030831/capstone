package kr.neulbom.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import kr.neulbom.api.teacher.Teacher;
import kr.neulbom.api.teacher.TeacherRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 통합 테스트 공통 바탕. 실제 MySQL(neulbom_capstone_test)과 실제 서버(임의 포트)를 띄웁니다.
 * 테스트끼리 DB 를 같이 쓰므로, 테스트마다 새 학급·학생을 만들어 서로 영향을 주지 않게 합니다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class IntegrationTestSupport {

    /** application-test.yml 의 시작 시 만들어지는 교사 계정. */
    protected static final String TEACHER_EMAIL = "teacher@test.kr";
    protected static final String TEACHER_PASSWORD = "test1234";

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected TeacherRepository teacherRepository;

    @Autowired
    protected PasswordEncoder passwordEncoder;

    @LocalServerPort
    protected int port;

    // ---------- 요청 보내기 ----------

    protected JsonNode json(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString());
    }

    protected ResultActions postJson(String url, String token, Object body) throws Exception {
        var req = post(url).contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
        if (token != null) {
            req.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(req);
    }

    protected ResultActions putJson(String url, String token, Object body) throws Exception {
        var req = put(url).contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
        if (token != null) {
            req.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(req);
    }

    protected ResultActions patchJson(String url, String token, Object body) throws Exception {
        var req = patch(url).contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
        if (token != null) {
            req.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(req);
    }

    protected ResultActions deleteWithToken(String url, String token) throws Exception {
        return mvc.perform(delete(url).header("Authorization", "Bearer " + token));
    }

    protected ResultActions getWithToken(String url, String token) throws Exception {
        return mvc.perform(get(url).header("Authorization", "Bearer " + token));
    }

    // ---------- 준비 ----------

    protected String teacherToken() throws Exception {
        return loginTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
    }

    protected String loginTeacher(String email, String password) throws Exception {
        JsonNode body = json(postJson("/api/auth/teacher/login", null, new Login(email, password)).andExpect(status().isOk()));
        return body.get("accessToken").asString();
    }

    /** 가입 API 가 없으므로 다른 교사는 테스트에서 DB 에 직접 만듭니다. */
    protected String newOtherTeacherToken() throws Exception {
        String email = "other-" + UUID.randomUUID() + "@test.kr";
        teacherRepository.save(new Teacher(email, passwordEncoder.encode("other1234"), "다른교사"));
        return loginTeacher(email, "other1234");
    }

    protected JsonNode createClassroom(String teacherToken) throws Exception {
        return json(postJson("/api/teacher/classrooms", teacherToken, new Name("테스트반")).andExpect(status().isCreated()));
    }

    protected long addStudent(String teacherToken, long classroomId, String pin) throws Exception {
        String alias = "학생-" + UUID.randomUUID().toString().substring(0, 8);
        JsonNode body = json(postJson("/api/teacher/classrooms/" + classroomId + "/students", teacherToken,
                new NewStudent(alias, "rabbit", pin)).andExpect(status().isCreated()));
        return body.get("id").asLong();
    }

    protected long itemSetId(String code) {
        return jdbc.queryForObject("SELECT id FROM item_sets WHERE code = ?", Long.class, code);
    }

    protected long assign(String teacherToken, long itemSetId, long studentId) throws Exception {
        JsonNode body = json(postJson("/api/teacher/assignments", teacherToken, new Assign(itemSetId, List.of(studentId)))
                .andExpect(status().isOk()));
        return body.get("created").get(0).get("id").asLong();
    }

    protected String loginStudent(String joinCode, long studentId, String pin) throws Exception {
        JsonNode body = json(postJson("/api/auth/student/login", null, new StudentLogin(joinCode, studentId, pin))
                .andExpect(status().isOk()));
        return body.get("accessToken").asString();
    }

    /** 교사 로그인 → 학급 → 학생 → 활동 주기 → 학생 로그인 → 회차 시작까지 한 번에. */
    protected Ready readyStudentSession(String itemSetCode) throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        long studentId = addStudent(teacher, classroom.get("id").asLong(), null);
        long assignmentId = assign(teacher, itemSetId(itemSetCode), studentId);
        String student = loginStudent(classroom.get("joinCode").asString(), studentId, null);
        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", student, null)
                .andExpect(status().isOk()));
        return new Ready(teacher, student, studentId, assignmentId, session.get("sessionId").asLong(), session);
    }

    protected ResultActions submit(String studentToken, long sessionId, long itemId, int blankSeq, int value, int tapCount,
            String clientRequestId) throws Exception {
        return postJson("/api/student/sessions/" + sessionId + "/items/" + itemId + "/submissions", studentToken,
                new Submit(blankSeq, value, tapCount, clientRequestId));
    }

    protected static String newRequestId() {
        return UUID.randomUUID().toString();
    }

    // ---------- 정답 조회(테스트 쪽에서만 DB 로 직접 봅니다) ----------

    /** 회차 응답의 n번째 문항 id. */
    protected static long itemIdAt(JsonNode session, int index) {
        return session.get("items").get(index).get("itemId").asLong();
    }

    protected List<Integer> answersOf(long itemId) {
        return jdbc.queryForList("SELECT answer FROM item_blanks WHERE item_id = ? ORDER BY seq", Integer.class, itemId);
    }

    /** 그 빈칸의 보기 중 정답이 아닌 값 하나. */
    protected int wrongValueOf(long itemId, int blankSeq) {
        return jdbc.queryForObject("""
                SELECT o.value FROM item_blank_options o JOIN item_blanks b ON o.blank_id = b.id
                WHERE b.item_id = ? AND b.seq = ? AND o.value <> b.answer ORDER BY o.seq LIMIT 1
                """, Integer.class, itemId, blankSeq);
    }

    protected List<String> helpsOf(long itemId) {
        return jdbc.queryForList("SELECT text FROM item_helps WHERE item_id = ? ORDER BY seq", String.class, itemId);
    }

    protected int submissionCount(long sessionId) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM submissions s JOIN item_results r ON s.item_result_id = r.id WHERE r.session_id = ?
                """, Integer.class, sessionId);
    }

    /** JSON 트리 전체에서 이름이 name 인 키를 모두 찾습니다(대소문자 무시, 깊이 상관없이). */
    protected static List<String> findKeys(JsonNode node, String name) {
        List<String> found = new ArrayList<>();
        collectKeys(node, name, "$", found);
        return found;
    }

    private static void collectKeys(JsonNode node, String name, String path, List<String> found) {
        if (node.isObject()) {
            for (var e : node.properties()) {
                if (e.getKey().equalsIgnoreCase(name)) {
                    found.add(path + "." + e.getKey());
                }
                collectKeys(e.getValue(), name, path + "." + e.getKey(), found);
            }
        } else if (node.isArray()) {
            for (int i = 0; i < node.size(); i++) {
                collectKeys(node.get(i), name, path + "[" + i + "]", found);
            }
        }
    }

    // ---------- 요청 본문 ----------

    public record Login(String email, String password) {
    }

    public record Name(String name) {
    }

    public record NewStudent(String alias, String avatar, String pin) {
    }

    public record Assign(long itemSetId, List<Long> studentIds) {
    }

    public record StudentLogin(String joinCode, long studentId, String pin) {
    }

    public record Submit(int blankSeq, int value, int tapCount, String clientRequestId) {
    }

    public record Ready(String teacherToken, String studentToken, long studentId, long assignmentId, long sessionId,
            JsonNode session) {
    }
}
