// 교사 앱 「검증·출제」 순수 함수(src/teacherapp/pipelineLabels.js) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adapterBadge,
  approveLock,
  approveMessage,
  candidateChanges,
  candidateOf,
  currentStep,
  FAULT_BUTTONS,
  finalActionText,
  finalCandidateOf,
  formatSeconds,
  groupFacts,
  modelNameOf,
  reasonLabel,
  runAdapterLine,
  recordSourceLabel,
  runTimeTotals,
  stageText,
  TASK_TYPES,
} from '../src/teacherapp/pipelineLabels.js';
import { allowedApiParam, parseRoute } from '../src/teacherapp/labels.js';

const LIVE = {
  generatorAdapter: 'http-anthropic:claude-haiku-4-5-20251001',
  generatorLive: true,
  activeCrossAdapter: 'http-anthropic:claude-sonnet-4-6',
  crossLive: true,
};

test('정직 배지: 생성·심판 둘 다 실제 HTTP 모델일 때만 실제 이종 LLM 연동', () => {
  const live = adapterBadge(LIVE);
  assert.equal(live.mode, 'live');
  assert.equal(live.text, '실제 이종 LLM 연동: 생성 claude-haiku-4-5-20251001 → 2차 심판 claude-sonnet-4-6');
});

test('정직 배지: 하나라도 deterministic 이면 스텁 경고(문구 고정)', () => {
  for (const s of [
    { ...LIVE, generatorAdapter: 'deterministic', generatorLive: false },
    { ...LIVE, activeCrossAdapter: 'deterministic', crossLive: false },
    { generatorAdapter: 'deterministic', generatorLive: false, activeCrossAdapter: 'deterministic', crossLive: false },
  ]) {
    const b = adapterBadge(s);
    assert.equal(b.mode, 'stub');
    assert.equal(b.text, '오프라인 테스트 스텁 모드 — 실제 LLM 시연 아님');
  }
  assert.match(adapterBadge({ ...LIVE, crossLive: false, activeCrossAdapter: 'deterministic' }).detail, /2차 심판 결정론 스텁/);
});

test('정직 배지: 옛 서버(필드 없음)·live 플래그만 true 인 이상한 값도 스텁으로 본다', () => {
  assert.equal(adapterBadge(undefined).mode, 'stub');
  assert.equal(adapterBadge({ activeCrossAdapter: 'deterministic' }).mode, 'stub');
  assert.equal(adapterBadge({ ...LIVE, generatorAdapter: 'deterministic' }).mode, 'stub');
});

test('모델 이름 꺼내기', () => {
  assert.equal(modelNameOf('http-openai-compat:qwen3:8b'), 'qwen3:8b');
  assert.equal(modelNameOf('deterministic'), null);
  assert.equal(modelNameOf('fault-injection'), null);
  assert.equal(modelNameOf(null), null);
});

test('기록별 어댑터 줄: 고장 주입·스텁·실제를 구분', () => {
  const fault = runAdapterLine({ generatorAdapter: 'fault-injection', crossAdapter: 'deterministic' });
  assert.equal(fault.live, false);
  assert.equal(fault.liveJudge, false);
  assert.equal(fault.text, '생성 고장 주입 입력 → 2차 심판 결정론 스텁');
  const judgedAttempt = {
    crossStatus: 'PASSED',
    crossAdapter: LIVE.activeCrossAdapter,
    candidate: { questionText: 'Q', options: ['a', 'b', 'c'], answerIndex: 0, imageTag: 't', rationale: 'r' },
  };
  const liveRun = { generatorAdapter: LIVE.generatorAdapter, crossAdapter: LIVE.activeCrossAdapter, attempts: [judgedAttempt] };
  assert.equal(runAdapterLine(liveRun).live, true);
  assert.equal(runAdapterLine(liveRun).liveJudge, true);
});

test('기록별 실제 LLM 표시: 설정 이름만으로 붙이지 않는다(호출 실패·1차에서 모두 막힘·생성 실패)', () => {
  const base = { generatorAdapter: LIVE.generatorAdapter, crossAdapter: LIVE.activeCrossAdapter };
  const ok = { questionText: 'Q', options: ['a', 'b', 'c'], answerIndex: 0, imageTag: 't', rationale: 'r' };
  // 심판 호출 실패(판단 보류)만 있음
  assert.equal(runAdapterLine({ ...base, attempts: [{ crossStatus: 'UNCERTAIN', crossAdapter: base.crossAdapter, candidate: ok }] }).live, false);
  // 1차에서 모두 막혀 심판을 부르지 않음
  const skipped = runAdapterLine({ ...base, attempts: [{ crossStatus: 'SKIPPED', crossAdapter: null, candidate: ok }] });
  assert.equal(skipped.live, false);
  assert.equal(skipped.crossCalled, false);
  // 그래도 실제 모델이 만든 후보를 1차 규칙이 막은 기록이므로 "스텁"으로 적지 않는다
  assert.equal(skipped.liveGenRuleOnly, true);
  assert.equal(skipped.tag, '실제 LLM 생성');
  assert.equal(skipped.judgeLabel, '2차 LLM 심판');
  assert.match(skipped.text, /1차 규칙에서 모두 막혀 호출되지 않음/);
  assert.equal(skipped.realModel, true);
  // 실제 심판을 불렀지만 판단 보류만 돌아옴: "스텁"이 아니라 판단 보류로 적는다
  const unsettled = runAdapterLine({ ...base, attempts: [{ crossStatus: 'UNCERTAIN', crossAdapter: base.crossAdapter, candidate: ok }] });
  assert.equal(unsettled.tag, '실제 LLM(심판 판단 보류)');
  assert.equal(unsettled.realModel, true);
  // 생성 실패 후보
  const failedGen = { questionText: null, options: [], answerIndex: null, imageTag: null, rationale: '생성 실패: GEN_MISSING_API_KEY' };
  const failed = runAdapterLine({ ...base, attempts: [{ crossStatus: 'SKIPPED', candidate: failedGen }] });
  assert.equal(failed.live, false);
  assert.equal(failed.realModel, false);
  assert.equal(failed.tag, '실제 LLM 생성 실패');
});

test('스텁 기록은 1차에서 모두 막혀도 스텁으로 적는다', () => {
  const ok = { questionText: 'Q', options: ['a', 'b', 'c'], answerIndex: 0, imageTag: 't', rationale: 'r' };
  const stub = runAdapterLine({ generatorAdapter: 'deterministic', crossAdapter: 'deterministic-local-cross-v1',
    attempts: [{ crossStatus: 'SKIPPED', crossAdapter: null, candidate: ok }] });
  assert.equal(stub.liveGenRuleOnly, false);
  assert.equal(stub.tag, '스텁 포함');
  assert.equal(stub.judgeLabel, '2차 심판(스텁)');
});

test('실측 로그를 옮긴 시연 기록의 평가 묶음 꼬리표', () => {
  assert.equal(recordSourceLabel({ beforeSummary: '[평가셋(Hold-out) 실측] [SAFETY_ITEM] fact=SAFE-QUAKE-01' }), '평가셋(Hold-out) 실측 기록');
  assert.equal(recordSourceLabel({ beforeSummary: '[개발셋(Dev) 실측] [SAFETY_ITEM] fact=LIFE-FOOD-02' }), '개발셋(Dev) 실측 기록');
  assert.equal(recordSourceLabel({ beforeSummary: '[SAFETY_ITEM] fact=SAFE-QUAKE-01' }), null);
  assert.equal(recordSourceLabel(null), null);
});

test('초 표시: 서버가 잰 밀리초를 초로만 바꾼다', () => {
  assert.equal(formatSeconds(2940), '2.94초');
  assert.equal(formatSeconds(10), '0.01초');
  assert.equal(formatSeconds(3), '0.01초 미만');
  assert.equal(formatSeconds(0), '0.01초 미만');
  assert.equal(formatSeconds(null), '—');
  assert.equal(formatSeconds(undefined), '—');
});

test('사유 코드 → 한국어, 모르는 코드는 숨기지 않고 그대로', () => {
  assert.equal(reasonLabel('UNREGISTERED_IMAGE_TAG'), '허용되지 않은 그림 태그');
  assert.equal(reasonLabel('RISKY_ANSWER_FLIP'), '위험한 행동이 정답으로 뒤집힘');
  assert.equal(reasonLabel('CROSS_HTTP_STATUS_529'), '2차 심판 모델 응답 오류(HTTP 529)로 판단 보류');
  assert.equal(reasonLabel('SOMETHING_NEW'), 'SOMETHING_NEW');
  assert.equal(reasonLabel(null), '');
});

test('단계 낱말과 실행 결과 문장', () => {
  assert.equal(stageText('UNCERTAIN'), '판단 보류 → 막음');
  assert.equal(stageText('SKIPPED'), '건너뜀');
  assert.equal(finalActionText({ finalAction: 'RETRIED_PASSED', totalAttempts: 3 }), '재생성 2회 뒤 검증 통과');
  assert.equal(finalActionText({ finalAction: 'DISCARDED', totalAttempts: 3 }), '재생성 2회 뒤에도 막혀 폐기');
  assert.equal(finalActionText({ finalAction: 'PASSED', totalAttempts: 1 }), '첫 시도에 검증 통과');
});

test('고장 주입 버튼: 문항·안전 5종, 생성 삽화 개수 불일치는 없음', () => {
  assert.equal(FAULT_BUTTONS.length, 5);
  assert.ok(!FAULT_BUTTONS.some((b) => b.value === 'ILLUSTRATION_COUNT_MISMATCH'));
  assert.equal(TASK_TYPES.length, 5);
});

const PENDING = { id: 1, contentType: 'SAFETY_ITEM', finalAction: 'PASSED', approvalState: 'PENDING_TEACHER_APPROVAL' };
const ROOM = { id: 9, name: '시연반' };

test('승인 잠금: 폐기·이미 승인·학급 없음은 잠그고 이유를 말한다', () => {
  assert.deepEqual(approveLock(PENDING, ROOM), { locked: false, reason: '' });
  assert.equal(approveLock({ ...PENDING, finalAction: 'DISCARDED', approvalState: 'BLOCKED_FROM_TEACHER' }, ROOM).locked, true);
  assert.match(approveLock({ ...PENDING, finalAction: 'DISCARDED', approvalState: 'BLOCKED_FROM_TEACHER' }, ROOM).reason, /폐기/);
  assert.match(approveLock({ ...PENDING, approvalState: 'APPROVED' }, ROOM).reason, /이미/);
  assert.match(approveLock(PENDING, null).reason, /학급/);
  assert.equal(approveLock({ ...PENDING, contentType: 'MATH_ITEM' }, ROOM).locked, true);
  assert.equal(approveLock(null, ROOM).locked, true);
  const fault = approveLock({ ...PENDING, faultType: 'UNREGISTERED_IMAGE_TAG' }, ROOM);
  assert.equal(fault.locked, true);
  assert.match(fault.reason, /고장 주입/);
});

test('?api= 는 같은 컴퓨터를 가리킬 때만 따른다(교사 비밀번호가 다른 서버로 가지 않게)', () => {
  assert.equal(allowedApiParam('http://127.0.0.1:8080/', 'teacher.example.kr'), 'http://127.0.0.1:8080');
  assert.equal(allowedApiParam('http://localhost:18080', 'x'), 'http://localhost:18080');
  assert.equal(allowedApiParam('https://teacher.example.kr:8443', 'teacher.example.kr'), 'https://teacher.example.kr:8443');
  assert.equal(allowedApiParam('https://evil.example.com', 'teacher.example.kr'), null);
  assert.equal(allowedApiParam('javascript:alert(1)', 'x'), null);
  assert.equal(allowedApiParam('not a url', 'x'), null);
  assert.equal(allowedApiParam(null, 'x'), null);
});

test('승인 결과 문장: 센 수만, 이미 받은 학생은 따로', () => {
  assert.equal(
    approveMessage({ classroomId: 9, assignedCount: 3, alreadyAssignedCount: 0, label: '안1' }, '시연반'),
    '승인했습니다. 시연반 학생 3명의 활동에 이 문항이 들어갔습니다.',
  );
  assert.match(approveMessage({ classroomId: 9, assignedCount: 1, alreadyAssignedCount: 2 }, '시연반'), /새로 받은 학생 1명, 이미 이 활동을 받은 학생 2명/);
  assert.match(approveMessage({ classroomId: 9, assignedCount: 0, alreadyAssignedCount: 0 }, '시연반'), /학생이 없어/);
  assert.doesNotMatch(approveMessage({ classroomId: 9, assignedCount: 3, alreadyAssignedCount: 0 }, '시연반'), /%|점수|통과율/);
});

const A1 = {
  attemptNo: 1,
  generationDurationMs: 1200,
  ruleDurationMs: 2,
  crossDurationMs: 0,
  candidate: { questionText: '불이 나면?', options: ['엘리베이터', '계단', '숨기'], answerIndex: 1, imageTag: 'fire_x', rationale: '' },
};
const A2 = {
  attemptNo: 2,
  generationDurationMs: 1500,
  ruleDurationMs: 1,
  crossDurationMs: 2300,
  candidate: { questionText: '불이 나면?', options: ['엘리베이터', '계단으로 대피', '숨기'], answerIndex: 1, imageTag: 'safety_fire_exit', rationale: 'r' },
};

test('후보 비교: 바뀐 곳만 표시', () => {
  const c = candidateChanges(candidateOf(A1), candidateOf(A2));
  assert.equal(c.question, false);
  assert.equal(c.imageTag, true);
  assert.equal(c.answer, true);
  assert.deepEqual([...c.options], [1]);
  assert.equal(candidateOf({}), null);
});

test('최종 후보: 승인 대기면 final*, 폐기면 마지막 시도의 후보', () => {
  assert.equal(
    finalCandidateOf({ finalQuestionText: 'Q', finalOptions: ['a', 'b'], finalAnswerIndex: 1, finalImageTag: 't', attempts: [] }).options[1],
    'b',
  );
  assert.equal(finalCandidateOf({ finalQuestionText: null, attempts: [A1, A2] }).imageTag, 'safety_fire_exit');
});

test('단계별 시간 합', () => {
  assert.deepEqual(runTimeTotals({ totalDurationMs: 5100, attempts: [A1, A2] }), {
    generation: 2700,
    rule: 3,
    cross: 2300,
    total: 5100,
  });
});

test('근거 목록: 생활·안전만, 주제별 묶음, 검색', () => {
  const facts = [
    { factId: 'CURR-1', category: 'CURRICULUM_MATH', topic: '수학 성취기준', factText: '곱셈' },
    { factId: 'SAFE-FIRE-01', category: 'SAFETY_LIFE', topic: '화재 안전', factText: '엘리베이터를 타지 않는다' },
    { factId: 'SAFE-FIRE-02', category: 'SAFETY_LIFE', topic: '화재 안전', factText: '불이야 외친다' },
    { factId: 'SAFE-QUAKE-01', category: 'SAFETY_LIFE', topic: '지진 안전', factText: '탁자 아래' },
  ];
  const g = groupFacts(facts);
  assert.deepEqual(g.map((x) => [x.topic, x.facts.length]), [['화재 안전', 2], ['지진 안전', 1]]);
  const reordered = groupFacts([facts[3], facts[1]]);
  assert.deepEqual(reordered.map((x) => x.topic), ['화재 안전', '지진 안전'], '주제 순서는 서버 순서가 아니라 정해 둔 순서');
  assert.deepEqual(groupFacts(facts, '지진').map((x) => x.topic), ['지진 안전']);
  assert.deepEqual(groupFacts(facts, 'quake-01').map((x) => x.facts[0].factId), ['SAFE-QUAKE-01']);
  assert.equal(groupFacts(facts, '곱셈').length, 0);
});

test('진행 단계', () => {
  assert.equal(currentStep({}), 1);
  assert.equal(currentStep({ fact: {} }), 2);
  assert.equal(currentStep({ fact: {}, run: { approvalState: 'BLOCKED_FROM_TEACHER' } }), 3);
  assert.equal(currentStep({ fact: {}, run: { approvalState: 'PENDING_TEACHER_APPROVAL' } }), 4);
  assert.equal(currentStep({ fact: {}, run: { approvalState: 'APPROVED' } }), 5);
});

test('교사 앱 주소: #/pipeline 은 검증·출제 화면', () => {
  assert.equal(parseRoute('#/pipeline').view, 'pipeline');
  assert.equal(parseRoute('#/nothing').view, 'today');
});
