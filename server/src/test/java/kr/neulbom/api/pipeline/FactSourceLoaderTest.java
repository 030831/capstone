package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.pipeline.FactSourceLoader.FactRecord;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class FactSourceLoaderTest extends IntegrationTestSupport {

    @Autowired
    private FactSourceLoader factSourceLoader;

    @Autowired
    private FactSourceRepository factSourceRepository;

    @Test
    @DisplayName("서버 시작 시 공식 근거 시드 25건(교육과정 성취기준 + 안전수칙)이 적재되어 있다")
    void 시드_25건_적재_확인() {
        assertThat(factSourceRepository.count()).isGreaterThanOrEqualTo(25);
        assertThat(factSourceRepository.findByFactId("CURR-9MATH01-08")).isPresent();
        assertThat(factSourceRepository.findByFactId("SAFE-CHOKE-01"))
                .isPresent()
                .get()
                .satisfies(f -> {
                    assertThat(f.isRisky()).isTrue();
                    assertThat(f.allowedImageTagList()).contains("mascot_ask");
                });
    }

    @Test
    @DisplayName("팀원 공식 근거 XML/JSON 파일을 추가 적재할 수 있고 중복 factId 는 건너뛴다")
    void XML_및_JSON_추가_적재_테스트() {
        String xmlFactId = "TEST-XML-" + UUID.randomUUID().toString().substring(0, 8);
        String xml = """
                <facts>
                  <fact>
                    <factId>%s</factId>
                    <sourceOrg>행정안전부 테스트</sourceOrg>
                    <standardCode>MOIS-TEST-01</standardCode>
                    <category>SAFETY_LIFE</category>
                    <factText>비상구 표시를 따라 안전한 곳으로 이동한다.</factText>
                    <safeActionHint>비상구 표시를 따라 이동한다.</safeActionHint>
                    <dangerActionHint>어두운 방에 숨는다</dangerActionHint>
                    <riskFlag>Y</riskFlag>
                    <allowedImageTags><tag>mascot_point</tag><tag>mascot_ask</tag></allowedImageTags>
                  </fact>
                </facts>
                """.formatted(xmlFactId);

        try {
            List<FactRecord> parsed = factSourceLoader.readXml(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
            assertThat(parsed).hasSize(1);
            assertThat(parsed.get(0).allowedImageTags()).containsExactly("mascot_point", "mascot_ask");

            int first = factSourceLoader.importRecords(parsed);
            int second = factSourceLoader.importRecords(parsed);
            assertThat(first).isEqualTo(1);
            assertThat(second).isZero();
            assertThat(factSourceRepository.findByFactId(xmlFactId)).isPresent();
        } finally {
            factSourceRepository.findByFactId(xmlFactId).ifPresent(factSourceRepository::delete);
        }
    }
}
