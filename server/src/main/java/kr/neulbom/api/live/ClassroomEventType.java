package kr.neulbom.api.live;

/** 교사 화면에 보내는 변화 신호의 종류(SSE 이벤트 classroom 의 type). */
public enum ClassroomEventType {
    SESSION_STARTED,
    ANSWER_SUBMITTED,
    SESSION_COMPLETED,
    SUPPORT_RECORDED,
    PAPER_UPDATED,
    NOTE_ADDED,
    ROSTER_CHANGED,
    CLASSROOM_UPDATED,
    ASSIGNMENT_CHANGED
}
