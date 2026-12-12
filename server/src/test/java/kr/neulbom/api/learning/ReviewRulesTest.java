package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.ZoneId;
import kr.neulbom.api.learning.ReviewRules.Review;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 복습 안내 계산(순수 함수). 시각을 고정해서 확인합니다. */
class ReviewRulesTest {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    /** 한국 시간 2026-12-01 저녁 9시에 마침. */
    private static final Instant LAST = Instant.parse("2026-12-01T12:00:00Z");

    @Test
    @DisplayName("간격 7일: 6일 지남 → due=false, 7일 → true, 8일 → true, 마친 회차 없음 → daysSince=null·due=false")
    void 간격_7일() {
        Review six = ReviewRules.of(7, LAST, Instant.parse("2026-12-07T03:00:00Z"), SEOUL);
        assertThat(six.daysSince()).isEqualTo(6);
        assertThat(six.due()).isFalse();

        assertThat(ReviewRules.of(7, LAST, Instant.parse("2026-12-08T03:00:00Z"), SEOUL).due()).isTrue();

        Review eight = ReviewRules.of(7, LAST, Instant.parse("2026-12-09T03:00:00Z"), SEOUL);
        assertThat(eight.daysSince()).isEqualTo(8);
        assertThat(eight.due()).isTrue();
        assertThat(ReviewRules.dueText(eight)).isEqualTo("마지막으로 마친 지 8일 지났습니다(선생님이 정한 간격 7일).");

        Review none = ReviewRules.of(7, null, Instant.parse("2026-12-09T03:00:00Z"), SEOUL);
        assertThat(none.daysSince()).isNull();
        assertThat(none.due()).isFalse();
        assertThat(none.lastCompletedAt()).isNull();

        assertThat(ReviewRules.of(null, LAST, Instant.parse("2026-12-09T03:00:00Z"), SEOUL)).isNull();
    }

    @Test
    @DisplayName("날짜는 한국 시간으로 센다: 밤 11시에 마치고 다음 날 아침 8시에 보면 1일(UTC 로는 같은 날)")
    void 한국_날짜_기준() {
        Instant lateNight = Instant.parse("2026-12-01T14:00:00Z"); // 한국 12-01 23:00
        Instant nextMorning = Instant.parse("2026-12-01T23:00:00Z"); // 한국 12-02 08:00
        assertThat(ReviewRules.of(1, lateNight, nextMorning, SEOUL).daysSince()).isEqualTo(1);
    }
}
