package kr.neulbom.api.pipeline;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FactSourceRepository extends JpaRepository<FactSource, Long> {

    Optional<FactSource> findByFactId(String factId);

    boolean existsByFactId(String factId);

    List<FactSource> findByRiskFlagOrderByFactIdAsc(String riskFlag);

    List<FactSource> findByCategoryOrderByFactIdAsc(String category);
}
