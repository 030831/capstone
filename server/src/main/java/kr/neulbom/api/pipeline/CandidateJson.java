package kr.neulbom.api.pipeline;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/** 시도 후보를 verification_logs.candidate_json 에 저장·복원하는 변환기(questionText, options, answerIndex, imageTag, rationale). */
final class CandidateJson {

    private static final ObjectMapper MAPPER = JsonMapper.builder().build();
    private static final int MAX_TEXT = 500;
    private static final int MAX_OPTION = 255;

    private CandidateJson() {
    }

    /** 후보가 없으면 null. */
    static String toJson(ContentCandidate candidate) {
        if (candidate == null) {
            return null;
        }
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("questionText", truncate(candidate.questionText(), MAX_TEXT));
        List<String> options = null;
        if (candidate.options() != null) {
            options = new ArrayList<>();
            for (String o : candidate.options()) {
                options.add(truncate(o, MAX_OPTION));
            }
        }
        map.put("options", options);
        map.put("answerIndex", candidate.answerIndex());
        map.put("imageTag", candidate.imageTag());
        map.put("rationale", truncate(candidate.rationale(), MAX_TEXT));
        return MAPPER.writeValueAsString(map);
    }

    /** 저장된 JSON 이 없거나 읽을 수 없으면 null. */
    static PipelineDtos.CandidateView fromJson(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            JsonNode n = MAPPER.readTree(json);
            List<String> options = null;
            if (n.path("options").isArray()) {
                options = new ArrayList<>();
                for (JsonNode o : n.path("options")) {
                    options.add(o.asString(""));
                }
            }
            JsonNode ai = n.path("answerIndex");
            return new PipelineDtos.CandidateView(
                    n.path("questionText").isNull() ? null : n.path("questionText").asString(null),
                    options,
                    ai.isNumber() ? ai.intValue() : null,
                    n.path("imageTag").isNull() ? null : n.path("imageTag").asString(null),
                    n.path("rationale").isNull() ? null : n.path("rationale").asString(null));
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return null;
        }
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }
}
