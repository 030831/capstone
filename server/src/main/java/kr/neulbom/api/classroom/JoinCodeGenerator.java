package kr.neulbom.api.classroom;

import java.security.SecureRandom;
import java.util.function.Predicate;
import org.springframework.stereotype.Component;

/** 헷갈리기 쉬운 글자(0/O, 1/I)를 뺀 6자리 학급 코드를 만듭니다. */
@Component
public class JoinCodeGenerator {

    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int LENGTH = 6;
    private final SecureRandom random = new SecureRandom();

    /** 이미 쓰는 코드와 겹치지 않는 코드를 돌려줍니다. */
    public String generateUnique(Predicate<String> alreadyUsed) {
        for (int i = 0; i < 20; i++) {
            String code = generate();
            if (!alreadyUsed.test(code)) {
                return code;
            }
        }
        throw new IllegalStateException("학급 코드를 20번 만들었지만 모두 겹쳤습니다");
    }

    private String generate() {
        StringBuilder sb = new StringBuilder(LENGTH);
        for (int i = 0; i < LENGTH; i++) {
            sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }
}
