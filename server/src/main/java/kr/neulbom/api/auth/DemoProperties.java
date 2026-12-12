package kr.neulbom.api.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 neulbom.demo 설정.
 *
 * @param loginEnabled 로그인 화면의 "시연 교사 계정으로 체험하기"(POST /api/auth/teacher/demo-login)를 허용할지.
 *                     기본 false(운영), local 프로파일만 true.
 */
@ConfigurationProperties(prefix = "neulbom.demo")
public record DemoProperties(Boolean loginEnabled) {

    public DemoProperties {
        loginEnabled = loginEnabled != null && loginEnabled;
    }
}
