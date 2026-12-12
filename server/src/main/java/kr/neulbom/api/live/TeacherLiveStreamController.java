package kr.neulbom.api.live;

import jakarta.servlet.http.HttpServletResponse;
import java.util.LinkedHashMap;
import java.util.Map;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.auth.CurrentSession;
import kr.neulbom.api.classroom.ClassroomService;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.GlobalExceptionHandler;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * 교사: 실시간 교실 스트림(SSE).
 * <ul>
 *   <li>POST .../live/stream-ticket : 교사 JWT 로 30초짜리 일회용 티켓을 받습니다(본인 학급만, 아니면 404, 한도 초과 429).</li>
 *   <li>GET .../live/stream?ticket= : 티켓으로 인증합니다(보안 설정에서 이 경로만 열어 둠). 티켓이 없거나 만료·재사용·
 *       학급 불일치면 스트림을 열지 않고 401 JSON.</li>
 * </ul>
 */
@RestController
@RequestMapping("/api/teacher/classrooms/{classroomId}/live")
public class TeacherLiveStreamController {

    private final ClassroomService classroomService;
    private final StreamTicketService tickets;
    private final ClassroomStreamHub hub;

    public TeacherLiveStreamController(ClassroomService classroomService, StreamTicketService tickets,
            ClassroomStreamHub hub) {
        this.classroomService = classroomService;
        this.tickets = tickets;
        this.hub = hub;
    }

    @PostMapping("/stream-ticket")
    public Map<String, Object> ticket(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId) {
        classroomService.getMine(me.id(), classroomId); // 남의 학급이면 404
        String ticket = tickets.issue(me.id(), CurrentSession.sid(), classroomId);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ticket", ticket);
        body.put("expiresInSeconds", StreamTicketService.TTL_SECONDS);
        return body;
    }

    @GetMapping("/stream")
    public SseEmitter stream(@PathVariable long classroomId, @RequestParam(required = false) String ticket,
            HttpServletResponse response) {
        StreamTicketService.Grant grant = tickets.consume(ticket, classroomId).orElseThrow(TicketRejected::new);
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.setHeader("X-Accel-Buffering", "no");
        return hub.open(grant);
    }

    /** 티켓이 맞지 않음. EventSource 가 Accept: text/event-stream 만 보내도 JSON 으로 답하도록 Content-Type 을 직접 정합니다. */
    static final class TicketRejected extends RuntimeException {
        TicketRejected() {
            super(ErrorCode.STREAM_TICKET_INVALID.defaultMessage(), null, false, false);
        }
    }

    @ExceptionHandler(TicketRejected.class)
    ResponseEntity<ProblemDetail> onTicketRejected() {
        return ResponseEntity.status(ErrorCode.STREAM_TICKET_INVALID.status())
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(GlobalExceptionHandler.problem(ErrorCode.STREAM_TICKET_INVALID));
    }
}
