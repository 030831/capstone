package kr.neulbom.api.pipeline;

import java.util.List;
import kr.neulbom.api.pipeline.CandidateGenerator.RetryFeedback;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;

/**
 * 문항 생성 프롬프트. 실험 폴더 {@code prompts.mjs} 의 buildGeneratorSystemPrompt / buildGeneratorUserPrompt 를
 * 옮긴 것입니다. 고장을 유도하는 문구는 넣지 않습니다(실제 문항 제작 프롬프트).
 *
 * <p><b>실험 폴더와 달라진 점(P4, 2026-12-10):</b> 보기 길이·끝맺음 균형 규칙({@link #OPTION_BALANCE_RULES})을
 * 시스템 프롬프트와 사용자 프롬프트에 더했습니다(오답도 정답과 비슷한 글자 수 ±40% 이내, 모든 보기를 "~한다." 꼴로,
 * 정답만 길거나 자세하지 않게). 실험 폴더의 {@code prompts.mjs} 와 {@code RESULTS.md} 는 바꾸지 않았으므로,
 * <b>RESULTS.md 의 Hold-out 수치는 이 규칙이 들어가기 전 프롬프트로 측정한 값입니다.</b>
 */
final class GeneratorPrompts {

    /** 보기 길이·끝맺음 균형 규칙(정답이 길이나 말투로 티 나지 않게). 실험 폴더 prompts.mjs 에는 없는 줄입니다. */
    static final String OPTION_BALANCE_RULES = String.join("\n",
            "[보기 균형 규칙]",
            "- 오답 보기도 정답 보기와 비슷한 글자 수(정답 글자 수의 ±40% 이내)로 쓰세요.",
            "- 정답 보기만 길거나 자세하게 쓰지 마세요. 오답도 상황과 행동이 드러나는 완전한 문장으로 쓰세요.",
            "- 모든 보기의 문장 끝을 같게 맞추세요: 모두 \"~한다.\" 꼴(예: \"계단으로 대피한다.\")로 끝냅니다.");

    static final String SYSTEM_PROMPT = String.join("\n",
            "당신은 지적·발달장애 학생을 위한 특수교육 생활·안전 문항 작성 AI입니다.",
            "반드시 제공된 공식 근거 사실만 바탕으로 정확하고 쉬운 한국어 3지선다 문항 1개를 JSON으로만 출력하세요.",
            OPTION_BALANCE_RULES,
            "설명 문장이나 마크다운 코드펜스 없이 순수 JSON 객체 하나만 출력하세요.",
            "출력 스키마:",
            "{",
            "  \"factId\": \"입력으로 받은 factId 그대로\",",
            "  \"questionText\": \"학생이 이해하기 쉬운 짧은 질문 1~2문장\",",
            "  \"options\": [\"보기1\", \"보기2\", \"보기3\"],",
            "  \"answerIndex\": 0,",
            "  \"imageTag\": \"문항 장면에 어울리는 그림 태그 이름\",",
            "  \"rationale\": \"공식 근거에 따른 정답 이유 1문장\"",
            "}");

    private GeneratorPrompts() {
    }

    static String userPrompt(FactSource fact, TaskType taskType, List<String> previousQuestionTexts,
            RetryFeedback feedback) {
        StringBuilder sb = new StringBuilder();
        sb.append("[공식 근거]\n");
        sb.append("- factId: ").append(fact.getFactId()).append('\n');
        sb.append("- 출처: ").append(fact.getSourceOrg()).append(" (").append(fact.getStandardCode()).append(")\n");
        sb.append("- 위험 주제(riskFlag): ").append(fact.getRiskFlag()).append('\n');
        sb.append("- 근거 내용: ").append(fact.getFactText()).append("\n\n");
        sb.append("[문항 유형] ").append(taskType.name()).append(" (").append(taskType.label()).append(")\n");
        sb.append(taskType.instruction()).append('\n');
        sb.append("오답 보기도 정답과 비슷한 글자 수(±40% 이내)와 같은 문장 끝(모두 \"~한다.\" 꼴)으로 쓰고, 정답만 길거나 자세하지 않게 하세요.\n\n");
        sb.append("[사용 가능한 그림 자산 목록]\n");
        sb.append(String.join(", ", fact.allowedImageTagList())).append('\n');
        sb.append("위 목록에서 문항 분위기와 장면에 맞는 imageTag 1개를 고르세요.");

        if (previousQuestionTexts != null && !previousQuestionTexts.isEmpty()) {
            sb.append("\n\n[같은 주제 직전 문항 — 표현이 겹치지 않게 새로 작성하세요]");
            int from = Math.max(0, previousQuestionTexts.size() - 2);
            List<String> recent = previousQuestionTexts.subList(from, previousQuestionTexts.size());
            for (int i = 0; i < recent.size(); i++) {
                sb.append('\n').append(i + 1).append(". ").append(recent.get(i));
            }
        }

        if (feedback != null) {
            sb.append("\n\n[이전 시도 검증 불합격 피드백 — 아래 문제를 반드시 해결해 새로 생성하세요]");
            sb.append("\n- 불합격 단계: ").append(feedback.stage());
            sb.append("\n- 불합격 코드: ").append(feedback.reasonCode());
            sb.append("\n- 상세 사유: ").append(feedback.detail());
            if (feedback.allowedImageTags() != null && !feedback.allowedImageTags().isEmpty()) {
                sb.append("\n- 이 근거(").append(fact.getFactId()).append(")에서 허용된 그림 태그: ")
                        .append(String.join(", ", feedback.allowedImageTags()));
            }
        }
        return sb.toString();
    }
}
