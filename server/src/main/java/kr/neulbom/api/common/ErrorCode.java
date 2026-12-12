package kr.neulbom.api.common;

import org.springframework.http.HttpStatus;

/** API 오류 코드. 화면은 code 값으로 나눠 처리하고, 문장은 그대로 보여 줄 수 있는 한국어입니다. */
public enum ErrorCode {
    // 공통
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "입력값을 확인해 주세요."),
    CONFLICT(HttpStatus.CONFLICT, "요청이 현재 상태와 맞지 않습니다."),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "서버 오류가 발생했습니다."),

    // 인증
    INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "이메일 또는 비밀번호가 올바르지 않습니다."),
    INVALID_STUDENT_LOGIN(HttpStatus.UNAUTHORIZED, "학급 코드, 학생 또는 PIN 이 올바르지 않습니다."),
    TOO_MANY_LOGIN_ATTEMPTS(HttpStatus.TOO_MANY_REQUESTS, "로그인 시도가 너무 많습니다. 10분 뒤에 다시 해 주세요."),
    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요."),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다."),
    EMAIL_ALREADY_EXISTS(HttpStatus.CONFLICT, "이미 가입된 이메일입니다. 로그인하거나 다른 이메일을 쓰세요."),
    WEAK_PASSWORD(HttpStatus.BAD_REQUEST, "비밀번호가 규칙에 맞지 않습니다."),
    DEMO_LOGIN_DISABLED(HttpStatus.NOT_FOUND, "시연 계정 체험이 꺼져 있습니다."),
    REFRESH_INVALID(HttpStatus.UNAUTHORIZED, "로그인이 만료되었습니다. 다시 로그인해 주세요."),
    REFRESH_REUSED(HttpStatus.UNAUTHORIZED, "보안을 위해 이 기기의 로그인을 해제했습니다. 다시 로그인해 주세요."),
    AUTH_HEADER_REQUIRED(HttpStatus.FORBIDDEN, "요청을 확인할 수 없습니다. 화면을 새로 고친 뒤 다시 시도해 주세요."),
    CURRENT_PASSWORD_MISMATCH(HttpStatus.BAD_REQUEST, "현재 비밀번호가 올바르지 않습니다."),
    DEMO_ACCOUNT_PASSWORD_LOCKED(HttpStatus.FORBIDDEN, "시연 계정은 발표 시연에 쓰이므로 비밀번호를 바꿀 수 없습니다."),
    SESSION_DEVICE_NOT_FOUND(HttpStatus.NOT_FOUND, "로그인한 기기를 찾을 수 없습니다."),
    STREAM_TICKET_INVALID(HttpStatus.UNAUTHORIZED, "실시간 연결 허가가 없거나 만료되었습니다. 화면이 새로 연결합니다."),

    // 찾을 수 없음(권한이 없는 경우도 "없음"으로 답해서 다른 사람의 자료가 있는지조차 알리지 않습니다)
    CLASSROOM_NOT_FOUND(HttpStatus.NOT_FOUND, "학급을 찾을 수 없습니다."),
    STUDENT_NOT_FOUND(HttpStatus.NOT_FOUND, "학생을 찾을 수 없습니다."),
    ITEM_SET_NOT_FOUND(HttpStatus.NOT_FOUND, "문항 묶음을 찾을 수 없습니다."),
    ITEM_NOT_FOUND(HttpStatus.NOT_FOUND, "문항을 찾을 수 없습니다."),
    ASSIGNMENT_NOT_FOUND(HttpStatus.NOT_FOUND, "활동을 찾을 수 없습니다."),
    SESSION_NOT_FOUND(HttpStatus.NOT_FOUND, "회차를 찾을 수 없습니다."),
    NOTE_NOT_FOUND(HttpStatus.NOT_FOUND, "메모를 찾을 수 없습니다."),

    // 학급·학생
    ALIAS_ALREADY_EXISTS(HttpStatus.CONFLICT, "이 학급에 같은 가명의 학생이 있습니다."),
    AVATAR_INVALID(HttpStatus.BAD_REQUEST, "고를 수 없는 아바타입니다. 목록에 있는 아바타를 골라 주세요."),
    DEMO_CLASSROOM_PROTECTED(HttpStatus.CONFLICT,
            "시연반은 발표 안내와 맞추기 위해 이름과 입장 코드를 바꿀 수 없습니다. 새 학급을 만들어 시험해 보세요."),
    DEMO_STUDENT_PROTECTED(HttpStatus.CONFLICT,
            "시연반의 기본 학생은 발표 안내와 맞추기 위해 이름을 바꾸거나 보관할 수 없습니다. 새 학생을 추가해 시험해 보세요."),

    // 풀이
    ASSIGNMENT_CLOSED(HttpStatus.CONFLICT, "끝난 활동입니다."),
    SESSION_COMPLETED(HttpStatus.CONFLICT, "이미 끝난 회차입니다."),
    ITEM_ALREADY_CORRECT(HttpStatus.CONFLICT, "이미 맞힌 문항입니다."),
    WRONG_BLANK_ORDER(HttpStatus.CONFLICT, "빈칸은 순서대로 풀어야 합니다."),
    NOT_AN_OPTION(HttpStatus.BAD_REQUEST, "보기에 없는 값입니다."),
    CLIENT_REQUEST_ID_REUSED(HttpStatus.CONFLICT, "이미 다른 제출에 쓴 요청 번호입니다."),
    CONCURRENT_SUBMISSION(HttpStatus.CONFLICT, "다른 제출과 겹쳤습니다. 다시 보내 주세요."),

    // 종이 회차
    NOT_PAPER_SESSION(HttpStatus.CONFLICT, "종이 회차에서만 할 수 있습니다."),
    NOT_WEB_SESSION(HttpStatus.CONFLICT, "태블릿 회차에서만 할 수 있습니다."),
    PAPER_VALUE_COUNT_MISMATCH(HttpStatus.BAD_REQUEST, "적은 값의 개수가 문항의 빈칸 수와 다릅니다."),
    PAPER_OPTION_OUT_OF_RANGE(HttpStatus.BAD_REQUEST, "적은 보기 번호가 이 문항의 보기 범위 밖입니다."),

    // 교사가 정하는 기준
    CRITERION_MIN_ITEMS_TOO_LARGE(HttpStatus.BAD_REQUEST, "\"몇 문항 이상\"은 이 묶음의 문항 수보다 클 수 없습니다."),

    // 검증 파이프라인·승인
    RUN_NOT_FOUND(HttpStatus.NOT_FOUND, "검증 실행 기록을 찾을 수 없습니다."),
    SHARED_RUN_NOT_APPROVABLE(HttpStatus.FORBIDDEN,
            "공용 실측 샘플은 읽기만 할 수 있어 승인할 수 없습니다. 같은 근거로 문항을 새로 만들어 승인하세요."),
    ITEM_SET_NOT_WRITABLE(HttpStatus.FORBIDDEN,
            "다른 교사가 만든 묶음에는 문항을 넣을 수 없습니다. 학급을 고르거나 내 묶음 코드를 정하세요."),
    RUN_NOT_APPROVABLE(HttpStatus.CONFLICT, "검증을 통과해 승인 대기 중인 생활·안전 문항만 승인할 수 있습니다."),
    FAULT_RUN_NOT_APPROVABLE(HttpStatus.CONFLICT, "고장 주입 시연으로 만든 문항은 회귀 테스트용이라 학생에게 낼 수 없습니다. 공식 근거로 문항을 새로 만드세요."),
    FACT_NOT_FOUND(HttpStatus.NOT_FOUND, "공식 근거를 찾을 수 없습니다."),
    SHARED_RUN_NOT_EDITABLE(HttpStatus.FORBIDDEN,
            "공용 실측 샘플은 읽기만 할 수 있어 문구를 다듬을 수 없습니다. 같은 근거로 문항을 새로 만들어 다듬으세요."),
    RUN_NOT_EDITABLE(HttpStatus.CONFLICT,
            "승인 대기 중인 내 생활·안전 문항만 문구를 다듬을 수 있습니다(승인됨·폐기·고장 주입 문항은 다듬을 수 없습니다)."),
    CANDIDATE_EDIT_RULE_FAILED(HttpStatus.UNPROCESSABLE_CONTENT,
            "다듬은 문구가 1차 코드 규칙을 통과하지 못해 반영하지 않았습니다."),
    MATH_FACT_NOT_GENERATABLE(HttpStatus.BAD_REQUEST,
            "수학 문항은 규칙으로 만들고 코드 그림으로 그립니다. 생활·안전 근거를 고르세요.");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    public HttpStatus status() {
        return status;
    }

    public String defaultMessage() {
        return defaultMessage;
    }
}
