package kr.neulbom.api.note;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import kr.neulbom.api.classroom.Student;
import kr.neulbom.api.classroom.StudentRepository;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemRepository;
import kr.neulbom.api.learning.AttemptSession;
import kr.neulbom.api.learning.AttemptSessionRepository;
import kr.neulbom.api.live.ClassroomEventPublisher;
import kr.neulbom.api.live.ClassroomEventType;
import kr.neulbom.api.note.NoteDtos.CreateNoteRequest;
import kr.neulbom.api.note.NoteDtos.NoteResponse;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 교사의 관찰 한 줄 메모. 교사 본인 학급의 학생·본인이 쓴 메모가 아니면 모두 404 입니다. */
@Service
@Transactional
public class ObservationNoteService {

    static final int MAX_TEXT = 200;

    private final ObservationNoteRepository noteRepository;
    private final StudentRepository studentRepository;
    private final AttemptSessionRepository sessionRepository;
    private final ItemRepository itemRepository;
    private final ClassroomEventPublisher events;
    private final Clock clock;

    public ObservationNoteService(ObservationNoteRepository noteRepository, StudentRepository studentRepository,
            AttemptSessionRepository sessionRepository, ItemRepository itemRepository, ClassroomEventPublisher events,
            Clock clock) {
        this.noteRepository = noteRepository;
        this.studentRepository = studentRepository;
        this.sessionRepository = sessionRepository;
        this.itemRepository = itemRepository;
        this.events = events;
        this.clock = clock;
    }

    public NoteResponse create(long teacherId, long studentId, CreateNoteRequest req) {
        Student student = ownedStudent(teacherId, studentId);
        String text = req == null || req.text() == null ? "" : req.text().strip();
        if (text.isEmpty() || text.length() > MAX_TEXT) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "메모는 1자 이상 200자 이하로 적어 주세요.");
        }
        Long sessionId = req.sessionId();
        Long itemId = req.itemId();
        if (itemId != null && sessionId == null) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "문항을 고르려면 회차도 함께 정해 주세요.");
        }
        String itemLabel = null;
        if (sessionId != null) {
            AttemptSession session = sessionRepository.findByIdAndStudentId(sessionId, studentId)
                    .orElseThrow(() -> new NeulbomException(ErrorCode.SESSION_NOT_FOUND));
            if (itemId != null) {
                Item item = itemRepository.findById(itemId)
                        .filter(i -> i.getItemSet().getId().equals(session.getItemSet().getId()))
                        .orElseThrow(() -> new NeulbomException(ErrorCode.ITEM_NOT_FOUND));
                itemLabel = item.getLabel();
            }
        }
        Instant now = clock.instant();
        ObservationNote saved = noteRepository.save(new ObservationNote(teacherId, studentId, sessionId, itemId, text, now));
        events.publish(ClassroomEventType.NOTE_ADDED, student.getClassroom().getId(), studentId, sessionId, itemId);
        return new NoteResponse(saved.getId(), studentId, sessionId, itemId, itemLabel, text, saved.getCreatedAt());
    }

    /** 최신순. limit 1~100(기본 20), from·to 는 서울 날짜(양 끝 날짜 포함). */
    @Transactional(readOnly = true)
    public List<NoteResponse> list(long teacherId, long studentId, int limit, LocalDate from, LocalDate to) {
        ownedStudent(teacherId, studentId);
        if (limit < 1 || limit > 100) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "limit 은 1 이상 100 이하입니다.");
        }
        if (from != null && to != null && to.isBefore(from)) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "끝 날짜가 시작 날짜보다 앞입니다.");
        }
        ZoneId zone = clock.getZone();
        Instant fromAt = from == null ? Instant.parse("2000-01-01T00:00:00Z") : from.atStartOfDay(zone).toInstant();
        Instant toAt = to == null ? Instant.parse("2999-01-01T00:00:00Z") : to.plusDays(1).atStartOfDay(zone).toInstant();
        List<ObservationNote> notes = noteRepository.findRecent(studentId, fromAt, toAt, PageRequest.of(0, limit));
        Map<Long, String> labels = new HashMap<>();
        return notes.stream().map(n -> toResponse(n, labels)).toList();
    }

    /** 작성한 교사 본인의 메모만 지웁니다(소프트 삭제). */
    public void delete(long teacherId, long noteId) {
        ObservationNote note = noteRepository.findByIdAndTeacherIdAndDeletedAtIsNull(noteId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.NOTE_NOT_FOUND));
        note.softDelete(clock.instant());
    }

    private NoteResponse toResponse(ObservationNote n, Map<Long, String> labelCache) {
        String label = null;
        if (n.getItemId() != null) {
            label = labelCache.computeIfAbsent(n.getItemId(),
                    id -> itemRepository.findById(id).map(Item::getLabel).orElse(""));
            if (label.isEmpty()) {
                label = null;
            }
        }
        return new NoteResponse(n.getId(), n.getStudentId(), n.getSessionId(), n.getItemId(), label, n.getNote(),
                n.getCreatedAt());
    }

    private Student ownedStudent(long teacherId, long studentId) {
        return studentRepository.findByIdAndClassroom_Teacher_Id(studentId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.STUDENT_NOT_FOUND));
    }
}
