package kr.neulbom.api.learning;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaperAnswerRepository extends JpaRepository<PaperAnswer, Long> {

    /** 문항 결과 하나의 빈칸별 값(빈칸 순서). */
    List<PaperAnswer> findByItemResultIdOrderByBlankSeqAsc(Long itemResultId);

    /** 한 회차의 모든 종이 값(교사 회차 결과를 만들 때 한 번에 읽음). */
    List<PaperAnswer> findByItemResult_Session_IdOrderByBlankSeqAsc(Long sessionId);
}
