package kr.neulbom.api.learning;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import kr.neulbom.api.item.ErrorReason;
import kr.neulbom.api.item.ErrorReasonRules;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemBlank;
import kr.neulbom.api.item.ItemSet;
import kr.neulbom.api.item.Unit;
import kr.neulbom.api.item.ItemDtos.UnitView;

/**
 * 활동·회차·채점 API 의 요청/응답 모양.
 * <p><b>학생용 응답(Student... , SubmitResponse)에는 정답(answer)과 틀린 보기의 가능한 이유(error_code)를 절대 넣지 않습니다.</b>
 * 빈칸은 보기 값만 보냅니다. 교사용 응답은 예외입니다.
 */
public final class LearningDtos {

    private LearningDtos() {
    }

    // ---------- 교사 ----------

    public record AssignRequest(@NotNull Long itemSetId, @NotEmpty List<@NotNull Long> studentIds) {
    }

    /** created = 새로 준 활동, skippedStudentIds = 이미 같은 묶음을 받아서 건너뛴 학생. */
    public record AssignResponse(List<AssignmentResponse> created, List<Long> skippedStudentIds) {
    }

    public record AssignmentResponse(long id, long classroomId, long studentId, String studentAlias, long itemSetId,
            String itemSetCode, AssignmentStatus status, Instant createdAt, List<SessionBrief> sessions) {
    }

    /** 활동 목록에서 회차를 찾아 들어갈 수 있도록 붙이는 간단한 회차 정보. */
    public record SessionBrief(long id, Medium medium, SessionStatus status, SelfReport selfReport, Instant startedAt,
            Instant completedAt) {

        static SessionBrief from(AttemptSession s) {
            return new SessionBrief(s.getId(), s.getMedium(), s.getStatus(), s.getSelfReport(), s.getStartedAt(),
                    s.getCompletedAt());
        }
    }

    /**
     * 교사가 보는 회차 결과. classroomId 와 itemSet(묶음 정보)은 화면이 위치 표시와 묶음 이름을 만드는 데 씁니다.
     */
    public record SessionDetailResponse(long sessionId, long assignmentId, long classroomId, long studentId,
            String studentAlias, String itemSetCode, ItemSetBrief itemSet, Medium medium, SessionStatus status,
            SelfReport selfReport, Instant startedAt, Instant completedAt, List<ItemResultRow> items) {
    }

    /** 교사용 묶음 정보: 묶음(가~마)의 번호·장소·제목, 단(없으면 null), 변형(한 번 더) 여부. */
    public record ItemSetBrief(long id, String code, Integer dan, boolean variant, String unitLabel, String unitPlace,
            String unitTitle) {

        static ItemSetBrief from(ItemSet set) {
            Unit u = set.getUnit();
            return new ItemSetBrief(set.getId(), set.getCode(), set.getDan(), set.isVariant(), u.getLabel(), u.getPlace(),
                    u.getTitle());
        }
    }

    /**
     * 교사가 보는 문항별 결과 한 줄(교사용이므로 빈칸별 정답과 가능한 이유가 들어 있습니다).
     * <ul>
     *   <li>wrongCount, tapCount, hintOpened: 태블릿(WEB) 회차에서만 값이 있습니다. 종이(PAPER) 회차에서는
     *       "해당 없음"이므로 0 과 구분되게 null 입니다.</li>
     *   <li>supportLevel, observedAt: 교사가 기록한 사람의 도움. 화면 도움말(hintOpened)과 다른 정보입니다.</li>
     *   <li>wrongChoices: WEB 회차에서 틀리게 고른 값(낸 순서, 같은 값을 두 번 냈으면 두 번). PAPER 회차면 null.</li>
     *   <li>paperAnswers: PAPER 회차에서 교사가 옮겨 적은 빈칸별 값. 아직 입력하지 않았으면 빈 목록. WEB 회차면 null.</li>
     *   <li>kind, form, perGroup, groupCount: 문항 종류(count·mul·build·table), 식 모양(build 문항의 add/mul),
     *       한 묶음의 수, 묶음 수. 화면이 정답을 "2 × 3 = 6"처럼 식으로 보여 주는 데 씁니다(교사용).</li>
     *   <li>picture: 학생이 본 것과 같은 그림을 교사 화면이 그리는 데 필요한 값(그림 종류, 물건, 수, 번호 방식).</li>
     *   <li>attempts: WEB 회차에서 이 문항에 낸 답 전부(맞은 답 포함, 낸 순서 그대로). PAPER 회차면 null.</li>
     *   <li>factId, role: 생활·안전 문항만 값이 있습니다(공식 근거 번호, 이 문제에서 하는 일). 수학 문항이면 null.</li>
     *   <li>선택형(생활·안전) 문항: blanks 의 answer 와 attempts·wrongChoices 의 value 는 보기 번호(0부터), 보기 문장은
     *       각각 blanks.optionLabels, attempts·wrongChoices·paperAnswers 의 optionLabel 에 있습니다.
     *       종이에 적는 값(paperAnswers.writtenValue)만 사람이 읽는 번호(1부터)입니다.</li>
     * </ul>
     */
    public record ItemResultRow(long itemId, int seq, String label, String text, String kind, String form,
            int perGroup, int groupCount, ItemResultStatus status, int currentBlank, Integer wrongCount, Integer tapCount, Boolean hintOpened, SupportLevel supportLevel,
            Instant observedAt, List<BlankAnswer> blanks, List<WrongChoice> wrongChoices,
            List<PaperBlankAnswer> paperAnswers, Picture picture, List<Attempt> attempts, String factId, String role) {

        /**
         * @param r            문항 결과
         * @param submissions  이 문항 결과의 제출 기록(들어온 순서). 종이 회차면 빈 목록
         * @param paperAnswers 이 문항 결과의 종이 값(빈칸 순서). 태블릿 회차면 빈 목록
         */
        static ItemResultRow from(ItemResult r, List<Submission> submissions, List<PaperAnswer> paperAnswers) {
            Item item = r.getItem();
            boolean paper = r.getSession().isPaper();
            List<BlankAnswer> blanks = item.getBlanks().stream().map(BlankAnswer::from).toList();

            List<WrongChoice> wrongChoices = null;
            List<PaperBlankAnswer> paperRows = null;
            List<Attempt> attempts = null;
            if (paper) {
                paperRows = paperAnswers.stream()
                        .map(a -> PaperBlankAnswer.from(a, item.blankAt(a.getBlankSeq())))
                        .toList();
            } else {
                wrongChoices = submissions.stream()
                        .filter(s -> !s.isCorrect())
                        .map(s -> new WrongChoice(s.getBlankSeq(), s.getChosenValue(),
                                ReasonView.listFor(item.blankAt(s.getBlankSeq()), s.getChosenValue()),
                                optionLabelOf(item.blankAt(s.getBlankSeq()), s.getChosenValue())))
                        .toList();
                attempts = submissions.stream()
                        .map(s -> Attempt.from(s, item.blankAt(s.getBlankSeq())))
                        .toList();
            }

            return new ItemResultRow(item.getId(), item.getSeq(), item.getLabel(), item.getText(), item.getKind(),
                    item.getForm(), item.getPerGroup(), item.getGroupCount(), r.getStatus(), r.getCurrentBlank(),
                    paper ? null : r.getWrongCount(),
                    paper ? null : r.getTapCount(),
                    paper ? null : r.isHintOpened(),
                    r.getSupportLevel(), r.getObservedAt(), blanks, wrongChoices, paperRows, Picture.of(item),
                    attempts, item.isSafety() ? item.getFactId() : null, item.isSafety() ? item.getRole() : null);
        }
    }

    /** 선택형 빈칸에서 고른 보기 번호(0부터)의 보기 문장. 선택형이 아니거나 문장이 없으면 null. */
    static String optionLabelOf(ItemBlank blank, int index) {
        return blank == null ? null : blank.optionLabelAt(index);
    }

    /**
     * 태블릿 회차에서 낸 답 한 번(교사용). 화면이 "10 → 14 → 12 ✓"처럼 낸 순서를 그대로 보여 주는 데 씁니다.
     *
     * @param blankSeq    빈칸 번호(0부터)
     * @param value       낸 값(선택형 문항이면 고른 보기 번호, 0부터)
     * @param correct     맞았는지
     * @param submittedAt 서버가 받은 시각
     * @param optionLabel 선택형 문항이면 고른 보기 문장, 아니면 null
     */
    public record Attempt(int blankSeq, int value, boolean correct, Instant submittedAt, String optionLabel) {

        static Attempt from(Submission s, ItemBlank blank) {
            return new Attempt(s.getBlankSeq(), s.getChosenValue(), s.isCorrect(), s.getSubmittedAt(),
                    optionLabelOf(blank, s.getChosenValue()));
        }
    }

    /**
     * 교사용 빈칸: 번호, 자리(m/g/b/c), 정답.
     * 선택형(자리 c)이면 answer 는 정답 보기 번호(0부터), optionLabels 는 보기 문장 목록(보기 순서). 수학이면 optionLabels 는 null.
     */
    public record BlankAnswer(int seq, String slot, int answer, List<String> optionLabels) {

        static BlankAnswer from(ItemBlank blank) {
            return new BlankAnswer(blank.getSeq(), blank.getSlot(), blank.getAnswer(),
                    blank.isChoice() ? blank.optionLabelsOrNull() : null);
        }
    }

    /** 틀린 값의 가능한 이유 하나. code 는 {@link ErrorReason} 이름, description 은 교사에게 보여 줄 설명. */
    public record ReasonView(String code, String description) {

        /**
         * 그 빈칸에 값 v 가 나올 수 있는 이유 전부(우선순위 순, 첫 번째가 대표).
         * 종이에 적은 값은 보기에 없는 수일 수 있으므로 저장된 error_code 가 아니라 규칙 함수로 그 자리에서 계산합니다.
         * 태블릿에서 고른 값도 같은 함수를 써서, 두 회차의 이유가 같은 기준으로 나오게 합니다.
         */
        static List<ReasonView> listFor(ItemBlank blank, int v) {
            return ErrorReasonRules.reasonsFor(blank, v).stream()
                    .map(r -> new ReasonView(r.name(), r.description()))
                    .toList();
        }
    }

    /** 태블릿 회차에서 틀리게 고른 값 하나. 선택형 문항이면 value 는 보기 번호(0부터), optionLabel 은 그 보기 문장(아니면 null). */
    public record WrongChoice(int blankSeq, int value, List<ReasonView> reasons, String optionLabel) {
    }

    /**
     * 종이 회차에서 옮겨 적은 빈칸 하나. 틀린 값에만 reasons 가 들어 있습니다(맞았거나 적지 않았으면 빈 목록).
     * 선택형 문항이면 writtenValue 는 종이에 적은 보기 번호(1부터)이고 optionLabel 은 그 번호의 보기 문장입니다(아니면 null).
     */
    public record PaperBlankAnswer(int blankSeq, Integer writtenValue, boolean correct, List<ReasonView> reasons,
            String optionLabel) {

        static PaperBlankAnswer from(PaperAnswer a, ItemBlank blank) {
            Integer written = a.getWrittenValue();
            boolean wrongValue = written != null && !a.isCorrect();
            boolean choice = blank != null && blank.isChoice();
            // 선택형은 종이 값이 1부터 번호라 한 칸 줄여 보기 번호(0부터)로 바꿔서 이유·보기 문장을 찾습니다.
            Integer index = written == null ? null : (choice ? written - 1 : written);
            List<ReasonView> reasons = wrongValue ? ReasonView.listFor(blank, index) : List.of();
            String label = (choice && index != null) ? optionLabelOf(blank, index) : null;
            return new PaperBlankAnswer(a.getBlankSeq(), written, a.isCorrect(), reasons, label);
        }
    }

    /**
     * 학생의 회차 목록 한 줄.
     * wrongCountTotal(틀린 횟수 합계)과 hintOpenedItemCount(화면 도움말이 열린 문항 수)는 WEB 회차에서만 값이 있고 PAPER 회차는 null.
     * itemSet 은 묶음 정보, items 는 문항 순서대로의 도장 정보(교사 화면의 기록 격자 한 줄)입니다.
     */
    public record StudentSessionSummary(long sessionId, long assignmentId, String itemSetCode, Medium medium,
            SessionStatus status, SelfReport selfReport, Instant startedAt, Instant completedAt, int itemCount,
            int correctItemCount, SupportCounts supportCounts, Integer wrongCountTotal, Integer hintOpenedItemCount,
            ItemSetBrief itemSet, List<ItemStamp> items) {

        /** @param results 이 회차의 문항 결과 전부 */
        static StudentSessionSummary from(AttemptSession s, List<ItemResult> results) {
            int correct = (int) results.stream().filter(ItemResult::isCorrect).count();
            Integer wrongTotal = null;
            Integer hintItems = null;
            if (!s.isPaper()) {
                wrongTotal = results.stream().mapToInt(ItemResult::getWrongCount).sum();
                hintItems = (int) results.stream().filter(ItemResult::isHintOpened).count();
            }
            List<ItemStamp> stamps = results.stream()
                    .sorted(Comparator.comparingInt((ItemResult r) -> r.getItem().getSeq()))
                    .map(ItemStamp::from)
                    .toList();
            return new StudentSessionSummary(s.getId(), s.getAssignment().getId(), s.getItemSet().getCode(),
                    s.getMedium(), s.getStatus(), s.getSelfReport(), s.getStartedAt(), s.getCompletedAt(),
                    results.size(), correct, SupportCounts.of(results), wrongTotal, hintItems,
                    ItemSetBrief.from(s.getItemSet()), stamps);
        }
    }

    /**
     * 문항 하나의 도장 정보(교사용): 결과(status), 사람의 도움(supportLevel), 화면 도움말(hintOpened, 종이 회차면 null).
     * 교사 화면은 이 값으로 도장(모양 = 사람의 도움, 채움 = 결과, 점 = 화면 도움말)을 그립니다.
     */
    public record ItemStamp(long itemId, int seq, String label, ItemResultStatus status, SupportLevel supportLevel,
            Boolean hintOpened) {

        static ItemStamp from(ItemResult r) {
            Item item = r.getItem();
            return new ItemStamp(item.getId(), item.getSeq(), item.getLabel(), r.getStatus(), r.getSupportLevel(),
                    r.getSession().isPaper() ? null : r.isHintOpened());
        }
    }

    /** 관찰 기록별 문항 수. notObserved 는 "기록 없음"이고 혼자 푼 것으로 세지 않습니다. */
    public record SupportCounts(int independent, int verbal, int modeled, int notObserved) {

        static SupportCounts of(List<ItemResult> results) {
            return new SupportCounts(count(results, SupportLevel.INDEPENDENT), count(results, SupportLevel.VERBAL),
                    count(results, SupportLevel.MODELED), count(results, SupportLevel.NOT_OBSERVED));
        }

        private static int count(List<ItemResult> results, SupportLevel level) {
            return (int) results.stream().filter(r -> r.getSupportLevel() == level).count();
        }
    }

    /** 종이에 적은 값: 빈칸 순서대로, 적지 않은 빈칸은 null. 개수는 문항의 빈칸 수와 같아야 합니다(서비스에서 검사). */
    public record PaperAnswerRequest(@NotNull List<@Min(0) @Max(9999) Integer> values) {
    }

    public record SupportLevelRequest(@NotNull SupportLevel supportLevel) {
    }

    // ---------- 학생 ----------

    /** title 은 교사가 붙인 맞춤 세트 이름(없으면 null). 정답 단서는 들어 있지 않습니다. */
    public record StudentAssignmentResponse(long assignmentId, long itemSetId, String itemSetCode, Integer dan,
            boolean variant, long itemCount, AssignmentStatus status, UnitView unit, String title) {
    }

    /**
     * 회차 시작(또는 이어 하기) 응답: 회차 정보 + 학생용 문항 목록 + 문항별 현재 결과.
     * dan(곱셈구구 단, 없으면 null)과 variant(다른 수로 한 번 더)는 화면 머리글에 씁니다.
     */
    public record StudentSessionResponse(long sessionId, long assignmentId, String itemSetCode, Integer dan,
            boolean variant, Medium medium, SessionStatus status, Instant startedAt, UnitView unit,
            List<StudentItemView> items, List<ItemProgress> results) {
    }

    /** 학생용 문항. 정답 없음. role(도입·전개 등)은 화면이 "이 문제에서 하는 일" 꼬리표를 붙이는 데 씁니다. */
    public record StudentItemView(long itemId, int seq, String label, String kind, String form, String role,
            String text, Picture picture, List<BlankView> blanks,
            @JsonInclude(JsonInclude.Include.NON_NULL) String factId) {

        static StudentItemView from(Item item) {
            Picture picture = Picture.of(item);
            List<BlankView> blanks = item.getBlanks().stream().map(BlankView::from).toList();
            return new StudentItemView(item.getId(), item.getSeq(), item.getLabel(), item.getKind(), item.getForm(),
                    item.getRole(), item.getText(), picture, blanks, item.getFactId());
        }
    }

    /**
     * 화면이 그림을 그리는 데 필요한 값: 묶음 그림(pic), 물건(obj), 한 묶음의 수, 묶음 수, 번호 표시 방식(handle).
     * 지금 화면(ws5)도 이 값으로 그림을 그리며, 문항 글(text)에도 같은 수가 적혀 있습니다.
     */
    public record Picture(String pic, String obj, int perGroup, int groupCount, boolean handle) {

        static Picture of(Item item) {
            return new Picture(item.getPic(), item.getObj(), item.getPerGroup(), item.getGroupCount(), item.isHandle());
        }
    }

    /** 학생용 빈칸: 번호, 식에서의 자리(m/g/b/c), 보기 값(생활·안전 문항이면 보기 문구 목록 포함). 정답은 없습니다. */
    public record BlankView(int seq, String slot, List<Integer> options,
            @JsonInclude(JsonInclude.Include.NON_NULL) List<String> optionLabels) {

        static BlankView from(ItemBlank blank) {
            return new BlankView(blank.getSeq(), blank.getSlot(), blank.optionValues(), blank.optionLabelsOrNull());
        }
    }

    /**
     * 문항별 현재 결과(학생용). 창을 닫았다 다시 열어도 화면을 그대로 되살릴 수 있게 두 값을 함께 보냅니다.
     * <ul>
     *   <li>solvedValues: 이미 맞힌 빈칸에 학생이 낸 값(빈칸 순서대로). 학생이 스스로 맞힌 값이므로 정답 노출이 아닙니다.</li>
     *   <li>triedValues: 지금 풀 빈칸에서 이미 틀린 값(낸 순서, 같은 값은 한 번만). 화면이 그 보기를 못 누르게 합니다.</li>
     * </ul>
     * 둘 다 제출 기록(submissions)에서 계산합니다. 아직 맞히지 않은 빈칸의 정답은 어디에도 들어가지 않습니다.
     */
    public record ItemProgress(long itemId, ItemResultStatus status, int currentBlank, int wrongCount, int tapCount,
            boolean hintOpened, List<Integer> solvedValues, List<Integer> triedValues) {

        /**
         * @param r       문항 결과(요약)
         * @param history 이 문항 결과의 제출 기록(들어온 순서)
         */
        static ItemProgress from(ItemResult r, List<Submission> history) {
            // 맞힌 제출만 골라 빈칸 순서로 늘어놓습니다. 빈칸 하나는 한 번만 맞힐 수 있으므로 빈칸마다 값이 하나입니다.
            List<Integer> solved = history.stream()
                    .filter(Submission::isCorrect)
                    .sorted(Comparator.comparingInt(Submission::getBlankSeq))
                    .map(Submission::getChosenValue)
                    .toList();
            // 지금 풀 빈칸에서 틀린 값만. 문항을 다 맞혔으면 막을 보기가 없으므로 빈 목록입니다.
            List<Integer> tried = r.isCorrect() ? List.of() : history.stream()
                    .filter(s -> !s.isCorrect() && s.getBlankSeq() == r.getCurrentBlank())
                    .map(Submission::getChosenValue)
                    .distinct()
                    .toList();
            return new ItemProgress(r.getItem().getId(), r.getStatus(), r.getCurrentBlank(), r.getWrongCount(),
                    r.getTapCount(), r.isHintOpened(), solved, tried);
        }
    }

    public record SubmitRequest(
            @NotNull @Min(0) Integer blankSeq,
            @NotNull Integer value,
            @NotNull @Min(0) Integer tapCount,
            @NotBlank @Size(max = 40) String clientRequestId) {
    }

    /** 채점 응답. 틀렸을 때도 정답은 알려 주지 않습니다. */
    public record SubmitResponse(boolean correct, ItemResultStatus itemStatus, int currentBlank, int wrongCount,
            boolean hintOpened, String hint) {

        static SubmitResponse from(GradingRules.Outcome o) {
            return new SubmitResponse(o.correct(), o.itemStatus(), o.currentBlank(), o.wrongCount(), o.hintOpened(),
                    o.hint());
        }
    }

    /** selfReport 는 고르지 않아도 됩니다(null). */
    public record CompleteRequest(SelfReport selfReport) {
    }

    public record CompleteResponse(long sessionId, SessionStatus status, SelfReport selfReport, Instant completedAt) {
    }
}
