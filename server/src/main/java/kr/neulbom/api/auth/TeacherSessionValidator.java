package kr.neulbom.api.auth;

import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * JWT 검증 단계에서 교사 토큰의 sid 가 살아 있는 Refresh family 인지 확인합니다. 아니면 401(로그인 필요).
 * sid 가 없는 토큰(학생 토큰, 테스트가 JwtService.issueAccessToken 으로 직접 만든 토큰)은 이 검사를 건너뜁니다.
 */
@Component
public class TeacherSessionValidator implements OAuth2TokenValidator<Jwt> {

    private static final OAuth2Error REVOKED = new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN, "로그인이 해제된 기기입니다.", null);

    private final SessionActivityChecker checker;

    public TeacherSessionValidator(SessionActivityChecker checker) {
        this.checker = checker;
    }

    @Override
    public OAuth2TokenValidatorResult validate(Jwt jwt) {
        if (!Role.TEACHER.name().equals(jwt.getClaimAsString(JwtService.CLAIM_ROLE))) {
            return OAuth2TokenValidatorResult.success();
        }
        String sid = jwt.getClaimAsString(JwtService.CLAIM_SID);
        if (sid == null || sid.isBlank()) {
            return OAuth2TokenValidatorResult.success();
        }
        return checker.isActive(sid) ? OAuth2TokenValidatorResult.success() : OAuth2TokenValidatorResult.failure(REVOKED);
    }
}
