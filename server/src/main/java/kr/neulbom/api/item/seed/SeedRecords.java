package kr.neulbom.api.item.seed;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;
import java.util.Map;

/**
 * seed 폴더의 JSON 파일을 그대로 읽어 담는 모양들. 이름은 JSON 키와 같습니다.
 * (문항 JSON 의 ans, pos 처럼 쓰지 않는 키는 읽지 않습니다.)
 */
public final class SeedRecords {

    private SeedRecords() {
    }

    /** seed/units.json 한 줄 = 묶음(가~마) 설명. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SeedUnit(String label, String place, String theme, String title, String topic, String instruction,
            String summary, String openText) {
    }

    /**
     * seed/mult_items.json 한 줄 = 문항 하나.
     * set=묶음, idx=묶음 안 순서(0부터), no=문항 이름, perGroup=한 묶음의 수, groups=묶음 수,
     * chg=무엇이 바뀌었는지, distractor=쓰지 않는 수, after=다 푼 뒤 보여 줄 것, help=도움말 목록.
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SeedItem(String set, String no, int idx, boolean variant, Integer dan, String kind, String form,
            String pic, String obj, int perGroup, int groups, List<SeedBlank> blanks, boolean handle, String role,
            String chg, String after, String text, String distractor, List<String> help) {
    }

    /** 빈칸 하나: ans=정답, slot=m|g|b, opts=보기 4개. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SeedBlank(int ans, String slot, List<Integer> opts) {
    }

    /** seed/art_manifest.json 전체. items 의 키가 그림 이름입니다. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SeedManifest(Map<String, SeedAsset> items) {
    }

    /** 그림 하나: kind=종류, count=그림 속 물건 수(없으면 null). */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SeedAsset(String kind, Integer count) {
    }
}
