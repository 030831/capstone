package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ClientInfoTest {

    @Test
    @DisplayName("원격 주소는 IPv4 마지막 칸, IPv6 앞 3블록 뒤를 가리고, 주소 모양이 아니면 저장하지 않는다")
    void 주소_마스킹() {
        assertThat(ClientInfo.maskIp("127.0.0.1")).isEqualTo("127.0.0.x");
        assertThat(ClientInfo.maskIp("203.0.113.77")).isEqualTo("203.0.113.x");
        assertThat(ClientInfo.maskIp("0:0:0:0:0:0:0:1")).isEqualTo("0:0:0:x");
        assertThat(ClientInfo.maskIp("2001:db8:85a3::8a2e:370:7334")).isEqualTo("2001:db8:85a3:x");
        assertThat(ClientInfo.maskIp("evil.example.com")).isNull(); // DNS 조회를 하지 않는다
        assertThat(ClientInfo.maskIp(null)).isNull();
    }

    @Test
    @DisplayName("User-Agent 는 255자로 자르고, 화면용 기기 이름을 만든다")
    void 기기_이름() {
        assertThat(ClientInfo.truncateUserAgent("x".repeat(400))).hasSize(255);
        assertThat(ClientInfo.deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                + "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).isEqualTo("Chrome · macOS");
        assertThat(ClientInfo.deviceLabel("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
                + "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).isEqualTo("Safari · iPad");
        assertThat(ClientInfo.deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
                + "Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0")).isEqualTo("Edge · Windows");
        assertThat(ClientInfo.deviceLabel(null)).isEqualTo("알 수 없는 기기");
        assertThat(ClientInfo.deviceLabel("curl/8.0")).isEqualTo("알 수 없는 기기");
    }
}
