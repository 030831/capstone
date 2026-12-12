package kr.neulbom.api.pipeline;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * 공식 근거 데이터(JSON / XML)를 읽어 {@code fact_sources} 표에 적재합니다.
 * 시드 25건뿐 아니라 향후 팀원의 137사실 JSON/XML 파일도 같은 메서드로 추가 적재할 수 있습니다.
 */
@Service
public class FactSourceLoader {

    private static final Logger log = LoggerFactory.getLogger(FactSourceLoader.class);
    static final String SEED_FACTS_PATH = "seed/seed_facts.json";

    private final ObjectMapper objectMapper;
    private final FactSourceRepository factSourceRepository;
    private final Clock clock;

    public FactSourceLoader(ObjectMapper objectMapper, FactSourceRepository factSourceRepository, Clock clock) {
        this.objectMapper = objectMapper;
        this.factSourceRepository = factSourceRepository;
        this.clock = clock;
    }

    public record FactRecord(
            String factId,
            String sourceOrg,
            String standardCode,
            String category,
            String factText,
            String safeActionHint,
            String dangerActionHint,
            String riskFlag,
            List<String> allowedImageTags) {
    }

    /** 클래스패스 시드 JSON(25건)을 읽습니다. */
    public List<FactRecord> readSeedJson() {
        try (InputStream in = new ClassPathResource(SEED_FACTS_PATH).getInputStream()) {
            return readJson(in);
        } catch (IOException e) {
            throw new IllegalStateException(SEED_FACTS_PATH + " 를 읽지 못했습니다", e);
        }
    }

    /** JSON 스트림에서 공식 근거 목록을 읽습니다. */
    public List<FactRecord> readJson(InputStream in) {
        return objectMapper.readValue(in, new TypeReference<List<FactRecord>>() { });
    }

    /**
     * XML 스트림에서 공식 근거 목록을 읽습니다.
     * 지원 형식: {@code <facts><fact><factId>...</factId>...<allowedImageTags>a,b</allowedImageTags></fact></facts>}
     * 또는 {@code <allowedImageTags><tag>a</tag><tag>b</tag></allowedImageTags>}.
     */
    public List<FactRecord> readXml(InputStream in) {
        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            Document doc = factory.newDocumentBuilder().parse(in);
            NodeList nodes = doc.getElementsByTagName("fact");
            List<FactRecord> records = new ArrayList<>();
            for (int i = 0; i < nodes.getLength(); i++) {
                Element el = (Element) nodes.item(i);
                String factId = textOf(el, "factId");
                String sourceOrg = textOf(el, "sourceOrg");
                String standardCode = textOf(el, "standardCode");
                String category = textOf(el, "category");
                String factText = textOf(el, "factText");
                String safeActionHint = textOf(el, "safeActionHint");
                String dangerActionHint = textOf(el, "dangerActionHint");
                String riskFlag = textOf(el, "riskFlag");
                List<String> tags = tagsOf(el);
                records.add(new FactRecord(
                        factId, sourceOrg, standardCode,
                        category == null || category.isBlank() ? "SAFETY_LIFE" : category,
                        factText, safeActionHint, dangerActionHint,
                        riskFlag == null || riskFlag.isBlank() ? "N" : riskFlag,
                        tags));
            }
            return records;
        } catch (Exception e) {
            throw new IllegalStateException("공식 근거 XML 을 읽지 못했습니다: " + e.getMessage(), e);
        }
    }

    /** fact_sources 표가 비어 있을 때만 시드 25건을 넣습니다. */
    @Transactional
    public int seedIfEmpty() {
        if (factSourceRepository.count() > 0) {
            return 0;
        }
        int inserted = importRecords(readSeedJson());
        log.info("공식 근거 시드 데이터를 적재했습니다: {}건", inserted);
        return inserted;
    }

    /**
     * 시드 파일에는 있지만 fact_sources 에 아직 없는 근거만 추가합니다(멱등). 예전에 시드 25건만 들어간 기존 DB 가
     * 시드 파일이 50건으로 늘어난 뒤에도 따라오게 하려는 것입니다.
     *
     * @return 이번에 새로 넣은 근거 수
     */
    @Transactional
    public int seedMissing() {
        int inserted = importRecords(readSeedJson());
        if (inserted > 0) {
            log.info("시드에 있고 DB 에 없던 공식 근거를 추가했습니다: {}건", inserted);
        }
        return inserted;
    }

    /**
     * 이미 적재된 시드 근거의 허용 그림 태그를 시드 파일과 맞춥니다(멱등). 시드 파일에 새 장면 태그가 추가돼도
     * 이미 fact_sources 가 채워진 기존 DB 가 자동으로 따라오게 하려는 것입니다. 태그만 맞추며, 시드에 없는 근거
     * (팀원이 추가 적재한 것)는 건드리지 않습니다.
     *
     * @return 이번에 바꾼 근거 수(이미 같으면 0)
     */
    @Transactional
    public int syncAllowedImageTags() {
        int updated = 0;
        for (FactRecord r : readSeedJson()) {
            if (r.factId() == null || r.factId().isBlank()) {
                continue;
            }
            FactSource entity = factSourceRepository.findByFactId(r.factId().trim()).orElse(null);
            if (entity != null && entity.replaceAllowedImageTags(r.allowedImageTags())) {
                updated++;
            }
        }
        if (updated > 0) {
            log.info("공식 근거의 허용 그림 태그를 시드와 맞췄습니다: {}건", updated);
        }
        return updated;
    }

    /** JSON/XML 에서 읽은 근거 목록을 중복 factId 를 건너뛰고 추가 적재합니다. */
    @Transactional
    public int importRecords(List<FactRecord> records) {
        Instant now = clock.instant();
        int inserted = 0;
        for (FactRecord r : records) {
            if (r.factId() == null || r.factId().isBlank() || r.factText() == null || r.factText().isBlank()) {
                throw new IllegalArgumentException("공식 근거에 factId 또는 factText 가 비어 있습니다");
            }
            if (factSourceRepository.existsByFactId(r.factId())) {
                continue;
            }
            FactSource entity = new FactSource(
                    r.factId().trim(),
                    r.sourceOrg() == null ? "" : r.sourceOrg().trim(),
                    r.standardCode() == null ? "" : r.standardCode().trim(),
                    r.category() == null ? "SAFETY_LIFE" : r.category().trim(),
                    r.factText().trim(),
                    r.safeActionHint(),
                    r.dangerActionHint(),
                    r.riskFlag(),
                    r.allowedImageTags() == null ? List.of() : r.allowedImageTags(),
                    now);
            factSourceRepository.save(entity);
            inserted++;
        }
        return inserted;
    }

    private static String textOf(Element parent, String tag) {
        NodeList list = parent.getElementsByTagName(tag);
        if (list.getLength() == 0 || list.item(0) == null) {
            return null;
        }
        String text = list.item(0).getTextContent();
        return text == null ? null : text.trim();
    }

    private static List<String> tagsOf(Element parent) {
        NodeList containerList = parent.getElementsByTagName("allowedImageTags");
        if (containerList.getLength() == 0) {
            return List.of();
        }
        Element container = (Element) containerList.item(0);
        NodeList tagNodes = container.getElementsByTagName("tag");
        if (tagNodes.getLength() > 0) {
            List<String> tags = new ArrayList<>();
            for (int i = 0; i < tagNodes.getLength(); i++) {
                String val = tagNodes.item(i).getTextContent();
                if (val != null && !val.isBlank()) {
                    tags.add(val.trim());
                }
            }
            return tags;
        }
        String raw = container.getTextContent();
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }
}
