package kr.neulbom.api.item.seed;

import kr.neulbom.api.item.ErrorCodeFiller;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * 서버가 시작할 때 문항 데이터를 넣고(units 표가 비어 있을 때만), 틀린 보기 중 error_code 가 비어 있는 것을 채웁니다.
 * 검증에 실패하면 예외가 그대로 올라가서 서버 시작이 멈춥니다.
 * <p>트랜잭션은 {@link ItemSeeder#seedIfEmpty()} 에 있습니다. 같은 클래스 안에서 부르면 @Transactional 이
 * 적용되지 않기 때문에 클래스를 둘로 나눴습니다.
 */
@Component
public class ItemSeedRunner implements ApplicationRunner {

    private final ItemSeeder itemSeeder;
    private final ErrorCodeFiller errorCodeFiller;
    private final SceneAssetSeeder sceneAssetSeeder;

    public ItemSeedRunner(ItemSeeder itemSeeder, ErrorCodeFiller errorCodeFiller, SceneAssetSeeder sceneAssetSeeder) {
        this.itemSeeder = itemSeeder;
        this.errorCodeFiller = errorCodeFiller;
        this.sceneAssetSeeder = sceneAssetSeeder;
    }

    @Override
    public void run(ApplicationArguments args) {
        itemSeeder.seedIfEmpty();
        // 그림 35종은 위에서 "비어 있을 때만" 들어갑니다. 장면 태그 33종은 새 DB·기존 DB 모두에서 없는 것만 넣습니다.
        sceneAssetSeeder.registerMissing();
        // 이 기능 전에 넣은 문항(error_code 가 비어 있음)도 고칩니다. 새로 넣은 문항은 이미 채워져 있어 0개입니다.
        errorCodeFiller.fillMissing();
    }
}
