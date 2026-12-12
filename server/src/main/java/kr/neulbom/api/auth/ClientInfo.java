package kr.neulbom.api.auth;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * 요청한 기기 정보(마스킹한 원격 주소, 잘라 낸 User-Agent, 화면용 기기 이름).
 * <p>원격 주소는 request.getRemoteAddr() 만 씁니다. X-Forwarded-For 헤더는 요청하는 쪽이 마음대로 꾸밀 수 있어서
 * 믿지 않습니다(프록시 뒤에 둘 때는 서버 설정 server.forward-headers-strategy 로 신뢰할 프록시를 따로 정해야 함).
 *
 * @param remoteAddr 원격 주소 원문(속도 제한 키에만 쓰고 저장하지 않음)
 * @param ipMasked   저장·표시용 마스킹 주소(예: 127.0.0.x)
 * @param userAgent  255자로 자른 User-Agent(없으면 null)
 */
public record ClientInfo(String remoteAddr, String ipMasked, String userAgent) {

    static final int USER_AGENT_MAX = 255;
    private static final Pattern IP_LITERAL = Pattern.compile("^[0-9A-Fa-f:.%a-zA-Z]+$");

    public static ClientInfo of(HttpServletRequest request) {
        String remote = request.getRemoteAddr();
        return new ClientInfo(remote, maskIp(remote), truncateUserAgent(request.getHeader("User-Agent")));
    }

    public static ClientInfo unknown() {
        return new ClientInfo("unknown", null, null);
    }

    /** IPv4 는 마지막 칸을 x 로(127.0.0.x), IPv6 는 앞 3블록 + ":x". 주소 모양이 아니면 null. */
    public static String maskIp(String ip) {
        if (ip == null || ip.isBlank() || !IP_LITERAL.matcher(ip).matches()
                || !(ip.contains(":") || ip.chars().allMatch(c -> Character.isDigit(c) || c == '.'))) {
            return null;
        }
        try {
            // 숫자 주소만 넘기므로 DNS 조회는 일어나지 않습니다.
            InetAddress addr = InetAddress.getByName(ip);
            byte[] b = addr.getAddress();
            if (addr instanceof Inet4Address) {
                return (b[0] & 0xff) + "." + (b[1] & 0xff) + "." + (b[2] & 0xff) + ".x";
            }
            if (addr instanceof Inet6Address) {
                return String.format("%x:%x:%x:x", ((b[0] & 0xff) << 8) | (b[1] & 0xff),
                        ((b[2] & 0xff) << 8) | (b[3] & 0xff), ((b[4] & 0xff) << 8) | (b[5] & 0xff));
            }
        } catch (Exception e) {
            return null;
        }
        return null;
    }

    public static String truncateUserAgent(String ua) {
        if (ua == null || ua.isBlank()) {
            return null;
        }
        String s = ua.strip();
        return s.length() <= USER_AGENT_MAX ? s : s.substring(0, USER_AGENT_MAX);
    }

    /** User-Agent 로 만든 화면용 기기 이름. 예: "Chrome · macOS", "Safari · iPad", "알 수 없는 기기". */
    public static String deviceLabel(String ua) {
        if (ua == null || ua.isBlank()) {
            return "알 수 없는 기기";
        }
        String u = ua.toLowerCase(Locale.ROOT);
        String browser = null;
        if (u.contains("edg/")) {
            browser = "Edge";
        } else if (u.contains("samsungbrowser")) {
            browser = "삼성 인터넷";
        } else if (u.contains("whale/")) {
            browser = "Whale";
        } else if (u.contains("firefox/") || u.contains("fxios")) {
            browser = "Firefox";
        } else if (u.contains("chrome/") || u.contains("crios")) {
            browser = "Chrome";
        } else if (u.contains("safari/")) {
            browser = "Safari";
        }
        String os = null;
        if (u.contains("ipad")) {
            os = "iPad";
        } else if (u.contains("iphone")) {
            os = "iPhone";
        } else if (u.contains("android")) {
            os = "Android";
        } else if (u.contains("cros")) {
            os = "ChromeOS";
        } else if (u.contains("windows")) {
            os = "Windows";
        } else if (u.contains("mac os x") || u.contains("macintosh")) {
            os = "macOS";
        } else if (u.contains("linux")) {
            os = "Linux";
        }
        if (browser != null && os != null) {
            return browser + " · " + os;
        }
        if (browser != null) {
            return browser;
        }
        return os != null ? os : "알 수 없는 기기";
    }
}
