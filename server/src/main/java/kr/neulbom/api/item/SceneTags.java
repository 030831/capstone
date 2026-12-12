package kr.neulbom.api.item;

import java.util.List;
import java.util.Set;

/**
 * 생활·안전 문항 그림으로 쓰는 닫힌 SVG 장면 태그 33종.
 * 프론트 {@code src/ui/picture/safetyTagCatalog.js} 의 {@code safety_*}, {@code life_hand_wash} 항목과 같아야 하며
 * (SceneTagsTest 가 파일이 있을 때 대조합니다) 서버 시작 시 assets 표에 kind={@value #KIND} 로 등록됩니다.
 */
public final class SceneTags {

    public static final String KIND = "scene_svg";
    public static final String FILE_PREFIX = "svg:";

    private static final List<String> ORDERED = List.of(
            "safety_fire_exit", "safety_fire_towel", "safety_fire_alarm",
            "safety_elec_plug", "safety_elec_multitap",
            "safety_gas_window", "safety_gas_valve",
            "safety_quake_desk", "safety_quake_park",
            "safety_burn_water",
            "safety_choke_119", "safety_choke_chew",
            "safety_traffic_crosswalk", "safety_traffic_sidewalk",
            "safety_med_water",
            "safety_chem_bottle", "safety_chem_vent",
            "safety_bleed_nose", "safety_bleed_gauze",
            "safety_heat_shade",
            "safety_elev_button", "safety_escalator_rail",
            "safety_flood_high", "safety_typhoon_indoor",
            "safety_water_vest", "safety_water_throw",
            "safety_cold_gloves", "safety_cold_warm",
            "safety_missing_stop", "safety_stranger_no",
            "safety_kitchen_microwave", "safety_kitchen_handle",
            "life_hand_wash");

    private static final Set<String> ALL = Set.copyOf(ORDERED);

    private SceneTags() {
    }

    /** 등록 순서대로의 33종. */
    public static List<String> ordered() {
        return ORDERED;
    }

    public static Set<String> all() {
        return ALL;
    }

    public static boolean isScene(String tag) {
        return tag != null && ALL.contains(tag);
    }

    public static String fileNameOf(String tag) {
        return FILE_PREFIX + tag;
    }
}
