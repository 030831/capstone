package kr.neulbom.api.pipeline;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** 서버 시작 시 시드 근거 중 DB 에 없는 것을 추가하고, 이미 있는 시드 근거의 허용 그림 태그를 시드와 맞춥니다(모두 멱등). */
@Component
public class FactSourceSeedRunner implements ApplicationRunner {

    private final FactSourceLoader factSourceLoader;

    public FactSourceSeedRunner(FactSourceLoader factSourceLoader) {
        this.factSourceLoader = factSourceLoader;
    }

    @Override
    public void run(ApplicationArguments args) {
        factSourceLoader.seedMissing();
        factSourceLoader.syncAllowedImageTags();
    }
}
