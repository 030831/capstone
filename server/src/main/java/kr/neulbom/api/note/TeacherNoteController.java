package kr.neulbom.api.note;

import java.time.LocalDate;
import java.util.List;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.note.NoteDtos.CreateNoteRequest;
import kr.neulbom.api.note.NoteDtos.NoteResponse;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 학생 관찰 한 줄 메모(쓰기·목록·삭제). */
@RestController
public class TeacherNoteController {

    private final ObservationNoteService service;

    public TeacherNoteController(ObservationNoteService service) {
        this.service = service;
    }

    @PostMapping("/api/teacher/students/{studentId}/notes")
    @ResponseStatus(HttpStatus.CREATED)
    public NoteResponse create(@CurrentPrincipal AuthPrincipal me, @PathVariable long studentId,
            @RequestBody CreateNoteRequest req) {
        return service.create(me.id(), studentId, req);
    }

    @GetMapping("/api/teacher/students/{studentId}/notes")
    public List<NoteResponse> list(@CurrentPrincipal AuthPrincipal me, @PathVariable long studentId,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.list(me.id(), studentId, limit, from, to);
    }

    @DeleteMapping("/api/teacher/notes/{noteId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@CurrentPrincipal AuthPrincipal me, @PathVariable long noteId) {
        service.delete(me.id(), noteId);
    }
}
