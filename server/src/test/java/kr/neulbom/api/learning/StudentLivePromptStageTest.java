package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 미러링 promptStage 규칙: 학생 앱 src/student/logic.js 의 visualPromptStage 와 같아야 합니다.
 * (현재 빈칸에서 틀린 보기 0개 → none, 아직 안 고른 보기 1개 → highlight_last, 그 밖 → narrow)
 */
class StudentLivePromptStageTest {

    @Test
    @DisplayName("틀린 보기가 없으면 none")
    void none() {
        assertThat(StudentLiveService.promptStage(List.of(0, 1, 2), List.of())).isEqualTo("none");
        assertThat(StudentLiveService.promptStage(List.of(), List.of())).isEqualTo("none");
    }

    @Test
    @DisplayName("틀렸고 남은 보기가 2개 이상이면 narrow")
    void narrow() {
        assertThat(StudentLiveService.promptStage(List.of(0, 1, 2), List.of(1))).isEqualTo("narrow");
        assertThat(StudentLiveService.promptStage(List.of(0, 1, 2, 3), List.of(1, 2))).isEqualTo("narrow");
    }

    @Test
    @DisplayName("남은 보기가 딱 1개면 highlight_last")
    void highlightLast() {
        assertThat(StudentLiveService.promptStage(List.of(0, 1, 2), List.of(1, 2))).isEqualTo("highlight_last");
        assertThat(StudentLiveService.promptStage(List.of(0, 1), List.of(1))).isEqualTo("highlight_last");
        assertThat(StudentLiveService.promptStage(List.of(5, 6, 7, 8), List.of(5, 6, 7))).isEqualTo("highlight_last");
    }
}
