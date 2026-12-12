package kr.neulbom.api.item;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import kr.neulbom.api.classroom.ClassroomRepository;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.ItemDtos.ItemSetSummary;
import kr.neulbom.api.item.ItemDtos.TeacherItemView;
import kr.neulbom.api.item.ItemDtos.UnitView;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ItemSetService {

    private final ItemSetRepository itemSetRepository;
    private final ItemRepository itemRepository;
    private final ClassroomRepository classroomRepository;

    /** 생활·안전 묶음이 속한 단(unit)의 번호 글자. PipelineService 가 안전 묶음을 만들 때 쓰는 값과 같습니다. */
    private static final String SAFETY_UNIT_LABEL = "안";
    /** 모든 학급이 같이 쓰는 안전 묶음 코드. 학급 전용 묶음 코드는 "safety-c" + 학급 번호. */
    static final String SHARED_SAFETY_CODE = "safety-life";
    /** 다문항 맞춤 세트 코드 앞부분(PipelineService#createCustomSafetySet). */
    static final String CUSTOM_SET_PREFIX = "safety-x";

    public ItemSetService(ItemSetRepository itemSetRepository, ItemRepository itemRepository,
            ClassroomRepository classroomRepository) {
        this.itemSetRepository = itemSetRepository;
        this.itemRepository = itemRepository;
        this.classroomRepository = classroomRepository;
    }

    /**
     * 승인된 문항 묶음 목록(넣은 순서).
     * classroomId 가 있으면 수학 묶음 + 그 학급 전용 안전 묶음(safety-c&lt;학급 번호&gt;) + 공용 안전 묶음(safety-life)만 돌려줍니다
     * (다른 학급의 안전 묶음은 빼서, 다른 교사의 문항이 보이지 않게 합니다). 교사 본인 학급이 아니면 404 입니다.
     * classroomId 가 null 이면 학급으로는 거르지 않습니다.
     * 어느 경우든 다른 교사가 만든 생활·안전 묶음은 빠집니다({@link ItemSetAccess}).
     */
    public List<ItemSetSummary> listApproved(long teacherId, Long classroomId) {
        if (classroomId != null) {
            classroomRepository.findByIdAndTeacherId(classroomId, teacherId)
                    .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
        }
        Map<Long, Long> itemCounts = new HashMap<>();
        for (Object[] row : itemRepository.countItemsPerSet()) {
            itemCounts.put((Long) row[0], (Long) row[1]);
        }
        return itemSetRepository.findByStatusOrderByIdAsc(ApprovalStatus.APPROVED).stream()
                .filter(set -> ItemSetAccess.canRead(set, teacherId))
                .filter(set -> classroomId == null || visibleToClassroom(set, classroomId))
                .map(set -> new ItemSetSummary(set.getId(), set.getCode(), set.getDan(), set.isVariant(),
                        itemCounts.getOrDefault(set.getId(), 0L), UnitView.from(set.getUnit()),
                        set.getTitle()))
                .toList();
    }

    private static boolean visibleToClassroom(ItemSet set, long classroomId) {
        if (!SAFETY_UNIT_LABEL.equals(set.getUnit().getLabel())) {
            return true; // 수학 묶음
        }
        // 맞춤 세트(safety-x…)는 만든 교사만 읽을 수 있으므로(canRead) 그 교사의 어느 학급 목록에 보여도 다른 교사의 문항이 섞이지 않습니다.
        return SHARED_SAFETY_CODE.equals(set.getCode()) || ("safety-c" + classroomId).equals(set.getCode())
                || (set.getCode() != null && set.getCode().startsWith(CUSTOM_SET_PREFIX));
    }

    /** 승인된 문항 묶음 하나의 문항 목록(문항 순서). 승인되지 않았거나 없거나 다른 교사의 묶음이면 404. */
    public List<TeacherItemView> itemsOf(long teacherId, long itemSetId) {
        itemSetRepository.findById(itemSetId)
                .filter(ItemSet::isApproved)
                .filter(set -> ItemSetAccess.canRead(set, teacherId))
                .orElseThrow(() -> new NeulbomException(ErrorCode.ITEM_SET_NOT_FOUND));
        return itemRepository.findByItemSetIdOrderBySeqAsc(itemSetId).stream().map(TeacherItemView::from).toList();
    }
}
