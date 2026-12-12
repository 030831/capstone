package kr.neulbom.api.auth;

import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * 만료되었거나 폐기된 지 30일이 지난 Refresh 토큰 행을 매일 새벽에 지웁니다(재사용 탐지에는 최근 폐기 기록만 필요).
 * 설정 neulbom.auth.cleanup-cron 으로 시각을 바꾸거나 "-" 로 끌 수 있습니다.
 */
@Configuration
@EnableScheduling
public class RefreshTokenCleanupJob {

    static final Duration RETENTION = Duration.ofDays(30);
    private static final Logger log = LoggerFactory.getLogger(RefreshTokenCleanupJob.class);

    private final RefreshTokenService refreshTokenService;

    public RefreshTokenCleanupJob(RefreshTokenService refreshTokenService) {
        this.refreshTokenService = refreshTokenService;
    }

    @Scheduled(cron = "${neulbom.auth.cleanup-cron:0 30 4 * * *}", zone = "Asia/Seoul")
    public void scheduledPurge() {
        purge();
    }

    /** 한 번 정리하고 지운 행 수를 돌려줍니다(테스트에서 직접 부름). */
    public int purge() {
        int deleted = refreshTokenService.purgeOlderThan(RETENTION);
        if (deleted > 0) {
            log.info("오래된 Refresh 토큰 {}개를 지웠습니다.", deleted);
        }
        return deleted;
    }
}
