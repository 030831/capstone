package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class IdempotentSubmissionTest extends IntegrationTestSupport {

    @Test
    @DisplayName("같은 clientRequestId 를 두 번 보내면 submissions 는 한 줄이고 두 응답이 같다")
    void 같은_요청을_두_번_보내면_한_번만_기록() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        int wrong = wrongValueOf(itemId, 0);
        String requestId = newRequestId();

        JsonNode first = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 1, requestId)
                .andExpect(status().isOk()));
        JsonNode second = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 1, requestId)
                .andExpect(status().isOk()));

        assertThat(second).isEqualTo(first);
        assertThat(first.get("wrongCount").asInt()).isEqualTo(1); // 두 번 세지 않았습니다.
        assertThat(submissionCount(ready.sessionId())).isEqualTo(1);
    }

    @Test
    @DisplayName("다음 제출이 들어온 뒤에 옛 clientRequestId 를 다시 보내도 처음 응답과 같다")
    void 나중에_다시_보내도_처음_응답() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        int wrong = wrongValueOf(itemId, 0);
        String firstId = newRequestId();

        JsonNode first = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, firstId)
                .andExpect(status().isOk()));
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, newRequestId()).andExpect(status().isOk());
        JsonNode replayed = json(submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, firstId)
                .andExpect(status().isOk()));

        assertThat(replayed).isEqualTo(first);
        assertThat(submissionCount(ready.sessionId())).isEqualTo(2);
    }

    @Test
    @DisplayName("같은 clientRequestId 를 스레드 두 개로 동시에 보내도 submissions 는 한 줄이고 두 응답 모두 200 이며 같다")
    void 동시에_보내도_한_줄() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        int wrong = wrongValueOf(itemId, 0);
        HttpClient http = HttpClient.newHttpClient();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            // 우연히 순서대로 처리되는 경우만 보지 않도록 여러 번 반복합니다.
            for (int round = 1; round <= 5; round++) {
                String body = objectMapper.writeValueAsString(new Submit(0, wrong, 0, newRequestId()));
                HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/student/sessions/"
                                + ready.sessionId() + "/items/" + itemId + "/submissions"))
                        .header("Authorization", "Bearer " + ready.studentToken())
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(body))
                        .build();

                CountDownLatch startTogether = new CountDownLatch(1);
                List<Future<HttpResponse<String>>> futures = new ArrayList<>();
                for (int t = 0; t < 2; t++) {
                    futures.add(pool.submit(() -> {
                        startTogether.await();
                        return http.send(request, HttpResponse.BodyHandlers.ofString());
                    }));
                }
                startTogether.countDown();
                HttpResponse<String> a = futures.get(0).get();
                HttpResponse<String> b = futures.get(1).get();

                assertThat(a.statusCode()).as("1번 스레드 응답: %s", a.body()).isEqualTo(200);
                assertThat(b.statusCode()).as("2번 스레드 응답: %s", b.body()).isEqualTo(200);
                assertThat(objectMapper.readTree(a.body())).isEqualTo(objectMapper.readTree(b.body()));
                assertThat(objectMapper.readTree(a.body()).get("wrongCount").asInt()).isEqualTo(round);
                assertThat(submissionCount(ready.sessionId())).isEqualTo(round);
            }
        } finally {
            pool.shutdownNow();
        }
    }
}
