package kr.neulbom.api.item.seed;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import kr.neulbom.api.item.seed.SeedRecords.SeedItem;
import kr.neulbom.api.item.seed.SeedRecords.SeedManifest;
import kr.neulbom.api.item.seed.SeedRecords.SeedUnit;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/** seed 폴더의 JSON 파일을 읽습니다. 문항은 읽자마자 {@link ItemSeedValidator} 로 검사합니다. */
@Component
public class ItemSeedReader {

    static final String UNITS = "seed/units.json";
    static final String ITEMS = "seed/mult_items.json";
    static final String MANIFEST = "seed/art_manifest.json";

    private final ObjectMapper objectMapper;

    public ItemSeedReader(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public List<SeedUnit> readUnits() {
        try (InputStream in = open(UNITS)) {
            return objectMapper.readValue(in, new TypeReference<List<SeedUnit>>() { });
        } catch (IOException e) {
            throw new IllegalStateException(UNITS + " 를 읽지 못했습니다", e);
        }
    }

    public List<SeedItem> readItems() {
        try (InputStream in = open(ITEMS)) {
            return readItems(in);
        } catch (IOException e) {
            throw new IllegalStateException(ITEMS + " 를 읽지 못했습니다", e);
        }
    }

    /** 문항 JSON 을 읽고 검증합니다. 정답이 규칙과 다르면 IllegalStateException. */
    public List<SeedItem> readItems(InputStream in) {
        List<SeedItem> items = objectMapper.readValue(in, new TypeReference<List<SeedItem>>() { });
        ItemSeedValidator.validate(items);
        return items;
    }

    public SeedManifest readManifest() {
        try (InputStream in = open(MANIFEST)) {
            return objectMapper.readValue(in, SeedManifest.class);
        } catch (IOException e) {
            throw new IllegalStateException(MANIFEST + " 를 읽지 못했습니다", e);
        }
    }

    private static InputStream open(String path) throws IOException {
        return new ClassPathResource(path).getInputStream();
    }
}
