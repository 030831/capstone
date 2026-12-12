package kr.neulbom.api.item;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ItemBlankOptionRepository extends JpaRepository<ItemBlankOption, Long> {

    /** 이유(error_code)가 아직 비어 있는 틀린 보기. 빈칸과 문항을 함께 읽습니다(규칙에 m, g, 종류가 필요함). */
    @Query("""
            select o from ItemBlankOption o join fetch o.blank b join fetch b.item
            where o.errorCode is null and o.value <> b.answer
            """)
    List<ItemBlankOption> findWrongOptionsWithoutErrorCode();
}
