package kr.neulbom.api.item;

import java.util.List;

/** 문항 쪽 응답 모양. */
public final class ItemDtos {

    private ItemDtos() {
    }

    /** 묶음(가~마) 설명. 교사·학생 화면 모두에 씁니다. */
    public record UnitView(String label, String place, String theme, String title, String topic, String instruction,
            String summary, String openText) {

        public static UnitView from(Unit u) {
            return new UnitView(u.getLabel(), u.getPlace(), u.getTheme(), u.getTitle(), u.getTopic(), u.getInstruction(),
                    u.getSummary(), u.getOpenText());
        }
    }

    /** 교사: 줄 수 있는(승인된) 문항 묶음 한 벌. title 은 교사가 붙인 맞춤 세트 이름(없으면 null). */
    public record ItemSetSummary(long id, String code, Integer dan, boolean variant, long itemCount, UnitView unit,
            String title) {
    }

    /**
     * 교사: 문항 묶음 안의 문항 하나(활동 화면에서 묶음을 열었을 때). 교사용이라 빈칸의 정답이 들어 있습니다.
     * 학생용 응답에는 쓰지 않습니다.
     */
    public record TeacherItemView(long itemId, int seq, String label, String kind, String form, String role,
            String text, ItemPictureView picture, List<TeacherBlankView> blanks, String factId) {

        static TeacherItemView from(Item item) {
            return new TeacherItemView(item.getId(), item.getSeq(), item.getLabel(), item.getKind(), item.getForm(),
                    item.getRole(), item.getText(),
                    new ItemPictureView(item.getPic(), item.getObj(), item.getPerGroup(), item.getGroupCount(),
                            item.isHandle()),
                    item.getBlanks().stream()
                            .map(b -> new TeacherBlankView(b.getSeq(), b.getSlot(), b.getAnswer(), b.optionValues(),
                                    b.isChoice() ? b.optionLabelsOrNull() : null))
                            .toList(),
                    item.getFactId());
        }
    }

    /** 그림을 그리는 데 필요한 값(학생 화면과 같은 값). */
    public record ItemPictureView(String pic, String obj, int perGroup, int groupCount, boolean handle) {
    }

    /**
     * 교사용 빈칸: 번호, 식의 자리(m/g/b/c), 정답, 보기 값 목록(options).
     * 선택형(c)이면 answer 는 정답 보기 번호(0부터), optionLabels 는 보기 문장 목록(보기 순서). 수학이면 optionLabels 는 null.
     */
    public record TeacherBlankView(int seq, String slot, int answer, List<Integer> options, List<String> optionLabels) {
    }
}
