package kr.neulbom.api.auth;

/**
 * 로그인한 사람. JWT 의 subject("teacher:12" 또는 "student:34")에서 다시 만듭니다.
 *
 * @param role 교사 또는 학생
 * @param id   teachers.id 또는 students.id
 */
public record AuthPrincipal(Role role, long id) {

    public String subject() {
        return role.name().toLowerCase() + ":" + id;
    }

    public static AuthPrincipal fromSubject(String subject) {
        int colon = subject.indexOf(':');
        if (colon <= 0) {
            throw new IllegalArgumentException("잘못된 subject: " + subject);
        }
        Role role = Role.valueOf(subject.substring(0, colon).toUpperCase());
        long id = Long.parseLong(subject.substring(colon + 1));
        return new AuthPrincipal(role, id);
    }
}
