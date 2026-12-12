package kr.neulbom.api.studio;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.studio.VisualMathStudioDtos.AttemptRecordDto;
import kr.neulbom.api.studio.VisualMathStudioDtos.SavePrescriptionRequest;
import kr.neulbom.api.studio.VisualMathStudioDtos.SaveSessionRequest;
import kr.neulbom.api.studio.VisualMathStudioDtos.TapRecordDto;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class VisualMathStudioApiTest extends IntegrationTestSupport {

    private static final String VALID_HASH = "a".repeat(64);

    @Test
    @DisplayName("토큰 없이 접근하면 401, 학생 토큰으로 접근하면 403")
    void 인증_및_권한_검증() throws Exception {
        mvc.perform(get("/api/teacher/visual-math/state"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        Ready ready = readyStudentSession("mult-가");
        mvc.perform(get("/api/teacher/visual-math/state")
                        .header("Authorization", "Bearer " + ready.studentToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    @DisplayName("교사 처방 조건과 태블릿·종이 8문항 회차 기록이 DB에 저장되고 교사별로 격리된다")
    void 처방_저장_및_회차_영속화_교사_격리() throws Exception {
        String teacherA = newOtherTeacherToken();
        String teacherB = newOtherTeacherToken();
        String studentKey = "minho_" + UUID.randomUUID().toString().substring(0, 6);

        SavePrescriptionRequest rxReq = new SavePrescriptionRequest(
                "민호",
                "3학년 2반",
                "bakery",
                "[4수학01-01]",
                2,
                205,
                null,
                List.of("donut", "can", "kimbap"),
                sampleAttempts(6));

        JsonNode savedRx = json(putJson(
                "/api/teacher/visual-math/students/" + studentKey + "/prescription",
                teacherA,
                rxReq).andExpect(status().isOk()));
        assertThat(savedRx.get("studentKey").asString()).isEqualTo(studentKey);
        assertThat(savedRx.get("level").asInt()).isEqualTo(2);
        assertThat(savedRx.get("sessionCount").asInt()).isEqualTo(1);

        // 태블릿(WEB) 회차 완료 기록 저장
        SaveSessionRequest webSession = new SaveSessionRequest(
                "민호",
                "3학년 2반",
                "WEB",
                "bakery",
                "[4수학01-01]",
                2,
                205,
                null,
                List.of("donut", "can", "kimbap"),
                VALID_HASH,
                sampleAttempts(7),
                "NONE",
                "step_up",
                List.of("8문항 중 첫 시도 정답 7문항을 혼자 해결함.", "다음 회차는 3단계 확장 배치를 권장함."));

        JsonNode afterWeb = json(postJson(
                "/api/teacher/visual-math/students/" + studentKey + "/sessions",
                teacherA,
                webSession).andExpect(status().isCreated()));
        assertThat(afterWeb.get("sessionCount").asInt()).isEqualTo(2);
        assertThat(afterWeb.get("recentSessions").size()).isEqualTo(1);
        assertThat(afterWeb.get("recentSessions").get(0).get("firstTryCorrect").asInt()).isEqualTo(7);
        assertThat(afterWeb.get("recentSessions").get(0).get("medium").asString()).isEqualTo("WEB");

        // 종이 활동지(PAPER) 회차 완료 기록 추가 저장 → 누적 회차 3, 추이 2건 시간순 반환
        SaveSessionRequest paperSession = new SaveSessionRequest(
                "민호",
                "3학년 2반",
                "PAPER",
                "bakery",
                "[4수학01-01]",
                3,
                206,
                null,
                List.of("donut", "can", "kimbap"),
                "b".repeat(64),
                sampleAttempts(8),
                "NONE",
                "step_up",
                List.of("종이 활동지 8문항을 모두 스스로 해결함."));

        postJson(
                "/api/teacher/visual-math/students/" + studentKey + "/sessions",
                teacherA,
                paperSession).andExpect(status().isCreated());

        JsonNode workspaceA = json(getWithToken("/api/teacher/visual-math/state", teacherA)
                .andExpect(status().isOk()));
        assertThat(workspaceA.get("students").size()).isEqualTo(1);
        JsonNode stNode = workspaceA.get("students").get(0);
        assertThat(stNode.get("sessionCount").asInt()).isEqualTo(3);
        assertThat(stNode.get("recentSessions").size()).isEqualTo(2);
        assertThat(stNode.get("recentSessions").get(0).get("medium").asString()).isEqualTo("WEB");
        assertThat(stNode.get("recentSessions").get(1).get("medium").asString()).isEqualTo("PAPER");
        assertThat(stNode.get("recentSessions").get(1).get("firstTryCorrect").asInt()).isEqualTo(8);

        // 다른 교사(teacherB) 조회 시 완전 격리되어 빈 목록 반환
        JsonNode workspaceB = json(getWithToken("/api/teacher/visual-math/state", teacherB)
                .andExpect(status().isOk()));
        assertThat(workspaceB.get("students").size()).isZero();
    }

    @Test
    @DisplayName("8문항 미만 기록이나 잘못된 SHA-256 해시는 400 VALIDATION_FAILED 로 거부한다")
    void 불변식_위반_거부() throws Exception {
        String teacher = newOtherTeacherToken();

        SaveSessionRequest badHash = new SaveSessionRequest(
                "서준",
                "4학년 1반",
                "WEB",
                "fruit",
                "[4수학01-01]",
                2,
                312,
                null,
                List.of("can", "donut"),
                "invalid-hash",
                sampleAttempts(5),
                "RANGE_CEILING",
                "hold_restructure",
                List.of());

        postJson("/api/teacher/visual-math/students/seoju/sessions", teacher, badHash)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        SaveSessionRequest wrongCount = new SaveSessionRequest(
                "서준",
                "4학년 1반",
                "WEB",
                "fruit",
                "[4수학01-01]",
                2,
                312,
                null,
                List.of("can", "donut"),
                VALID_HASH,
                sampleAttempts(5).subList(0, 5),
                "RANGE_CEILING",
                "hold_restructure",
                List.of());

        postJson("/api/teacher/visual-math/students/seoju/sessions", teacher, wrongCount)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    private static List<AttemptRecordDto> sampleAttempts(int correctCount) {
        return IntStream.range(0, 8)
                .mapToObj(idx -> {
                    boolean correct = idx < correctCount;
                    return new AttemptRecordDto(
                            idx,
                            "count",
                            null,
                            correct ? null : "COUNT_OFF_BY_ONE",
                            correct ? 0 : 2,
                            "frame10",
                            correct ? "혼" : "말",
                            6,
                            correct ? new TapRecordDto(6, 6) : null);
                })
                .toList();
    }
}
