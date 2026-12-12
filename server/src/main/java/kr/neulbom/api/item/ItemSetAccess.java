package kr.neulbom.api.item;

/**
 * 교사 간 문항 묶음 격리 규칙.
 * <ul>
 *   <li>수학 묶음(시드): 모든 교사가 읽고 배정할 수 있습니다. 문항을 넣을 수는 없습니다.</li>
 *   <li>생활·안전 묶음: 공용 묶음 "safety-life" 는 모든 교사가 읽고 배정할 수 있고, 그 밖의 묶음
 *       (학급 전용 "safety-c&lt;학급&gt;", 내 묶음 등)은 만든 교사(approved_by)만 읽고 배정할 수 있습니다.</li>
 *   <li>생활·안전 묶음에 문항을 넣는 것(승인)은 만든 교사만 할 수 있습니다. 공용 묶음도 만든 교사만 넣습니다
 *       (다른 교사가 넣은 문항이 내 학생에게 배정된 묶음에 끼어들지 않게). 다른 교사의 학생이 공용 묶음을 이미 받았으면
 *       만든 교사도 더 넣을 수 없습니다(PipelineService#approveRun).</li>
 * </ul>
 * 권한이 없는 묶음은 "없음"(404)으로 답합니다.
 */
public final class ItemSetAccess {

    public static final String SAFETY_UNIT_LABEL = "안";
    public static final String SHARED_SAFETY_CODE = "safety-life";

    private ItemSetAccess() {
    }

    public static boolean isSafety(ItemSet set) {
        return set.getUnit() != null && SAFETY_UNIT_LABEL.equals(set.getUnit().getLabel());
    }

    public static boolean canRead(ItemSet set, long teacherId) {
        if (!isSafety(set)) {
            return true;
        }
        return SHARED_SAFETY_CODE.equals(set.getCode()) || isOwner(set, teacherId);
    }

    public static boolean canWrite(ItemSet set, long teacherId) {
        return isSafety(set) && isOwner(set, teacherId);
    }

    private static boolean isOwner(ItemSet set, long teacherId) {
        Long owner = set.approvedById();
        return owner != null && owner == teacherId;
    }
}
