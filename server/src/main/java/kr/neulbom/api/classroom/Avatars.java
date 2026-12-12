package kr.neulbom.api.classroom;

import java.util.List;

/** 학생 아바타 12종(서버·화면 공통 ID). 기존 8종 그림은 그대로이고 penguin·frog·owl·deer 가 새로 생겼습니다. */
public final class Avatars {

    public static final List<String> ALLOWED = List.of("rabbit", "bear", "cat", "dog", "bird", "fish", "turtle", "squirrel",
            "penguin", "frog", "owl", "deer");

    private Avatars() {
    }

    public static boolean isAllowed(String avatar) {
        return avatar != null && ALLOWED.contains(avatar);
    }
}
