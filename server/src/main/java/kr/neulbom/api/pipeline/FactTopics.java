package kr.neulbom.api.pipeline;

import java.util.LinkedHashMap;
import java.util.Map;

/** factId 접두사로 정하는 교사 화면용 한국어 주제 이름. */
final class FactTopics {

    private static final Map<String, String> BY_PREFIX = new LinkedHashMap<>();

    static {
        BY_PREFIX.put("SAFE-QUAKE", "지진 안전");
        BY_PREFIX.put("SAFE-FIRE", "화재 안전");
        BY_PREFIX.put("SAFE-ELEC", "전기 안전");
        BY_PREFIX.put("SAFE-GAS", "가스 안전");
        BY_PREFIX.put("SAFE-CHOKE", "응급·음식 안전");
        BY_PREFIX.put("SAFE-BURN", "화상 응급처치");
        BY_PREFIX.put("SAFE-TRAFFIC", "교통 안전");
        BY_PREFIX.put("SAFE-MED", "의약품 안전");
        BY_PREFIX.put("SAFE-CHEM", "생활화학 안전");
        BY_PREFIX.put("SAFE-BLEED", "출혈 응급처치");
        BY_PREFIX.put("SAFE-HEAT", "폭염·건강 안전");
        BY_PREFIX.put("SAFE-ELEV", "승강기 안전");
        BY_PREFIX.put("SAFE-FLOOD", "호우·태풍 안전");
        BY_PREFIX.put("SAFE-WATER", "물놀이 안전");
        BY_PREFIX.put("SAFE-COLD", "한파·빙판 안전");
        BY_PREFIX.put("SAFE-STRANGER", "실종·유괴 예방");
        BY_PREFIX.put("SAFE-KITCHEN", "주방 안전");
        BY_PREFIX.put("LIFE-WASH", "위생·손씻기");
        BY_PREFIX.put("LIFE-FOOD", "음식·보관 안전");
        BY_PREFIX.put("LIFE-STORE", "가게 이용 예절");
        BY_PREFIX.put("CURR-", "수학 성취기준");
    }

    private FactTopics() {
    }

    /** 접두사가 목록에 없으면 "기타 근거". */
    static String topicOf(String factId) {
        if (factId == null) {
            return "기타 근거";
        }
        for (Map.Entry<String, String> e : BY_PREFIX.entrySet()) {
            String prefix = e.getKey();
            // "SAFE-FIRE" 가 "SAFE-FIREWORK-01" 같은 다른 접두사를 잘못 잡지 않도록 구분자(-)까지 맞춥니다.
            boolean match = prefix.endsWith("-") ? factId.startsWith(prefix) : factId.startsWith(prefix + "-");
            if (match) {
                return e.getValue();
            }
        }
        return "기타 근거";
    }
}
