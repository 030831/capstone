package kr.neulbom.api.item.seed;

import java.util.HashSet;
import java.util.Set;
import kr.neulbom.api.item.ApprovalStatus;
import kr.neulbom.api.item.Asset;
import kr.neulbom.api.item.AssetRepository;
import kr.neulbom.api.item.SceneTags;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * SVG 장면 태그 33종을 assets 표에 "없는 것만" 넣습니다(멱등).
 * ItemSeeder 는 units 표가 비었을 때만 도는 반면, 이 등록은 새 DB 와 이미 문항이 들어 있는 기존 DB 모두에서
 * 매번 시작할 때 안전하게 돌 수 있어야 하므로 따로 둡니다.
 */
@Service
public class SceneAssetSeeder {

    private static final Logger log = LoggerFactory.getLogger(SceneAssetSeeder.class);

    private final AssetRepository assetRepository;

    public SceneAssetSeeder(AssetRepository assetRepository) {
        this.assetRepository = assetRepository;
    }

    /** @return 이번에 새로 넣은 장면 태그 수 */
    @Transactional
    public int registerMissing() {
        Set<String> existing = new HashSet<>();
        assetRepository.findAll().forEach(a -> existing.add(a.getName()));
        int inserted = 0;
        for (String tag : SceneTags.ordered()) {
            if (existing.contains(tag)) {
                continue;
            }
            assetRepository.save(new Asset(tag, SceneTags.KIND, null, SceneTags.fileNameOf(tag), ApprovalStatus.APPROVED));
            inserted++;
        }
        if (inserted > 0) {
            log.info("SVG 장면 태그를 등록했습니다: {}종", inserted);
        }
        return inserted;
    }
}
