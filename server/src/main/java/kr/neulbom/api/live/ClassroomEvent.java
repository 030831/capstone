package kr.neulbom.api.live;

import java.time.Instant;

/**
 * 학급에서 무언가 바뀌었다는 도메인 이벤트. 정답·보기 값·메모 본문은 싣지 않습니다(화면이 신호를 받고 다시 읽습니다).
 * 쓰기 트랜잭션 안에서 발행하고, 커밋된 뒤에만 구독자에게 전해집니다({@link ClassroomStreamHub}).
 */
public record ClassroomEvent(ClassroomEventType type, long classroomId, Long studentId, Long sessionId, Long itemId,
        Instant at) {
}
