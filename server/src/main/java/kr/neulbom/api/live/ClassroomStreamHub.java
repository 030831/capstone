package kr.neulbom.api.live;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicLong;
import kr.neulbom.api.auth.SessionActivityChecker;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import tools.jackson.databind.ObjectMapper;

/**
 * 학급별 SSE 연결 목록과 전송. 서버 메모리에만 있습니다(서버 1대 기준).
 * <ul>
 *   <li>{@link #open}: 티켓으로 인증된 연결을 등록하고 hello 를 보냅니다. 교사·학급당 상한을 넘으면 가장 오래된 연결을 닫습니다.</li>
 *   <li>{@link #onEvent}: 쓰기 트랜잭션이 <b>커밋된 뒤에만</b>({@code AFTER_COMMIT}) 그 학급 구독자에게 classroom 이벤트를 보냅니다.
 *       롤백되면 아무것도 보내지 않습니다. 전송은 느린 연결이 학생 요청을 붙잡지 않도록 별도 스레드에서 합니다.</li>
 *   <li>{@link #pingAll}: 15초마다 ping. 그 연결의 sid(로그인 기기)가 폐기됐으면 스트림을 닫습니다. 끊긴 연결은 전송 실패 때 바로 정리합니다.</li>
 * </ul>
 */
@Component
public class ClassroomStreamHub implements SmartLifecycle {

    private static final Logger log = LoggerFactory.getLogger(ClassroomStreamHub.class);
    /** 연결 하나의 수명. 끝나면 화면이 새 티켓으로 다시 연결합니다. */
    public static final Duration CONNECTION_LIFETIME = Duration.ofMinutes(30);

    private record Connection(long id, long teacherId, String sid, long classroomId, SseEmitter emitter) {
    }

    private final Map<Long, CopyOnWriteArrayList<Connection>> byClassroom = new ConcurrentHashMap<>();
    private final AtomicLong sequence = new AtomicLong();
    /** 전송용 스레드. 서버가 멈췄다 다시 시작해도(시험 컨텍스트 일시 정지 등) 쓸 수 있게 start() 에서 다시 만듭니다. */
    private volatile ExecutorService sender = Executors.newVirtualThreadPerTaskExecutor();
    private final SessionActivityChecker sessionChecker;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final int maxPerTeacherClassroom;

    public ClassroomStreamHub(SessionActivityChecker sessionChecker, ObjectMapper objectMapper, Clock clock,
            LiveProperties props) {
        this.sessionChecker = sessionChecker;
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.maxPerTeacherClassroom = props.maxConnectionsPerTeacherClassroom();
    }

    /** 연결을 등록하고 hello 를 보냅니다. */
    public SseEmitter open(StreamTicketService.Grant grant) {
        SseEmitter emitter = new SseEmitter(CONNECTION_LIFETIME.toMillis());
        Connection conn = new Connection(sequence.incrementAndGet(), grant.teacherId(), grant.sid(), grant.classroomId(),
                emitter);
        emitter.onCompletion(() -> remove(conn));
        emitter.onError(e -> remove(conn));
        emitter.onTimeout(() -> close(conn));
        List<Connection> list = byClassroom.computeIfAbsent(conn.classroomId(), k -> new CopyOnWriteArrayList<>());
        list.add(conn);
        trimOldest(list, conn);
        send(conn, "hello", json("classroomId", conn.classroomId(), "at", clock.instant().toString()));
        return emitter;
    }

    /** 같은 교사·학급의 연결이 상한을 넘으면 가장 오래된 것부터 닫습니다. */
    private void trimOldest(List<Connection> list, Connection newest) {
        List<Connection> mine = new ArrayList<>();
        for (Connection c : list) {
            if (c.teacherId() == newest.teacherId()) {
                mine.add(c);
            }
        }
        int excess = mine.size() - maxPerTeacherClassroom;
        for (int i = 0; i < excess; i++) {
            close(mine.get(i));
        }
    }

    /** 커밋 뒤에만 호출됩니다. 롤백된 트랜잭션의 이벤트는 여기 오지 않습니다. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onEvent(ClassroomEvent event) {
        List<Connection> list = byClassroom.get(event.classroomId());
        if (list == null || list.isEmpty()) {
            return;
        }
        String data = json("type", event.type().name(), "classroomId", event.classroomId(), "studentId", event.studentId(),
                "sessionId", event.sessionId(), "itemId", event.itemId(), "at", event.at().toString());
        for (Connection c : list) {
            try {
                sender.execute(() -> send(c, "classroom", data));
            } catch (RejectedExecutionException e) {
                return; // 서버 종료 중
            }
        }
    }

    /** 15초마다: 폐기된 로그인(sid)의 연결은 닫고, 나머지에는 ping 을 보냅니다. */
    @Scheduled(fixedRateString = "${neulbom.live.ping-interval-ms:15000}", initialDelayString = "${neulbom.live.ping-interval-ms:15000}")
    public void pingAll() {
        String data = json("at", clock.instant().toString());
        for (List<Connection> list : byClassroom.values()) {
            for (Connection c : list) {
                if (c.sid() != null && !sessionChecker.isActive(c.sid())) {
                    close(c);
                    continue;
                }
                try {
                    sender.execute(() -> send(c, "ping", data));
                } catch (RejectedExecutionException e) {
                    return;
                }
            }
        }
    }

    /** 그 학급에 열려 있는 연결 수(시험·점검용). */
    public int connectionCount(long classroomId) {
        List<Connection> list = byClassroom.get(classroomId);
        return list == null ? 0 : list.size();
    }

    private void send(Connection c, String name, String data) {
        try {
            c.emitter().send(SseEmitter.event().name(name).data(data));
        } catch (IOException | IllegalStateException e) {
            // 브라우저가 이미 떠났거나 연결이 닫힌 경우: 목록에서 지우고 닫습니다.
            close(c);
        }
    }

    private void close(Connection c) {
        remove(c);
        try {
            c.emitter().complete();
        } catch (RuntimeException e) {
            log.debug("이미 닫힌 연결입니다: {}", e.getMessage());
        }
    }

    private void remove(Connection c) {
        List<Connection> list = byClassroom.get(c.classroomId());
        if (list != null) {
            list.remove(c);
            if (list.isEmpty()) {
                byClassroom.remove(c.classroomId(), list);
            }
        }
    }

    private String json(Object... kv) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            map.put((String) kv[i], kv[i + 1]);
        }
        return objectMapper.writeValueAsString(map);
    }

    // ---------- 서버 종료 ----------
    // 열려 있는 SSE 요청은 우아한 종료(graceful shutdown)가 끝나기를 막습니다. 웹 서버 종료보다 먼저(phase 가 큰 쪽이 먼저 멈춤)
    // 모든 스트림을 닫아, 서버를 끌 때 30초씩 기다리지 않게 합니다.

    private volatile boolean running;

    @Override
    public synchronized void start() {
        if (sender.isShutdown()) {
            sender = Executors.newVirtualThreadPerTaskExecutor();
        }
        running = true;
    }

    @Override
    public synchronized void stop() {
        running = false;
        shutdown();
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    @Override
    public int getPhase() {
        return Integer.MAX_VALUE;
    }

    private void shutdown() {
        sender.shutdownNow();
        byClassroom.values().forEach(list -> list.forEach(c -> {
            try {
                c.emitter().complete();
            } catch (RuntimeException ignored) {
                // 종료 중
            }
        }));
        byClassroom.clear();
    }
}
