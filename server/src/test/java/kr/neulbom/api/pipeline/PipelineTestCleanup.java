package kr.neulbom.api.pipeline;

import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;

/** 통합 테스트가 만든 안전 묶음·문항·실행 기록을 지워 다른 테스트(ItemSeedTest 의 시드 개수 검사 등)에 영향을 주지 않게 합니다. */
final class PipelineTestCleanup {

    private PipelineTestCleanup() {
    }

    static void deleteItemSet(JdbcTemplate jdbc, String setCode) {
        List<Long> setIds = jdbc.queryForList("SELECT id FROM item_sets WHERE code = ?", Long.class, setCode);
        for (Long setId : setIds) {
            jdbc.update("""
                    DELETE s FROM submissions s
                    JOIN item_results r ON s.item_result_id = r.id
                    JOIN attempt_sessions a ON r.session_id = a.id
                    WHERE a.item_set_id = ?
                    """, setId);
            jdbc.update("""
                    DELETE r FROM item_results r
                    JOIN attempt_sessions a ON r.session_id = a.id
                    WHERE a.item_set_id = ?
                    """, setId);
            jdbc.update("DELETE FROM attempt_sessions WHERE item_set_id = ?", setId);
            jdbc.update("DELETE FROM assignments WHERE item_set_id = ?", setId);
            jdbc.update("UPDATE verification_runs SET approved_item_id = NULL WHERE approved_item_id IN (SELECT id FROM items WHERE item_set_id = ?)", setId);
            jdbc.update("DELETE FROM items WHERE item_set_id = ?", setId);
            jdbc.update("DELETE FROM item_sets WHERE id = ?", setId);
        }
        Integer remaining = jdbc.queryForObject(
                "SELECT COUNT(*) FROM item_sets s JOIN units u ON s.unit_id = u.id WHERE u.label = '안'", Integer.class);
        if (remaining != null && remaining == 0) {
            jdbc.update("DELETE FROM units WHERE label = '안'");
        }
    }

    static void deleteRuns(JdbcTemplate jdbc, List<Long> runIds) {
        for (Long id : runIds) {
            jdbc.update("DELETE FROM verification_runs WHERE id = ?", id);
        }
    }
}
