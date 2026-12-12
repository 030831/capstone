// 교사 앱 실시간 콘솔 순수 규칙 확인: npm test
// 대상: live/liveStreamLogic.js(연결·묶음·재연결), live/mirrorLogic.js(학생 화면 다시 그리기), today/todayLogic.js(요약 카드·읽기 쉬운 시간)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKOFF_MAX_MS,
  COALESCE_MS,
  PING_TIMEOUT_MS,
  ROTATE_AFTER_MS,
  STREAM_LABEL,
  backoffDelay,
  batchHasNote,
  batchTouchesStudent,
  createCoalescer,
  isStale,
  parseSignal,
  planReconnect,
  streamLabel,
} from '../src/teacherapp/live/liveStreamLogic.js';
import {
  NOTE_MAX,
  mirrorModel,
  noteCounter,
  noteReady,
  noteTime,
  positionText,
  resolvePromptStage,
  stageBadge,
} from '../src/teacherapp/live/mirrorLogic.js';
import {
  countWeb,
  idleStatusText,
  lastUpdateNote,
  liveRowModel,
  sinceText,
  spanText,
  summaryCards,
} from '../src/teacherapp/today/todayLogic.js';
import { PROTECTED_CODE, canRename, codeChars, protectedMessage } from '../src/teacherapp/live/boardLogic.js';
import { findForbidden } from '../src/teacherapp/labels.js';

// ---------- 연결 규칙 ----------

test('상수: 묶음 150~300ms, ping 40초, 최대 기다림 60초', () => {
  assert.ok(COALESCE_MS >= 150 && COALESCE_MS <= 300);
  assert.equal(PING_TIMEOUT_MS, 40_000);
  assert.equal(BACKOFF_MAX_MS, 60_000);
});

test('streamLabel: 세 상태의 화면 글자', () => {
  assert.equal(streamLabel('live'), '실시간 연결됨');
  assert.equal(streamLabel('connecting'), '연결하는 중');
  assert.equal(streamLabel('offline'), '10초마다 새로 고침 중');
  assert.equal(streamLabel('엉뚱한 값'), STREAM_LABEL.offline);
});

test('backoffDelay: 3초 → 6초 → 12초 → 24초 → 48초 → 60초에서 멈춤', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 40].map(backoffDelay), [3000, 6000, 12000, 24000, 48000, 60000, 60000, 60000]);
  assert.equal(backoffDelay(-3), 3000);
  assert.equal(backoffDelay(NaN), 3000);
});

test('planReconnect: 실패는 기다림이 늘고, 오래 이어진 연결의 끝은 바로 교체', () => {
  assert.deepEqual(planReconnect(0, 1000), { delay: 3000, nextAttempt: 1, rotated: false });
  assert.deepEqual(planReconnect(2, 0), { delay: 12000, nextAttempt: 3, rotated: false });
  assert.deepEqual(planReconnect(5, ROTATE_AFTER_MS), { delay: 0, nextAttempt: 0, rotated: true });
  assert.equal(planReconnect(5, ROTATE_AFTER_MS - 1).rotated, false);
});

test('isStale: ping 이 40초 넘게 없으면 죽은 연결', () => {
  assert.equal(isStale(1000, 1000 + 39_000), false);
  assert.equal(isStale(1000, 1000 + 41_000), true);
  assert.equal(isStale(NaN, 99_999), false);
});

test('parseSignal: 알려진 종류만 받고 번호는 숫자나 null', () => {
  const ok = parseSignal('{"type":"ANSWER_SUBMITTED","classroomId":1,"studentId":3,"sessionId":9,"itemId":null,"at":"2026-12-10T05:00:00Z"}');
  assert.deepEqual(ok, { type: 'ANSWER_SUBMITTED', classroomId: 1, studentId: 3, sessionId: 9, itemId: null, at: '2026-12-10T05:00:00Z' });
  assert.equal(parseSignal('{"type":"NOPE"}'), null);
  assert.equal(parseSignal('이건 JSON 이 아님'), null);
  assert.equal(parseSignal('null'), null);
  assert.equal(parseSignal({ type: 'ROSTER_CHANGED' }).studentId, null);
});

test('createCoalescer: 같은 순간의 신호를 한 번에 넘기고, 계속 와도 첫 값 기준으로 넘긴다', () => {
  const calls = [];
  const timers = [];
  const fake = {
    set: (fn, ms) => {
      timers.push({ fn, ms, live: true });
      return timers.length - 1;
    },
    clear: (h) => {
      if (timers[h]) timers[h].live = false;
    },
  };
  const co = createCoalescer((b) => calls.push(b), 200, fake);
  co.push('a');
  co.push('b');
  co.push('c');
  assert.equal(timers.length, 1, '타이머는 첫 값에서 한 번만');
  assert.equal(timers[0].ms, 200);
  assert.equal(co.pending(), 3);
  timers[0].fn();
  assert.deepEqual(calls, [['a', 'b', 'c']]);
  co.push('d');
  assert.equal(timers.length, 2, '다음 묶음은 새 타이머');
  co.cancel();
  assert.equal(co.pending(), 0);
  assert.equal(timers[1].live, false);
  timers[1].fn(); // 취소한 뒤 늦게 불려도 빈 묶음은 넘기지 않는다
  assert.equal(calls.length, 1);
  co.push('e');
  co.flush();
  assert.deepEqual(calls[1], ['e']);
});

test('batchTouchesStudent / batchHasNote: 그 학생 신호나 학급 전체 신호만', () => {
  const sig = (type, studentId) => ({ type, studentId });
  assert.equal(batchTouchesStudent([sig('ANSWER_SUBMITTED', 3)], 3), true);
  assert.equal(batchTouchesStudent([sig('ANSWER_SUBMITTED', 4)], 3), false);
  assert.equal(batchTouchesStudent([sig('CLASSROOM_UPDATED', null)], 3), true);
  assert.equal(batchTouchesStudent([sig('SESSION_STARTED', null)], 3), false);
  assert.equal(batchTouchesStudent([sig('ANSWER_SUBMITTED', 3)], null), false);
  assert.equal(batchHasNote([sig('NOTE_ADDED', 3)], 3), true);
  assert.equal(batchHasNote([sig('NOTE_ADDED', 5)], 3), false);
  assert.equal(batchHasNote([sig('SUPPORT_RECORDED', 3)], 3), false);
});

// ---------- 학생 화면 다시 그리기 ----------

const safetyItem = {
  itemId: 12,
  label: '안1',
  kind: 'safety',
  text: '불이 났을 때 알맞은 행동은?',
  picture: { pic: 'safety', obj: 'fire' },
  factId: 'SAFE-FIRE-01',
  blanks: [{ seq: 0, slot: 'b', answer: 1, options: [0, 1, 2, 3], optionLabels: ['뛰어간다', '낮은 자세로 나간다', '숨는다', '엘리베이터를 탄다'] }],
};
const mathItem = {
  itemId: 20,
  label: '가3',
  kind: 'mul',
  form: 'mul',
  text: '한 봉지에 2개씩 6봉지입니다.',
  picture: { pic: 'bag', obj: 'tangerine', perGroup: 2, groupCount: 6, handle: false },
  blanks: [
    { seq: 0, slot: 'm', answer: 2, options: [1, 2, 3] },
    { seq: 1, slot: 'g', answer: 6, options: [5, 6, 7] },
    { seq: 2, slot: 'b', answer: 12, options: [10, 12, 14] },
  ],
};

test('resolvePromptStage: 서버 값이 맞으면 그대로, 아니면 틀린 수로 계산', () => {
  assert.equal(resolvePromptStage('narrow', 4, 0), 'narrow');
  assert.equal(resolvePromptStage(undefined, 4, 0), 'none');
  assert.equal(resolvePromptStage(undefined, 4, 1), 'narrow');
  assert.equal(resolvePromptStage(undefined, 4, 3), 'highlight_last');
  assert.equal(resolvePromptStage('이상한 값', 4, 3), 'highlight_last');
});

test('mirrorModel: 안전 문항 — 틀린 보기는 줄어들고(1단계), 하나 남으면 강조(2단계)', () => {
  const none = mirrorModel(safetyItem, { currentBlank: 0, triedByBlank: {}, promptStage: 'none' });
  assert.deepEqual(none.options.map((o) => o.state), ['normal', 'normal', 'normal', 'normal']);
  assert.equal(none.options[1].mark, '②');
  const narrow = mirrorModel(safetyItem, { currentBlank: 0, triedByBlank: { 0: [0] }, promptStage: 'narrow', hintOpened: true, wrongCount: 1 });
  assert.deepEqual(narrow.options.map((o) => o.state), ['tried', 'normal', 'normal', 'normal']);
  assert.equal(narrow.hintOpened, true);
  assert.equal(narrow.triedCount, 1);
  const last = mirrorModel(safetyItem, { currentBlank: 0, triedByBlank: { 0: [0, 2, 3] }, promptStage: 'highlight_last' });
  assert.deepEqual(last.options.map((o) => o.state), ['tried', 'cue', 'tried', 'tried']);
  // 정답을 알려 주지 않는다: 강조는 틀린 보기를 뺀 남은 하나일 뿐이다
  const other = mirrorModel(safetyItem, { currentBlank: 0, triedByBlank: { 0: [1, 2, 3] }, promptStage: 'highlight_last' });
  assert.equal(other.options[0].state, 'cue');
});

test('mirrorModel: 수학 문항 — 앞 빈칸은 채우고 지금 빈칸의 틀린 보기만 흐리며 강조는 하지 않는다', () => {
  const m = mirrorModel(mathItem, { currentBlank: 1, triedByBlank: { 1: [5, 7] }, promptStage: 'highlight_last' });
  const blanks = m.tokens.filter((t) => t.type === 'blank');
  assert.equal(blanks.length, 3);
  assert.equal(blanks[0].value, '2');
  assert.equal(blanks[0].status, 'ok');
  assert.equal(blanks[1].status, 'active');
  assert.equal(blanks[2].status, 'idle');
  assert.deepEqual(m.options.map((o) => o.state), ['tried', 'normal', 'tried']);
  assert.equal(m.slotLabel, 'g');
  assert.equal(m.safety, false);
});

test('mirrorModel: 문항이 없으면 null, 빈칸 번호가 범위를 넘어도 깨지지 않는다', () => {
  assert.equal(mirrorModel(null, {}), null);
  const m = mirrorModel(safetyItem, { currentBlank: 9 });
  assert.equal(m.options.length, 4);
});

test('stageBadge: 안전은 1단계·2단계 글자, 수학은 흐려진 보기 수', () => {
  assert.deepEqual(stageBadge('narrow', true, 1), { text: '1단계 · 보기 줄임', tone: 'water' });
  assert.deepEqual(stageBadge('highlight_last', true, 3), { text: '2단계 · 남은 보기 강조', tone: 'plum' });
  assert.equal(stageBadge('none', true, 0), null);
  assert.deepEqual(stageBadge('narrow', false, 2), { text: '틀린 보기 2개 흐려짐', tone: 'water' });
  assert.equal(stageBadge('none', false, 0), null);
});

test('positionText / noteCounter / noteReady / noteTime', () => {
  assert.equal(positionText({ itemCount: 7, currentIndex: 2 }), '7문항 중 3번째');
  assert.equal(positionText(null), '');
  assert.equal(noteCounter('가나다'), `3 / ${NOTE_MAX}자`);
  assert.equal(noteReady('   '), false);
  assert.equal(noteReady(' 읽고 골랐다 '), true);
  assert.equal(noteReady('가'.repeat(200)), true);
  assert.equal(noteReady('가'.repeat(201)), false);
  const now = new Date('2026-12-10T06:00:00Z'); // 서울 오후 3시
  assert.match(noteTime('2026-12-10T05:05:00Z', now), /^오후 2:05$/);
  assert.match(noteTime('2026-12-08T05:05:00Z', now), /^12월 8일 오후 2:05$/);
  assert.equal(noteTime(null), '');
});

// ---------- 오늘 화면 ----------

test('spanText: 분 → 시간 → 하루 → 일로 읽기 좋게', () => {
  assert.equal(spanText(30), '1분');
  assert.equal(spanText(180), '3분');
  assert.equal(spanText(59 * 60 + 59), '59분');
  assert.equal(spanText(3600), '1시간');
  assert.equal(spanText(5 * 3600 + 100), '5시간');
  assert.equal(spanText(86400), '하루');
  assert.equal(spanText(3 * 86400 + 10), '3일');
  assert.equal(spanText(null), '');
});

test('idleStatusText: 2340분 같은 표기가 나오지 않는다', () => {
  assert.equal(idleStatusText(180), '3분 넘게 답이 없습니다');
  assert.equal(idleStatusText(3700), '1시간 넘게 답이 없습니다');
  assert.equal(idleStatusText(2340 * 60), '하루 넘게 답이 없습니다');
  for (const s of [180, 600, 3600, 7200, 86400, 2340 * 60, 9 * 86400]) {
    assert.doesNotMatch(idleStatusText(s), /\d{3,}분/);
  }
});

test('liveRowModel: 오래 답이 없으면 사람이 읽는 시간으로, 도움말이 열렸으면 기존 문장', () => {
  const set = { id: 1, code: 'a', dan: null, variant: false, unitLabel: '가', unitPlace: '과일 가게', unitTitle: '' };
  const web = (extra) => ({
    studentId: 1,
    alias: '별님',
    avatar: 'bear',
    assignmentCount: 1,
    paperSession: null,
    hintOpenOnCurrentItem: false,
    idleSeconds: 2340 * 60,
    webSession: {
      sessionId: 9,
      assignmentId: 4,
      itemSet: set,
      startedAt: '2026-12-08T05:00:00Z',
      lastAnsweredAt: '2026-12-08T05:01:00Z',
      currentItemId: 11,
      items: [{ itemId: 11, label: '가2', status: 'IN_PROGRESS', supportLevel: 'NOT_OBSERVED', hintOpened: false, wrongCount: 0 }],
    },
    ...extra,
  });
  assert.equal(liveRowModel(web()).statusText, '하루 넘게 답이 없습니다');
  assert.match(liveRowModel(web({ hintOpenOnCurrentItem: true })).statusText, /화면 도움말이 열린 채/);
  assert.match(liveRowModel(web({ idleSeconds: 200 })).statusText, /3분 넘게 답이 없습니다/);
});

test('sinceText: 방금 / N분 전 / N시간 전 / 아직 답하지 않음', () => {
  assert.equal(sinceText(10), '방금');
  assert.equal(sinceText(125), '2분 전');
  assert.equal(sinceText(7300), '2시간 전');
  assert.equal(sinceText(90000), '하루 전');
  assert.equal(sinceText(0, false), '아직 답하지 않음');
});

test('summaryCards: 네 장, 숫자와 짧은 말, 순위·점수·% 없음', () => {
  const cards = summaryCards({ summary: { activeNow: 2, completedToday: 5, pendingApprovals: 1 }, lookCount: 1, webCount: 4 });
  assert.deepEqual(cards.map((c) => c.key), ['active', 'look', 'done', 'approvals']);
  assert.deepEqual(cards.map((c) => c.label), ['수업 참여 중', '지금 살펴볼 학생', '오늘 마친 회차', '승인 대기 AI 문항']);
  assert.deepEqual(cards.map((c) => c.value), ['2', '1', '5', '1']);
  assert.equal(cards[1].tone, 'tangerine');
  assert.equal(cards[3].href, '#/pipeline');
  assert.equal(cards.filter((c) => c.href).length, 1);
  for (const c of cards) assert.deepEqual(findForbidden(`${c.label} ${c.value}${c.unit} ${c.hint}`), []);
});

test('summaryCards: 서버 요약이 없으면 참여 중은 표의 태블릿 줄 수, 나머지는 —', () => {
  const cards = summaryCards({ summary: null, lookCount: 0, webCount: 3 });
  assert.equal(cards[0].value, '3');
  assert.equal(cards[1].tone, 'neutral');
  assert.equal(cards[2].value, '—');
  assert.equal(cards[3].value, '—');
  assert.equal(countWeb([{ webSession: {} }, { webSession: null }, { webSession: {} }]), 2);
});

test('lastUpdateNote', () => {
  assert.equal(lastUpdateNote(null), '');
  assert.match(lastUpdateNote(new Date('2026-12-10T05:05:10Z')), /^마지막 오후 2:05:10$/);
});

// ---------- 학급 설정 · 입장 보드 ----------

test('canRename: 앞뒤 공백을 뺀 1~50자이고 지금 이름과 달라야 한다', () => {
  assert.equal(canRename('', '1반'), false);
  assert.equal(canRename('  ', '1반'), false);
  assert.equal(canRename('1반', '1반'), false);
  assert.equal(canRename(' 1반 ', '1반'), false);
  assert.equal(canRename('2반', '1반'), true);
  assert.equal(canRename('가'.repeat(51), '1반'), false);
  assert.equal(PROTECTED_CODE, 'DEMO_CLASSROOM_PROTECTED');
});

test('codeChars: 입장 코드를 대문자 글자 하나씩으로', () => {
  assert.deepEqual(codeChars('6et8fz'), ['6', 'E', 'T', '8', 'F', 'Z']);
  assert.deepEqual(codeChars(null), []);
});

test('protectedMessage: 서버 문장을 쓰고, 기본 오류 문장이면 같은 뜻의 안내로 대신한다', () => {
  assert.equal(protectedMessage('시연반은 바꿀 수 없습니다.'), '시연반은 바꿀 수 없습니다.');
  assert.match(protectedMessage('요청을 처리하지 못했습니다(HTTP 409).'), /새 학급을 만들어 시험해 보세요/);
  assert.match(protectedMessage(''), /시연반은/);
});

test('createCoalescer: 기본 시계로도 한 번에 넘긴다', async () => {
  const calls = [];
  const co = createCoalescer((b) => calls.push(b), 20);
  co.push(1);
  co.push(2);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(calls, [[1, 2]]);
});
