package kr.neulbom.api.live;

import java.time.Clock;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/**
 * 쓰기 서비스가 "학급이 바뀌었다"를 알리는 입구. 반드시 쓰기 트랜잭션 안에서 부릅니다
 * (트랜잭션이 없으면 {@code @TransactionalEventListener} 가 받지 않아 신호가 가지 않습니다).
 */
@Component
public class ClassroomEventPublisher {

    private final ApplicationEventPublisher publisher;
    private final Clock clock;

    public ClassroomEventPublisher(ApplicationEventPublisher publisher, Clock clock) {
        this.publisher = publisher;
        this.clock = clock;
    }

    public void publish(ClassroomEventType type, long classroomId, Long studentId, Long sessionId, Long itemId) {
        publisher.publishEvent(new ClassroomEvent(type, classroomId, studentId, sessionId, itemId, clock.instant()));
    }
}
