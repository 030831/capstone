package kr.neulbom.api.audit;

/** 보안 감사 로그 종류(security_audit_logs.event_type). */
public enum AuditEventType {
    TEACHER_SIGNUP,
    LOGIN_SUCCESS,
    LOGIN_FAILED,
    RATE_LIMITED,
    TOKEN_REFRESHED,
    TOKEN_REUSE_DETECTED,
    PASSWORD_CHANGED,
    LOGOUT,
    LOGOUT_ALL,
    SESSION_REVOKED,
    PROFILE_UPDATED,
    DEMO_LOGIN,
    CLASSROOM_JOIN_CODE_ROTATED,
    ITEM_APPROVED,
    /** 교사가 승인 대기 문항의 문구를 다듬음(1차 규칙 재검사 결과 포함). V9 */
    ITEM_EDITED,
    /** 교사가 다문항 맞춤 안전 활동 세트를 만듦. V9 */
    ITEM_SET_CREATED
}
