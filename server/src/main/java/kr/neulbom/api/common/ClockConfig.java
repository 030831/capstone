package kr.neulbom.api.common;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 서버의 시계. "마지막으로 마친 지 며칠"처럼 오늘 날짜가 필요한 계산은 이 시계를 씁니다.
 * 테스트에서는 이 빈을 바꿔 끼워 시각을 고정합니다. 날짜는 한국 시간(Asia/Seoul) 기준입니다.
 */
@Configuration
public class ClockConfig {

    public static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    @Bean
    public Clock clock() {
        return Clock.system(SEOUL);
    }
}
