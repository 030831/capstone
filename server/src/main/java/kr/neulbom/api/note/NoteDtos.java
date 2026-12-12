package kr.neulbom.api.note;

import java.time.Instant;

/** 관찰 메모 API 의 요청/응답 모양. */
public final class NoteDtos {

    private NoteDtos() {
    }

    /** text: 앞뒤 공백을 뗀 뒤 1~200자(서비스가 검사). itemId 를 주려면 sessionId 도 줘야 합니다. */
    public record CreateNoteRequest(String text, Long sessionId, Long itemId) {
    }

    public record NoteResponse(long id, long studentId, Long sessionId, Long itemId, String itemLabel, String text,
            Instant createdAt) {
    }
}
