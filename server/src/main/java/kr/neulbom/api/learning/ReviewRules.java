package kr.neulbom.api.learning;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

/**
 * 복습 안내 계산(순수 함수). 교사가 정한 복습 간격과, 그 활동을 가장 최근에 마친 날짜를 견줍니다.
 * <ul>
 *   <li>지난 날 수(daysSince)는 시각이 아니라 <b>날짜</b>로 셉니다(한국 시간). 어제 밤에 마치고 오늘 아침에 보면 1일.</li>
 *   <li>지난 날 수가 간격 이상이면 due=true("간격이 지남"). 간격 7일이면 7일째부터 true.</li>
 *   <li>마친 회차가 없으면 daysSince=null, due=false.</li>
 * </ul>
 * 이 값은 안내일 뿐이며 서버가 활동을 주거나 바꾸지 않습니다.
 */
public final class ReviewRules {

    private ReviewRules() {
    }

    public record Review(int intervalDays, Instant lastCompletedAt, Integer daysSince, boolean due) {
    }

    /**
     * @param intervalDays    교사가 정한 복습 간격(없으면 null → 결과도 null)
     * @param lastCompletedAt 그 활동을 가장 최근에 마친 시각(없으면 null)
     * @param now             지금 시각(서버의 Clock)
     * @param zone            날짜를 셀 시간대(Asia/Seoul)
     */
    public static Review of(Integer intervalDays, Instant lastCompletedAt, Instant now, ZoneId zone) {
        if (intervalDays == null) {
            return null;
        }
        if (lastCompletedAt == null) {
            return new Review(intervalDays, null, null, false);
        }
        LocalDate last = LocalDate.ofInstant(lastCompletedAt, zone);
        LocalDate today = LocalDate.ofInstant(now, zone);
        int days = (int) ChronoUnit.DAYS.between(last, today);
        return new Review(intervalDays, lastCompletedAt, days, days >= intervalDays);
    }

    /** "마지막으로 마친 지 9일 지났습니다(선생님이 정한 간격 7일)." */
    public static String dueText(Review review) {
        return "마지막으로 마친 지 " + review.daysSince() + "일 지났습니다(선생님이 정한 간격 " + review.intervalDays() + "일).";
    }
}
