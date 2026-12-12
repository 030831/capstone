package kr.neulbom.api.auth;

import java.time.Duration;
import java.time.Instant;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

/**
 * 액세스 토큰(JWT, HS256)을 발급합니다. 검증은 Spring Security 가 {@link JwtConfig} 의 JwtDecoder 로 합니다.
 * <p>교사 토큰에는 sid 클레임(= Refresh 토큰 family_id)을 넣습니다. 검증할 때 그 family 가 아직 살아 있는지 보므로
 * ({@link TeacherSessionValidator}) 원격 로그아웃·탈취 감지·비밀번호 변경이 그 기기의 액세스 토큰까지 바로 끊습니다.
 */
@Service
public class JwtService {

    public static final String CLAIM_ROLE = "role";
    public static final String CLAIM_SID = "sid";

    private final JwtEncoder encoder;
    private final JwtProperties props;

    public JwtService(JwtEncoder encoder, JwtProperties props) {
        this.encoder = encoder;
        this.props = props;
    }

    /** sid 없는 토큰(학생 토큰). 교사에게 쓰면 세션 검사를 건너뛰므로 교사 로그인은 {@link #issueTeacherAccessToken}. */
    public String issueAccessToken(AuthPrincipal principal) {
        Duration ttl = principal.role() == Role.STUDENT ? props.studentTokenTtl() : props.accessTokenTtl();
        return encode(principal, null, ttl);
    }

    public String issueTeacherAccessToken(AuthPrincipal principal, String sessionFamilyId) {
        return encode(principal, sessionFamilyId, props.accessTokenTtl());
    }

    public long teacherAccessTtlSeconds() {
        return props.accessTokenTtl().toSeconds();
    }

    private String encode(AuthPrincipal principal, String sid, Duration ttl) {
        Instant now = Instant.now();
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .issuer(JwtConfig.ISSUER)
                .issuedAt(now)
                .expiresAt(now.plus(ttl))
                .subject(principal.subject())
                .claim(CLAIM_ROLE, principal.role().name());
        if (sid != null) {
            claims.claim(CLAIM_SID, sid);
        }
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
    }
}
