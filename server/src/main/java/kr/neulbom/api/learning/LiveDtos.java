package kr.neulbom.api.learning;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import kr.neulbom.api.learning.LearningDtos.ItemSetBrief;
import kr.neulbom.api.learning.LearningDtos.StudentSessionSummary;

/**
 * 교사 앱의 "오늘(수업 중)" 화면과 학생 목록 화면이 쓰는 응답 모양. 모두 교사용이며 학생용 응답에는 들어가지 않습니다.
 * <p>판단하는 값("도움이 필요함" 같은 것)은 만들지 않습니다. 기록에서 바로 나오는 사실(화면 도움말이 열렸는지,
 * 마지막 답 이후 몇 초가 지났는지)만 주고, 무엇을 먼저 볼지는 화면과 교사가 정합니다. 정렬도 하지 않습니다(학생 번호 순).
 */
public final class LiveDtos {

    private LiveDtos() {
    }

    /**
     * 학급의 지금 상황.
     *
     * @param at       서버가 이 응답을 만든 시각(idleSeconds 의 기준)
     * @param students 학급의 학생 전부(학생 번호 순)
     */
    public record LiveResponse(long classroomId, Instant at, List<LiveStudent> students) {
    }

    /**
     * 학생 한 명의 지금 상황.
     *
     * @param assignmentCount        받은 활동 수
     * @param webSession             진행 중인 태블릿 회차(여럿이면 가장 최근에 답을 낸 것, 없으면 null)
     * @param paperSession           진행 중인 종이 회차(여럿이면 가장 나중에 만든 것, 없으면 null)
     * @param hintOpenOnCurrentItem  지금 푸는 문항에서 화면 도움말이 열렸는지(태블릿 회차가 없으면 false)
     * @param idleSeconds            마지막으로 답을 낸 뒤 지난 초. 회차를 시작하고 아직 답이 없으면 시작한 뒤 지난 초.
     *                               태블릿 회차가 없으면 null
     */
    public record LiveStudent(long studentId, String alias, String avatar, int assignmentCount,
            LiveWebSession webSession, LivePaperSession paperSession, boolean hintOpenOnCurrentItem, Long idleSeconds) {
    }

    /**
     * 진행 중인 태블릿 회차.
     *
     * @param items          문항 순서대로의 지금 결과
     * @param currentItemId  지금 풀 문항(마지막으로 답을 낸 문항을 아직 다 맞히지 않았으면 그 문항, 아니면 아직 맞히지 않은
     *                       첫 문항). 다 맞혔으면 null
     * @param lastAnsweredAt 마지막으로 답을 낸 시각(아직 없으면 null)
     */
    public record LiveWebSession(long sessionId, long assignmentId, ItemSetBrief itemSet, Instant startedAt,
            List<LiveItem> items, Long currentItemId, Instant lastAnsweredAt) {
    }

    /** 태블릿 회차의 문항 하나: 결과, 사람의 도움(교사 기록), 화면 도움말, 틀린 횟수. */
    public record LiveItem(long itemId, String label, ItemResultStatus status, SupportLevel supportLevel,
            boolean hintOpened, int wrongCount) {
    }

    /** 진행 중인 종이 회차(교사가 결과를 옮겨 적는 중). */
    public record LivePaperSession(long sessionId, long assignmentId, ItemSetBrief itemSet, Instant startedAt) {
    }

    /**
     * 학생 목록 한 줄: 학생 정보, 받은 활동 수, 가장 최근 회차(도장 줄 포함, 없으면 null).
     * 화면이 학생 수만큼 요청을 보내지 않도록 한 번에 줍니다.
     */
    public record StudentRecordRow(long id, String alias, String avatar, boolean hasPin, boolean active,
            int assignmentCount, StudentSessionSummary latestSession) {
    }

    // ---------- 학생 한 명 미러링(GET /api/teacher/students/{id}/live) ----------

    /**
     * 학생 한 명의 지금 태블릿 화면. 문항 본문·그림·보기는 넣지 않습니다(화면이 문항 미리보기 API 로 받아 triedByBlank 로 재현).
     * 보관한(active=false) 학생은 session·paperSession 이 항상 null 입니다.
     *
     * @param session      진행 중인 태블릿 회차(여럿이면 수업 중 화면과 같은 기준으로 가장 최근에 움직인 것, 없으면 null)
     * @param paperSession 진행 중인 종이 회차(없으면 null)
     */
    public record StudentLiveResponse(long studentId, String alias, String avatar, boolean active, long classroomId,
            Instant at, StudentLiveSession session, LivePaperSession paperSession) {
    }

    /**
     * @param lastAnsweredAt 마지막으로 답을 낸 시각(아직 없으면 null)
     * @param idleSeconds    마지막 답(없으면 시작) 이후 지난 초
     * @param currentIndex   items 안에서 지금 풀 문항의 위치(0부터). 다 맞혔으면 itemCount
     * @param current        지금 풀 문항(다 맞혔으면 null)
     */
    public record StudentLiveSession(long sessionId, long assignmentId, ItemSetBrief itemSet, Instant startedAt,
            Instant lastAnsweredAt, long idleSeconds, int itemCount, int currentIndex, List<StudentLiveItem> items,
            StudentLiveCurrent current) {
    }

    public record StudentLiveItem(long itemId, int seq, String label, ItemResultStatus status, SupportLevel supportLevel,
            boolean hintOpened, int wrongCount) {
    }

    /**
     * 지금 풀 문항의 학생 화면 상태.
     *
     * @param currentBlank  지금 풀 빈칸 번호(0부터)
     * @param triedByBlank  틀리게 고른 값(낸 순서, 중복 없음). 학생 앱이 이어 하기 때 복원하는 것과 같게 지금 빈칸만 들어 있음({"0":[3,5]})
     * @param solvedBlanks  이미 맞힌 빈칸 번호(오름차순)
     * @param solvedValues  맞힌 빈칸의 값(solvedBlanks 와 같은 순서)
     * @param promptStage   none(아직 안 틀림) | narrow(보기가 줄었고 2개 이상 남음) | highlight_last(남은 보기 1개)
     */
    public record StudentLiveCurrent(long itemId, int seq, String label, String kind, String form, int currentBlank,
            Map<String, List<Integer>> triedByBlank, List<Integer> solvedBlanks, List<Integer> solvedValues,
            String promptStage, boolean hintOpened, int wrongCount, SupportLevel supportLevel) {
    }
}
