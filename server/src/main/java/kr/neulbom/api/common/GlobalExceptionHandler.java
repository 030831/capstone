package kr.neulbom.api.common;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * 모든 오류 응답을 RFC 9457 Problem Details(application/problem+json) 형식으로 맞춥니다.
 * <pre>{ "type": "urn:neulbom:error:SESSION_NOT_FOUND", "title": "Not Found", "status": 404, "detail": "...", "code": "SESSION_NOT_FOUND" }</pre>
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(NeulbomException.class)
    ResponseEntity<ProblemDetail> handleNeulbom(NeulbomException ex) {
        ProblemDetail problem = problem(ex.code());
        problem.setDetail(ex.getMessage()); // 기본 문장이거나, 서비스가 정한 안내 문장
        ex.properties().forEach(problem::setProperty);
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(ex.code().status());
        if (ex.retryAfterSeconds() != null) {
            // 429: 브라우저·화면이 언제 다시 시도할지 알 수 있게 Retry-After 헤더와 본문 속성을 같이 줍니다.
            problem.setProperty("retryAfterSeconds", ex.retryAfterSeconds());
            builder.header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.retryAfterSeconds()));
        }
        return builder.body(problem);
    }

    /** UNIQUE·FK 제약에 걸린 경우(서비스가 따로 처리하지 않은 나머지). */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail handleDataIntegrity(DataIntegrityViolationException ex) {
        log.warn("DB 제약 위반: {}", ex.getMostSpecificCause().getMessage());
        return problem(ErrorCode.CONFLICT);
    }

    @ExceptionHandler(Exception.class)
    ProblemDetail handleUnknown(Exception ex) {
        log.error("처리하지 못한 예외", ex);
        return problem(ErrorCode.INTERNAL_ERROR);
    }

    /**
     * @Valid 검사에 실패하면 어떤 칸이 틀렸는지 fieldErrors 로 알려 줍니다.
     * 모양: [{ "field": "email", "message": "..." }] (칸마다 첫 번째 오류 하나). P1 API 계약서의 형식입니다.
     */
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        Map<String, String> firstByField = new LinkedHashMap<>();
        for (FieldError fe : ex.getBindingResult().getFieldErrors()) {
            firstByField.putIfAbsent(fe.getField(), fe.getDefaultMessage());
        }
        List<Map<String, String>> fieldErrors = new ArrayList<>();
        firstByField.forEach((field, message) -> fieldErrors.add(Map.of("field", field, "message",
                message == null ? "입력값을 확인해 주세요." : message)));
        ProblemDetail problem = problem(ErrorCode.VALIDATION_FAILED);
        problem.setProperty("fieldErrors", fieldErrors);
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(problem);
    }

    public static ProblemDetail problem(ErrorCode code) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(code.status(), code.defaultMessage());
        problem.setType(URI.create("urn:neulbom:error:" + code.name()));
        problem.setTitle(code.status().getReasonPhrase());
        problem.setProperty("code", code.name());
        return problem;
    }
}
