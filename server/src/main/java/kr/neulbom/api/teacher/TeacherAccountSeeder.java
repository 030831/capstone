package kr.neulbom.api.teacher;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * 서버가 시작할 때 설정값(neulbom.seed.teacher.*)에 교사 계정이 적혀 있으면 한 번 만듭니다.
 * 같은 이메일이 이미 있으면 아무것도 하지 않습니다. 이 계정이 시연 계정(demoAccount=true)이 됩니다.
 * 공개 가입은 POST /api/auth/teacher/signup 입니다.
 */
@Component
public class TeacherAccountSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(TeacherAccountSeeder.class);

    private final TeacherRepository teacherRepository;
    private final PasswordEncoder passwordEncoder;
    private final String email;
    private final String password;
    private final String name;

    public TeacherAccountSeeder(TeacherRepository teacherRepository, PasswordEncoder passwordEncoder,
            @Value("${neulbom.seed.teacher.email:}") String email,
            @Value("${neulbom.seed.teacher.password:}") String password,
            @Value("${neulbom.seed.teacher.name:}") String name) {
        this.teacherRepository = teacherRepository;
        this.passwordEncoder = passwordEncoder;
        this.email = email;
        this.password = password;
        this.name = name;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (email.isBlank() || password.isBlank() || name.isBlank()) {
            return; // 설정이 없으면(운영) 만들지 않습니다.
        }
        String normalized = email.strip().toLowerCase();
        if (teacherRepository.existsByEmail(normalized)) {
            return;
        }
        teacherRepository.save(new Teacher(normalized, passwordEncoder.encode(password), name));
        log.info("교사 계정을 만들었습니다: {}", normalized);
    }
}
