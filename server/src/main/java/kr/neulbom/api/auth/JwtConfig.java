package kr.neulbom.api.auth;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/** JWT 서명 키와 발급기(Encoder)·검증기(Decoder)를 만듭니다. */
@Configuration
public class JwtConfig {

    /** HS256 은 비밀키가 최소 256비트(32바이트)여야 안전합니다. */
    static final int MIN_SECRET_BYTES = 32;
    static final String ISSUER = "neulbom";

    /**
     * 비밀키가 없거나 짧으면 여기서 예외를 던집니다. 이 빈을 못 만들면 애플리케이션 컨텍스트가 뜨지 않으므로
     * "비밀키 없이 서버가 켜지는 일"이 생기지 않습니다.
     */
    @Bean
    SecretKey jwtSecretKey(JwtProperties props) {
        String secret = props.secret();
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("환경변수 JWT_SECRET 이 없습니다. 32바이트 이상의 비밀키를 넣어야 서버가 시작합니다.");
        }
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("JWT_SECRET 이 " + bytes.length + "바이트입니다. 32바이트 이상이어야 서버가 시작합니다.");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey key) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey key, TeacherSessionValidator sessionValidator) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        // 서명 + 만료 시간 + 발급자(iss)를 검사하고, 교사 토큰이면 sid 의 기기 세션이 살아 있는지도 봅니다.
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(ISSUER), sessionValidator));
        return decoder;
    }
}
