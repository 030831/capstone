package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import kr.neulbom.api.NeulbomServerApplication;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

/**
 * JWT 비밀키가 없거나 짧으면 애플리케이션 컨텍스트가 뜨지 않는지 확인합니다.
 * 명령줄 인자(--...)로 비밀키를 덮어써서, 환경변수나 test 프로파일 값보다 우선하게 합니다.
 */
class JwtSecretRequiredTest {

    @Test
    @DisplayName("JWT 비밀키가 없으면 애플리케이션 컨텍스트가 뜨지 않는다")
    void 비밀키가_없으면_시작하지_않는다() {
        assertStartupFails(() -> start("--neulbom.jwt.secret="), "JWT_SECRET 이 없습니다");
    }

    @Test
    @DisplayName("JWT 비밀키가 32바이트보다 짧으면 애플리케이션 컨텍스트가 뜨지 않는다")
    void 비밀키가_짧으면_시작하지_않는다() {
        assertStartupFails(() -> start("--neulbom.jwt.secret=" + "a".repeat(31)), "31바이트");
    }

    private static void assertStartupFails(ThrowingCallable startup, String expectedMessage) {
        assertThatThrownBy(startup).rootCause().isInstanceOf(IllegalStateException.class).hasMessageContaining(expectedMessage);
    }

    private static void start(String secretArg) {
        ConfigurableApplicationContext context = new SpringApplicationBuilder(NeulbomServerApplication.class)
                .profiles("test")
                .run(secretArg, "--server.port=0");
        context.close(); // 여기까지 오면 안 됩니다(뜨면 테스트 실패).
    }
}
