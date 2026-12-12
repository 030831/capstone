package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemBlank;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 종이 채점 규칙(순수 함수) 단위 테스트. 4개씩 2줄 문항(정답 m=4, g=2, b=8)을 메모리에서만 만듭니다. */
class PaperGradingRulesTest {

    private static Item item() {
        Item item = new Item(null, 0, "라1", "mul", null, "row", "ball", 4, 2, "공이 4개씩 2줄", "도입", "—", null, false, null);
        item.addBlank(new ItemBlank(item, 0, "m", 4));
        item.addBlank(new ItemBlank(item, 1, "g", 2));
        item.addBlank(new ItemBlank(item, 2, "b", 8));
        return item;
    }

    private static GradingRules.PaperOutcome grade(Integer... values) {
        return GradingRules.gradePaper(item(), Arrays.asList(values));
    }

    @Test
    @DisplayName("모두 적고 모두 맞으면 CORRECT, 적은 값 중 하나라도 틀리면 INCORRECT")
    void 맞음과_틀림() {
        assertThat(grade(4, 2, 8).itemStatus()).isEqualTo(ItemResultStatus.CORRECT);
        assertThat(grade(4, 2, 8).currentBlank()).isEqualTo(3);
        assertThat(grade(4, 2, 9).itemStatus()).isEqualTo(ItemResultStatus.INCORRECT);
        assertThat(grade(4, null, 9).itemStatus()).isEqualTo(ItemResultStatus.INCORRECT); // 덜 적었어도 틀린 값이 있으면
        assertThat(grade(4, 2, 9).correctPerBlank()).containsExactly(true, true, false);
    }

    @Test
    @DisplayName("하나도 안 적었거나, 일부만 적었고 적은 것은 다 맞으면 IN_PROGRESS")
    void 진행_중() {
        assertThat(grade(null, null, null).itemStatus()).isEqualTo(ItemResultStatus.IN_PROGRESS);
        assertThat(grade(null, null, null).currentBlank()).isZero();
        assertThat(grade(4, null, 8).itemStatus()).isEqualTo(ItemResultStatus.IN_PROGRESS);
        assertThat(grade(4, null, 8).currentBlank()).isEqualTo(1); // 앞에서부터 이어서 맞힌 빈칸 수
    }
}
