// T7-A 프롬프트 공정성 대조(--prompt-tag-policy)와 실행기 집계(미완료 요청 처리)의 단위 테스트.
// 유료 API를 부르지 않는다. 프롬프트 문자열과 집계 함수만 검사한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  TASK_PROFILES,
  TAG_POLICIES,
  buildGeneratorUserPrompt,
  buildAllowedAssetSummary,
  registeredAllowedTags,
} from '../experiments/pipeline-benchmark/prompts.mjs';
import { summarizeRecords } from '../experiments/pipeline-benchmark/real_llm_eval.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const facts = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/src/main/resources/seed/seed_facts.json'), 'utf8'));
const art = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/src/main/resources/seed/art_manifest.json'), 'utf8')).items;
const split = JSON.parse(fs.readFileSync(path.join(ROOT, 'experiments/pipeline-benchmark/facts_split.json'), 'utf8'));
const allAssetSummary = Object.entries(art).map(([t, i]) => `- ${t}: ${i.desc}`).join('\n');
const holdoutIds = split.splits.HOLDOUT.clusters.flatMap((c) => c.factIds);

test('태그 안내 방식은 global, per-fact 두 가지뿐이고 그 밖의 값은 거부한다', () => {
  assert.deepEqual(TAG_POLICIES, ['global', 'per-fact']);
  const fact = facts.find((f) => f.factId === 'SAFE-QUAKE-01');
  assert.throws(() => buildGeneratorUserPrompt({ fact, taskProfile: TASK_PROFILES[0], allAssetSummary, tagPolicy: 'all' }));
});

test('global(기본값)은 T3 원 조건처럼 전역 카탈로그 35종을 모두 보여 주고 사실별 목록 머리말이 없다', () => {
  const fact = facts.find((f) => f.factId === 'SAFE-QUAKE-01');
  const p = buildGeneratorUserPrompt({ fact, taskProfile: TASK_PROFILES[0], allAssetSummary });
  assert.ok(p.includes('[사용 가능한 그림 자산 목록]'));
  assert.ok(!p.includes('에서 쓸 수 있는 그림 태그]'));
  for (const tag of Object.keys(art)) assert.ok(p.includes(`- ${tag}: `), tag);
  // 명시적으로 global 을 줘도 기본값과 글자 하나 다르지 않다
  assert.equal(p, buildGeneratorUserPrompt({ fact, taskProfile: TASK_PROFILES[0], allAssetSummary, tagPolicy: 'global' }));
});

test('per-fact는 그 사실의 허용 태그 중 실험 등록 자산에 있는 것만 보여 준다', () => {
  for (const id of holdoutIds) {
    const fact = facts.find((f) => f.factId === id);
    const allowed = registeredAllowedTags(fact, art);
    assert.ok(allowed.length > 0, `${id} 허용 태그 없음`);
    const p = buildGeneratorUserPrompt({
      fact,
      taskProfile: TASK_PROFILES[1],
      allAssetSummary,
      tagPolicy: 'per-fact',
      allowedAssetSummary: buildAllowedAssetSummary(fact, art),
    });
    assert.ok(p.includes(`[이 근거(${id})에서 쓸 수 있는 그림 태그]`));
    assert.ok(!p.includes('[사용 가능한 그림 자산 목록]'));
    const listed = [...p.matchAll(/^- ([a-z0-9_]+): /gm)].map((m) => m[1]);
    assert.deepEqual(listed, allowed, id);
    // 실험 자산에 없는 서버 전용 장면 태그(safety_* 등)는 프롬프트에 나오지 않는다
    for (const t of fact.allowedImageTags.filter((x) => !art[x])) assert.ok(!p.includes(t), `${id}:${t}`);
  }
});

function rec(finalAction, attempts) {
  return {
    requestId: `R-${Math.random()}`,
    clusterId: 'c1',
    factId: 'F1',
    finalAction,
    totalPipelineDurationMs: 1000,
    totalPipelineCostUsd: 0.01,
    attempts,
  };
}
const ok = () => ({
  genDurationMs: 1000, genCostUsd: 0.001, rawResponsePreview: null,
  ruleResult: { passed: true, reasonCode: null, durationMs: 1 },
  crossResult: { passed: true, reasonCode: null, durationMs: 500, costUsd: 0.002 },
  provisionalAudit: null,
});
const ruleFail = () => ({ ...ok(), ruleResult: { passed: false, reasonCode: 'UNREGISTERED_IMAGE_TAG', durationMs: 1 }, crossResult: { passed: false, reasonCode: null, durationMs: 0, costUsd: 0 } });

test('API 오류·비용 상한으로 끝나지 못한 요청은 분모에서 빼고 따로 센다', () => {
  const s = summarizeRecords([
    rec('PASSED', [ok()]),
    rec('RETRIED_PASSED', [ruleFail(), ok()]),
    rec('API_ERROR', []),
    rec('NOT_RUN_BUDGET', []),
  ], { judgeConfigured: true, auditConfigured: false });
  assert.equal(s.totalRequestsPlanned, 4);
  assert.equal(s.totalRequests, 2);
  assert.equal(s.incompleteRequests, 2);
  assert.deepEqual(s.incompleteByAction, { API_ERROR: 1, NOT_RUN_BUDGET: 1 });
  assert.deepEqual(s.firstAttemptRuleOutcome, { PASS: 1, UNREGISTERED_IMAGE_TAG: 1 });
  assert.deepEqual(s.firstAttemptCrossOutcome, { PASS: 1 });
  assert.deepEqual(s.finalActionCounts, { PASSED: 1, RETRIED_PASSED: 1 });
  assert.equal(s.stage3_plusAutoRetry.accepted, 2);
  assert.equal(s.auditConfigured, false);
  // 감사를 붙이지 않은 실행의 잔존 결함은 측정하지 않은 값이므로 0이 아니라 null
  assert.equal(s.stage0_standalone.residualErrorRatePct, null);
  assert.equal(s.stage3_plusAutoRetry.residualErrorRateAmongAcceptedPct, null);
});

test('2번째 시도에서 오류로 끝난 요청의 1차 시도도 1차 규칙 분포에 들어간다', () => {
  const s = summarizeRecords([rec('PASSED', [ok()]), rec('API_ERROR', [ruleFail()])], { judgeConfigured: true, auditConfigured: false });
  assert.equal(s.totalRequests, 1);
  assert.deepEqual(s.firstAttemptRuleOutcome, { PASS: 1, UNREGISTERED_IMAGE_TAG: 1 });
});

test('2차 심판을 설정하지 않은 실행은 심판 결과 분포를 만들지 않는다', () => {
  const s = summarizeRecords([rec('PASSED', [ok()])], { judgeConfigured: false, auditConfigured: false });
  assert.equal(s.judgeConfigured, false);
  assert.equal(s.firstAttemptCrossOutcome, null);
  assert.equal(s.stage2_plusJudgeNoRetry, null);
});
