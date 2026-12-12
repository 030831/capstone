package kr.neulbom.api.learning;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

/** 기준·복습·살펴볼 것 테스트가 같이 쓰는 준비 과정과 요청. */
abstract class CriterionTestSupport extends TeacherRecordTestSupport {

    protected ResultActions putCriterion(String token, long assignmentId, String basis, Integer minItems,
            Integer consecutiveSessions, Integer reviewIntervalDays) throws Exception {
        return putJson("/api/teacher/assignments/" + assignmentId + "/criterion", token,
                new CriterionBody(basis, minItems, consecutiveSessions, reviewIntervalDays));
    }

    protected ResultActions deleteCriterion(String token, long assignmentId) throws Exception {
        return mvc.perform(delete("/api/teacher/assignments/" + assignmentId + "/criterion")
                .header("Authorization", "Bearer " + token));
    }

    protected JsonNode studentAssignments(String token, long studentId) throws Exception {
        return json(getWithToken("/api/teacher/students/" + studentId + "/assignments", token).andExpect(status().isOk()));
    }

    /**
     * 종이 회차를 만들어 앞에서부터 correctItems 문항을 정답으로 적고, 앞에서부터 independentItems 문항에
     * "혼자 풂"을 기록한 뒤(complete 가 true 면) 마칩니다. 회차 번호를 돌려줍니다.
     */
    protected long paperSession(String token, long assignmentId, int correctItems, int independentItems,
            boolean complete) throws Exception {
        JsonNode paper = newPaperSession(token, assignmentId);
        long sessionId = paper.get("sessionId").asLong();
        for (int k = 0; k < correctItems; k++) {
            long itemId = itemIdOfRow(paper, k);
            putPaperAnswer(token, sessionId, itemId, answersOf(itemId).toArray(Integer[]::new)).andExpect(status().isOk());
        }
        for (int k = 0; k < independentItems; k++) {
            putSupportLevel(token, sessionId, itemIdOfRow(paper, k), "INDEPENDENT").andExpect(status().isOk());
        }
        if (complete) {
            postJson("/api/teacher/sessions/" + sessionId + "/complete", token, new SelfReportBody(null))
                    .andExpect(status().isOk());
        }
        return sessionId;
    }

    public record CriterionBody(String basis, Integer minItems, Integer consecutiveSessions,
            Integer reviewIntervalDays) {
    }
}
