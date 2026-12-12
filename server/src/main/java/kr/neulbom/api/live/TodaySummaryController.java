package kr.neulbom.api.live;

import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.live.TodaySummaryService.TodaySummary;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 오늘 요약 카드. 본인 학급이 아니면 404. */
@RestController
public class TodaySummaryController {

    private final TodaySummaryService service;

    public TodaySummaryController(TodaySummaryService service) {
        this.service = service;
    }

    @GetMapping("/api/teacher/classrooms/{classroomId}/today-summary")
    public TodaySummary today(@CurrentPrincipal AuthPrincipal me, @PathVariable long classroomId) {
        return service.today(me.id(), classroomId);
    }
}
