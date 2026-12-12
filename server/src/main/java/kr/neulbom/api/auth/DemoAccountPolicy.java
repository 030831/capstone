package kr.neulbom.api.auth;

import java.util.Locale;
import java.util.Optional;
import kr.neulbom.api.teacher.Teacher;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 시연 교사 계정(설정 neulbom.seed.teacher.email)인지 판단합니다. 시연 계정은 demoAccount=true 로 내려가고,
 * 시연 시더가 그 비밀번호로 로그인하므로 비밀번호 변경을 막습니다.
 */
@Component
public class DemoAccountPolicy {

    private final String demoEmail;

    public DemoAccountPolicy(@Value("${neulbom.seed.teacher.email:}") String demoEmail) {
        this.demoEmail = demoEmail == null ? "" : demoEmail.strip().toLowerCase(Locale.ROOT);
    }

    public boolean isDemo(Teacher teacher) {
        return !demoEmail.isEmpty() && demoEmail.equals(teacher.getEmail());
    }

    public Optional<String> demoEmail() {
        return demoEmail.isEmpty() ? Optional.empty() : Optional.of(demoEmail);
    }

    public AuthDtos.TeacherAccount view(Teacher t) {
        return new AuthDtos.TeacherAccount(t.getId(), t.getName(), t.getEmail(), t.getSchoolName(), t.getRoleTitle(),
                t.getCreatedAt(), t.getLastLoginAt(), isDemo(t));
    }
}
