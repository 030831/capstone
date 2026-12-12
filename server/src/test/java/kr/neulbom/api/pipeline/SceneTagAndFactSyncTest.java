package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.item.AssetRepository;
import kr.neulbom.api.item.SceneTags;
import kr.neulbom.api.item.seed.SceneAssetSeeder;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class SceneTagAndFactSyncTest extends IntegrationTestSupport {

    @Autowired
    private SceneAssetSeeder sceneAssetSeeder;

    @Autowired
    private FactSourceLoader factSourceLoader;

    @Autowired
    private FactSourceRepository factSourceRepository;

    @Autowired
    private AssetRepository assetRepository;

    @Test
    @DisplayName("assets 에 SVG 장면 태그 33종이 scene_svg·svg:<태그>·APPROVED 로 들어 있고, 기존 그림 35종은 그대로다")
    void 장면_태그_assets_등록() {
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assets WHERE kind = 'scene_svg'", Integer.class)).isEqualTo(33);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assets WHERE kind <> 'scene_svg'", Integer.class)).isEqualTo(35);
        for (String tag : SceneTags.ordered()) {
            assertThat(jdbc.queryForMap("SELECT kind, file_name, status FROM assets WHERE name = ?", tag))
                    .as(tag)
                    .containsEntry("kind", "scene_svg")
                    .containsEntry("file_name", "svg:" + tag)
                    .containsEntry("status", "APPROVED");
        }
        // 기존 그림(mascot_ask 등)의 등록 형식은 바뀌지 않았다
        assertThat(jdbc.queryForObject("SELECT file_name FROM assets WHERE name = 'mascot_ask'", String.class))
                .isEqualTo("mascot_ask.png");
    }

    @Test
    @DisplayName("장면 태그 등록은 멱등이다: 다시 돌려도 0건, 하나가 빠져 있으면 그것만 다시 넣는다(기존 DB 보정)")
    void 장면_태그_등록_멱등() {
        assertThat(sceneAssetSeeder.registerMissing()).isZero();
        long before = assetRepository.count();

        jdbc.update("DELETE FROM assets WHERE name = 'safety_gas_valve'");
        try {
            assertThat(sceneAssetSeeder.registerMissing()).isEqualTo(1);
        } finally {
            sceneAssetSeeder.registerMissing();
        }
        assertThat(assetRepository.count()).isEqualTo(before);
        assertThat(sceneAssetSeeder.registerMissing()).isZero();
    }

    @Test
    @DisplayName("fact_sources 허용 태그 동기화: 예전 값으로 되돌려 둔 근거를 시드와 맞추고, 다시 돌리면 0건이다")
    void 허용_태그_동기화_멱등() {
        String factId = "SAFE-FIRE-01";
        String seeded = jdbc.queryForObject("SELECT allowed_image_tags FROM fact_sources WHERE fact_id = ?", String.class, factId);
        assertThat(seeded).startsWith("safety_fire_exit,safety_fire_towel,");
        assertThat(factSourceLoader.syncAllowedImageTags()).isZero();

        try {
            jdbc.update("UPDATE fact_sources SET allowed_image_tags = ? WHERE fact_id = ?",
                    "mascot_point,mascot_ask,chair", factId); // 장면 태그가 없던 예전 값
            assertThat(factSourceLoader.syncAllowedImageTags()).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT allowed_image_tags FROM fact_sources WHERE fact_id = ?", String.class, factId))
                    .isEqualTo(seeded);
            assertThat(factSourceLoader.syncAllowedImageTags()).isZero();
        } finally {
            jdbc.update("UPDATE fact_sources SET allowed_image_tags = ? WHERE fact_id = ?", seeded, factId);
        }
    }

    @Test
    @DisplayName("시드에 있는데 DB 에 없던 근거는 seedMissing 이 추가하고, 다시 돌리면 0건이다")
    void 빠진_시드_근거_추가() {
        FactSource backup = factSourceRepository.findByFactId("SAFE-KITCHEN-02").orElseThrow();
        List<String> tags = backup.allowedImageTagList();
        jdbc.update("DELETE FROM fact_sources WHERE fact_id = 'SAFE-KITCHEN-02'");
        try {
            assertThat(factSourceLoader.seedMissing()).isEqualTo(1);
            assertThat(factSourceRepository.findByFactId("SAFE-KITCHEN-02").orElseThrow().allowedImageTagList()).isEqualTo(tags);
            assertThat(factSourceLoader.seedMissing()).isZero();
        } finally {
            factSourceLoader.seedMissing();
        }
    }

    @Test
    @DisplayName("서버의 장면 태그 33종은 프론트 safetyTagCatalog.js 의 safety_*·life_hand_wash 키와 같다(파일이 있을 때)")
    void 프론트_카탈로그와_같다() throws Exception {
        Path catalog = Path.of("..", "src", "ui", "picture", "safetyTagCatalog.js");
        assumeTrue(Files.isRegularFile(catalog), "프론트 카탈로그 파일이 없어 건너뜁니다");
        String js = Files.readString(catalog, StandardCharsets.UTF_8);
        Set<String> keys = new TreeSet<>();
        Matcher m = Pattern.compile("^\\s{2}((?:safety_[a-z0-9_]+|life_hand_wash)):", Pattern.MULTILINE).matcher(js);
        while (m.find()) {
            keys.add(m.group(1));
        }
        assertThat(keys).isEqualTo(new TreeSet<>(SceneTags.all()));
    }
}
