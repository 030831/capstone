package kr.neulbom.api.learning;

/**
 * 문장을 만들 때 쓰는 한국어 조사 고르기(순수 함수). 앞말의 마지막 글자에 받침이 있는지로 고릅니다.
 * <p>마지막 글자가 숫자면 읽는 소리로 봅니다: 0(영)·1(일)·3(삼)·6(육)·7(칠)·8(팔)은 받침이 있고,
 * 2(이)·4(사)·5(오)·9(구)는 받침이 없습니다. 10(십), 20(이십)처럼 0 으로 끝나는 수도 받침이 있습니다.
 */
final class KoreanText {

    private KoreanText() {
    }

    /**
     * 앞말에 받침이 있는지. 끝의 따옴표·괄호 같은 기호는 건너뛰고 마지막 한글·숫자로 봅니다
     * ("'센 값'" → "값"). 한글·숫자가 하나도 없으면 받침이 없다고 봅니다.
     */
    static boolean hasBatchim(String word) {
        if (word == null) {
            return false;
        }
        int end = word.length();
        while (end > 0 && !isHangulOrDigit(word.charAt(end - 1))) {
            end--;
        }
        if (end == 0) {
            return false;
        }
        char last = word.charAt(end - 1);
        if (last >= '0' && last <= '9') {
            return "013678".indexOf(last) >= 0;
        }
        if (last >= '가' && last <= '힣') {
            return (last - '가') % 28 != 0;
        }
        return false;
    }

    private static boolean isHangulOrDigit(char c) {
        return (c >= '0' && c <= '9') || (c >= '가' && c <= '힣');
    }

    /** "가1" → "가1은", "가2" → "가2는", "5" → "5는" */
    static String topic(String word) {
        return word + (hasBatchim(word) ? "은" : "는");
    }

    /** "가스 밸브를 잠급니다" → "가스 밸브를 잠급니다를", "119" → "119를"(읽는 소리 "구"), "대피소" → "대피소를" */
    static String object(String word) {
        return word + (hasBatchim(word) ? "을" : "를");
    }

    /** "센 값" → "센 값과", "더한 수" 같은 말 뒤의 과/와 */
    static String and(String word) {
        return word + (hasBatchim(word) ? "과" : "와");
    }

    /** "6문항" → "6문항으로", "회차" → "회차로" (ㄹ 받침은 다루지 않습니다. 이 서비스의 문장에는 나오지 않음) */
    static String by(String word) {
        return word + (hasBatchim(word) ? "으로" : "로");
    }
}
