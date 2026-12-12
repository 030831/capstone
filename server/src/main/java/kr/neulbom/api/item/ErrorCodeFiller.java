package kr.neulbom.api.item;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 보기의 error_code(대표 가능한 이유)를 채웁니다.
 * <ul>
 *   <li>문항을 처음 넣을 때: {@link #fillOptionsOf(ItemBlank)} 를 불러 보기마다 채웁니다.</li>
 *   <li>서버가 시작할 때: {@link #fillMissing()} 가 error_code 가 비어 있는 틀린 보기만 찾아 채웁니다.
 *       이미 데이터가 들어 있던 DB 도 이렇게 고쳐집니다. 이미 채워진 값은 건드리지 않으므로 여러 번 시작해도 결과가 같습니다.</li>
 * </ul>
 * 정답 보기는 항상 null 로 둡니다.
 */
@Service
public class ErrorCodeFiller {

    private static final Logger log = LoggerFactory.getLogger(ErrorCodeFiller.class);

    private final ItemBlankOptionRepository optionRepository;

    public ErrorCodeFiller(ItemBlankOptionRepository optionRepository) {
        this.optionRepository = optionRepository;
    }

    /** 빈칸의 보기 전부에 대표 이유를 넣습니다(정답 보기는 null). 저장은 부르는 쪽의 트랜잭션에서 됩니다. */
    public static void fillOptionsOf(ItemBlank blank) {
        for (ItemBlankOption option : blank.getOptions()) {
            option.fillErrorCode(representativeReason(blank, option.getValue()));
        }
    }

    /** @return 이번에 채운 보기 수 */
    @Transactional
    public int fillMissing() {
        List<ItemBlankOption> missing = optionRepository.findWrongOptionsWithoutErrorCode();
        for (ItemBlankOption option : missing) {
            option.fillErrorCode(representativeReason(option.getBlank(), option.getValue()));
        }
        if (!missing.isEmpty()) {
            log.info("틀린 보기 {}개에 가능한 이유(error_code)를 채웠습니다.", missing.size());
        }
        return missing.size();
    }

    /** 대표 이유 = 규칙 목록의 첫 번째. 정답이면 null. */
    private static ErrorReason representativeReason(ItemBlank blank, int value) {
        if (blank.isCorrect(value)) {
            return null;
        }
        return ErrorReasonRules.reasonsFor(blank, value).get(0);
    }
}
