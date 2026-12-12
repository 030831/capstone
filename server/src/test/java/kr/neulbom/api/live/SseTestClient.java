package kr.neulbom.api.live;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * 시험용 SSE 클라이언트: 실제 HTTP(java.net.http)로 스트림을 열고 이벤트를 큐에 모읍니다.
 * 스트림이 아니라 일반 응답(예: 401 JSON)이 오면 status·body 만 채웁니다.
 */
final class SseTestClient implements AutoCloseable {

    record Event(String name, String data) {
    }

    final BlockingQueue<Event> events = new LinkedBlockingQueue<>();
    /** 스트림이 정상적으로 끝나면 완료, 비정상으로 끊기면 예외로 완료. */
    final CompletableFuture<Void> finished = new CompletableFuture<>();
    int status;
    java.net.http.HttpHeaders headers;
    String body = "";
    private InputStream stream;

    static SseTestClient open(int port, long classroomId, String ticket, String origin) throws Exception {
        SseTestClient c = new SseTestClient();
        String url = "http://127.0.0.1:" + port + "/api/teacher/classrooms/" + classroomId + "/live/stream"
                + (ticket == null ? "" : "?ticket=" + ticket);
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(url)).header("Accept", "text/event-stream").GET();
        if (origin != null) {
            req.header("Origin", origin);
        }
        HttpResponse<InputStream> res = HttpClient.newHttpClient().send(req.build(), HttpResponse.BodyHandlers.ofInputStream());
        c.status = res.statusCode();
        c.headers = res.headers();
        c.stream = res.body();
        String contentType = res.headers().firstValue("Content-Type").orElse("");
        if (!contentType.startsWith("text/event-stream")) {
            c.body = new String(c.stream.readAllBytes(), StandardCharsets.UTF_8);
            c.finished.complete(null);
            return c;
        }
        Thread reader = new Thread(c::readLoop, "sse-test-reader");
        reader.setDaemon(true);
        reader.start();
        return c;
    }

    private void readLoop() {
        try (BufferedReader in = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String name = null;
            StringBuilder data = new StringBuilder();
            String line;
            while ((line = in.readLine()) != null) {
                if (line.isEmpty()) {
                    if (name != null || data.length() > 0) {
                        events.add(new Event(name == null ? "message" : name, data.toString()));
                    }
                    name = null;
                    data.setLength(0);
                } else if (line.startsWith("event:")) {
                    name = line.substring(6).strip();
                } else if (line.startsWith("data:")) {
                    if (data.length() > 0) {
                        data.append('\n');
                    }
                    data.append(line.substring(5).strip());
                }
            }
            finished.complete(null);
        } catch (IOException e) {
            finished.completeExceptionally(e);
        }
    }

    /** 다음 이벤트(ping 포함). 시간 안에 안 오면 null. */
    Event next(Duration timeout) throws InterruptedException {
        return events.poll(timeout.toMillis(), TimeUnit.MILLISECONDS);
    }

    /** 다음 classroom 이벤트(그 사이 ping 은 건너뜀). 시간 안에 안 오면 null. */
    Event nextClassroom(Duration timeout) throws InterruptedException {
        long end = System.nanoTime() + timeout.toNanos();
        while (true) {
            long left = end - System.nanoTime();
            if (left <= 0) {
                return null;
            }
            Event e = events.poll(left, TimeUnit.NANOSECONDS);
            if (e == null) {
                return null;
            }
            if ("classroom".equals(e.name())) {
                return e;
            }
        }
    }

    boolean isFinished() {
        return finished.isDone();
    }

    @Override
    public void close() {
        try {
            if (stream != null) {
                stream.close();
            }
        } catch (IOException ignored) {
            // 이미 닫힘
        }
    }
}
