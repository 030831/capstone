package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

/**
 * P4 검증·출제 스튜디오 서버 API 통합 시험.
 * <ul>
 *   <li>PATCH /api/teacher/pipeline/runs/{runId}/candidate — 교사 인라인 문구 다듬기(1차 규칙 재검사·편집 이력·격리)</li>
 *   <li>POST /api/teacher/item-sets/custom-safety — 다문항 맞춤 안전 활동 세트(한 트랜잭션·소유권·순서·학생 응답)</li>
 *   <li>GET /api/teacher/pipeline/facts 의 runCount/approvedCount(교사 격리)</li>
 * </ul>
 * 만든 묶음·문항·실행은 시험마다 지웁니다(ItemSeedTest 의 시드 개수 검사에 영향을 주지 않게).
 */
class StudioEditAndCustomSetIntegrationTest extends IntegrationTestSupport {

    private static final String FACT = "SAFE-QUAKE-01";
    private static final String TAG = "table_wood";
    private static final List<String> GOOD_OPTIONS = List.of(
            "탁자 아래로 들어가 머리를 보호한다", "창문 가까이 서서 구경한다", "엘리베이터를 타고 내려간다");

    private final List<String> createdSetCodes = new ArrayList<>();
    private final List<Long> createdRunIds = new ArrayList<>();

    @AfterEach
    void cleanUp() {
        for (String code : createdSetCodes) {
            PipelineTestCleanup.deleteItemSet(jdbc, code);
        }
        createdSetCodes.clear();
        PipelineTestCleanup.deleteRuns(jdbc, createdRunIds);
        createdRunIds.clear();
    }

    // ---------- 준비 도우미 ----------

    /** 1차·2차를 통과해 승인 대기 중인 내 실행 하나를 만듭니다(질문 문장으로 실행을 구별). */
    private long pendingRun(String token, String question) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("contentType", "SAFETY_ITEM");
        body.put("factId", FACT);
        body.put("questionText", question);
        body.put("options", GOOD_OPTIONS);
        body.put("answerIndex", 0);
        body.put("imageTag", TAG);
        body.put("rationale", "지진이 나면 탁자 아래로 들어가 머리를 보호합니다.");
        JsonNode run = json(postJson("/api/teacher/pipeline/verify", token, body).andExpect(status().isOk()));
        long id = run.get("id").asLong();
        createdRunIds.add(id);
        assertThat(run.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");
        return id;
    }

    private long pendingRun(String token) throws Exception {
        return pendingRun(token, "지진으로 땅이 흔들릴 때 실내에서 가장 먼저 해야 할 행동은 무엇일까요? "
                + UUID.randomUUID().toString().substring(0, 6));
    }

    /** 위험 행동을 정답으로 지정해 폐기되는 실행. */
    private long discardedRun(String token) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("contentType", "SAFETY_ITEM");
        body.put("factId", FACT);
        body.put("questionText", "실내에서 지진으로 땅이 흔들릴 때 가장 먼저 해야 할 행동은 무엇일까요?");
        body.put("options", List.of("엘리베이터를 타고 내려간다", "탁자 아래로 들어가 머리를 보호한다", "흔들림이 멈춘 뒤 계단으로 대피한다"));
        body.put("answerIndex", 0);
        body.put("imageTag", TAG);
        JsonNode run = json(postJson("/api/teacher/pipeline/verify", token, body).andExpect(status().isOk()));
        long id = run.get("id").asLong();
        createdRunIds.add(id);
        assertThat(run.get("finalAction").asString()).isEqualTo("DISCARDED");
        return id;
    }

    /** 승인 대기 실행을 고장 주입 실행으로 표시합니다(회귀용 제어 입력 흉내). */
    private long faultRun(String token) throws Exception {
        long id = pendingRun(token);
        jdbc.update("UPDATE verification_runs SET fault_type = 'DUPLICATE_OPTION' WHERE id = ?", id);
        return id;
    }

    private long sharedPendingRun(String token) throws Exception {
        long id = pendingRun(token);
        jdbc.update("UPDATE verification_runs SET teacher_id = NULL WHERE id = ?", id);
        return id;
    }

    /** 내 묶음에 승인된 실행. */
    private long approvedRun(String token) throws Exception {
        long id = pendingRun(token);
        String code = "safety-st" + UUID.randomUUID().toString().substring(0, 8);
        createdSetCodes.add(code);
        postJson("/api/teacher/pipeline/runs/" + id + "/approve", token, Map.of("itemSetCode", code))
                .andExpect(status().isOk());
        return id;
    }

    private ResultActions patchCandidate(String token, long runId, Map<String, Object> body) throws Exception {
        return patchJson("/api/teacher/pipeline/runs/" + runId + "/candidate", token, body);
    }

    private static Map<String, Object> edit(String question, List<String> options, String tag) {
        Map<String, Object> body = new HashMap<>();
        body.put("questionText", question);
        body.put("options", options);
        body.put("imageTag", tag);
        return body;
    }

    private ResultActions createSet(String token, Map<String, Object> body) throws Exception {
        return postJson("/api/teacher/item-sets/custom-safety", token, body);
    }

    private Map<String, Object> setBody(String title, List<Long> runIds, long classroomId, List<Long> studentIds) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", title);
        body.put("runIds", runIds);
        body.put("classroomId", classroomId);
        if (studentIds != null) {
            body.put("studentIds", studentIds);
        }
        return body;
    }

    private JsonNode createdSet(ResultActions actions) throws Exception {
        JsonNode body = json(actions.andExpect(status().isCreated()));
        createdSetCodes.add(body.get("itemSetCode").asString());
        return body;
    }

    private String approvalState(long runId) {
        return jdbc.queryForObject("SELECT approval_state FROM verification_runs WHERE id = ?", String.class, runId);
    }

    private int countSetsTitled(String title) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM item_sets WHERE title = ?", Integer.class, title);
    }

    // ---------- PATCH 문구 다듬기 ----------

    @Test
    @DisplayName("편집 성공: 1차 규칙을 다시 통과하면 최종 후보가 바뀌고 편집 이력(applied=true)·보기 균형·감사 로그가 남는다")
    void 편집_성공() throws Exception {
        String teacher = teacherToken();
        long runId = pendingRun(teacher);
        List<String> edited = List.of("책상 아래로 들어가 머리를 감싼다", "창문 옆에 서서 밖을 구경한다", "엘리베이터를 타고 밖으로 나간다");

        JsonNode view = json(patchCandidate(teacher, runId, edit("지진이 나면 교실에서 어떻게 해야 할까요?", edited, TAG))
                .andExpect(status().isOk()));
        assertThat(view.get("finalQuestionText").asString()).isEqualTo("지진이 나면 교실에서 어떻게 해야 할까요?");
        assertThat(view.get("finalOptions").get(0).asString()).isEqualTo("책상 아래로 들어가 머리를 감싼다");
        assertThat(view.get("finalAnswerIndex").asInt()).isZero();
        assertThat(view.get("teacherEdited").asBoolean()).isTrue();
        assertThat(view.get("editCount").asInt()).isEqualTo(1);
        assertThat(view.get("lastEditedAt").isNull()).isFalse();
        assertThat(view.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");
        assertThat(view.get("optionBalance").get("lengths")).hasSize(3);
        assertThat(view.get("optionBalance").get("status").asString()).isNotBlank();
        JsonNode edits = view.get("edits");
        assertThat(edits).hasSize(1);
        assertThat(edits.get(0).get("applied").asBoolean()).isTrue();
        assertThat(edits.get(0).get("ruleStatus").asString()).isEqualTo("PASSED");
        assertThat(edits.get(0).get("before").get("options").get(0).asString()).isEqualTo(GOOD_OPTIONS.get(0));
        assertThat(edits.get(0).get("after").get("options").get(0).asString()).isEqualTo(edited.get(0));
        // AI 원본은 시도 로그의 candidate 에 그대로 남는다(화면의 원본 vs 편집본 비교용)
        assertThat(view.get("attempts").get(0).get("candidate").get("options").get(0).asString())
                .isEqualTo(GOOD_OPTIONS.get(0));

        // 단건 조회는 edits 를 채우고, 목록(/logs)은 edits 를 비운다(null)
        JsonNode single = json(getWithToken("/api/teacher/pipeline/runs/" + runId, teacher).andExpect(status().isOk()));
        assertThat(single.get("edits")).hasSize(1);
        JsonNode logs = json(getWithToken("/api/teacher/pipeline/logs?limit=200", teacher).andExpect(status().isOk()));
        JsonNode row = logs.valueStream().filter(n -> n.get("id").asLong() == runId).findFirst().orElseThrow();
        assertThat(row.get("edits").isNull()).isTrue();
        assertThat(row.get("teacherEdited").asBoolean()).isTrue();

        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM security_audit_logs WHERE event_type = 'ITEM_EDITED' AND detail LIKE ?",
                Integer.class, "검증 실행 " + runId + " %")).isEqualTo(1);
    }

    @Test
    @DisplayName("규칙 실패: 보기가 겹치면 422 CANDIDATE_EDIT_RULE_FAILED, 실행은 그대로이고 이력에 applied=false 로 남는다")
    void 편집_규칙실패_422() throws Exception {
        String teacher = teacherToken();
        long runId = pendingRun(teacher);
        List<String> dup = List.of("탁자 아래로 들어간다", "탁자 아래로 들어간다", "엘리베이터를 탄다");

        patchCandidate(teacher, runId, edit("지진이 나면 어떻게 할까요?", dup, TAG))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("CANDIDATE_EDIT_RULE_FAILED"))
                .andExpect(jsonPath("$.ruleReasonCode").value("DUPLICATE_OPTION"))
                .andExpect(jsonPath("$.ruleDetail").isNotEmpty())
                .andExpect(jsonPath("$.detail").isNotEmpty());

        JsonNode run = json(getWithToken("/api/teacher/pipeline/runs/" + runId, teacher).andExpect(status().isOk()));
        assertThat(run.get("finalOptions").get(0).asString()).isEqualTo(GOOD_OPTIONS.get(0));
        assertThat(run.get("teacherEdited").asBoolean()).isFalse();
        assertThat(run.get("editCount").asInt()).isZero();
        assertThat(run.get("edits")).hasSize(1);
        assertThat(run.get("edits").get(0).get("applied").asBoolean()).isFalse();
        assertThat(run.get("edits").get(0).get("ruleStatus").asString()).isEqualTo("FAILED");
        assertThat(run.get("edits").get(0).get("ruleReasonCode").asString()).isEqualTo("DUPLICATE_OPTION");
    }

    @Test
    @DisplayName("규칙 실패: 근거 허용 목록 밖 그림 태그는 422(UNREGISTERED_IMAGE_TAG)")
    void 편집_허용밖_그림태그_422() throws Exception {
        String teacher = teacherToken();
        long runId = pendingRun(teacher);
        patchCandidate(teacher, runId, edit("지진이 나면 어떻게 할까요?", GOOD_OPTIONS, "no_such_tag_xyz"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.ruleReasonCode").value("UNREGISTERED_IMAGE_TAG"));
        assertThat(jdbc.queryForObject("SELECT final_image_tag FROM verification_runs WHERE id = ?", String.class, runId))
                .isEqualTo(TAG);
    }

    @Test
    @DisplayName("정답 위치·보기 개수는 바꿀 수 없다(400), 같은 정답 위치를 보내는 것은 허용")
    void 편집_정답위치_보기개수_변경_400() throws Exception {
        String teacher = teacherToken();
        long runId = pendingRun(teacher);

        Map<String, Object> moved = edit("지진이 나면 어떻게 할까요?", GOOD_OPTIONS, TAG);
        moved.put("answerIndex", 1);
        patchCandidate(teacher, runId, moved).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        patchCandidate(teacher, runId, edit("지진이 나면 어떻게 할까요?", GOOD_OPTIONS.subList(0, 2), TAG))
                .andExpect(status().isBadRequest());

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM verification_candidate_edits WHERE run_id = ?",
                Integer.class, runId)).isZero();

        Map<String, Object> same = edit("지진이 나면 어떻게 할까요?", GOOD_OPTIONS, TAG);
        same.put("answerIndex", 0);
        patchCandidate(teacher, runId, same).andExpect(status().isOk());
    }

    @Test
    @DisplayName("문자열은 앞뒤 공백 제거·연속 공백 한 칸·제어문자 제거 후 저장하고, 빈 질문은 400")
    void 편집_문자열_정리() throws Exception {
        String teacher = teacherToken();
        long runId = pendingRun(teacher);
        List<String> messy = List.of("  탁자 아래로   들어가 머리를 보호한다 ", "창문 가까이\t서서 구경한다", "엘리베이터를 타고 내려간다");
        JsonNode view = json(patchCandidate(teacher, runId,
                edit("  지진이   나면\u0007 어떻게\n할까요?  ", messy, TAG)).andExpect(status().isOk()));
        assertThat(view.get("finalQuestionText").asString()).isEqualTo("지진이 나면 어떻게 할까요?");
        assertThat(view.get("finalOptions").get(0).asString()).isEqualTo("탁자 아래로 들어가 머리를 보호한다");
        assertThat(view.get("finalOptions").get(1).asString()).isEqualTo("창문 가까이 서서 구경한다");

        patchCandidate(teacher, runId, edit("   ", GOOD_OPTIONS, TAG)).andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("공용 샘플은 403 SHARED_RUN_NOT_EDITABLE, 다른 교사의 실행은 404 RUN_NOT_FOUND")
    void 편집_격리() throws Exception {
        String teacher = teacherToken();
        long shared = sharedPendingRun(teacher);
        patchCandidate(teacher, shared, edit("지진이 나면 어떻게 할까요?", GOOD_OPTIONS, TAG))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SHARED_RUN_NOT_EDITABLE"));

        long mine = pendingRun(teacher);
        String other = newOtherTeacherToken();
        patchCandidate(other, mine, edit("지진이 나면 어떻게 할까요?", GOOD_OPTIONS, TAG))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RUN_NOT_FOUND"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM verification_candidate_edits WHERE run_id IN (?, ?)",
                Integer.class, shared, mine)).isZero();
    }

    @Test
    @DisplayName("승인된·폐기된·고장 주입 실행은 409 RUN_NOT_EDITABLE")
    void 편집_승인_폐기_고장_409() throws Exception {
        String teacher = teacherToken();
        for (long runId : List.of(approvedRun(teacher), discardedRun(teacher), faultRun(teacher))) {
            patchCandidate(teacher, runId, edit("지진이 나면 어떻게 할까요?", GOOD_OPTIONS, TAG))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("RUN_NOT_EDITABLE"));
        }
    }

    @Test
    @DisplayName("편집 후 승인하면 학생에게 나가는 문항이 편집본 내용이고, 학생 응답에 정답이 없다")
    void 편집후_승인_학생문항은_편집본() throws Exception {
        String teacher = teacherToken();
        long runId = pendingRun(teacher);
        List<String> edited = List.of("책상 밑으로 들어가 머리를 감싼다", "창문 옆에 서서 밖을 본다", "엘리베이터를 타고 밖으로 나간다");
        patchCandidate(teacher, runId, edit("교실에서 지진이 나면 어떻게 할까요?", edited, "safety_quake_desk"))
                .andExpect(status().isOk());

        JsonNode classroom = createClassroom(teacher);
        long classroomId = classroom.get("id").asLong();
        long studentId = addStudent(teacher, classroomId, null);
        createdSetCodes.add("safety-c" + classroomId);
        postJson("/api/teacher/pipeline/runs/" + runId + "/approve", teacher, Map.of("classroomId", classroomId))
                .andExpect(status().isOk());

        String student = loginStudent(classroom.get("joinCode").asString(), studentId, null);
        JsonNode assignments = json(getWithToken("/api/student/assignments", student).andExpect(status().isOk()));
        long assignmentId = assignments.get(0).get("assignmentId").asLong();
        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", student, null)
                .andExpect(status().isOk()));
        JsonNode item = session.get("items").get(0);
        assertThat(item.get("text").asString()).isEqualTo("교실에서 지진이 나면 어떻게 할까요?");
        assertThat(item.get("picture").get("obj").asString()).isEqualTo("safety_quake_desk");
        assertThat(item.get("blanks").get(0).get("optionLabels").get(0).asString()).isEqualTo(edited.get(0));
        assertThat(findKeys(session, "answer")).isEmpty();
    }

    // ---------- POST 맞춤 세트 ----------

    @Test
    @DisplayName("세트 생성(학급 전체): 201, 문항 순서 = runIds 순서, 내 승인 대기 실행은 같이 승인, 승인된 실행은 원래 문항을 건드리지 않음")
    void 세트생성_학급전체() throws Exception {
        String teacher = teacherToken();
        long p1 = pendingRun(teacher, "지진 문항 하나 " + UUID.randomUUID());
        long p2 = pendingRun(teacher, "지진 문항 둘 " + UUID.randomUUID());
        long a1 = approvedRun(teacher);
        Long originalItem = jdbc.queryForObject("SELECT approved_item_id FROM verification_runs WHERE id = ?", Long.class, a1);

        JsonNode classroom = createClassroom(teacher);
        long classroomId = classroom.get("id").asLong();
        long s1 = addStudent(teacher, classroomId, null);
        long s2 = addStudent(teacher, classroomId, null);

        String title = "겨울철 교실 안전 약속 " + UUID.randomUUID().toString().substring(0, 6);
        JsonNode res = createdSet(createSet(teacher, setBody(title, List.of(a1, p2, p1), classroomId, null)));
        assertThat(res.get("title").asString()).isEqualTo(title);
        assertThat(res.get("itemCount").asInt()).isEqualTo(3);
        assertThat(res.get("classroomId").asLong()).isEqualTo(classroomId);
        assertThat(res.get("assignedCount").asInt()).isEqualTo(2);
        assertThat(res.get("alreadyAssignedCount").asInt()).isZero();
        assertThat(res.get("itemSetCode").asString()).matches("^safety-[A-Za-z0-9-]{1,23}$");
        assertThat(res.get("approvedRunIds").valueStream().map(JsonNode::asLong).toList()).containsExactly(p2, p1);
        JsonNode items = res.get("items");
        assertThat(items.valueStream().map(n -> n.get("runId").asLong()).toList()).containsExactly(a1, p2, p1);
        assertThat(items.valueStream().map(n -> n.get("label").asString()).toList()).containsExactly("안1", "안2", "안3");
        assertThat(items.get(0).get("factId").asString()).isEqualTo(FACT);

        long setId = res.get("itemSetId").asLong();
        assertThat(approvalState(p1)).isEqualTo("APPROVED");
        assertThat(jdbc.queryForObject("SELECT i.item_set_id FROM verification_runs r JOIN items i ON r.approved_item_id = i.id WHERE r.id = ?",
                Long.class, p2)).isEqualTo(setId);
        assertThat(jdbc.queryForObject("SELECT approved_item_id FROM verification_runs WHERE id = ?", Long.class, a1))
                .isEqualTo(originalItem);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assignments WHERE item_set_id = ? AND student_id IN (?, ?)",
                Integer.class, setId, s1, s2)).isEqualTo(2);

        // 교사 묶음 목록(학급 필터 포함)에 title 이 보인다
        JsonNode sets = json(getWithToken("/api/teacher/item-sets?classroomId=" + classroomId, teacher)
                .andExpect(status().isOk()));
        JsonNode mine = sets.valueStream().filter(n -> n.get("id").asLong() == setId).findFirst().orElseThrow();
        assertThat(mine.get("title").asString()).isEqualTo(title);
        assertThat(mine.get("itemCount").asLong()).isEqualTo(3);

        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM security_audit_logs WHERE event_type = 'ITEM_SET_CREATED' AND detail LIKE ?",
                Integer.class, "맞춤 세트 " + res.get("itemSetCode").asString() + " %")).isEqualTo(1);
    }

    @Test
    @DisplayName("세트 생성(선택 학생): 고른 학생에게만 배정한다")
    void 세트생성_선택학생() throws Exception {
        String teacher = teacherToken();
        long p1 = pendingRun(teacher);
        long p2 = pendingRun(teacher);
        long classroomId = createClassroom(teacher).get("id").asLong();
        long s1 = addStudent(teacher, classroomId, null);
        long s2 = addStudent(teacher, classroomId, null);

        JsonNode res = createdSet(createSet(teacher, setBody("한 학생 세트", List.of(p1, p2), classroomId, List.of(s1))));
        long setId = res.get("itemSetId").asLong();
        assertThat(res.get("assignedCount").asInt()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assignments WHERE item_set_id = ? AND student_id = ?",
                Integer.class, setId, s1)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assignments WHERE item_set_id = ? AND student_id = ?",
                Integer.class, setId, s2)).isZero();
    }

    @Test
    @DisplayName("다른 교사의 학급이면 404 CLASSROOM_NOT_FOUND, 아무것도 만들거나 승인하지 않는다")
    void 세트생성_타교사학급_차단() throws Exception {
        String teacher = teacherToken();
        long p1 = pendingRun(teacher);
        long p2 = pendingRun(teacher);
        String other = newOtherTeacherToken();
        long otherClassroom = createClassroom(other).get("id").asLong();
        String title = "남의 학급 세트 " + UUID.randomUUID().toString().substring(0, 6);

        createSet(teacher, setBody(title, List.of(p1, p2), otherClassroom, null))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        assertThat(countSetsTitled(title)).isZero();
        assertThat(approvalState(p1)).isEqualTo("PENDING_TEACHER_APPROVAL");
    }

    @Test
    @DisplayName("다른 학급 학생(내 다른 학급·다른 교사 학급)을 고르면 404 STUDENT_NOT_FOUND")
    void 세트생성_타학급학생_차단() throws Exception {
        String teacher = teacherToken();
        long p1 = pendingRun(teacher);
        long p2 = pendingRun(teacher);
        long classroomId = createClassroom(teacher).get("id").asLong();
        long inClass = addStudent(teacher, classroomId, null);
        long myOtherClassroom = createClassroom(teacher).get("id").asLong();
        long otherClassStudent = addStudent(teacher, myOtherClassroom, null);
        String other = newOtherTeacherToken();
        long otherTeacherStudent = addStudent(other, createClassroom(other).get("id").asLong(), null);
        String title = "학생 섞기 세트 " + UUID.randomUUID().toString().substring(0, 6);

        createSet(teacher, setBody(title, List.of(p1, p2), classroomId, List.of(inClass, otherClassStudent)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
        createSet(teacher, setBody(title, List.of(p1, p2), classroomId, List.of(otherTeacherStudent)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("STUDENT_NOT_FOUND"));
        assertThat(countSetsTitled(title)).isZero();
        assertThat(approvalState(p2)).isEqualTo("PENDING_TEACHER_APPROVAL");
    }

    @Test
    @DisplayName("폐기 실행이 끼면 409 RUN_NOT_APPROVABLE, 고장 주입 실행이 끼면 409 FAULT_RUN_NOT_APPROVABLE, 다른 실행도 승인되지 않는다")
    void 세트생성_폐기_고장_차단() throws Exception {
        String teacher = teacherToken();
        long p1 = pendingRun(teacher);
        long discarded = discardedRun(teacher);
        long fault = faultRun(teacher);
        long classroomId = createClassroom(teacher).get("id").asLong();
        String title = "막히는 세트 " + UUID.randomUUID().toString().substring(0, 6);

        createSet(teacher, setBody(title, List.of(p1, discarded), classroomId, null))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RUN_NOT_APPROVABLE"));
        createSet(teacher, setBody(title, List.of(p1, fault), classroomId, null))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FAULT_RUN_NOT_APPROVABLE"));
        assertThat(countSetsTitled(title)).isZero();
        assertThat(approvalState(p1)).isEqualTo("PENDING_TEACHER_APPROVAL");
    }

    @Test
    @DisplayName("공용 승인 대기 실행은 403 SHARED_RUN_NOT_APPROVABLE, 공용 승인된 실행은 세트에 담을 수 있다")
    void 세트생성_공용실행() throws Exception {
        String teacher = teacherToken();
        long p1 = pendingRun(teacher);
        long sharedPending = sharedPendingRun(teacher);
        long sharedApproved = approvedRun(teacher);
        jdbc.update("UPDATE verification_runs SET teacher_id = NULL WHERE id = ?", sharedApproved);
        long classroomId = createClassroom(teacher).get("id").asLong();

        createSet(teacher, setBody("공용 대기 세트", List.of(p1, sharedPending), classroomId, null))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SHARED_RUN_NOT_APPROVABLE"));
        assertThat(approvalState(p1)).isEqualTo("PENDING_TEACHER_APPROVAL");

        JsonNode res = createdSet(createSet(teacher, setBody("공용 승인 세트", List.of(sharedApproved, p1), classroomId, null)));
        assertThat(res.get("approvedRunIds").valueStream().map(JsonNode::asLong).toList()).containsExactly(p1);
        assertThat(res.get("items").get(0).get("runId").asLong()).isEqualTo(sharedApproved);
    }

    @Test
    @DisplayName("다른 교사의 실행이 끼면 404 RUN_NOT_FOUND")
    void 세트생성_타교사실행_차단() throws Exception {
        String teacher = teacherToken();
        long mine = pendingRun(teacher);
        String other = newOtherTeacherToken();
        long others = pendingRun(other);
        long classroomId = createClassroom(teacher).get("id").asLong();
        createSet(teacher, setBody("남의 실행 세트", List.of(mine, others), classroomId, null))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RUN_NOT_FOUND"));
        assertThat(approvalState(others)).isEqualTo("PENDING_TEACHER_APPROVAL");
    }

    @Test
    @DisplayName("요청 검사: 문항 1개·9개·중복, 이름 1자는 400")
    void 세트생성_요청검사_400() throws Exception {
        String teacher = teacherToken();
        long p1 = pendingRun(teacher);
        long p2 = pendingRun(teacher);
        long classroomId = createClassroom(teacher).get("id").asLong();
        createSet(teacher, setBody("한 문항", List.of(p1), classroomId, null)).andExpect(status().isBadRequest());
        createSet(teacher, setBody("아홉 문항", List.of(1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 9L), classroomId, null))
                .andExpect(status().isBadRequest());
        createSet(teacher, setBody("중복 문항", List.of(p1, p1), classroomId, null)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        createSet(teacher, setBody("가", List.of(p1, p2), classroomId, null)).andExpect(status().isBadRequest());
        assertThat(approvalState(p1)).isEqualTo("PENDING_TEACHER_APPROVAL");
    }

    @Test
    @DisplayName("학생 화면: 맞춤 세트 활동에 title 이 나오고, 회차 문항은 runIds 순서이며 정답 단서가 없다")
    void 세트_학생응답() throws Exception {
        String teacher = teacherToken();
        String q1 = "첫째 문항 " + UUID.randomUUID().toString().substring(0, 6);
        String q2 = "둘째 문항 " + UUID.randomUUID().toString().substring(0, 6);
        long r1 = pendingRun(teacher, q1);
        long r2 = pendingRun(teacher, q2);
        JsonNode classroom = createClassroom(teacher);
        long classroomId = classroom.get("id").asLong();
        long studentId = addStudent(teacher, classroomId, null);
        String title = "학생용 세트 " + UUID.randomUUID().toString().substring(0, 6);
        JsonNode res = createdSet(createSet(teacher, setBody(title, List.of(r2, r1), classroomId, List.of(studentId))));

        String student = loginStudent(classroom.get("joinCode").asString(), studentId, null);
        JsonNode assignments = json(getWithToken("/api/student/assignments", student).andExpect(status().isOk()));
        JsonNode mine = assignments.valueStream()
                .filter(n -> n.get("itemSetId").asLong() == res.get("itemSetId").asLong()).findFirst().orElseThrow();
        assertThat(mine.get("title").asString()).isEqualTo(title);
        assertThat(mine.get("itemCount").asLong()).isEqualTo(2);
        assertThat(findKeys(assignments, "answer")).isEmpty();
        assertThat(findKeys(assignments, "answerIndex")).isEmpty();

        JsonNode session = json(postJson("/api/student/assignments/" + mine.get("assignmentId").asLong() + "/sessions",
                student, null).andExpect(status().isOk()));
        assertThat(session.get("items").get(0).get("text").asString()).isEqualTo(q2);
        assertThat(session.get("items").get(1).get("text").asString()).isEqualTo(q1);
        assertThat(findKeys(session, "answer")).isEmpty();
        assertThat(findKeys(session, "answerIndex")).isEmpty();
        assertThat(findKeys(session, "rationale")).isEmpty();
    }

    // ---------- 근거별 실행 수(교사 격리) ----------

    @Test
    @DisplayName("근거 목록의 runCount/approvedCount 는 내 실행 + 공용 샘플만 센다(다른 교사의 실행은 세지 않음)")
    void 근거별_실행수_격리() throws Exception {
        String a = newOtherTeacherToken();
        String b = newOtherTeacherToken();
        long[] aBefore = factCounts(a, FACT);
        long[] bBefore = factCounts(b, FACT);

        pendingRun(a);
        approvedRun(a);

        long[] aAfter = factCounts(a, FACT);
        long[] bAfter = factCounts(b, FACT);
        assertThat(aAfter[0] - aBefore[0]).isEqualTo(2);
        assertThat(aAfter[1] - aBefore[1]).isEqualTo(1);
        assertThat(bAfter).containsExactly(bBefore);
    }

    private long[] factCounts(String token, String factId) throws Exception {
        JsonNode facts = json(getWithToken("/api/teacher/pipeline/facts?category=SAFETY_LIFE", token)
                .andExpect(status().isOk()));
        JsonNode f = facts.valueStream().filter(n -> n.get("factId").asString().equals(factId)).findFirst().orElseThrow();
        return new long[] {f.get("runCount").asLong(), f.get("approvedCount").asLong()};
    }
}
