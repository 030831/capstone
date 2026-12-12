// 「검증·출제」 스튜디오 순수 함수(src/teacherapp/pipeline/studioLogic.js) 확인: npm test
// 보기 균형 고정 예시 6개는 서버 OptionBalanceTest 와 같은 값이다(계약: logs/thursday-marathon/P4_work/p4_contract.md 1절).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  addToSetLock,
  addToTray,
  aiFinalCandidateOf,
  balanceView,
  candidateDiff,
  customSetBody,
  draftChanged,
  draftFrom,
  draftProblems,
  duplicateOptionIndexes,
  editBody,
  editErrorOf,
  editLock,
  FACT_GROUPS,
  factGroupCounts,
  factGroupOf,
  factUsageText,
  filterFacts,
  moveInTray,
  optionBalance,
  parseTray,
  pipelineStages,
  previewChoiceStates,
  previewMascotText,
  removeFromTray,
  ruleChecklist,
  serializeTray,
  setResultMessage,
  setSubmitLock,
  sourceAgencyOf,
  TRAY_MAX,
  trayItemOf,
  wordDiff,
} from '../src/teacherapp/pipeline/studioLogic.js';
import { ApiError, interpretResponse } from '../src/teacherapp/auth/authFetch.js';
import { safetyTitle, buildShelves } from '../src/teacherapp/activities/activityLogic.js';
import { assignmentLabel } from '../src/student/logic.js';

// ---------- 1. 보기 균형 고정 예시(계약서 표 그대로) ----------

const FIXED = [
  {
    id: 'A',
    options: ['튼튼한 탁자 아래로 들어가 머리를 보호한다.', '밖으로 뛰어나간다.', '창문 옆에 서 있는다.'],
    answerIndex: 0,
    lengths: [18, 8, 8],
    lengthCue: true,
    endingConsistent: true,
    status: 'LENGTH_CUE',
    ratio: 2.25,
  },
  {
    id: 'B',
    options: ['탁자 아래로 들어가 머리를 감싼다.', '엘리베이터를 타고 밖으로 나간다.', '창문 옆에 가만히 서 있는다.'],
    answerIndex: 0,
    lengths: [14, 14, 11],
    lengthCue: false,
    endingConsistent: true,
    status: 'BALANCED',
    ratio: 1.12,
  },
  {
    id: 'C',
    options: ['손을 비누로 씻기', '그냥 밥을 먹는다.', '옷에 손을 닦아요.'],
    answerIndex: 0,
    lengths: [7, 7, 7],
    lengthCue: false,
    endingConsistent: false,
    status: 'ENDING_MIXED',
    ratio: 1.0,
  },
  {
    id: 'D',
    options: ['불이 나면 젖은 수건으로 코와 입을 막고 낮은 자세로 대피한다.', '엘리베이터를 탄다.', '숨는다.'],
    answerIndex: 0,
    lengths: [25, 8, 3],
    lengthCue: true,
    endingConsistent: true,
    status: 'LENGTH_CUE',
    ratio: 4.55,
  },
  {
    id: 'E',
    options: ['"119에 신고해"라고 알려 준다.', '"모른 척해"라고 알려 준다.'],
    answerIndex: 1,
    lengths: [15, 12],
    lengthCue: false,
    endingConsistent: true,
    status: 'BALANCED',
    ratio: 0.8,
  },
  {
    id: 'F',
    options: ['가만히 있기', '도움을 요청한다', '뛰기'],
    answerIndex: 1,
    lengths: [5, 7, 2],
    lengthCue: true,
    endingConsistent: false,
    status: 'LENGTH_CUE_AND_ENDING',
    ratio: 2.0,
  },
];

for (const ex of FIXED) {
  test(`보기 균형 고정 예시 ${ex.id}: ${ex.status}`, () => {
    const b = optionBalance(ex.options, ex.answerIndex);
    assert.deepEqual(b.lengths, ex.lengths);
    assert.equal(b.lengthCue, ex.lengthCue);
    assert.equal(b.endingConsistent, ex.endingConsistent);
    assert.equal(b.status, ex.status);
    assert.equal(b.ratio, ex.ratio);
    assert.equal(b.answerLength, ex.lengths[ex.answerIndex]);
  });
}

test('보기 균형: 평균은 소수 첫째 자리, 어미 목록, 잘못된 입력은 null', () => {
  const d = optionBalance(FIXED[3].options, 0);
  assert.equal(d.meanOtherLength, 5.5);
  assert.equal(d.withinBand, false);
  assert.deepEqual(optionBalance(FIXED[2].options, 0).endings, ['GI', 'DA', 'YO']);
  assert.equal(optionBalance([], 0), null);
  assert.equal(optionBalance(['a', 'b'], 2), null);
  assert.equal(optionBalance(['a', 'b'], null), null);
  assert.equal(optionBalance(['하나'], 0).ratio, 1);
});

test('보기 균형 칩 문구: 고름은 초록, 길이·끝맺음은 귤색, 둘 다면 두 문구', () => {
  assert.deepEqual(balanceView(optionBalance(FIXED[1].options, 0)).lines, ['보기 길이·끝맺음 고름']);
  assert.equal(balanceView(optionBalance(FIXED[1].options, 0)).tone, 'leaf');
  const cue = balanceView(optionBalance(FIXED[0].options, 0));
  assert.equal(cue.tone, 'tangerine');
  assert.deepEqual(cue.lines, ['정답 보기만 깁니다']);
  assert.match(cue.tip, /길이를 맞추거나/);
  assert.equal(cue.detail, '정답 18자 · 다른 보기 평균 8.0자');
  assert.deepEqual(balanceView(optionBalance(FIXED[2].options, 0)).lines, ['보기 끝맺음이 섞여 있습니다']);
  assert.deepEqual(balanceView(optionBalance(FIXED[5].options, 1)).lines, ['정답 보기만 깁니다', '보기 끝맺음이 섞여 있습니다']);
  assert.equal(balanceView(null), null);
});

// ---------- 2. 근거 탐색기 ----------

const seed = JSON.parse(
  readFileSync(new URL('../server/src/main/resources/seed/seed_facts.json', import.meta.url), 'utf8'),
);
const seedFacts = (Array.isArray(seed) ? seed : seed.facts).filter((f) => f.category === 'SAFETY_LIFE');

test('주제 칩 8개 순서 고정', () => {
  assert.deepEqual(
    FACT_GROUPS.map((g) => g.label),
    ['전체', '재난', '화재', '교통', '주방', '응급', '약물/화학', '위생/생활'],
  );
});

test('공식 근거 40개 모두 정확히 한 주제 칩에 들어간다', () => {
  assert.equal(seedFacts.length, 40);
  for (const f of seedFacts) {
    const key = f.factId.split('-')[1];
    const owners = FACT_GROUPS.filter((g) => g.prefixes.includes(key));
    assert.equal(owners.length, 1, `${f.factId} → ${owners.map((o) => o.id)}`);
    assert.equal(factGroupOf(f.factId), owners[0].id);
  }
  assert.equal(factGroupOf('SAFE-QUAKE-01'), 'disaster');
  assert.equal(factGroupOf('LIFE-WASH-02'), 'life');
  assert.equal(factGroupOf('SAFE-STRANGER-01'), 'life');
  assert.equal(factGroupOf('SAFE-ELEV-02'), 'traffic');
  assert.equal(factGroupOf('CURR-MATH-01'), null);
  assert.equal(factGroupOf(''), null);
});

test('근거 거르기: 칩·검색어, 칩별 개수의 합은 전체와 같다', () => {
  const facts = [...seedFacts.map((f) => ({ ...f, topic: f.factId })), { factId: 'CURR-X-01', category: 'MATH' }];
  assert.equal(filterFacts(facts).length, 40);
  assert.ok(filterFacts(facts, { group: 'fire' }).every((f) => factGroupOf(f.factId) === 'fire'));
  assert.ok(filterFacts(facts, { group: 'all', query: 'quake' }).every((f) => /QUAKE/.test(f.factId)));
  const counts = factGroupCounts(facts);
  assert.equal(counts.all, 40);
  const sum = FACT_GROUPS.filter((g) => g.id !== 'all').reduce((s, g) => s + counts[g.id], 0);
  assert.equal(sum, 40);
  // 칩 순서대로 정렬: 첫 근거는 재난
  assert.equal(factGroupOf(filterFacts(facts)[0].factId), 'disaster');
});

test('출처 기관 배지와 생성·출제 수(값이 없으면 꾸민 0 대신 null)', () => {
  assert.equal(sourceAgencyOf('행정안전부 국민재난안전포털 화재 행동요령'), '행정안전부');
  assert.equal(sourceAgencyOf('경찰청·행정안전부 실종 예방 안전수칙'), '경찰청·행정안전부');
  assert.equal(sourceAgencyOf(''), '');
  assert.equal(factUsageText({ runCount: 3, approvedCount: 1 }), '생성 3 · 출제 1');
  assert.equal(factUsageText({ runCount: 0, approvedCount: 0 }), '생성 0 · 출제 0');
  assert.equal(factUsageText({}), null);
});

// ---------- 3. 미리보기 촉구 단계 ----------

test('미리보기 촉구 단계별 보기 상태: 첫 화면 / 1차(오답 하나 흐림) / 2차(오답 모두 흐림 + 정답 강조)', () => {
  const opts = ['가', '나', '다', '라'];
  assert.deepEqual(previewChoiceStates(opts, 2, 'base'), {
    promptStage: 'none',
    states: ['normal', 'normal', 'normal', 'normal'],
  });
  assert.deepEqual(previewChoiceStates(opts, 2, 'narrow'), {
    promptStage: 'narrow',
    states: ['narrowed', 'normal', 'normal', 'normal'],
  });
  assert.deepEqual(previewChoiceStates(opts, 0, 'narrow').states, ['normal', 'narrowed', 'normal', 'normal']);
  assert.deepEqual(previewChoiceStates(opts, 2, 'highlight'), {
    promptStage: 'highlight_last',
    states: ['narrowed', 'narrowed', 'highlight', 'narrowed'],
  });
  // 보기 2개면 오답 하나만 지워도 남은 보기가 하나 → 학생 앱처럼 바로 강조
  assert.deepEqual(previewChoiceStates(['가', '나'], 1, 'narrow'), {
    promptStage: 'highlight_last',
    states: ['narrowed', 'highlight'],
  });
  // 정답 위치를 모르면 아무것도 흐리지 않는다
  assert.deepEqual(previewChoiceStates(opts, null, 'highlight').states, ['normal', 'normal', 'normal', 'normal']);
  assert.match(previewMascotText('none'), /알맞은 보기를 고르고/);
  assert.match(previewMascotText('narrow'), /남은 보기 중에서/);
  assert.match(previewMascotText('highlight_last'), /강조된 보기/);
});

// ---------- 4. 차이 하이라이트 ----------

test('낱말 단위 차이: 바뀐 낱말만 지움/더함으로 표시', () => {
  const d = wordDiff('칼끝을 내 쪽으로 받는다.', '칼끝을 아래로 향하게 받는다.');
  assert.equal(d.changed, true);
  assert.deepEqual(
    d.before.filter((s) => s.kind === 'removed').map((s) => s.text.trim()),
    ['내 쪽으로'],
  );
  assert.deepEqual(
    d.after.filter((s) => s.kind === 'added').map((s) => s.text.trim()),
    ['아래로 향하게'],
  );
  assert.equal(d.before.map((s) => s.text).join(''), '칼끝을 내 쪽으로 받는다.');
  assert.equal(d.after.map((s) => s.text).join(''), '칼끝을 아래로 향하게 받는다.');
  assert.equal(wordDiff('같은 문장', '같은  문장').changed, false);
  assert.equal(wordDiff('', '새 문장').after[0].kind, 'added');
});

test('후보 비교: 질문·보기·그림 태그·정답 이동', () => {
  const before = { questionText: '불이 나면?', options: ['숨는다.', '119'], answerIndex: 1, imageTag: 'a' };
  const after = { questionText: '불이 나면?', options: ['숨는다.', '119에 신고한다.'], answerIndex: 1, imageTag: 'b' };
  const d = candidateDiff(before, after);
  assert.equal(d.question.changed, false);
  assert.equal(d.options[0].diff.changed, false);
  assert.equal(d.options[1].diff.changed, true);
  assert.equal(d.options[1].answerAfter, true);
  assert.equal(d.imageTag.changed, true);
  assert.equal(d.answerMoved, true);
});

// ---------- 5. 4단계·체크리스트 ----------

const attempt = (o) => ({
  attemptNo: 1,
  ruleStatus: 'PASSED',
  crossStatus: 'PASSED',
  crossAdapter: 'deterministic',
  generationDurationMs: 5,
  ruleDurationMs: 3,
  crossDurationMs: 4,
  candidate: { questionText: 'Q', options: ['a', 'b'], answerIndex: 0, imageTag: 't', rationale: 'r' },
  ...o,
});

test('1차 코드 규칙 7종 체크리스트: 통과 / 막힘 / 앞에서 막혀 검사 안 함 / 해당 없음', () => {
  const passed = ruleChecklist(attempt(), 'SAFETY_ITEM');
  assert.equal(passed.length, 7);
  assert.deepEqual(passed.map((c) => c.state), ['pass', 'pass', 'pass', 'pass', 'pass', 'na', 'na']);
  const dup = ruleChecklist(attempt({ ruleStatus: 'FAILED', ruleReasonCode: 'DUPLICATE_OPTION' }));
  assert.deepEqual(dup.map((c) => c.state), ['pass', 'pass', 'blocked', 'unchecked', 'unchecked', 'unchecked', 'unchecked']);
  assert.equal(dup[2].note, '같은 보기가 두 번 있음');
  const tag = ruleChecklist(attempt({ ruleStatus: 'FAILED', ruleReasonCode: 'UNREGISTERED_IMAGE_TAG' }));
  assert.equal(tag[4].state, 'blocked');
  const math = ruleChecklist(attempt({ ruleStatus: 'FAILED', ruleReasonCode: 'ARITHMETIC_MISMATCH' }), 'MATH_ITEM');
  assert.deepEqual(math.map((c) => c.state), ['pass', 'pass', 'pass', 'pass', 'pass', 'na', 'blocked']);
  assert.ok(ruleChecklist(null).every((c) => c.state === 'unchecked'));
});

test('4단계 카드: 스텁은 스텁이라고, 재생성·막힘 횟수와 초 단위 시간', () => {
  const run = {
    factId: 'SAFE-FIRE-01',
    generatorAdapter: 'deterministic',
    crossAdapter: 'deterministic',
    attempts: [
      attempt({ crossStatus: 'FAILED', crossReasonCode: 'FACT_CONTRADICTION', crossDurationMs: 20 }),
      attempt({ attemptNo: 2 }),
    ],
  };
  const s = pipelineStages(run, { topic: '화재 안전', standardCode: 'MOIS-FIRE-01' });
  assert.deepEqual(s.map((x) => x.title), ['공식 근거 구속', '초안 생성', '1차 코드 규칙 7종', '2차 이종 AI 심판']);
  assert.equal(s[0].model, 'MOIS-FIRE-01');
  assert.equal(s[1].model, '결정론 스텁');
  assert.equal(s[1].stub, true);
  assert.equal(s[1].statusText, '2번 생성');
  assert.equal(s[2].status, 'passed');
  assert.equal(s[3].status, 'passed');
  assert.equal(s[3].note, '시도 2번 중 1번 막음');
  assert.equal(s[3].timeText, '0.02초');
  const fault = pipelineStages({ ...run, generatorAdapter: 'fault-injection' });
  assert.equal(fault[1].model, '고장 주입');
  assert.equal(fault[1].timeText, null);
});

// ---------- 6. 인라인 다듬기 ----------

const pendingRun = {
  id: 7,
  contentType: 'SAFETY_ITEM',
  faultType: null,
  finalAction: 'PASSED',
  approvalState: 'PENDING_TEACHER_APPROVAL',
  shared: false,
  factId: 'SAFE-QUAKE-01',
  finalQuestionText: '지진이 나면?',
  finalOptions: ['탁자 아래로 들어간다.', '밖으로 뛴다.'],
  finalAnswerIndex: 0,
  finalImageTag: 'safety_quake_table',
};

test('다듬기 잠금: 내 승인 대기 안전 문항만', () => {
  assert.equal(editLock(pendingRun).locked, false);
  assert.match(editLock({ ...pendingRun, shared: true }).reason, /공용 시연 기록/);
  assert.match(editLock({ ...pendingRun, approvalState: 'APPROVED' }).reason, /이미 승인/);
  assert.match(editLock({ ...pendingRun, faultType: 'DUPLICATE_OPTION' }).reason, /고장 주입/);
  assert.match(editLock({ ...pendingRun, finalAction: 'DISCARDED', approvalState: 'BLOCKED_FROM_TEACHER' }).reason, /폐기/);
  assert.match(editLock({ ...pendingRun, contentType: 'MATH_ITEM' }).reason, /생활·안전/);
  assert.equal(editLock(null).locked, true);
});

test('다듬기 초안: 공백 정리, 정답 위치는 보내지 않음, 화면 검사', () => {
  const cand = { questionText: '질문', options: ['가', '나'], answerIndex: 1, imageTag: 't1', rationale: '' };
  const d = draftFrom(cand);
  assert.equal(draftChanged(d, cand), false);
  d.options[0] = '  가   다 ';
  assert.equal(draftChanged(d, cand), true);
  const body = editBody(d);
  assert.deepEqual(body, { questionText: '질문', options: ['가 다', '나'], imageTag: 't1' });
  assert.equal('answerIndex' in body, false);
  assert.deepEqual(draftProblems({ ...d, questionText: ' ' }, ['t1']).map((p) => p.field), ['questionText']);
  assert.deepEqual(draftProblems({ ...d, imageTag: 'zz' }, ['t1']).map((p) => p.field), ['imageTag']);
  assert.equal(draftProblems({ ...d, options: ['', '나'] }, ['t1'])[0].index, 0);
  assert.equal(draftProblems({ ...d, options: ['가'.repeat(101), '나'] }, ['t1']).length, 1);
  assert.deepEqual(duplicateOptionIndexes(['가 나', '다', ' 가  나']), [0, 2]);
});

test('422 오류 해석: ruleReasonCode → 사유와 입력칸, 같은 보기 번호', async () => {
  const res = new Response(
    JSON.stringify({
      code: 'CANDIDATE_EDIT_RULE_FAILED',
      detail: '다듬은 문구가 1차 코드 규칙을 통과하지 못해 반영하지 않았습니다: 중복된 보기',
      ruleReasonCode: 'DUPLICATE_OPTION',
      ruleDetail: "중복된 보기가 검출되었습니다: '밖으로 뛴다.'",
    }),
    { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
  );
  const { ok, error } = await interpretResponse(res);
  assert.equal(ok, false);
  assert.ok(error instanceof ApiError);
  assert.equal(error.status, 422);
  assert.equal(error.ruleReasonCode, 'DUPLICATE_OPTION');
  const e = editErrorOf(error, { options: ['밖으로 뛴다.', '밖으로 뛴다.'] });
  assert.equal(e.kind, 'rule');
  assert.equal(e.reasonText, '같은 보기가 두 번 있음');
  assert.equal(e.field, 'options');
  assert.deepEqual(e.optionIndexes, [0, 1]);
  assert.match(e.detail, /중복된 보기/);
  const tag = editErrorOf({ status: 422, problem: { ruleReasonCode: 'UNREGISTERED_IMAGE_TAG', ruleDetail: 'x' } }, {});
  assert.equal(tag.field, 'imageTag');
  const state = editErrorOf(new ApiError('http', '승인 대기 중인 실행만 고칠 수 있습니다.', 409, 'RUN_NOT_EDITABLE'));
  assert.equal(state.kind, 'state');
  assert.equal(state.message, '승인 대기 중인 실행만 고칠 수 있습니다.');
});

test('AI 원본 후보는 시도 기록의 마지막 후보(교사 편집본 final* 가 아님)', () => {
  const run = { finalQuestionText: '교사가 고친 질문', attempts: [attempt(), attempt({ candidate: { questionText: 'AI 마지막', options: ['a'], answerIndex: 0 } })] };
  assert.equal(aiFinalCandidateOf(run).questionText, 'AI 마지막');
});

// ---------- 7. 세트 트레이 ----------

test('세트 담기 조건: 승인됨 또는 내 승인 대기만, 폐기·고장 주입·수학·중복·9번째는 안 됨', () => {
  assert.equal(addToSetLock(pendingRun, []).locked, false);
  assert.equal(addToSetLock({ ...pendingRun, approvalState: 'APPROVED', shared: true }, []).locked, false);
  assert.match(addToSetLock({ ...pendingRun, shared: true }, []).reason, /공용 시연 기록의 승인 대기/);
  assert.match(addToSetLock({ ...pendingRun, finalAction: 'DISCARDED', approvalState: 'BLOCKED_FROM_TEACHER' }, []).reason, /폐기/);
  assert.match(addToSetLock({ ...pendingRun, faultType: 'FACT_CONTRADICTION' }, []).reason, /고장 주입/);
  assert.match(addToSetLock({ ...pendingRun, contentType: 'MATH_ITEM' }, []).reason, /생활·안전/);
  const one = trayItemOf(pendingRun, { topic: '지진 안전' });
  assert.equal(one.topic, '지진 안전');
  assert.match(addToSetLock(pendingRun, [one]).reason, /이미 세트에 담은/);
  const full = Array.from({ length: TRAY_MAX }, (_, i) => ({ ...one, runId: 100 + i }));
  assert.match(addToSetLock(pendingRun, full).reason, /8문항까지/);
  assert.equal(addToTray(full, one), full);
  assert.equal(addToTray([one], one).length, 1);
  assert.equal(addToSetLock(null, []).locked, true);
});

test('세트 트레이: 순서 바꾸기, 빼기, sessionStorage 직렬화(망가진 값 거르기)', () => {
  const t = [1, 2, 3].map((runId) => ({ runId, questionText: `Q${runId}` }));
  assert.deepEqual(moveInTray(t, 0, 1).map((x) => x.runId), [2, 1, 3]);
  assert.deepEqual(moveInTray(t, 2, -1).map((x) => x.runId), [1, 3, 2]);
  assert.equal(moveInTray(t, 0, -1), t);
  assert.equal(moveInTray(t, 2, 1), t);
  assert.deepEqual(removeFromTray(t, 2).map((x) => x.runId), [1, 3]);
  const raw = serializeTray({ items: t, title: '겨울철 교실 안전 약속' });
  const back = parseTray(raw);
  assert.deepEqual(back.items.map((x) => x.runId), [1, 2, 3]);
  assert.equal(back.title, '겨울철 교실 안전 약속');
  assert.deepEqual(parseTray('{망가짐'), { items: [], title: '' });
  assert.deepEqual(parseTray(null), { items: [], title: '' });
  assert.deepEqual(parseTray(JSON.stringify({ v: 2, items: t })), { items: [], title: '' });
  const messy = JSON.stringify({ v: 1, items: [{ runId: 1 }, { runId: 1 }, { runId: -3 }, { runId: '4' }, null, ...Array.from({ length: 10 }, (_, i) => ({ runId: 10 + i }))] });
  const cleaned = parseTray(messy).items.map((x) => x.runId);
  assert.equal(cleaned.length, TRAY_MAX);
  assert.equal(cleaned[0], 1);
  assert.equal(new Set(cleaned).size, cleaned.length);
});

test('세트 만들기 잠금·본문·결과 문장', () => {
  const items = [{ runId: 3 }, { runId: 9 }];
  const classroom = { id: 5, name: '시연반' };
  assert.match(setSubmitLock({ items: items.slice(0, 1), title: '세트', classroom }).reason, /2문항 이상/);
  assert.match(setSubmitLock({ items, title: ' 가 ', classroom }).reason, /두 글자 이상/);
  assert.match(setSubmitLock({ items, title: '가'.repeat(41), classroom }).reason, /40자/);
  assert.match(setSubmitLock({ items, title: '안전 약속', classroom: null }).reason, /학급/);
  assert.match(setSubmitLock({ items, title: '안전 약속', classroom, target: 'pick', studentIds: [] }).reason, /한 명 이상/);
  assert.equal(setSubmitLock({ items, title: '안전 약속', classroom }).locked, false);
  assert.deepEqual(customSetBody({ items, title: ' 겨울철  안전 ', classroom }), { title: '겨울철 안전', runIds: [3, 9], classroomId: 5 });
  assert.deepEqual(customSetBody({ items, title: '세트', classroom, target: 'pick', studentIds: [11] }).studentIds, [11]);
  assert.equal(
    setResultMessage({ title: '겨울철', itemCount: 2, assignedCount: 2, alreadyAssignedCount: 0, approvedRunIds: [9] }, '시연반'),
    '「겨울철」 세트 2문항을 시연반 학생 2명에게 냈습니다. 승인 대기였던 문항 1개도 함께 승인했습니다.',
  );
  assert.match(setResultMessage({ title: 'x', itemCount: 2, assignedCount: 0, alreadyAssignedCount: 0 }, '시연반'), /받을 학생이 없어/);
});

// ---------- 8. 세트 이름이 활동 카드 제목으로 ----------

test('맞춤 세트 이름(title)이 교사 활동 선반과 학생 활동 카드 제목이 된다', () => {
  assert.equal(safetyTitle({ code: 'safety-x1-abc', title: '겨울철 교실 안전 약속' }), '겨울철 교실 안전 약속');
  assert.equal(safetyTitle({ code: 'safety-life' }), '공용 생활·안전');
  assert.equal(safetyTitle({ code: 'safety-c3', title: null }), '우리 학급 생활·안전');
  const shelves = buildShelves([{ id: 1, code: 'safety-x1-abc', title: '겨울철 교실 안전 약속', itemCount: 3 }], 3);
  assert.equal(shelves.safety[0].title, '겨울철 교실 안전 약속');
  assert.equal(
    assignmentLabel({ itemSetCode: 'safety-x1-abc', title: '겨울철 교실 안전 약속', unit: { label: '안', title: '생활 속 안전을 지켜 봅시다' } }),
    '겨울철 교실 안전 약속',
  );
  assert.equal(assignmentLabel({ itemSetCode: 'safety-life', unit: { label: '안', title: '생활 속 안전을 지켜 봅시다' } }), '생활 속 안전을 지켜 봅시다');
});
