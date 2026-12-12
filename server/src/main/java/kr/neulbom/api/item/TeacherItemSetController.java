package kr.neulbom.api.item;

import java.util.List;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.item.ItemDtos.ItemSetSummary;
import kr.neulbom.api.item.ItemDtos.TeacherItemView;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 학생에게 줄 수 있는 문항 묶음 목록(classroomId 를 주면 그 학급에서 쓸 수 있는 것만)과 묶음 안의 문항(정답 포함, 교사용). */
@RestController
public class TeacherItemSetController {

    private final ItemSetService itemSetService;

    public TeacherItemSetController(ItemSetService itemSetService) {
        this.itemSetService = itemSetService;
    }

    @GetMapping("/api/teacher/item-sets")
    public List<ItemSetSummary> list(@CurrentPrincipal AuthPrincipal me,
            @RequestParam(required = false) Long classroomId) {
        return itemSetService.listApproved(me.id(), classroomId);
    }

    @GetMapping("/api/teacher/item-sets/{itemSetId}/items")
    public List<TeacherItemView> items(@CurrentPrincipal AuthPrincipal me, @PathVariable long itemSetId) {
        return itemSetService.itemsOf(me.id(), itemSetId);
    }
}
