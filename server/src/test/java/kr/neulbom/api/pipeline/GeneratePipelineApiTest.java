package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.item.SceneTags;
import kr.neulbom.api.pipeline.PipelineDtos.FaultInjectRequest;
import kr.neulbom.api.pipeline.PipelineModels.FaultType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 서버 생성(deterministic 생성기 + deterministic 심판) → 승인 대기 → 학급 승인·배정 흐름의 API 통합 테스트. */
class GeneratePipelineApiTest extends IntegrationTestSupport {

    private final List<Long> runIds = new ArrayList<>();
    private final List<String> setCodes = new ArrayList<>();

    @AfterEach
    void cleanUp() {
        setCodes.forEach(code -> PipelineTestCleanup.deleteItemSet(jdbc, code));
        setCodes.clear();
        PipelineTestCleanup.deleteRuns(jdbc, runIds);
        runIds.clear();
    }

    private JsonNode generate(String teacher, String factId, String taskType, Integer maxRetries) throws Exception {
        java.util.Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("factId", factId);
        if (taskType != null) {
            body.put("taskType", taskType);
        }
        if (maxRetries != null) {
            body.put("maxRetries", maxRetries);
        }
        JsonNode run = json(postJson("/api/teacher/pipeline/generate", teacher, body).andExpect(status().isOk()));
        runIds.add(run.get("id").asLong());
        return run;
    }

    private JsonNode approve(String teacher, long runId, Map<String, Object> body) throws Exception {
        return json(postJson("/api/teacher/pipeline/runs/" + runId + "/approve", teacher, body).andExpect(status().isOk()));
    }

    @Test
    @DisplayName("GET facts: 시드 50건이 factId 오름차순으로, 주제·장면 태그와 함께 내려오고 category 로 거를 수 있다")
    void 근거_목록() throws Exception {
        String teacher = teacherToken();
        JsonNode all = json(getWithToken("/api/teacher/pipeline/facts", teacher).andExpect(status().isOk()));
        assertThat(all.size()).isGreaterThanOrEqualTo(50);

        List<String> ids = new ArrayList<>();
        all.forEach(f -> ids.add(f.get("factId").asString()));
        assertThat(ids).isSorted();
        assertThat(ids).contains("CURR-9MATH01-08", "SAFE-QUAKE-01", "LIFE-WASH-01", "SAFE-STRANGER-02");

        JsonNode quake = byId(all, "SAFE-QUAKE-01");
        assertThat(keysOf(quake)).containsExactlyInAnyOrder("factId", "category", "topic", "standardCode", "sourceOrg",
                "factText", "safeActionHint", "riskFlag", "allowedImageTags",
                // P4 계약 3-1: 이 교사가 볼 수 있는 실행 수·승인 수(위험 행동 힌트는 여전히 내려 주지 않음)
                "runCount", "approvedCount");
        assertThat(quake.get("category").asString()).isEqualTo("SAFETY_LIFE");
        assertThat(quake.get("topic").asString()).isEqualTo("지진 안전");
        assertThat(quake.get("riskFlag").asString()).isIn("Y", "N");
        assertThat(quake.get("allowedImageTags").get(0).asString()).isEqualTo("safety_quake_desk");

        assertThat(byId(all, "CURR-9MATH01-08").get("topic").asString()).isEqualTo("수학 성취기준");
        assertThat(byId(all, "LIFE-WASH-01").get("topic").asString()).isEqualTo("위생·손씻기");
        assertThat(byId(all, "LIFE-STORE-02").get("topic").asString()).isEqualTo("가게 이용 예절");
        assertThat(byId(all, "SAFE-CHOKE-02").get("topic").asString()).isEqualTo("응급·음식 안전");
        assertThat(byId(all, "SAFE-STRANGER-01").get("topic").asString()).isEqualTo("실종·유괴 예방");

        JsonNode safety = json(getWithToken("/api/teacher/pipeline/facts?category=SAFETY_LIFE", teacher).andExpect(status().isOk()));
        JsonNode math = json(getWithToken("/api/teacher/pipeline/facts?category=CURRICULUM_MATH", teacher).andExpect(status().isOk()));
        assertThat(safety.size()).isGreaterThanOrEqualTo(40);
        assertThat(math.size()).isGreaterThanOrEqualTo(10);
        safety.forEach(f -> assertThat(f.get("category").asString()).isEqualTo("SAFETY_LIFE"));
        math.forEach(f -> assertThat(f.get("category").asString()).isEqualTo("CURRICULUM_MATH"));

        // 장면 태그가 허용 태그 맨 앞에 있는 근거는 35건(33종 태그, 일부 태그는 여러 근거가 공유)
        Set<String> usedScenes = new HashSet<>();
        int withScene = 0;
        for (JsonNode f : safety) {
            String first = f.get("allowedImageTags").get(0).asString();
            if (SceneTags.isScene(first)) {
                withScene++;
            }
            f.get("allowedImageTags").forEach(t -> {
                if (SceneTags.isScene(t.asString())) {
                    usedScenes.add(t.asString());
                }
            });
        }
        assertThat(withScene).isEqualTo(35);
        assertThat(usedScenes).isEqualTo(SceneTags.all());

        getWithToken("/api/teacher/pipeline/facts?category=NOPE", teacher).andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("generate → 승인 대기 → classroomId 승인으로 학급 전원 배정 → 재승인 409 → 같은 묶음 두 번째 승인은 이미 배정으로 센다 → 학생은 정답 없이 푼다")
    void 생성_승인_학급배정_전체_흐름() throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        long classroomId = classroom.get("id").asLong();
        List<Long> students = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            students.add(addStudent(teacher, classroomId, null));
        }
        String setCode = "safety-c" + classroomId;
        setCodes.add(setCode);

        JsonNode run = generate(teacher, "SAFE-QUAKE-01", "SAFE_ACTION", 2);
        long runId = run.get("id").asLong();
        assertThat(run.get("finalAction").asString()).isEqualTo("PASSED");
        assertThat(run.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");
        assertThat(run.get("generatorAdapter").asString()).isEqualTo("deterministic");
        assertThat(run.get("crossAdapter").asString()).isEqualTo(DeterministicCrossStageVerifier.ADAPTER_NAME);
        assertThat(run.get("taskType").asString()).isEqualTo("SAFE_ACTION");
        assertThat(run.get("factId").asString()).isEqualTo("SAFE-QUAKE-01");
        assertThat(run.get("finalImageTag").asString()).isEqualTo("safety_quake_desk");
        assertThat(run.get("finalOptions").size()).isEqualTo(3);
        int answerIndex = run.get("finalAnswerIndex").asInt();
        assertThat(run.get("finalOptions").get(answerIndex).asString()).contains("탁자 아래");
        assertThat(run.get("finalRationale").asString()).isNotBlank();

        JsonNode attempt = run.get("attempts").get(0);
        assertThat(attempt.get("generationDurationMs").asInt()).isGreaterThanOrEqualTo(0);
        assertThat(attempt.get("durationMs").asInt()).isGreaterThanOrEqualTo(attempt.get("ruleDurationMs").asInt());
        assertThat(attempt.get("crossAdapter").asString()).isEqualTo(DeterministicCrossStageVerifier.ADAPTER_NAME);
        assertThat(attempt.get("candidate").get("questionText").asString()).isNotBlank();
        assertThat(attempt.get("candidate").get("options").size()).isEqualTo(3);
        assertThat(attempt.get("candidate").get("answerIndex").asInt()).isEqualTo(answerIndex);
        assertThat(attempt.get("candidate").get("imageTag").asString()).isEqualTo("safety_quake_desk");
        assertThat(keysOf(attempt.get("candidate"))).containsExactlyInAnyOrder(
                "questionText", "options", "answerIndex", "imageTag", "rationale");

        // 조회 API 는 같은 내용을 돌려준다
        JsonNode fetched = json(getWithToken("/api/teacher/pipeline/runs/" + runId, teacher).andExpect(status().isOk()));
        assertThat(fetched.get("runUid").asString()).isEqualTo(run.get("runUid").asString());
        assertThat(fetched.get("attempts").get(0).get("candidate").get("questionText").asString())
                .isEqualTo(attempt.get("candidate").get("questionText").asString());
        getWithToken("/api/teacher/pipeline/runs/999999999", teacher).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RUN_NOT_FOUND"));

        // 승인 + 학급 전원 배정(itemSetCode 를 비우면 safety-c<학급 id>)
        JsonNode approved = approve(teacher, runId, Map.of("classroomId", classroomId));
        assertThat(approved.get("approvalState").asString()).isEqualTo("APPROVED");
        assertThat(approved.get("itemSetCode").asString()).isEqualTo(setCode);
        assertThat(approved.get("classroomId").asLong()).isEqualTo(classroomId);
        assertThat(approved.get("assignedCount").asInt()).isEqualTo(3);
        assertThat(approved.get("alreadyAssignedCount").asInt()).isZero();
        long itemSetId = approved.get("itemSetId").asLong();
        assertThat(assignedStudentIds(itemSetId)).containsExactlyInAnyOrderElementsOf(students);

        // 같은 실행을 다시 승인하면 409
        postJson("/api/teacher/pipeline/runs/" + runId + "/approve", teacher, Map.of("classroomId", classroomId))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RUN_NOT_APPROVABLE"));
        assertThat(assignedStudentIds(itemSetId)).hasSize(3);

        // 같은 묶음에 두 번째 문항 승인 → 새 배정 0, 이미 배정 3, 활동 중복 없음
        JsonNode second = generate(teacher, "SAFE-FIRE-01", "HAZARD_DETECT", 2);
        assertThat(second.get("finalAction").asString()).isEqualTo("PASSED");
        assertThat(second.get("taskType").asString()).isEqualTo("HAZARD_DETECT");
        JsonNode approved2 = approve(teacher, second.get("id").asLong(), Map.of("classroomId", classroomId));
        assertThat(approved2.get("itemSetId").asLong()).isEqualTo(itemSetId);
        assertThat(approved2.get("itemId").asLong()).isNotEqualTo(approved.get("itemId").asLong());
        assertThat(approved2.get("assignedCount").asInt()).isZero();
        assertThat(approved2.get("alreadyAssignedCount").asInt()).isEqualTo(3);
        assertThat(assignedStudentIds(itemSetId)).hasSize(3);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM items WHERE item_set_id = ?", Integer.class, itemSetId)).isEqualTo(2);

        // 학급에 학생이 새로 들어온 뒤의 승인은 새 학생에게만 배정한다
        long lateStudent = addStudent(teacher, classroomId, null);
        JsonNode third = generate(teacher, "SAFE-ELEC-01", "STEP_ORDER", 2);
        JsonNode approved3 = approve(teacher, third.get("id").asLong(), Map.of("classroomId", classroomId));
        assertThat(approved3.get("assignedCount").asInt()).isEqualTo(1);
        assertThat(approved3.get("alreadyAssignedCount").asInt()).isEqualTo(3);
        assertThat(assignedStudentIds(itemSetId)).contains(lateStudent).hasSize(4);

        // 학생: 배정된 묶음을 열면 정답 없이 장면 태그 그림과 보기만 보인다
        String studentToken = loginStudent(classroom.get("joinCode").asString(), students.get(0), null);
        JsonNode assignments = json(getWithToken("/api/student/assignments", studentToken).andExpect(status().isOk()));
        assertThat(findKeys(assignments, "answer")).isEmpty();
        long assignmentId = -1;
        for (JsonNode a : assignments) {
            if (setCode.equals(a.get("itemSetCode").asString())) {
                assignmentId = a.get("assignmentId").asLong();
            }
        }
        assertThat(assignmentId).isPositive();
        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", studentToken, null)
                .andExpect(status().isOk()));
        assertThat(findKeys(session, "answer")).isEmpty();
        assertThat(findKeys(session, "ans")).isEmpty();
        assertThat(findKeys(session, "answerIndex")).isEmpty();
        assertThat(session.get("items").size()).isEqualTo(3);
        assertThat(session.get("items").get(0).get("picture").get("obj").asString()).isEqualTo("safety_quake_desk");
        assertThat(session.get("items").get(0).get("blanks").get(0).get("optionLabels").size()).isEqualTo(3);
    }

    @Test
    @DisplayName("남의 학급 classroomId 로 승인하면 404 이고 실행은 승인 대기 그대로 남으며, 이후 본인 학급으로 승인된다")
    void 남의_학급_승인_거부() throws Exception {
        String teacher = teacherToken();
        String other = newOtherTeacherToken();
        long othersClassroom = createClassroom(other).get("id").asLong();
        addStudent(other, othersClassroom, null);
        JsonNode mine = createClassroom(teacher);
        long myClassroom = mine.get("id").asLong();
        addStudent(teacher, myClassroom, null);
        setCodes.add("safety-c" + myClassroom);
        setCodes.add("safety-c" + othersClassroom);

        long runId = generate(teacher, "SAFE-GAS-01", null, null).get("id").asLong();
        postJson("/api/teacher/pipeline/runs/" + runId + "/approve", teacher, Map.of("classroomId", othersClassroom))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        postJson("/api/teacher/pipeline/runs/" + runId + "/approve", teacher, Map.of("classroomId", 999999999L))
                .andExpect(status().isNotFound());

        JsonNode still = json(getWithToken("/api/teacher/pipeline/runs/" + runId, teacher).andExpect(status().isOk()));
        assertThat(still.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM item_sets WHERE code = ?", Integer.class,
                "safety-c" + othersClassroom)).isZero();

        // 기본 taskType 은 SAFE_ACTION, 직접 지정한 묶음 코드도 쓸 수 있다
        assertThat(still.get("taskType").asString()).isEqualTo("SAFE_ACTION");
        JsonNode approved = approve(teacher, runId, Map.of("classroomId", myClassroom));
        assertThat(approved.get("assignedCount").asInt()).isEqualTo(1);
    }

    @Test
    @DisplayName("classroomId 없이 승인하면 기존 동작(배정 없음, classroomId null)이고 itemSetCode 를 직접 정할 수 있다")
    void 학급없이_승인() throws Exception {
        String teacher = teacherToken();
        String code = "safety-n-" + java.util.UUID.randomUUID().toString().substring(0, 8);
        setCodes.add(code);
        long runId = generate(teacher, "LIFE-WASH-01", "SAFE_ACTION", 1).get("id").asLong();
        JsonNode approved = approve(teacher, runId, Map.of("itemSetCode", code));
        assertThat(approved.get("itemSetCode").asString()).isEqualTo(code);
        assertThat(approved.get("classroomId").isNull()).isTrue();
        assertThat(approved.get("assignedCount").asInt()).isZero();
        assertThat(approved.get("alreadyAssignedCount").asInt()).isZero();
    }

    @Test
    @DisplayName("수학 근거는 400, 없는 factId 는 404, 잘못된 maxRetries·taskType 은 400, 학생 토큰·무토큰은 거부된다")
    void 입력_검증과_권한() throws Exception {
        String teacher = teacherToken();
        postJson("/api/teacher/pipeline/generate", teacher, Map.of("factId", "CURR-9MATH01-08"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MATH_FACT_NOT_GENERATABLE"))
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("수학 문항은 규칙으로 만들고 코드 그림으로 그립니다")));
        postJson("/api/teacher/pipeline/generate", teacher, Map.of("factId", "SAFE-NOPE-99"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("FACT_NOT_FOUND"));
        postJson("/api/teacher/pipeline/generate", teacher, Map.of("factId", "SAFE-GAS-01", "maxRetries", 4))
                .andExpect(status().isBadRequest());
        postJson("/api/teacher/pipeline/generate", teacher, Map.of("factId", "SAFE-GAS-01", "maxRetries", -1))
                .andExpect(status().isBadRequest());
        postJson("/api/teacher/pipeline/generate", teacher, Map.of("factId", "SAFE-GAS-01", "taskType", "NOT_A_TYPE"))
                .andExpect(status().isBadRequest());
        postJson("/api/teacher/pipeline/generate", teacher, Map.of("taskType", "SAFE_ACTION"))
                .andExpect(status().isBadRequest());

        Ready ready = readyStudentSession("mult-가");
        getWithToken("/api/teacher/pipeline/facts", ready.studentToken()).andExpect(status().isForbidden());
        getWithToken("/api/teacher/pipeline/runs/1", ready.studentToken()).andExpect(status().isForbidden());
        postJson("/api/teacher/pipeline/generate", ready.studentToken(), Map.of("factId", "SAFE-GAS-01"))
                .andExpect(status().isForbidden());
        postJson("/api/teacher/pipeline/runs/1/approve", ready.studentToken(), Map.of()).andExpect(status().isForbidden());
        getWithToken("/api/teacher/pipeline/facts", "bad-token").andExpect(status().isUnauthorized());
        postJson("/api/teacher/pipeline/generate", null, Map.of("factId", "SAFE-GAS-01")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("summary 에 생성기 이름·실연동 여부가 들어가고, 고장 주입·직접 검증 기록에도 생성기·심판·후보 JSON 이 채워진다")
    void 요약과_기존_경로_기록() throws Exception {
        String teacher = teacherToken();
        JsonNode summary = json(getWithToken("/api/teacher/pipeline/summary", teacher).andExpect(status().isOk()));
        assertThat(summary.get("generatorAdapter").asString()).isEqualTo("deterministic");
        assertThat(summary.get("generatorLive").asBoolean()).isFalse();
        assertThat(summary.get("crossLive").asBoolean()).isFalse();
        assertThat(summary.get("activeCrossAdapter").asString()).isEqualTo(DeterministicCrossStageVerifier.ADAPTER_NAME);

        JsonNode fault = json(postJson("/api/teacher/pipeline/fault-inject", teacher,
                new FaultInjectRequest(FaultType.DUPLICATE_OPTION, true, 2)).andExpect(status().isOk()));
        runIds.add(fault.get("id").asLong());
        assertThat(fault.get("generatorAdapter").asString()).isEqualTo("fault-injection");
        assertThat(fault.get("crossAdapter").asString()).isEqualTo(DeterministicCrossStageVerifier.ADAPTER_NAME);
        assertThat(fault.get("taskType").isNull()).isTrue();
        assertThat(fault.get("attempts").size()).isEqualTo(2);
        assertThat(fault.get("attempts").get(0).get("candidate").get("options").size()).isEqualTo(3);
        assertThat(fault.get("attempts").get(1).get("candidate").get("answerIndex").asInt()).isZero();
        assertThat(fault.get("attempts").get(0).get("generationDurationMs").asInt()).isZero();

        // DB 컬럼에도 저장돼 있다
        assertThat(jdbc.queryForObject("SELECT generator_adapter FROM verification_runs WHERE id = ?", String.class,
                fault.get("id").asLong())).isEqualTo("fault-injection");
        assertThat(jdbc.queryForObject("SELECT candidate_json FROM verification_logs WHERE run_id = ? AND attempt_no = 1",
                String.class, fault.get("id").asLong())).contains("questionText").contains("options");
    }

    @Test
    @DisplayName("고장 주입으로 만든 실행은 자동 복구되어 승인 대기여도 승인할 수 없다(409), 묶음 코드는 safety- 로 시작해야 한다(400)")
    void 고장주입_실행_승인_차단과_묶음코드_제한() throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        long classroomId = classroom.get("id").asLong();
        addStudent(teacher, classroomId, null);

        JsonNode fault = json(postJson("/api/teacher/pipeline/fault-inject", teacher,
                new FaultInjectRequest(FaultType.UNREGISTERED_IMAGE_TAG, true, 2)).andExpect(status().isOk()));
        runIds.add(fault.get("id").asLong());
        assertThat(fault.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");

        postJson("/api/teacher/pipeline/runs/" + fault.get("id").asLong() + "/approve", teacher,
                Map.of("classroomId", classroomId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FAULT_RUN_NOT_APPROVABLE"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assignments a JOIN students s ON s.id = a.student_id "
                + "WHERE s.classroom_id = ?", Long.class, classroomId)).isZero();

        JsonNode run = generate(teacher, "SAFE-QUAKE-01", null, null);
        postJson("/api/teacher/pipeline/runs/" + run.get("id").asLong() + "/approve", teacher,
                Map.of("classroomId", classroomId, "itemSetCode", "mult-가"))
                .andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT approval_state FROM verification_runs WHERE id = ?", String.class,
                run.get("id").asLong())).isEqualTo("PENDING_TEACHER_APPROVAL");
    }

    private List<Long> assignedStudentIds(long itemSetId) {
        return jdbc.queryForList("SELECT student_id FROM assignments WHERE item_set_id = ?", Long.class, itemSetId);
    }

    private static JsonNode byId(JsonNode facts, String factId) {
        for (JsonNode f : facts) {
            if (factId.equals(f.get("factId").asString())) {
                return f;
            }
        }
        throw new AssertionError("근거를 찾지 못했습니다: " + factId);
    }

    private static Set<String> keysOf(JsonNode node) {
        Set<String> keys = new HashSet<>();
        node.propertyNames().forEach(keys::add);
        return keys;
    }
}
