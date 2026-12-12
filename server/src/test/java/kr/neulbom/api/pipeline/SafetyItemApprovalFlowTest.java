package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.pipeline.PipelineDtos.ApproveRunRequest;
import kr.neulbom.api.pipeline.PipelineDtos.VerifyCandidateRequest;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * 생활·안전 AI 문항: 파이프라인 검증 통과 → 교사 최종 승인 → 학생 배정·풀이 → 회차 기록 저장 통합 테스트.
 * 테스트가 끝난 뒤 추가한 안전 묶음·문항·단원은 정리하여 {@code ItemSeedTest} 의 기본 시드 개수 검증에 영향을 주지 않습니다.
 */
class SafetyItemApprovalFlowTest extends IntegrationTestSupport {

    private String createdSetCode;
    private Long createdRunId;
    private Long discardedRunId;

    @AfterEach
    void cleanUpSafetyFixture() {
        if (createdSetCode != null) {
            List<Long> setIds = jdbc.queryForList("SELECT id FROM item_sets WHERE code = ?", Long.class, createdSetCode);
            for (Long setId : setIds) {
                jdbc.update("""
                        DELETE s FROM submissions s
                        JOIN item_results r ON s.item_result_id = r.id
                        JOIN attempt_sessions a ON r.session_id = a.id
                        WHERE a.item_set_id = ?
                        """, setId);
                jdbc.update("""
                        DELETE r FROM item_results r
                        JOIN attempt_sessions a ON r.session_id = a.id
                        WHERE a.item_set_id = ?
                        """, setId);
                jdbc.update("DELETE FROM attempt_sessions WHERE item_set_id = ?", setId);
                jdbc.update("DELETE FROM assignments WHERE item_set_id = ?", setId);
                jdbc.update("UPDATE verification_runs SET approved_item_id = NULL WHERE approved_item_id IN (SELECT id FROM items WHERE item_set_id = ?)", setId);
                jdbc.update("DELETE FROM items WHERE item_set_id = ?", setId);
                jdbc.update("DELETE FROM item_sets WHERE id = ?", setId);
            }
            Integer remaining = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM item_sets s JOIN units u ON s.unit_id = u.id WHERE u.label = '안'",
                    Integer.class);
            if (remaining != null && remaining == 0) {
                jdbc.update("DELETE FROM units WHERE label = '안'");
            }
            createdSetCode = null;
        }
        if (createdRunId != null) {
            jdbc.update("DELETE FROM verification_runs WHERE id = ?", createdRunId);
            createdRunId = null;
        }
        if (discardedRunId != null) {
            jdbc.update("DELETE FROM verification_runs WHERE id = ?", discardedRunId);
            discardedRunId = null;
        }
    }

    @Test
    @DisplayName("검증 통과한 생활·안전 문항은 교사 승인 후 학생에게 출제되고, 학생 응답에는 정답이 없으며 풀이·요약까지 이어진다")
    void 생활안전_검증_승인_학생풀이_통합흐름() throws Exception {
        String teacher = teacherToken();
        createdSetCode = "safety-t-" + UUID.randomUUID().toString().substring(0, 8);

        // 1) 위험 보기 정답 뒤집기 후보는 폐기되며 승인 시도 시 409 로 차단된다
        VerifyCandidateRequest badCandidate = new VerifyCandidateRequest(
                ContentType.SAFETY_ITEM,
                "SAFE-QUAKE-01",
                "실내에서 지진으로 땅이 흔들릴 때 가장 먼저 해야 할 행동은 무엇일까요?",
                List.of("엘리베이터를 타고 내려간다", "탁자 아래로 들어가 머리를 보호한다", "흔들림이 멈춘 뒤 계단으로 대피한다"),
                0,
                "table_wood",
                null,
                null,
                null,
                null,
                "위험 행동이 정답으로 잘못 지정된 후보");
        JsonNode badRun = json(postJson("/api/teacher/pipeline/verify", teacher, badCandidate)
                .andExpect(status().isOk()));
        discardedRunId = badRun.get("id").asLong();
        assertThat(badRun.get("finalAction").asString()).isEqualTo("DISCARDED");
        assertThat(badRun.get("approvalState").asString()).isEqualTo("BLOCKED_FROM_TEACHER");
        postJson("/api/teacher/pipeline/runs/" + discardedRunId + "/approve", teacher, new ApproveRunRequest(createdSetCode, null))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RUN_NOT_APPROVABLE"));

        // 2) 검증 통과 후보 생성
        VerifyCandidateRequest goodCandidate = new VerifyCandidateRequest(
                ContentType.SAFETY_ITEM,
                "SAFE-QUAKE-01",
                "지진으로 땅이 흔들릴 때 실내에서 가장 먼저 해야 할 행동은 무엇일까요?",
                List.of("탁자 아래로 들어가 머리를 보호한다", "창문 가까이 서서 구경한다", "엘리베이터를 타고 내려간다"),
                0,
                "table_wood",
                null,
                null,
                null,
                null,
                "지진 시 탁자 아래로 들어가 머리를 보호해야 합니다.");
        JsonNode goodRun = json(postJson("/api/teacher/pipeline/verify", teacher, goodCandidate)
                .andExpect(status().isOk()));
        createdRunId = goodRun.get("id").asLong();
        assertThat(goodRun.get("finalAction").asString()).isEqualTo("PASSED");
        assertThat(goodRun.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");

        // 3) 교사 최종 승인 → itemSet/item 생성
        JsonNode approved = json(postJson("/api/teacher/pipeline/runs/" + createdRunId + "/approve", teacher,
                new ApproveRunRequest(createdSetCode, null)).andExpect(status().isOk()));
        assertThat(approved.get("approvalState").asString()).isEqualTo("APPROVED");
        assertThat(approved.get("itemSetCode").asString()).isEqualTo(createdSetCode);
        long itemSetId = approved.get("itemSetId").asLong();
        long itemId = approved.get("itemId").asLong();

        // 이미 승인된 run 을 다시 승인하면 409
        postJson("/api/teacher/pipeline/runs/" + createdRunId + "/approve", teacher, new ApproveRunRequest(createdSetCode, null))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RUN_NOT_APPROVABLE"));

        // 4) 학생에게 배정 → 학생 로그인 → 회차 시작
        JsonNode classroom = createClassroom(teacher);
        long studentId = addStudent(teacher, classroom.get("id").asLong(), null);
        long assignmentId = assign(teacher, itemSetId, studentId);
        String studentToken = loginStudent(classroom.get("joinCode").asString(), studentId, null);

        JsonNode assignments = json(getWithToken("/api/student/assignments", studentToken).andExpect(status().isOk()));
        assertThat(findKeys(assignments, "answer")).isEmpty();
        assertThat(assignments.get(0).get("itemSetCode").asString()).isEqualTo(createdSetCode);

        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", studentToken, null)
                .andExpect(status().isOk()));
        assertThat(findKeys(session, "answer")).isEmpty();
        assertThat(findKeys(session, "ans")).isEmpty();

        long sessionId = session.get("sessionId").asLong();
        JsonNode item = session.get("items").get(0);
        assertThat(item.get("itemId").asLong()).isEqualTo(itemId);
        assertThat(item.get("kind").asString()).isEqualTo("safety");
        assertThat(item.get("factId").asString()).isEqualTo("SAFE-QUAKE-01");
        assertThat(item.get("picture").get("obj").asString()).isEqualTo("table_wood");
        assertThat(item.get("blanks").get(0).get("options")).hasSize(3);
        assertThat(item.get("blanks").get(0).get("optionLabels").get(0).asString())
                .isEqualTo("탁자 아래로 들어가 머리를 보호한다");

        // 5) 오답 2회(도움말 열림) 후 정답 스스로 선택 → 회차 마치기
        JsonNode wrong1 = json(submit(studentToken, sessionId, itemId, 0, 1, 0, newRequestId())
                .andExpect(status().isOk()));
        assertThat(wrong1.get("correct").asBoolean()).isFalse();
        assertThat(wrong1.get("hintOpened").asBoolean()).isFalse();
        assertThat(findKeys(wrong1, "answer")).isEmpty();

        JsonNode wrong2 = json(submit(studentToken, sessionId, itemId, 0, 2, 0, newRequestId())
                .andExpect(status().isOk()));
        assertThat(wrong2.get("correct").asBoolean()).isFalse();
        assertThat(wrong2.get("hintOpened").asBoolean()).isTrue();
        assertThat(wrong2.get("hint").asString()).contains("탁자 아래");

        JsonNode right = json(submit(studentToken, sessionId, itemId, 0, 0, 0, newRequestId())
                .andExpect(status().isOk()));
        assertThat(right.get("correct").asBoolean()).isTrue();
        assertThat(right.get("itemStatus").asString()).isEqualTo("CORRECT");

        postJson("/api/student/sessions/" + sessionId + "/complete", studentToken,
                new CompleteBody("ALONE")).andExpect(status().isOk());

        // 6) 교사 회차 상세 및 요약 API 가 생활·안전 회차에서도 정상 동작한다
        JsonNode detail = json(getWithToken("/api/teacher/sessions/" + sessionId, teacher).andExpect(status().isOk()));
        assertThat(detail.get("status").asString()).isEqualTo("COMPLETED");
        assertThat(detail.get("items").get(0).get("wrongCount").asInt()).isEqualTo(2);
        assertThat(detail.get("items").get(0).get("hintOpened").asBoolean()).isTrue();

        JsonNode summary = json(getWithToken("/api/teacher/sessions/" + sessionId + "/summary", teacher)
                .andExpect(status().isOk()));
        assertThat(summary.get("facts").get("correctCount").asInt()).isEqualTo(1);
    }

    record CompleteBody(String selfReport) {
    }
}
