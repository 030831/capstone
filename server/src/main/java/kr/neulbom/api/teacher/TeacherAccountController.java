package kr.neulbom.api.teacher;

import jakarta.validation.Valid;
import java.util.List;
import kr.neulbom.api.auth.AuthDtos.AuditLogView;
import kr.neulbom.api.auth.AuthDtos.ChangePasswordRequest;
import kr.neulbom.api.auth.AuthDtos.PasswordChangeResponse;
import kr.neulbom.api.auth.AuthDtos.SessionView;
import kr.neulbom.api.auth.AuthDtos.TeacherAccount;
import kr.neulbom.api.auth.AuthDtos.UpdateProfileRequest;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.auth.CurrentSession;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 교사: 내 계정·보안(P1 계약서 /api/teacher/account/**). */
@RestController
@RequestMapping("/api/teacher/account")
public class TeacherAccountController {

    private final TeacherAccountService service;

    public TeacherAccountController(TeacherAccountService service) {
        this.service = service;
    }

    @GetMapping("/me")
    public TeacherAccount me(@CurrentPrincipal AuthPrincipal me) {
        return service.me(me.id());
    }

    @PatchMapping("/profile")
    public TeacherAccount updateProfile(@CurrentPrincipal AuthPrincipal me, @Valid @RequestBody UpdateProfileRequest req) {
        return service.updateProfile(me.id(), req);
    }

    @PostMapping("/password")
    public ResponseEntity<PasswordChangeResponse> changePassword(@CurrentPrincipal AuthPrincipal me,
            @Valid @RequestBody ChangePasswordRequest req) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.changePassword(me.id(), CurrentSession.sid(), req));
    }

    @GetMapping("/sessions")
    public List<SessionView> sessions(@CurrentPrincipal AuthPrincipal me) {
        return service.sessions(me.id(), CurrentSession.sid());
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<Void> revokeSession(@CurrentPrincipal AuthPrincipal me, @PathVariable long sessionId) {
        service.revokeSession(me.id(), sessionId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/audit-logs")
    public List<AuditLogView> auditLogs(@CurrentPrincipal AuthPrincipal me, @RequestParam(required = false) Integer limit) {
        return service.auditLogs(me.id(), limit);
    }
}
