package kr.neulbom.api.item;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ItemSetRepository extends JpaRepository<ItemSet, Long> {

    List<ItemSet> findByStatusOrderByIdAsc(ApprovalStatus status);

    Optional<ItemSet> findByCode(String code);
}
