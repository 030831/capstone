package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import kr.neulbom.api.AuthFlowTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 로그인 실패 제한(주소마다 10분에 10번)을 동시 요청으로 넘을 수 없어야 합니다.
 * <p>검사(checkAllowed)와 실패 기록(recordFailure) 사이에 BCrypt 비교(수백 ms)가 있으면, 같은 주소에서 한꺼번에 보낸
 * 요청이 모두 검사를 통과해 한도보다 훨씬 많은 비밀번호·PIN 을 맞춰 볼 수 있습니다. 여기서는 한꺼번에 보낸 요청 중
 * 실제로 비밀번호·PIN 비교까지 간 요청(401)이 한도 이하이고 나머지는 429 인지 봅니다.
 */
class LoginLimitConcurrencyIntegrationTest extends AuthFlowTestSupport {

    private static final int PARALLEL = 30;

    @Test
    @DisplayName("교사 로그인: 같은 주소에서 틀린 비밀번호 30개를 한꺼번에 보내도 비밀번호 비교(401)는 10번까지만, 나머지는 429")
    void 교사_로그인_동시_요청으로_실패_한도를_넘지_못한다() throws Exception {
        Device victim = signupTeacher();
        String ip = randomIp();
        List<Integer> statuses = parallel(i -> mvc.perform(jsonPost("/api/auth/teacher/login",
                Map.of("email", victim.email(), "password", "Wrong-guess" + i), ip, null)).andReturn().getResponse().getStatus());

        assertThat(statuses).allMatch(s -> s == 401 || s == 429);
        assertThat(statuses.stream().filter(s -> s == 401).count()).isLessThanOrEqualTo(LoginAttemptLimiter.MAX_FAILURES);
    }

    @Test
    @DisplayName("학생 로그인: 같은 주소에서 틀린 PIN 30개를 한꺼번에 보내도 PIN 비교(401)는 10번까지만, 나머지는 429")
    void 학생_PIN_동시_요청으로_실패_한도를_넘지_못한다() throws Exception {
        Device teacher = signupTeacher("PIN반");
        long classroomId = teacher.body().get("classroom").get("id").asLong();
        String joinCode = teacher.body().get("classroom").get("joinCode").asString();
        long studentId = addStudent(teacher.accessToken(), classroomId, "4821");
        String ip = randomIp();
        List<Integer> statuses = parallel(i -> mvc.perform(jsonPost("/api/auth/student/login",
                Map.of("joinCode", joinCode, "studentId", studentId, "pin", String.format("%04d", 5000 + i)), ip, null))
                .andReturn().getResponse().getStatus());

        assertThat(statuses).allMatch(s -> s == 401 || s == 429);
        assertThat(statuses.stream().filter(s -> s == 401).count()).isLessThanOrEqualTo(LoginAttemptLimiter.MAX_FAILURES);
    }

    @Test
    @DisplayName("한도 안에서 맞는 비밀번호로 로그인에 성공해도, 그 성공은 실패로 남지 않는다(틀린 9번 + 성공 1번 뒤에도 1번 더 틀릴 수 있음)")
    void 성공한_로그인은_실패로_세지_않는다() throws Exception {
        Device victim = signupTeacher();
        String ip = randomIp();
        for (int i = 0; i < LoginAttemptLimiter.MAX_FAILURES - 1; i++) {
            assertThat(mvc.perform(jsonPost("/api/auth/teacher/login",
                    Map.of("email", victim.email(), "password", "Wrong-guess" + i), ip, null)).andReturn().getResponse().getStatus())
                    .isEqualTo(401);
        }
        assertThat(mvc.perform(jsonPost("/api/auth/teacher/login",
                Map.of("email", victim.email(), "password", STRONG_PASSWORD), ip, null)).andReturn().getResponse().getStatus())
                .isEqualTo(200);
        // 10번째 실패까지는 비밀번호 비교를 하고, 그다음부터 막힌다
        assertThat(mvc.perform(jsonPost("/api/auth/teacher/login",
                Map.of("email", victim.email(), "password", "Wrong-last"), ip, null)).andReturn().getResponse().getStatus())
                .isEqualTo(401);
        assertThat(mvc.perform(jsonPost("/api/auth/teacher/login",
                Map.of("email", victim.email(), "password", STRONG_PASSWORD), ip, null)).andReturn().getResponse().getStatus())
                .isEqualTo(429);
    }

    private interface Attempt {
        int run(int i) throws Exception;
    }

    /** PARALLEL 개의 요청을 동시에 출발시켜 상태 코드 목록을 돌려줍니다. */
    private static List<Integer> parallel(Attempt attempt) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(PARALLEL);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Integer>> futures = new ArrayList<>();
            for (int i = 0; i < PARALLEL; i++) {
                int n = i;
                Callable<Integer> task = () -> {
                    start.await();
                    return attempt.run(n);
                };
                futures.add(pool.submit(task));
            }
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> f : futures) {
                statuses.add(f.get(60, TimeUnit.SECONDS));
            }
            return statuses;
        } finally {
            pool.shutdownNow();
        }
    }
}
