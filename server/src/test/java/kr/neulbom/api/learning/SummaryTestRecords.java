package kr.neulbom.api.learning;

import java.util.ArrayList;
import java.util.List;
import kr.neulbom.api.item.ErrorReason;
import kr.neulbom.api.learning.SessionRecord.ItemRecord;
import kr.neulbom.api.learning.SessionRecord.WrongValue;

/** 요약 단위 테스트가 쓰는 가짜 회차 기록 만들기 도구(DB 없음). 문항 번호는 가1, 가2, … 순서(seq 0부터). */
final class SummaryTestRecords {

    private SummaryTestRecords() {
    }

    /** 아무것도 기록되지 않은 문항 하나(진행 중, 기록 없음). */
    static ItemRecord item(int seq) {
        return new ItemRecord(seq, "가" + (seq + 1), ItemResultStatus.IN_PROGRESS, SupportLevel.NOT_OBSERVED, 0, 0, false,
                false, List.of());
    }

    static ItemRecord with(ItemRecord i, ItemResultStatus status) {
        return new ItemRecord(i.seq(), i.label(), status, i.supportLevel(), i.wrongCount(), i.tapCount(), i.hintOpened(),
                i.paperWritten() || status != ItemResultStatus.IN_PROGRESS, i.wrongValues());
    }

    static ItemRecord with(ItemRecord i, SupportLevel level) {
        return new ItemRecord(i.seq(), i.label(), i.status(), level, i.wrongCount(), i.tapCount(), i.hintOpened(),
                i.paperWritten(), i.wrongValues());
    }

    static ItemRecord tablet(ItemRecord i, int wrongCount, int tapCount, boolean hintOpened) {
        return new ItemRecord(i.seq(), i.label(), i.status(), i.supportLevel(), wrongCount, tapCount, hintOpened,
                i.paperWritten(), i.wrongValues());
    }

    static ItemRecord wrong(ItemRecord i, int value, ErrorReason... reasons) {
        List<WrongValue> list = new ArrayList<>(i.wrongValues());
        list.add(new WrongValue(value, List.of(reasons)));
        return new ItemRecord(i.seq(), i.label(), i.status(), i.supportLevel(), i.wrongCount(), i.tapCount(),
                i.hintOpened(), i.paperWritten(), list);
    }

    /** 선택형(생활·안전) 문항 하나: 문항 번호 "안<seq+1>", 보기 문장 목록, 아직 푸는 중. 틀린 값은 {@link #wrongIndex} 로 붙입니다. */
    static ItemRecord choiceItem(int seq, List<String> optionLabels) {
        return new ItemRecord(seq, "안" + (seq + 1), ItemResultStatus.IN_PROGRESS, SupportLevel.NOT_OBSERVED, 0, 0, false,
                false, List.of(), optionLabels);
    }

    /** 선택형 문항에 틀린 보기 번호(0부터)를 하나 더합니다(안전 문항은 이유가 UNCLASSIFIED 뿐). */
    static ItemRecord wrongIndex(ItemRecord i, int index) {
        List<WrongValue> list = new ArrayList<>(i.wrongValues());
        list.add(new WrongValue(index, List.of(ErrorReason.UNCLASSIFIED)));
        return new ItemRecord(i.seq(), i.label(), i.status(), i.supportLevel(), i.wrongCount(), i.tapCount(),
                i.hintOpened(), i.paperWritten(), list, i.optionLabels());
    }

    static List<ItemRecord> items(int n) {
        List<ItemRecord> list = new ArrayList<>();
        for (int k = 0; k < n; k++) {
            list.add(item(k));
        }
        return list;
    }

    static SessionRecord web(List<ItemRecord> items, SelfReport selfReport) {
        return new SessionRecord(1L, Medium.WEB, SessionStatus.COMPLETED, selfReport, items);
    }

    static SessionRecord paper(List<ItemRecord> items, SelfReport selfReport) {
        return new SessionRecord(2L, Medium.PAPER, SessionStatus.COMPLETED, selfReport, items);
    }

    /**
     * 태블릿 회차 예: 7문항 중 5문항 맞힘(가4, 가7 진행 중). 가2 는 두 번 틀려(5, 5) 화면 도움말이 열렸고 "말로 안내함",
     * 가1·가3 은 "혼자 풂", 나머지는 기록 없음. 가1 은 그림을 4번 누름. 가4 에서 규칙으로 설명되지 않는 9 를 고름.
     */
    static SessionRecord tabletExample() {
        List<ItemRecord> it = items(7);
        for (int k : new int[] {0, 1, 2, 4, 5}) {
            it.set(k, with(it.get(k), ItemResultStatus.CORRECT));
        }
        it.set(0, tablet(with(it.get(0), SupportLevel.INDEPENDENT), 0, 4, false));
        it.set(2, with(it.get(2), SupportLevel.INDEPENDENT));
        ItemRecord ga2 = tablet(with(it.get(1), SupportLevel.VERBAL), 2, 0, true);
        ga2 = wrong(ga2, 5, ErrorReason.COUNT_OFF_BY_ONE, ErrorReason.ADDED_INSTEAD);
        ga2 = wrong(ga2, 5, ErrorReason.COUNT_OFF_BY_ONE, ErrorReason.ADDED_INSTEAD);
        it.set(1, ga2);
        it.set(3, wrong(tablet(it.get(3), 1, 0, false), 9, ErrorReason.UNCLASSIFIED));
        return web(it, SelfReport.ALONE);
    }

    /** 종이 회차 예: 가1~가3 맞음, 가4 틀림(10, 묶음 하나를 덜 센 값), 가5~가7 안 적음. 관찰 기록 없음, 돌아보기 없음. */
    static SessionRecord paperExample() {
        List<ItemRecord> it = items(7);
        for (int k = 0; k < 3; k++) {
            it.set(k, with(it.get(k), ItemResultStatus.CORRECT));
        }
        it.set(3, wrong(with(it.get(3), ItemResultStatus.INCORRECT), 10, ErrorReason.ONE_GROUP_LESS));
        return paper(it, null);
    }
}
