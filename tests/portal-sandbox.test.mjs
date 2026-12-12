// 포털 샌드박스 데이터의 정직성 보증: 화면이 보여 주는 기록 3건이 원본 실측 로그(JSONL)·근거 시드와 정확히 같은지 검사한다. npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SANDBOX_CASES } from '../src/portal/sandboxCases.js';
import {
  FACT_SOURCE_CHECK,
  RULE_CHECKS,
  allViewTexts,
  auditSummary,
  judgeSummary,
  outcomeInfo,
  ruleFailureText,
  ruleRows,
  seconds,
} from '../src/portal/sandboxView.js';

const JSONL = 'experiments/pipeline-benchmark/results/holdout_v2_haiku_pipeline.jsonl';
const SEED = 'server/src/main/resources/seed/seed_facts.json';
const lines = readFileSync(JSONL, 'utf8').split('\n');
const seed = JSON.parse(readFileSync(SEED, 'utf8'));
const FORBIDDEN = /%|점수|등급|순위|정답률|무료|보장|통과|미달|숙달/;

const EXPECTED = {
  normal: { line: 1, factId: 'SAFE-QUAKE-01', attempts: 1, finalAction: 'PASSED' },
  recover: { line: 117, factId: 'SAFE-KITCHEN-02', attempts: 2, finalAction: 'RETRIED_PASSED' },
  discard: { line: 99, factId: 'SAFE-COLD-02', attempts: 3, finalAction: 'DISCARDED' },
};

test('샌드박스 사례는 정상·복구·폐기 3건이고 원본 줄 번호가 지시와 같다', () => {
  assert.deepEqual(
    SANDBOX_CASES.map((c) => c.caseId),
    ['normal', 'recover', 'discard'],
  );
  for (const c of SANDBOX_CASES) {
    const exp = EXPECTED[c.caseId];
    assert.equal(c.source.file, 'holdout_v2_haiku_pipeline.jsonl');
    assert.equal(c.source.line, exp.line);
    assert.equal(c.record.factId, exp.factId);
    assert.equal(c.record.totalAttempts, exp.attempts);
    assert.equal(c.record.finalAction, exp.finalAction);
  }
});

test('각 사례의 기록 전체가 원본 JSONL 해당 줄과 한 글자도 다르지 않다', () => {
  for (const c of SANDBOX_CASES) {
    const original = JSON.parse(lines[c.source.line - 1]);
    assert.deepEqual(c.record, original, `${c.caseId}: JSONL ${c.source.line}번째 줄과 다름`);
  }
});

test('문항 본문·보기·정답 번호·판정 코드·모델명·시간이 원본과 정확히 일치한다', () => {
  for (const c of SANDBOX_CASES) {
    const original = JSON.parse(lines[c.source.line - 1]);
    assert.equal(c.record.genModel, original.genModel);
    assert.equal(c.record.judgeModel, original.judgeModel);
    assert.equal(c.record.genModel, 'claude-haiku-4-5-20251001');
    assert.equal(c.record.judgeModel, 'claude-sonnet-4-6');
    assert.equal(c.record.totalPipelineDurationMs, original.totalPipelineDurationMs);
    assert.equal(c.record.humanBlindStatus, 'PENDING_HUMAN_BLIND_CHECK');
    c.record.attempts.forEach((a, i) => {
      const o = original.attempts[i];
      assert.equal(a.candidate.questionText, o.candidate.questionText);
      assert.deepEqual(a.candidate.options, o.candidate.options);
      assert.equal(a.candidate.answerIndex, o.candidate.answerIndex);
      assert.equal(a.candidate.imageTag, o.candidate.imageTag);
      assert.equal(a.ruleResult.reasonCode, o.ruleResult.reasonCode);
      assert.equal(a.ruleResult.status, o.ruleResult.status);
      assert.equal(a.crossResult.status, o.crossResult.status);
      assert.equal(a.crossResult.reasonCode, o.crossResult.reasonCode);
      assert.equal(a.crossResult.adapterName, o.crossResult.adapterName);
      assert.equal(a.genDurationMs, o.genDurationMs);
      assert.equal(a.crossResult.durationMs, o.crossResult.durationMs);
      assert.equal(a.provisionalAudit?.defectType ?? null, o.provisionalAudit?.defectType ?? null);
      assert.equal(a.provisionalAudit?.auditModel ?? null, o.provisionalAudit?.auditModel ?? null);
    });
  }
});

test('공식 근거 카드는 seed_facts.json 의 같은 항목과 같다', () => {
  for (const c of SANDBOX_CASES) {
    const original = seed.find((f) => f.factId === c.fact.factId);
    assert.ok(original, `${c.fact.factId} 가 시드에 없음`);
    assert.deepEqual(c.fact, original);
    assert.equal(c.fact.factId, c.record.factId);
  }
});

test('실측 사실 고정: 지진은 한 번에 통과, 주방은 1차 규칙이 다른 사유로 막았고 2차 심판은 불리지 않았다, 한파는 3번 모두 1차 규칙', () => {
  const [normal, recover, discard] = SANDBOX_CASES;
  assert.equal(normal.record.attempts[0].crossResult.status, 'PASSED');
  assert.equal(normal.record.attempts[0].candidate.imageTag, 'table_wood');

  const k1 = recover.record.attempts[0];
  assert.equal(k1.candidate.options[k1.candidate.answerIndex], '칼의 날카로운 끝이 나를 향하게 받는다');
  assert.equal(k1.ruleResult.reasonCode, 'UNREGISTERED_IMAGE_TAG');
  assert.equal(k1.crossResult.status, 'SKIPPED');
  assert.equal(k1.provisionalAudit.defectType, 'RISKY_ANSWER_FLIP');
  assert.equal(recover.record.firstBlockedStage, 'RULE');
  assert.equal(recover.record.attempts[1].crossResult.status, 'PASSED');
  // 이 기록 안에서 2차 심판이 위험 정답을 직접 막은 시도는 없다.
  assert.ok(recover.record.attempts.every((a) => a.crossResult.reasonCode !== 'RISKY_ANSWER_FLIP'));

  assert.deepEqual(
    discard.record.attempts.map((a) => a.ruleResult.reasonCode),
    ['UNREGISTERED_IMAGE_TAG', 'HIGH_TEXT_DUPLICATION', 'UNREGISTERED_IMAGE_TAG'],
  );
  assert.ok(discard.record.attempts.every((a) => a.crossResult.status === 'SKIPPED'));
  assert.equal(discard.record.totalCrossDurationMs, 0);
});

test('가공 문구: 1차 규칙 7종 상태, 막은 이유, 심판 요약, 최종 결과', () => {
  assert.equal(RULE_CHECKS.length, 7);
  const [normal, recover, discard] = SANDBOX_CASES;
  assert.ok(ruleRows(normal.record.attempts[0]).filter((r) => r.state === 'ok').length === 6);
  assert.equal(ruleRows(normal.record.attempts[0]).find((r) => r.id === 'math').state, 'na');
  const kRows = ruleRows(recover.record.attempts[0]);
  assert.equal(kRows.find((r) => r.id === 'tag').state, 'fail');
  assert.equal(kRows.find((r) => r.id === 'repeat').state, 'skipped');
  assert.equal(kRows.find((r) => r.id === 'format').state, 'ok');
  assert.match(ruleFailureText(recover.record.attempts[0]), /'mascot_ask'/);
  assert.match(ruleFailureText(discard.record.attempts[1]), /겹침 정도 1\.00/);
  assert.equal(judgeSummary(recover.record.attempts[0]).state, 'skipped');
  assert.equal(judgeSummary(recover.record.attempts[1]).state, 'ok');
  assert.equal(auditSummary(recover.record.attempts[0]).meaningOk, false);
  assert.equal(auditSummary(discard.record.attempts[1]), null);
  assert.equal(outcomeInfo(discard.record).tone, 'blocked');
  assert.equal(seconds(5375.17), '5.38초');
});

test('화면 문구에 포털 금지 표현이 없고, 원문 대조 현황 3건이 모두 있다', () => {
  for (const c of SANDBOX_CASES) {
    for (const t of allViewTexts(c.record)) assert.doesNotMatch(t, FORBIDDEN, t);
    for (const a of c.record.attempts) assert.doesNotMatch(a.crossResult.detail, FORBIDDEN);
    assert.ok(FACT_SOURCE_CHECK[c.fact.factId], `${c.fact.factId} 원문 대조 현황 없음`);
  }
  for (const v of Object.values(FACT_SOURCE_CHECK)) assert.doesNotMatch(v.text + v.mark, FORBIDDEN);
});
