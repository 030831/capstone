package kr.neulbom.api.auth;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/** 지금 요청한 교사 토큰의 sid(= Refresh family). sid 가 없는 토큰이면 null. */
public final class CurrentSession {

    private CurrentSession() {
    }

    public static String sid() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken token) {
            return token.getToken().getClaimAsString(JwtService.CLAIM_SID);
        }
        return null;
    }
}
