package kr.neulbom.api.item;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ItemRepository extends JpaRepository<Item, Long> {

    /** 문항은 항상 seq 순서입니다. 서버가 순서를 바꾸지 않습니다. */
    List<Item> findByItemSetIdOrderBySeqAsc(Long itemSetId);

    long countByItemSetId(Long itemSetId);

    /** 묶음마다 문항 수: [item_set_id, 문항 수] 목록. */
    @Query("select i.itemSet.id, count(i) from Item i group by i.itemSet.id")
    List<Object[]> countItemsPerSet();
}
