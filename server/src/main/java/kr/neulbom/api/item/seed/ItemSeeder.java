package kr.neulbom.api.item.seed;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import kr.neulbom.api.item.ApprovalStatus;
import kr.neulbom.api.item.Asset;
import kr.neulbom.api.item.AssetRepository;
import kr.neulbom.api.item.ErrorCodeFiller;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemBlank;
import kr.neulbom.api.item.ItemBlankOption;
import kr.neulbom.api.item.ItemHelp;
import kr.neulbom.api.item.ItemRepository;
import kr.neulbom.api.item.ItemSet;
import kr.neulbom.api.item.ItemSetRepository;
import kr.neulbom.api.item.Unit;
import kr.neulbom.api.item.UnitRepository;
import kr.neulbom.api.item.seed.SeedRecords.SeedAsset;
import kr.neulbom.api.item.seed.SeedRecords.SeedBlank;
import kr.neulbom.api.item.seed.SeedRecords.SeedItem;
import kr.neulbom.api.item.seed.SeedRecords.SeedUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 묶음 설명·문항·그림 목록을 DB 에 넣습니다. units 표가 비어 있을 때만 넣으므로 서버를 여러 번 켜도 한 번만 들어갑니다.
 * 한 트랜잭션이라 중간에 실패하면 아무것도 남지 않습니다.
 */
@Service
public class ItemSeeder {

    private static final Logger log = LoggerFactory.getLogger(ItemSeeder.class);

    private final ItemSeedReader reader;
    private final UnitRepository unitRepository;
    private final ItemSetRepository itemSetRepository;
    private final ItemRepository itemRepository;
    private final AssetRepository assetRepository;

    public ItemSeeder(ItemSeedReader reader, UnitRepository unitRepository, ItemSetRepository itemSetRepository,
            ItemRepository itemRepository, AssetRepository assetRepository) {
        this.reader = reader;
        this.unitRepository = unitRepository;
        this.itemSetRepository = itemSetRepository;
        this.itemRepository = itemRepository;
        this.assetRepository = assetRepository;
    }

    /** @return 이번에 넣었으면 true, 이미 들어 있어서 건너뛰었으면 false */
    @Transactional
    public boolean seedIfEmpty() {
        if (unitRepository.count() > 0) {
            return false;
        }
        // 1) 먼저 전부 읽고 검증합니다. 검증에 실패하면 여기서 예외가 나고 아무것도 넣지 않습니다.
        List<SeedUnit> units = reader.readUnits();
        List<SeedItem> items = reader.readItems();
        Map<String, SeedAsset> assets = reader.readManifest().items();

        // 2) 묶음 설명
        Map<String, Unit> unitByLabel = new LinkedHashMap<>();
        for (SeedUnit u : units) {
            Unit unit = new Unit(u.label(), u.place(), u.theme(), u.title(), u.topic(), u.instruction(), u.summary(),
                    u.openText());
            unitByLabel.put(u.label(), unitRepository.save(unit));
        }

        // 3) 문항: (묶음, 단, 변형)이 같은 문항끼리 item_set 하나로 모읍니다. 파일에 나온 순서를 지킵니다.
        Map<String, ItemSet> setByCode = new LinkedHashMap<>();
        for (SeedItem s : items) {
            String code = ItemSet.codeOf(s.set(), s.dan(), s.variant());
            ItemSet itemSet = setByCode.get(code);
            if (itemSet == null) {
                Unit unit = unitByLabel.get(s.set());
                if (unit == null) {
                    throw new IllegalStateException("units.json 에 없는 묶음입니다: " + s.set());
                }
                itemSet = itemSetRepository.save(ItemSet.approvedSeed(unit, code, s.dan(), s.variant()));
                setByCode.put(code, itemSet);
            }
            itemRepository.save(toItem(itemSet, s));
        }

        // 4) 그림 목록
        for (Map.Entry<String, SeedAsset> e : assets.entrySet()) {
            String name = e.getKey();
            SeedAsset a = e.getValue();
            assetRepository.save(new Asset(name, a.kind(), a.count(), name + ".png", ApprovalStatus.APPROVED));
        }

        log.info("문항 데이터를 넣었습니다: 묶음 {}개, 문항 묶음 {}개, 문항 {}개, 그림 {}개",
                units.size(), setByCode.size(), items.size(), assets.size());
        return true;
    }

    /** JSON 문항 하나를 Item(+빈칸, 보기와 그 가능한 이유, 도움말)으로 바꿉니다. 저장은 Item 을 저장할 때 함께 됩니다(cascade). */
    private static Item toItem(ItemSet itemSet, SeedItem s) {
        Item item = new Item(itemSet, s.idx(), s.no(), s.kind(), s.form(), s.pic(), s.obj(), s.perGroup(), s.groups(),
                s.text(), s.role(), s.chg(), s.distractor(), s.handle(), s.after());
        for (int b = 0; b < s.blanks().size(); b++) {
            SeedBlank sb = s.blanks().get(b);
            ItemBlank blank = new ItemBlank(item, b, sb.slot(), sb.ans());
            for (int o = 0; o < sb.opts().size(); o++) {
                blank.addOption(new ItemBlankOption(blank, o, sb.opts().get(o)));
            }
            ErrorCodeFiller.fillOptionsOf(blank); // 틀린 보기마다 가능한 이유(대표 하나)를 넣습니다.
            item.addBlank(blank);
        }
        for (int h = 0; h < s.help().size(); h++) {
            item.addHelp(new ItemHelp(item, h, s.help().get(h)));
        }
        return item;
    }
}
