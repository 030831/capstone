package kr.neulbom.api.item;

/**
 * 틀린 값이 "어떤 실수에서 나올 수 있는 값인지"를 나타내는 코드. 학생의 실수를 판정하는 것이 아니라,
 * 같은 값이 나오는 가능한 이유를 교사에게 알려 주는 용도입니다. 코드 이름은 item_blank_options.error_code 에 그대로 저장합니다.
 * <p>description 은 교사 화면에 그대로 보여 줄 수 있는 한국어 설명입니다. 학생용 응답에는 절대 넣지 않습니다.
 */
public enum ErrorReason {

    // ---------- 자리 b(전체 수, 정답 = 한 묶음의 수 × 묶음 수) ----------
    ADDED_INSTEAD("곱하지 않고 두 수를 더한 값"),
    ONE_GROUP_LESS("묶음 하나를 덜 센 값"),
    ONE_GROUP_MORE("묶음 하나를 더 센 값"),
    TWO_GROUPS_LESS("묶음 둘을 덜 센 값"),
    TWO_GROUPS_MORE("묶음 둘을 더 센 값"),
    PER_GROUP_ONLY("한 묶음의 수만 답한 값"),
    GROUP_COUNT_ONLY("묶음 수만 답한 값"),
    NEIGHBOR_TIMES("한 묶음의 수를 하나 다르게 본 값"),
    COUNT_OFF_BY_ONE("하나를 덜/더 센 값"),
    COUNT_OFF_BY_TWO("둘을 덜/더 센 값"),

    // ---------- 자리 m(한 묶음의 수) / g(묶음 수) ----------
    SWAPPED_FACTORS("한 묶음의 수와 묶음 수를 바꿔 쓴 값"),
    PRODUCT_AS_FACTOR("전체 수를 이 자리에 쓴 값"),
    NEAR_VALUE("하나 차이 나는 값"),

    // ---------- 모든 자리 ----------
    USED_EXTRA_NUMBER("문제에서 쓰지 않는 수를 쓴 값"),
    UNCLASSIFIED("규칙으로 설명되지 않는 값");

    private final String description;

    ErrorReason(String description) {
        this.description = description;
    }

    public String description() {
        return description;
    }
}
