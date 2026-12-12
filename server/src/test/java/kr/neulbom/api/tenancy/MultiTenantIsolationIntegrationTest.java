package kr.neulbom.api.tenancy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import kr.neulbom.api.AuthFlowTestSupport;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

/**
 * 교사 간 데이터 격리(IDOR) 침투 테스트. 교사 A 의 토큰으로 교사 B 의 학급·학생·활동·회차·검증 실행·문항 묶음에
 * 대해 조회·수정·승인·배정·도움 기록·종이 답·기준 저장을 시도하면 전부 403/404 이고 B 의 자료는 바뀌지 않아야 합니다.
 * 공용 실측 샘플(teacher_id NULL)은 모두 읽을 수 있지만 승인할 수 없습니다.
 */
class MultiTenantIsolationIntegrationTest extends AuthFlowTestSupport {

    private static final List<String> QUAKE_OPTIONS = List.of("탁자 아래로 들어가 머리를 보호한다", "창문 가까이 서서 구경한다",
            "엘리베이터를 타고 내려간다");

    private final List<Long> createdRunIds = new ArrayList<>();
    private final List<String> createdSetCodes = new ArrayList<>();

    /** 교사 B 의 자료 한 벌과 교사 A. */
    record World(Device a, Device b, long aClassroom, long aStudent, long bClassroom, long bStudent, long bAssignment,
            long bWebSession, long bWebItem, long bPaperAssignment, long bPaperSession, long bPaperItem) {
    }

    private World world() throws Exception {
        Device a = signupTeacher("A반");
        Device b = signupTeacher("B반");
        long aClassroom = a.body().get("classroom").get("id").asLong();
        long bClassroom = b.body().get("classroom").get("id").asLong();
        String bJoinCode = b.body().get("classroom").get("joinCode").asString();
        long aStudent = addStudent(a.accessToken(), aClassroom, null);
        long bStudent = addStudent(b.accessToken(), bClassroom, null);

        long bAssignment = assign(b.accessToken(), itemSetId("mult-가"), bStudent);
        String student = loginStudent(bJoinCode, bStudent, null);
        JsonNode web = json(postJson("/api/student/assignments/" + bAssignment + "/sessions", student, null)
                .andExpect(status().isOk()));

        long bPaperAssignment = assign(b.accessToken(), itemSetId("mult-나"), bStudent);
        JsonNode paper = json(postJson("/api/teacher/assignments/" + bPaperAssignment + "/paper-sessions", b.accessToken(), null)
                .andExpect(status().isCreated()));
        return new World(a, b, aClassroom, aStudent, bClassroom, bStudent, bAssignment, web.get("sessionId").asLong(),
                web.get("items").get(0).get("itemId").asLong(), bPaperAssignment, paper.get("sessionId").asLong(),
                paper.get("items").get(0).get("itemId").asLong());
    }

    /** 결정론 심판을 통과하는 생활·안전 후보를 그 교사 이름으로 검증합니다(승인 대기 실행). */
    private long verifiedRun(String token) throws Exception {
        Map<String, Object> candidate = Map.of(
                "contentType", "SAFETY_ITEM",
                "factId", "SAFE-QUAKE-01",
                "questionText", "지진으로 땅이 흔들릴 때 실내에서 가장 먼저 해야 할 행동은 무엇일까요?",
                "options", QUAKE_OPTIONS,
                "answerIndex", 0,
                "imageTag", "table_wood",
                "rationale", "지진 시 탁자 아래로 들어가 머리를 보호해야 합니다.");
        JsonNode run = json(postJson("/api/teacher/pipeline/verify", token, candidate).andExpect(status().isOk()));
        assertThat(run.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");
        assertThat(run.get("shared").asBoolean()).isFalse();
        createdRunIds.add(run.get("id").asLong());
        return run.get("id").asLong();
    }

    private ResultActions approve(String token, long runId, Map<String, Object> body) throws Exception {
        return postJson("/api/teacher/pipeline/runs/" + runId + "/approve", token, body);
    }

    private ResultActions get(String token, String url) throws Exception {
        return getWithToken(url, token);
    }

    @AfterEach
    void cleanUp() {
        for (String code : createdSetCodes) {
            for (Long setId : jdbc.queryForList("SELECT id FROM item_sets WHERE code = ?", Long.class, code)) {
                jdbc.update("DELETE p FROM paper_answers p JOIN item_results r ON p.item_result_id = r.id "
                        + "JOIN attempt_sessions a ON r.session_id = a.id WHERE a.item_set_id = ?", setId);
                jdbc.update("DELETE s FROM submissions s JOIN item_results r ON s.item_result_id = r.id "
                        + "JOIN attempt_sessions a ON r.session_id = a.id WHERE a.item_set_id = ?", setId);
                jdbc.update("DELETE r FROM item_results r JOIN attempt_sessions a ON r.session_id = a.id WHERE a.item_set_id = ?", setId);
                jdbc.update("DELETE FROM attempt_sessions WHERE item_set_id = ?", setId);
                jdbc.update("DELETE c FROM assignment_criteria c JOIN assignments a ON c.assignment_id = a.id WHERE a.item_set_id = ?", setId);
                jdbc.update("DELETE FROM assignments WHERE item_set_id = ?", setId);
                jdbc.update("UPDATE verification_runs SET approved_item_id = NULL "
                        + "WHERE approved_item_id IN (SELECT id FROM items WHERE item_set_id = ?)", setId);
                jdbc.update("DELETE FROM items WHERE item_set_id = ?", setId);
                jdbc.update("DELETE FROM item_sets WHERE id = ?", setId);
            }
        }
        Integer remaining = jdbc.queryForObject(
                "SELECT COUNT(*) FROM item_sets s JOIN units u ON s.unit_id = u.id WHERE u.label = '안'", Integer.class);
        if (remaining != null && remaining == 0) {
            jdbc.update("DELETE FROM units WHERE label = '안'");
        }
        for (Long runId : createdRunIds) {
            jdbc.update("DELETE FROM verification_runs WHERE id = ?", runId);
        }
        createdSetCodes.clear();
        createdRunIds.clear();
    }

    @Test
    @DisplayName("학급·학생: A 는 B 의 학급 상세·학생 목록·학생 추가·활동 목록·수업 중 화면·학생 기록·살펴볼 것·묶음 목록, 학생 상세·회차·활동이 전부 404")
    void 학급과_학생_격리() throws Exception {
        World w = world();
        String a = w.a().accessToken();
        String c = "/api/teacher/classrooms/" + w.bClassroom();
        for (String url : List.of(c, c + "/students", c + "/assignments", c + "/live", c + "/student-records", c + "/overview",
                "/api/teacher/item-sets?classroomId=" + w.bClassroom())) {
            get(a, url).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        }
        postJson(c + "/students", a, new NewStudent("침입", "cat", null))
                .andExpect(status().isNotFound());
        String s = "/api/teacher/students/" + w.bStudent();
        for (String url : List.of(s, s + "/sessions", s + "/assignments")) {
            get(a, url).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
        }
        // A 의 학급 목록에는 B 의 학급이 없다
        JsonNode mine = json(get(a, "/api/teacher/classrooms").andExpect(status().isOk()));
        assertThat(mine.valueStream().map(n -> n.get("id").asLong()).toList()).containsExactly(w.aClassroom());
        // B 학급의 학생 수는 그대로
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM students WHERE classroom_id = ?", Integer.class, w.bClassroom()))
                .isEqualTo(1);
    }

    @Test
    @DisplayName("P3 신규 API: A 는 B 의 학급 이름 변경·코드 재발급·오늘 요약·스트림 티켓·보관 포함 목록, 학생 미러링·수정·메모 쓰기/읽기, B 의 메모 삭제가 전부 404 이고 B 의 값은 그대로, 티켓은 다른 학급에 못 쓴다")
    void 실시간_학급관리_메모_격리() throws Exception {
        World w = world();
        String a = w.a().accessToken();
        String b = w.b().accessToken();
        String c = "/api/teacher/classrooms/" + w.bClassroom();
        String s = "/api/teacher/students/" + w.bStudent();
        String bName = jdbc.queryForObject("SELECT name FROM classrooms WHERE id = ?", String.class, w.bClassroom());
        String bCode = jdbc.queryForObject("SELECT join_code FROM classrooms WHERE id = ?", String.class, w.bClassroom());
        String bAlias = jdbc.queryForObject("SELECT alias FROM students WHERE id = ?", String.class, w.bStudent());
        long bNote = json(postJson(s + "/notes", b, Map.of("text", "B 의 메모")).andExpect(status().isCreated())).get("id").asLong();

        // 학급 단위
        patchJson(c, a, Map.of("name", "탈취")).andExpect(status().isNotFound());
        postJson(c + "/join-code/rotate", a, null).andExpect(status().isNotFound());
        get(a, c + "/today-summary").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        get(a, c + "/students?includeArchived=true").andExpect(status().isNotFound());
        postJson(c + "/live/stream-ticket", a, null).andExpect(status().isNotFound());
        // 학생 단위
        get(a, s + "/live").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
        patchJson(s, a, Map.of("alias", "탈취", "active", false, "clearPin", true)).andExpect(status().isNotFound());
        postJson(s + "/notes", a, Map.of("text", "침입")).andExpect(status().isNotFound());
        get(a, s + "/notes").andExpect(status().isNotFound());
        // 메모 삭제
        deleteWithToken("/api/teacher/notes/" + bNote, a).andExpect(status().isNotFound());
        // A 자신의 학생에게 B 의 회차를 메모에 붙일 수 없다
        postJson("/api/teacher/students/" + w.aStudent() + "/notes", a,
                Map.of("text", "x", "sessionId", w.bWebSession())).andExpect(status().isNotFound());
        // 로그인 없이는 401
        get("bad.token", c + "/today-summary").andExpect(status().isUnauthorized());
        // 스트림: B 학급용 티켓은 A 학급 경로에서 못 쓰고(401), 티켓 없이도 못 연다
        String bTicket = json(postJson(c + "/live/stream-ticket", b, null).andExpect(status().isOk())).get("ticket").asString();
        java.net.http.HttpClient http = java.net.http.HttpClient.newHttpClient();
        java.net.http.HttpResponse<String> wrongRoom = http.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(
                "http://127.0.0.1:" + port + "/api/teacher/classrooms/" + w.aClassroom() + "/live/stream?ticket=" + bTicket))
                .header("Accept", "text/event-stream").GET().build(), java.net.http.HttpResponse.BodyHandlers.ofString());
        assertThat(wrongRoom.statusCode()).isEqualTo(401);
        java.net.http.HttpResponse<String> noTicket = http.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(
                "http://127.0.0.1:" + port + "/api/teacher/classrooms/" + w.bClassroom() + "/live/stream"))
                .header("Accept", "text/event-stream").GET().build(), java.net.http.HttpResponse.BodyHandlers.ofString());
        assertThat(noTicket.statusCode()).isEqualTo(401);

        // B 의 값은 그대로
        assertThat(jdbc.queryForObject("SELECT name FROM classrooms WHERE id = ?", String.class, w.bClassroom())).isEqualTo(bName);
        assertThat(jdbc.queryForObject("SELECT join_code FROM classrooms WHERE id = ?", String.class, w.bClassroom())).isEqualTo(bCode);
        assertThat(jdbc.queryForObject("SELECT alias FROM students WHERE id = ?", String.class, w.bStudent())).isEqualTo(bAlias);
        assertThat(jdbc.queryForObject("SELECT active FROM students WHERE id = ?", Boolean.class, w.bStudent())).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM observation_notes WHERE student_id = ? AND deleted_at IS NULL",
                Integer.class, w.bStudent())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM observation_notes WHERE student_id = ?", Integer.class, w.aStudent()))
                .isZero();
        assertThat(auditCount(w.b().teacherId(), "CLASSROOM_JOIN_CODE_ROTATED")).isZero();
        // B 본인은 같은 요청이 된다
        get(b, c + "/today-summary").andExpect(status().isOk());
        get(b, s + "/live").andExpect(status().isOk());
    }

    @Test
    @DisplayName("배정·회차·기록: A 는 B 의 학생 배정, 활동 기준 저장·삭제, 종이 회차 만들기, 회차 보기·요약, 종이 답, 도움 기록, 회차 마치기가 전부 404 이고 B 의 기록은 바뀌지 않는다")
    void 배정과_기록_격리() throws Exception {
        World w = world();
        String a = w.a().accessToken();

        postJson("/api/teacher/assignments", a, new Assign(itemSetId("mult-라"), List.of(w.bStudent())))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
        // 내 학생과 B 의 학생을 섞어도 아무에게도 주지 않는다
        postJson("/api/teacher/assignments", a, new Assign(itemSetId("mult-라"), List.of(w.aStudent(), w.bStudent())))
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assignments WHERE student_id = ?", Integer.class, w.aStudent())).isZero();

        Map<String, Object> criterion = Map.of("basis", "CORRECT", "minItems", 1, "consecutiveSessions", 1);
        putJson("/api/teacher/assignments/" + w.bAssignment() + "/criterion", a, criterion)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ASSIGNMENT_NOT_FOUND"));
        mvc.perform(delete("/api/teacher/assignments/" + w.bAssignment() + "/criterion").header("Authorization", "Bearer " + a))
                .andExpect(status().isNotFound());
        postJson("/api/teacher/assignments/" + w.bAssignment() + "/paper-sessions", a, null)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ASSIGNMENT_NOT_FOUND"));

        for (long sessionId : List.of(w.bWebSession(), w.bPaperSession())) {
            get(a, "/api/teacher/sessions/" + sessionId).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("SESSION_NOT_FOUND"));
            get(a, "/api/teacher/sessions/" + sessionId + "/summary").andExpect(status().isNotFound());
        }
        putJson("/api/teacher/sessions/" + w.bPaperSession() + "/items/" + w.bPaperItem() + "/paper-answer", a,
                Map.of("values", List.of(1, 2, 3))).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SESSION_NOT_FOUND"));
        putJson("/api/teacher/sessions/" + w.bWebSession() + "/items/" + w.bWebItem() + "/support-level", a,
                Map.of("supportLevel", "VERBAL")).andExpect(status().isNotFound());
        postJson("/api/teacher/sessions/" + w.bPaperSession() + "/complete", a, Map.of("selfReport", "ALONE"))
                .andExpect(status().isNotFound());

        // B 의 자료는 그대로
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assignment_criteria WHERE assignment_id = ?", Integer.class,
                w.bAssignment())).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM attempt_sessions WHERE assignment_id = ?", Integer.class,
                w.bAssignment())).isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM paper_answers p JOIN item_results r ON p.item_result_id = r.id WHERE r.session_id = ?
                """, Integer.class, w.bPaperSession())).isZero();
        assertThat(jdbc.queryForObject("SELECT support_level FROM item_results WHERE session_id = ? AND item_id = ?",
                String.class, w.bWebSession(), w.bWebItem())).isEqualTo("NOT_OBSERVED");
        assertThat(jdbc.queryForObject("SELECT status FROM attempt_sessions WHERE id = ?", String.class, w.bPaperSession()))
                .isEqualTo("IN_PROGRESS");
        // B 본인은 같은 요청이 된다(검사가 주인을 막지 않음)
        putJson("/api/teacher/sessions/" + w.bWebSession() + "/items/" + w.bWebItem() + "/support-level", w.b().accessToken(),
                Map.of("supportLevel", "VERBAL")).andExpect(status().isOk());
    }

    @Test
    @DisplayName("검증 실행: A 는 B 의 실행 조회·승인이 404 이고, 목록·현황에 B 의 실행이 섞이지 않는다. 남의 학급·남의 묶음으로 승인할 수 없다")
    void 검증_실행과_승인_격리() throws Exception {
        World w = world();
        String a = w.a().accessToken();
        String b = w.b().accessToken();
        long aSummaryBefore = json(get(a, "/api/teacher/pipeline/summary")).get("totalRuns").asLong();

        long bRun = verifiedRun(b);
        long bRun2 = verifiedRun(b);
        long aRun = verifiedRun(a);

        get(a, "/api/teacher/pipeline/runs/" + bRun).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RUN_NOT_FOUND"));
        approve(a, bRun, Map.of()).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RUN_NOT_FOUND"));
        approve(a, bRun, Map.of("classroomId", w.aClassroom())).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT approval_state FROM verification_runs WHERE id = ?", String.class, bRun))
                .isEqualTo("PENDING_TEACHER_APPROVAL");

        List<Long> aLogIds = json(get(a, "/api/teacher/pipeline/logs?limit=200")).valueStream()
                .map(n -> n.get("id").asLong()).toList();
        assertThat(aLogIds).contains(aRun).doesNotContain(bRun, bRun2);
        // A 의 현황은 A 가 만든 1건만 늘었다(B 의 2건은 세지 않음)
        assertThat(json(get(a, "/api/teacher/pipeline/summary")).get("totalRuns").asLong()).isEqualTo(aSummaryBefore + 1);

        // B 가 자기 실행을 자기 학급으로 승인 → 학급 전용 묶음 safety-c<B 학급>
        createdSetCodes.add("safety-c" + w.bClassroom());
        JsonNode approved = json(approve(b, bRun, Map.of("classroomId", w.bClassroom())).andExpect(status().isOk()));
        long bSetId = approved.get("itemSetId").asLong();
        assertThat(auditCount(w.b().teacherId(), "ITEM_APPROVED")).isEqualTo(1);
        // B 가 A 의 학급으로 승인하려 하면 404
        approve(b, bRun2, Map.of("classroomId", w.aClassroom())).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));

        // A: 묶음 코드로 B 의 학급 묶음에 끼워 넣기 → 404, B 가 만든 다른 묶음 코드 → 404
        approve(a, aRun, Map.of("itemSetCode", "safety-c" + w.bClassroom())).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        String bCustom = "safety-x-" + UUID.randomUUID().toString().substring(0, 8);
        createdSetCodes.add(bCustom);
        approve(b, bRun2, Map.of("itemSetCode", bCustom)).andExpect(status().isOk());
        approve(a, aRun, Map.of("itemSetCode", bCustom)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ITEM_SET_NOT_FOUND"));
        assertThat(jdbc.queryForObject("SELECT approval_state FROM verification_runs WHERE id = ?", String.class, aRun))
                .isEqualTo("PENDING_TEACHER_APPROVAL");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM items i JOIN item_sets s ON i.item_set_id = s.id WHERE s.code = ?",
                Integer.class, bCustom)).isEqualTo(1);

        // A 는 B 의 묶음을 보거나 배정할 수 없다
        get(a, "/api/teacher/item-sets/" + bSetId + "/items").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ITEM_SET_NOT_FOUND"));
        List<String> aCodes = json(get(a, "/api/teacher/item-sets")).valueStream().map(n -> n.get("code").asString()).toList();
        assertThat(aCodes).doesNotContain("safety-c" + w.bClassroom(), bCustom).contains("mult-가");
        postJson("/api/teacher/assignments", a, new Assign(bSetId, List.of(w.aStudent())))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ITEM_SET_NOT_FOUND"));
        // B 본인은 자기 묶음을 본다
        get(b, "/api/teacher/item-sets/" + bSetId + "/items").andExpect(status().isOk());

        // A 는 자기 실행을 자기 학급으로 승인할 수 있다
        createdSetCodes.add("safety-c" + w.aClassroom());
        approve(a, aRun, Map.of("classroomId", w.aClassroom())).andExpect(status().isOk())
                .andExpect(jsonPath("$.itemSetCode").value("safety-c" + w.aClassroom()));
    }

    @Test
    @DisplayName("공용 실측 샘플(teacher_id NULL): 모든 교사가 조회하고 목록에 shared=true 로 보이지만 누구도 승인할 수 없다(403)")
    void 공용_샘플은_읽기만() throws Exception {
        Device a = signupTeacher("A반");
        Device b = signupTeacher("B반");
        long run = verifiedRun(a.accessToken());
        jdbc.update("UPDATE verification_runs SET teacher_id = NULL WHERE id = ?", run);

        for (Device d : List.of(a, b)) {
            get(d.accessToken(), "/api/teacher/pipeline/runs/" + run).andExpect(status().isOk())
                    .andExpect(jsonPath("$.shared").value(true));
            JsonNode logs = json(get(d.accessToken(), "/api/teacher/pipeline/logs?limit=200"));
            JsonNode row = logs.valueStream().filter(n -> n.get("id").asLong() == run).findFirst().orElseThrow();
            assertThat(row.get("shared").asBoolean()).isTrue();
            approve(d.accessToken(), run, Map.of()).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("SHARED_RUN_NOT_APPROVABLE"));
            approve(d.accessToken(), run, Map.of("classroomId", d.body().get("classroom").get("id").asLong()))
                    .andExpect(status().isForbidden());
        }
        assertThat(jdbc.queryForObject("SELECT approval_state FROM verification_runs WHERE id = ?", String.class, run))
                .isEqualTo("PENDING_TEACHER_APPROVAL");
    }

    @Test
    @DisplayName("공용 묶음 safety-life: 만든 교사만 문항을 넣고, 다른 교사는 명시하면 403, 생략하면 자기 묶음 safety-t<교사>로 들어간다")
    void 공용_묶음_쓰기_규칙() throws Exception {
        boolean existed = Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT COUNT(*) > 0 FROM item_sets WHERE code = 'safety-life'", Boolean.class));
        org.junit.jupiter.api.Assumptions.assumeFalse(existed, "공용 묶음이 이미 있으면(다른 테스트가 남김) 소유자를 정할 수 없어 건너뜀");
        Device owner = signupTeacher();
        Device other = signupTeacher();
        createdSetCodes.add("safety-life");
        createdSetCodes.add("safety-t" + other.teacherId());

        approve(owner.accessToken(), verifiedRun(owner.accessToken()), Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.itemSetCode").value("safety-life"));

        long otherRun = verifiedRun(other.accessToken());
        approve(other.accessToken(), otherRun, Map.of("itemSetCode", "safety-life")).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ITEM_SET_NOT_WRITABLE"));
        approve(other.accessToken(), otherRun, Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.itemSetCode").value("safety-t" + other.teacherId()));

        // 공용 묶음은 다른 교사도 읽고 배정할 수 있다
        List<String> codes = json(get(other.accessToken(), "/api/teacher/item-sets")).valueStream()
                .map(n -> n.get("code").asString()).toList();
        assertThat(codes).contains("safety-life", "safety-t" + other.teacherId());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM items i JOIN item_sets s ON i.item_set_id = s.id "
                + "WHERE s.code = 'safety-life'", Integer.class)).isEqualTo(1);
    }

    @Test
    @DisplayName("공용 묶음 safety-life: 다른 교사가 자기 학생에게 배정한 뒤에는 만든 교사도 문항을 더 넣을 수 없다(명시 403, 생략하면 safety-t<교사>). 남의 학생 회차에 문항이 끼어들지 않는다")
    void 공용_묶음은_다른_교사가_배정한_뒤_만든_교사도_문항을_넣지_못한다() throws Exception {
        boolean existed = Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT COUNT(*) > 0 FROM item_sets WHERE code = 'safety-life'", Boolean.class));
        org.junit.jupiter.api.Assumptions.assumeFalse(existed, "공용 묶음이 이미 있으면(다른 테스트가 남김) 소유자를 정할 수 없어 건너뜀");
        Device owner = signupTeacher();
        Device b = signupTeacher("B반");
        createdSetCodes.add("safety-life");
        createdSetCodes.add("safety-t" + owner.teacherId());

        long sharedSetId = json(approve(owner.accessToken(), verifiedRun(owner.accessToken()), Map.of())
                .andExpect(status().isOk()).andExpect(jsonPath("$.itemSetCode").value("safety-life"))).get("itemSetId").asLong();

        // B 가 공용 묶음을 자기 학생에게 배정하고 학생이 회차를 시작한다(문항 1개)
        long bClassroom = b.body().get("classroom").get("id").asLong();
        long bStudent = addStudent(b.accessToken(), bClassroom, null);
        long bAssignment = assign(b.accessToken(), sharedSetId, bStudent);
        String student = loginStudent(b.body().get("classroom").get("joinCode").asString(), bStudent, null);
        JsonNode first = json(postJson("/api/student/assignments/" + bAssignment + "/sessions", student, null)
                .andExpect(status().isOk()));
        assertThat(first.get("items").size()).isEqualTo(1);

        // 만든 교사가 공용 묶음에 문항을 더 넣으려 하면 403, 생략하면 자기 묶음으로 간다
        long ownerRun = verifiedRun(owner.accessToken());
        approve(owner.accessToken(), ownerRun, Map.of("itemSetCode", "safety-life")).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ITEM_SET_NOT_WRITABLE"));
        approve(owner.accessToken(), ownerRun, Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.itemSetCode").value("safety-t" + owner.teacherId()));

        // B 학생의 회차(이어 하기)에 만든 교사의 새 문항이 끼어들지 않았다
        JsonNode resumed = json(postJson("/api/student/assignments/" + bAssignment + "/sessions", student, null)
                .andExpect(status().isOk()));
        assertThat(resumed.get("items").size()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM items WHERE item_set_id = ?", Integer.class, sharedSetId))
                .isEqualTo(1);
    }

    @Test
    @DisplayName("남의 교사 번호로 된 묶음 코드 safety-t<B> 를 A 가 먼저 차지할 수 없다(404). B 는 자기 코드로 승인된다")
    void 남의_교사_묶음_코드를_미리_차지할_수_없다() throws Exception {
        Device a = signupTeacher();
        Device b = signupTeacher();
        String bCode = "safety-t" + b.teacherId();
        createdSetCodes.add(bCode);

        long aRun = verifiedRun(a.accessToken());
        approve(a.accessToken(), aRun, Map.of("itemSetCode", bCode)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ITEM_SET_NOT_FOUND"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM item_sets WHERE code = ?", Integer.class, bCode)).isZero();
        assertThat(jdbc.queryForObject("SELECT approval_state FROM verification_runs WHERE id = ?", String.class, aRun))
                .isEqualTo("PENDING_TEACHER_APPROVAL");

        approve(b.accessToken(), verifiedRun(b.accessToken()), Map.of("itemSetCode", bCode)).andExpect(status().isOk())
                .andExpect(jsonPath("$.itemSetCode").value(bCode));
    }
}
