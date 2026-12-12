package kr.neulbom.api.item;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.item.seed.ItemSeedReader;
import kr.neulbom.api.item.seed.ItemSeeder;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

class ItemSeedTest extends IntegrationTestSupport {

    @Autowired
    ItemSeeder itemSeeder;

    @Autowired
    ItemSeedReader itemSeedReader;

    @Test
    @DisplayName("시작할 때 묶음 5개, 문항 묶음 24개, 문항 159개, 빈칸 241개, 보기 964개, 그림 35개(+SVG 장면 태그 33종)가 들어가고 두 번 실행해도 수가 같다")
    void 문항_데이터가_한_번만_들어간다() {
        assertCounts();

        boolean seededAgain = itemSeeder.seedIfEmpty();

        assertThat(seededAgain).isFalse();
        assertCounts();
    }

    @Test
    @DisplayName("넣은 문항 묶음은 모두 APPROVED 이고 code 규칙(mult-묶음[-단][-v])을 따른다")
    void 문항_묶음_상태와_코드() {
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM item_sets WHERE status <> 'APPROVED'", Integer.class)).isZero();
        assertThat(jdbc.queryForList("SELECT code FROM item_sets ORDER BY id", String.class))
                .contains("mult-가", "mult-가-v", "mult-다-2", "mult-라", "mult-라-v", "mult-마-9");
    }

    @Test
    @DisplayName("라 7번 고침이 반영되어 obj 가 kimbap 이고 student 그림 문항은 없다")
    void 라7_고침_반영() {
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM items WHERE obj = 'student'", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("""
                SELECT i.text FROM items i JOIN item_sets s ON i.item_set_id = s.id WHERE s.code = 'mult-라' AND i.label = '라7'
                """, String.class)).isEqualTo("삼각김밥이 5개씩 6줄 놓여 있습니다. 손님은 2명입니다.");
    }

    @Test
    @DisplayName("정답이 규칙(m=한 묶음의 수, g=묶음 수, b=곱)과 다른 문항이 섞이면 읽을 때 예외가 난다")
    void 정답이_틀린_문항이_섞이면_예외() throws Exception {
        ArrayNode items = readOriginalItems();
        // 라 묶음 첫 문항의 마지막 빈칸(b) 정답을 1 크게 바꾸고, 보기에도 그 값을 넣어 "보기 검사"는 통과하게 합니다.
        ObjectNode target = findFirst(items, "라");
        ObjectNode lastBlank = (ObjectNode) target.get("blanks").get(target.get("blanks").size() - 1);
        int wrongAnswer = lastBlank.get("ans").asInt() + 1;
        lastBlank.put("ans", wrongAnswer);
        ((ArrayNode) lastBlank.get("opts")).set(0, wrongAnswer);

        assertThatThrownBy(() -> itemSeedReader.readItems(toStream(items)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("정답 " + wrongAnswer);
    }

    @Test
    @DisplayName("보기에 정답이 없거나 두 번 들어 있으면 읽을 때 예외가 난다")
    void 보기에_정답이_정확히_한_번이_아니면_예외() throws Exception {
        ArrayNode missing = readOriginalItems();
        ObjectNode blank = (ObjectNode) findFirst(missing, "가").get("blanks").get(0);
        ArrayNode opts = (ArrayNode) blank.get("opts");
        for (int i = 0; i < opts.size(); i++) {
            if (opts.get(i).asInt() == blank.get("ans").asInt()) {
                opts.set(i, 99);
            }
        }
        assertThatThrownBy(() -> itemSeedReader.readItems(toStream(missing)))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("0번");

        ArrayNode twice = readOriginalItems();
        ObjectNode blank2 = (ObjectNode) findFirst(twice, "가").get("blanks").get(0);
        ArrayNode opts2 = (ArrayNode) blank2.get("opts");
        int answer = blank2.get("ans").asInt();
        for (int i = 0; i < opts2.size(); i++) {
            if (opts2.get(i).asInt() != answer) {
                opts2.set(i, answer); // 정답이 아닌 보기 하나를 정답으로 바꿔 정답이 2번 들어가게 합니다.
                break;
            }
        }
        assertThatThrownBy(() -> itemSeedReader.readItems(toStream(twice)))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("2번");
    }

    @Test
    @DisplayName("고치지 않은 원본 문항 파일은 검증을 통과한다")
    void 원본은_검증_통과() throws Exception {
        assertThat(itemSeedReader.readItems(toStream(readOriginalItems()))).hasSize(159);
    }

    private void assertCounts() {
        assertThat(count("units")).isEqualTo(5);
        assertThat(count("item_sets")).isEqualTo(24);
        assertThat(count("items")).isEqualTo(159);
        assertThat(count("item_blanks")).isEqualTo(241);
        assertThat(count("item_blank_options")).isEqualTo(964);
        // 그림 35종은 ItemSeeder 가 "비어 있을 때만", 장면 태그 33종(scene_svg)은 SceneAssetSeeder 가 "없는 것만" 넣습니다.
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assets WHERE kind <> 'scene_svg'", Integer.class)).isEqualTo(35);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assets WHERE kind = 'scene_svg'", Integer.class)).isEqualTo(33);
    }

    private int count(String table) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class);
    }

    private ArrayNode readOriginalItems() throws Exception {
        try (InputStream in = new ClassPathResource("seed/mult_items.json").getInputStream()) {
            return (ArrayNode) objectMapper.readTree(in);
        }
    }

    private static ObjectNode findFirst(ArrayNode items, String set) {
        for (int i = 0; i < items.size(); i++) {
            if (items.get(i).get("set").asString().equals(set)) {
                return (ObjectNode) items.get(i);
            }
        }
        throw new IllegalArgumentException(set);
    }

    private InputStream toStream(ArrayNode items) {
        return new ByteArrayInputStream(objectMapper.writeValueAsString(items).getBytes(StandardCharsets.UTF_8));
    }
}
