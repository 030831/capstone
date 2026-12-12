package kr.neulbom.api.learning;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import kr.neulbom.api.item.ErrorReasonRules;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemBlank;
import kr.neulbom.api.learning.SessionRecord.ItemRecord;
import kr.neulbom.api.learning.SessionRecord.WrongValue;
import kr.neulbom.api.learning.SummaryDtos.SummaryResponse;
import kr.neulbom.api.learning.SummaryDtos.SummarySentence;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사: 회차 요약. DB 에서 회차의 기록을 읽어 {@link SessionRecord} 로 옮기고, {@link SummaryWriter} 로 문장을 만든 뒤
 * {@link SummaryChecker} 로 수를 대조해서 맞는 문장만 내보냅니다. 교사 본인 학급의 회차가 아니면 404 입니다.
 */
@Service
@Transactional(readOnly = true)
public class SessionSummaryService {

    private static final Logger log = LoggerFactory.getLogger(SessionSummaryService.class);

    private final TeacherLearningService learningService;
    private final ItemResultRepository itemResultRepository;
    private final SubmissionRepository submissionRepository;
    private final PaperAnswerRepository paperAnswerRepository;

    public SessionSummaryService(TeacherLearningService learningService, ItemResultRepository itemResultRepository,
            SubmissionRepository submissionRepository, PaperAnswerRepository paperAnswerRepository) {
        this.learningService = learningService;
        this.itemResultRepository = itemResultRepository;
        this.submissionRepository = submissionRepository;
        this.paperAnswerRepository = paperAnswerRepository;
    }

    public SummaryResponse summary(long teacherId, long sessionId) {
        AttemptSession session = learningService.findTeacherSession(teacherId, sessionId);
        SessionRecord record = recordOf(session);
        SummaryWriter.Summary summary = SummaryWriter.write(record);

        // 내보내기 전에 모든 문장의 수를 기록과 다시 대조합니다. 어긋난 문장은 빼고 로그에 남깁니다.
        // (지금은 규칙이 만든 문장이라 어긋날 일이 없지만, 나중에 AI 가 문장을 다듬을 때도 같은 대조기를 거치게 하려는 자리입니다.)
        List<SummarySentence> checked = new ArrayList<>();
        for (SummarySentence sentence : summary.sentences()) {
            SummaryChecker.Result result = SummaryChecker.check(sentence, record);
            if (result.ok()) {
                checked.add(sentence);
            } else {
                log.warn("요약 문장을 뺐습니다(회차 {}): \"{}\" — {}", sessionId, sentence.text(), result.problem());
            }
        }
        return new SummaryResponse(session.getId(), session.getMedium(), session.getStatus(), summary.facts(), checked,
                SummaryDtos.NOTICE);
    }

    /** DB 의 회차 기록을 요약 규칙이 읽는 모양으로 옮깁니다. */
    SessionRecord recordOf(AttemptSession session) {
        long sessionId = session.getId();
        Map<Long, List<Submission>> submissionsByResult = submissionRepository
                .findByItemResult_Session_IdOrderByIdAsc(sessionId).stream()
                .collect(Collectors.groupingBy(s -> s.getItemResult().getId()));
        Map<Long, List<PaperAnswer>> paperByResult = paperAnswerRepository
                .findByItemResult_Session_IdOrderByBlankSeqAsc(sessionId).stream()
                .collect(Collectors.groupingBy(a -> a.getItemResult().getId()));

        List<ItemRecord> items = new ArrayList<>();
        for (ItemResult r : itemResultRepository.findBySessionIdOrderByItemSeqAsc(sessionId)) {
            Item item = r.getItem();
            List<WrongValue> wrong = new ArrayList<>();
            boolean paperWritten = false;
            if (session.isPaper()) {
                for (PaperAnswer a : paperByResult.getOrDefault(r.getId(), List.of())) {
                    if (a.getWrittenValue() == null) {
                        continue;
                    }
                    paperWritten = true;
                    if (!a.isCorrect()) {
                        ItemBlank blank = item.blankAt(a.getBlankSeq());
                        // 선택형은 종이에 보기 번호를 1부터 적으므로, 기록에는 태블릿과 같은 보기 번호(0부터)로 넣습니다.
                        int value = (blank != null && blank.isChoice()) ? a.getWrittenValue() - 1 : a.getWrittenValue();
                        wrong.add(new WrongValue(value, ErrorReasonRules.reasonsFor(blank, value)));
                    }
                }
            } else {
                for (Submission s : submissionsByResult.getOrDefault(r.getId(), List.of())) {
                    if (!s.isCorrect()) {
                        wrong.add(new WrongValue(s.getChosenValue(),
                                ErrorReasonRules.reasonsFor(item.blankAt(s.getBlankSeq()), s.getChosenValue())));
                    }
                }
            }
            items.add(new ItemRecord(item.getSeq(), item.getLabel(), r.getStatus(), r.getSupportLevel(),
                    r.getWrongCount(), r.getTapCount(), r.isHintOpened(), paperWritten, wrong,
                    choiceLabelsOf(item)));
        }
        return new SessionRecord(sessionId, session.getMedium(), session.getStatus(), session.getSelfReport(), items);
    }

    /** 선택형(생활·안전) 문항의 보기 문장 목록. 선택형 빈칸이 없는 수학 문항이면 빈 목록. */
    private static List<String> choiceLabelsOf(Item item) {
        return item.getBlanks().stream().filter(ItemBlank::isChoice).findFirst().map(ItemBlank::choiceLabels)
                .orElse(List.of());
    }
}
