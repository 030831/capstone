package kr.neulbom.api.item;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.beans.factory.annotation.Autowired;

class ItemDeleteProtectionTest extends IntegrationTestSupport {

    @Autowired
    PlatformTransactionManager transactionManager;

    @Test
    @DisplayName("학생 결과(item_results)가 있는 문항을 지우려 하면 DB 가 FK 로 막는다")
    void 결과가_있는_문항은_지울_수_없다() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);

        assertThatThrownBy(() -> jdbc.update("DELETE FROM items WHERE id = ?", itemId))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM items WHERE id = ?", Integer.class, itemId)).isEqualTo(1);
    }

    @Test
    @DisplayName("결과가 없는 문항을 지우면 빈칸·보기·도움말이 함께 지워진다(CASCADE) — 확인 후 되돌림")
    void 문항_내부는_함께_지워진다() {
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        tx.executeWithoutResult(status -> {
            // 아직 어떤 회차에도 쓰이지 않은 문항 하나를 고릅니다.
            Long itemId = jdbc.queryForObject("""
                    SELECT i.id FROM items i WHERE NOT EXISTS (SELECT 1 FROM item_results r WHERE r.item_id = i.id)
                    ORDER BY i.id DESC LIMIT 1
                    """, Long.class);
            java.util.List<Long> blankIds = jdbc.queryForList("SELECT id FROM item_blanks WHERE item_id = ?", Long.class, itemId);
            assertThat(blankIds).isNotEmpty();

            jdbc.update("DELETE FROM items WHERE id = ?", itemId);

            String inBlanks = String.join(",", blankIds.stream().map(String::valueOf).toList());
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM item_blank_options WHERE blank_id IN (" + inBlanks + ")",
                    Integer.class)).isZero();

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM item_blanks WHERE item_id = ?", Integer.class, itemId)).isZero();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM item_helps WHERE item_id = ?", Integer.class, itemId)).isZero();
            status.setRollbackOnly(); // 다른 테스트가 문항 수를 세므로 지운 것을 되돌립니다.
        });
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM items", Integer.class)).isEqualTo(159);
    }
}
