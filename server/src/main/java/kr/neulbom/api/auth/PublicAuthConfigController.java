package kr.neulbom.api.auth;

import kr.neulbom.api.auth.AuthDtos.PasswordPolicyView;
import kr.neulbom.api.auth.AuthDtos.PublicAuthConfig;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** 로그인 화면이 처음 열릴 때 읽는 공개 설정(가입 가능 여부, 시연 체험 버튼, 비밀번호 규칙). */
@RestController
public class PublicAuthConfigController {

    private final DemoProperties demoProperties;

    public PublicAuthConfigController(DemoProperties demoProperties) {
        this.demoProperties = demoProperties;
    }

    @GetMapping("/api/public/auth/config")
    public PublicAuthConfig config() {
        return new PublicAuthConfig(true, demoProperties.loginEnabled(), new PasswordPolicyView(
                PasswordPolicy.MIN_LENGTH, PasswordPolicy.MAX_LENGTH, PasswordPolicy.MIN_CHAR_CLASSES));
    }
}
