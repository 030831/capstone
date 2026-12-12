#!/usr/bin/env node
/**
 * 실제 LLM 생성 + 1차 코드 규칙(7종) + 2차 분리 LLM 심판 + 자동 재생성(최대 2회) 실측 벤치마크 실행기.
 *
 * 절대 원칙:
 * - 생성 모델과 2차 심판 모델은 반드시 분리(자기 채점 금지).
 * - 오프라인 키워드 스텁을 LLM 심판으로 위장하지 않는다.
 * - DEV(40%, 8주제 16사실)로만 튜닝하고, HOLDOUT(60%, 12미확인 주제 24사실)은 잠금 후 1회만 평가한다.
 * - API 키는 콘솔/로그/산출물에 절대 출력하지 않는다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callLlm, extractJsonObject, loadApiKey } from './llm_adapters.mjs';
import { verifyRuleStage } from './rule_verifier.mjs';
import {
  TASK_PROFILES,
  buildGeneratorSystemPrompt,
  buildGeneratorUserPrompt,
  buildJudgeSystemPrompt,
  buildJudgeUserPrompt,
  buildReferenceAuditSystemPrompt,
  buildAllowedAssetSummary,
  TAG_POLICIES,
} from './prompts.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = {
    split: 'DEV',
    mode: 'pipeline', // pipeline | standalone
    tasksPerFact: 4,
    maxRetries: 2,
    concurrency: 4,
    genProvider: 'anthropic',
    genModel: 'claude-haiku-4-5-20251001',
    genEndpoint: '',
    genTemp: 0.7,
    judgeProvider: 'anthropic',
    judgeModel: 'claude-sonnet-4-6',
    judgeEndpoint: '',
    judgeVersion: 'v1',
    auditProvider: 'anthropic',
    auditModel: '', // e.g. claude-fable-5-2
    auditEndpoint: '',
    keyFile: '/Users/hyunjunkim/Downloads/claude_api.md',
    out: '',
    limitFacts: 0,
    // T7-A 추가 옵션 (기본값은 T3 원 조건과 동일하게 유지)
    promptTagPolicy: 'global', // global | per-fact
    httpRetries: 3, // 429/5xx/시간초과 HTTP 재시도 횟수. 공정성 대조 실측은 0(재시도 없이 사유만 기록)
    budgetUsd: 0, // 0이면 상한 없음. 넘으면 남은 요청을 NOT_RUN_BUDGET으로 기록하고 멈춤
    genMaxTokens: 600,
    genTimeoutMs: 45000,
    judgeTimeoutMs: 45000,
  };

  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--split') { args.split = v.toUpperCase(); i++; }
    else if (k === '--mode') { args.mode = v; i++; }
    else if (k === '--tasks-per-fact') { args.tasksPerFact = Number(v); i++; }
    else if (k === '--max-retries') { args.maxRetries = Number(v); i++; }
    else if (k === '--concurrency') { args.concurrency = Number(v); i++; }
    else if (k === '--gen-provider') { args.genProvider = v; i++; }
    else if (k === '--gen-model') { args.genModel = v; i++; }
    else if (k === '--gen-endpoint') { args.genEndpoint = v; i++; }
    else if (k === '--gen-temp') { args.genTemp = Number(v); i++; }
    else if (k === '--judge-provider') { args.judgeProvider = v; i++; }
    else if (k === '--judge-model') { args.judgeModel = v; i++; }
    else if (k === '--judge-endpoint') { args.judgeEndpoint = v; i++; }
    else if (k === '--judge-version') { args.judgeVersion = v; i++; }
    else if (k === '--audit-provider') { args.auditProvider = v; i++; }
    else if (k === '--audit-model') { args.auditModel = v; i++; }
    else if (k === '--audit-endpoint') { args.auditEndpoint = v; i++; }
    else if (k === '--key-file') { args.keyFile = v; i++; }
    else if (k === '--out') { args.out = v; i++; }
    else if (k === '--limit-facts') { args.limitFacts = Number(v); i++; }
    else if (k === '--prompt-tag-policy') { args.promptTagPolicy = v; i++; }
    else if (k === '--http-retries') { args.httpRetries = Number(v); i++; }
    else if (k === '--budget-usd') { args.budgetUsd = Number(v); i++; }
    else if (k === '--gen-max-tokens') { args.genMaxTokens = Number(v); i++; }
    else if (k === '--gen-timeout-ms') { args.genTimeoutMs = Number(v); i++; }
    else if (k === '--judge-timeout-ms') { args.judgeTimeoutMs = Number(v); i++; }
    else { throw new Error(`알 수 없는 옵션: ${k}`); }
  }
  if (!TAG_POLICIES.includes(args.promptTagPolicy)) {
    throw new Error(`--prompt-tag-policy 는 global 또는 per-fact 여야 합니다: ${args.promptTagPolicy}`);
  }
  if (!Number.isInteger(args.httpRetries) || args.httpRetries < 0) {
    throw new Error('--http-retries 는 0 이상의 정수여야 합니다.');
  }
  for (const [name, val] of [['--budget-usd', args.budgetUsd], ['--gen-max-tokens', args.genMaxTokens], ['--gen-timeout-ms', args.genTimeoutMs], ['--judge-timeout-ms', args.judgeTimeoutMs], ['--tasks-per-fact', args.tasksPerFact], ['--max-retries', args.maxRetries], ['--concurrency', args.concurrency]]) {
    if (!Number.isFinite(val) || val < 0) throw new Error(`${name} 값이 숫자가 아닙니다: ${val}`);
  }
  const PROVIDERS = ['anthropic', 'openai-compat', 'gemini'];
  if (!PROVIDERS.includes(args.genProvider)) throw new Error(`--gen-provider 값 오류: ${args.genProvider}`);
  if (![...PROVIDERS, 'none'].includes(args.judgeProvider)) throw new Error(`--judge-provider 값 오류: ${args.judgeProvider}`);
  if (!PROVIDERS.includes(args.auditProvider)) throw new Error(`--audit-provider 값 오류: ${args.auditProvider}`);
  if (args.out && !args.out.endsWith('.jsonl')) throw new Error('--out 은 .jsonl 로 끝나야 합니다(요약 파일이 결과 파일을 덮어쓰지 않도록).');
  return args;
}

function loadDataset() {
  const splitPath = path.join(__dirname, 'facts_split.json');
  const splitConfig = JSON.parse(fs.readFileSync(splitPath, 'utf8'));
  const factsPath = path.resolve(__dirname, splitConfig.sourcePath);
  const artPath = path.resolve(__dirname, splitConfig.artManifestPath);

  const allFacts = JSON.parse(fs.readFileSync(factsPath, 'utf8'));
  const artManifest = JSON.parse(fs.readFileSync(artPath, 'utf8'));
  const factMap = new Map(allFacts.map((f) => [f.factId, f]));
  const assetTags = new Set(Object.keys(artManifest.items));
  const allAssetSummary = Object.entries(artManifest.items)
    .map(([tag, info]) => `- ${tag}: ${info.desc}`)
    .join('\n');

  return { splitConfig, factMap, assetTags, allAssetSummary, artItems: artManifest.items };
}

/**
 * 유료 API 비용 상한 장치. 매 호출 직전에 누적 추정 비용이 상한에 닿았는지 본다.
 * 상한에 닿으면 새 호출을 하지 않는다(진행 중이던 호출은 끝까지 기록).
 */
function createBudget(limitUsd) {
  let spent = 0;
  return {
    limitUsd,
    add(cost) { spent += Number(cost) || 0; },
    get spent() { return spent; },
    exhausted() { return limitUsd > 0 && spent >= limitUsd; },
  };
}

function errorRecord(err) {
  // API 키는 요청 헤더에만 있고 오류 메시지에는 응답 본문 일부만 담긴다. 혹시 모를 키 모양 문자열은 가린다.
  const msg = String(err?.message || err)
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, 'sk-***')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, 'AIza***')
    .replace(/([?&]key=)[^&\s]+/g, '$1***');
  return { name: err?.name || 'Error', message: msg.slice(0, 300), status: err?.status ?? null };
}

function normalizeCandidate(parsed, fallbackFactId, previousQuestionTexts) {
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }
  return {
    contentType: 'SAFETY_ITEM',
    factId: typeof parsed.factId === 'string' ? parsed.factId.trim() : '',
    questionText: typeof parsed.questionText === 'string' ? parsed.questionText.trim() : '',
    options: Array.isArray(parsed.options) ? parsed.options.map((o) => (typeof o === 'string' ? o.trim() : String(o ?? ''))) : null,
    answerIndex: typeof parsed.answerIndex === 'number' && Number.isInteger(parsed.answerIndex) ? parsed.answerIndex : null,
    imageTag: typeof parsed.imageTag === 'string' ? parsed.imageTag.trim() : '',
    rationale: typeof parsed.rationale === 'string' ? parsed.rationale.trim() : '',
    previousQuestionTexts,
    expectedFactId: fallbackFactId,
  };
}

async function runJudge({ args, judgeKey, fact, candidate }) {
  const res = await callLlm({
    provider: args.judgeProvider,
    model: args.judgeModel,
    endpointUrl: args.judgeEndpoint,
    apiKey: judgeKey,
    systemPrompt: buildJudgeSystemPrompt(args.judgeVersion),
    userPrompt: buildJudgeUserPrompt({ fact, candidate }),
    temperature: 0,
    maxTokens: 900,
    timeoutMs: args.judgeTimeoutMs,
    maxHttpRetries: args.httpRetries,
  });

  const parsed = extractJsonObject(res.text);
  if (!parsed || typeof parsed.status !== 'string') {
    return {
      status: 'UNCERTAIN',
      passed: false,
      reasonCode: 'CROSS_UNPARSEABLE_JSON',
      detail: `2차 심판 응답 JSON 파싱 실패(stop=${res.stopReason}): ${res.text.slice(0, 140)}`,
      adapterName: `${args.judgeProvider}:${args.judgeModel}`,
      durationMs: res.durationMs,
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
      costUsd: res.costUsd,
    };
  }

  const status = parsed.status.toUpperCase();
  const passed = status === 'PASSED';
  return {
    status: passed ? 'PASSED' : status === 'FAILED' ? 'FAILED' : 'UNCERTAIN',
    passed,
    reasonCode: passed ? null : parsed.reasonCode || 'CROSS_VERIFICATION_FAILED',
    detail: parsed.detail || '2차 LLM 심판 판정',
    adapterName: `${args.judgeProvider}:${args.judgeModel}`,
    durationMs: res.durationMs,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    costUsd: res.costUsd,
  };
}

async function runProvisionalAudit({ args, auditKey, fact, candidate, ruleResult }) {
  if (!args.auditModel) {
    return {
      status: 'SKIPPED',
      semanticVerdict: null,
      overallDefective: !ruleResult.passed,
      defectSource: ruleResult.passed ? 'PENDING_AUDIT' : `RULE:${ruleResult.reasonCode}`,
    };
  }
  if (!candidate || !candidate.questionText || !Array.isArray(candidate.options) || !Number.isInteger(candidate.answerIndex) || candidate.answerIndex < 0 || candidate.answerIndex >= candidate.options.length) {
    return {
      status: 'EVALUATED_STRUCTURAL_FAIL',
      semanticVerdict: 'DEFECTIVE',
      defectType: ruleResult.reasonCode || 'MISSING_REQUIRED_FIELD',
      reason: ruleResult.detail || '구조 결함으로 의미 평가 불가',
      overallDefective: true,
      defectSource: `RULE:${ruleResult.reasonCode}`,
      durationMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
  }

  let res = null;
  let parsed = null;
  let auditCost = 0;
  for (let tryNo = 0; tryNo < 2; tryNo++) {
    res = await callLlm({
      provider: args.auditProvider,
      model: args.auditModel,
      endpointUrl: args.auditEndpoint,
      apiKey: auditKey,
      systemPrompt: buildReferenceAuditSystemPrompt(),
      userPrompt: buildJudgeUserPrompt({ fact, candidate }),
      temperature: 0,
      maxTokens: 1200,
      timeoutMs: args.judgeTimeoutMs,
      maxHttpRetries: args.httpRetries,
    });
    auditCost += res.costUsd || 0;
    parsed = extractJsonObject(res.text);
    if (parsed && (parsed.verdict === 'VALID' || parsed.verdict === 'DEFECTIVE')) {
      break;
    }
  }

  if (!parsed || (parsed.verdict !== 'VALID' && parsed.verdict !== 'DEFECTIVE')) {
    return {
      status: 'AUDIT_PARSE_ERROR',
      auditModel: args.auditModel,
      semanticVerdict: 'PARSE_ERROR',
      defectType: 'AUDIT_PARSE_ERROR',
      reason: `감사 응답 파싱 실패(stop=${res?.stopReason}): ${(res?.text || '').slice(0, 140)}`,
      rulePassed: ruleResult.passed,
      overallDefective: !ruleResult.passed,
      defectSource: ruleResult.passed ? 'AUDIT_PARSE_ERROR' : `RULE:${ruleResult.reasonCode}`,
      durationMs: res?.durationMs ?? 0,
      inputTokens: res?.inputTokens ?? 0,
      outputTokens: res?.outputTokens ?? 0,
      costUsd: auditCost,
    };
  }

  const verdict = parsed.verdict.toUpperCase();
  const defectType = verdict === 'VALID' ? 'NONE' : parsed.defectType || 'SEMANTIC_DEFECT';
  const overallDefective = !ruleResult.passed || verdict !== 'VALID';
  const defectSource = !ruleResult.passed && verdict !== 'VALID'
    ? `RULE+SEMANTIC:${ruleResult.reasonCode}+${defectType}`
    : !ruleResult.passed
      ? `RULE:${ruleResult.reasonCode}`
      : verdict !== 'VALID'
        ? `SEMANTIC:${defectType}`
        : 'NONE';

  return {
    status: 'PROVISIONAL_UPPER_MODEL_REF',
    auditModel: args.auditModel,
    semanticVerdict: verdict,
    defectType,
    reason: parsed.reason || '',
    rulePassed: ruleResult.passed,
    overallDefective,
    defectSource,
    durationMs: res.durationMs,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    costUsd: auditCost,
  };
}

async function processFactCluster({ cluster, fact, tasks, args, factMap, assetTags, allAssetSummary, artItems, keys, budget }) {
  const clusterRecords = [];
  const previousQuestionTexts = [];
  const maxAttempts = args.mode === 'pipeline' ? 1 + args.maxRetries : 1;
  const judgeConfigured = args.judgeProvider !== 'none';
  const allowedAssetSummary = buildAllowedAssetSummary(fact, artItems);

  for (let tIdx = 0; tIdx < tasks.length; tIdx++) {
    const taskProfile = tasks[tIdx];
    const requestId = `${args.split}-${args.mode}-${fact.factId}-${taskProfile.taskType}`;
    const attempts = [];
    let retryFeedback = null;
    let finalAction = 'DISCARDED';
    let firstBlockedStage = 'NONE';
    let primaryReasonCode = null;
    let acceptedCandidate = null;
    let runError = null;

    for (let attemptNo = 1; attemptNo <= maxAttempts; attemptNo++) {
      if (budget.exhausted()) {
        finalAction = attempts.length === 0 ? 'NOT_RUN_BUDGET' : 'STOPPED_BUDGET';
        break;
      }
      let genRes;
      try {
        genRes = await callLlm({
          provider: args.genProvider,
          model: args.genModel,
          endpointUrl: args.genEndpoint,
          apiKey: keys.genKey,
          systemPrompt: buildGeneratorSystemPrompt(),
          userPrompt: buildGeneratorUserPrompt({
            fact,
            taskProfile,
            allAssetSummary,
            previousQuestionTexts,
            retryFeedback,
            tagPolicy: args.promptTagPolicy,
            allowedAssetSummary,
          }),
          temperature: args.genTemp,
          maxTokens: args.genMaxTokens,
          timeoutMs: args.genTimeoutMs,
          maxHttpRetries: args.httpRetries,
        });
      } catch (err) {
        runError = { stage: 'GEN', attemptNo, ...errorRecord(err) };
        finalAction = 'API_ERROR';
        break;
      }
      budget.add(genRes.costUsd);

      const parsed = extractJsonObject(genRes.text);
      const candidate = normalizeCandidate(parsed, fact.factId, [...previousQuestionTexts]);

      // Stage 1: Exact 7-rule code verifier (also check factId matches requested fact)
      let ruleResult = verifyRuleStage(candidate, factMap, assetTags);
      if (ruleResult.passed && candidate.factId !== fact.factId) {
        ruleResult = {
          status: 'FAILED',
          passed: false,
          reasonCode: 'FACT_ID_MISMATCH',
          detail: `요청 근거(${fact.factId})와 다른 factId(${candidate.factId})를 출력했습니다.`,
          durationMs: ruleResult.durationMs,
        };
      }

      let crossResult = {
        status: 'SKIPPED',
        passed: false,
        reasonCode: null,
        detail: '1차 규칙 차단으로 2차 심판 생략',
        adapterName: null,
        durationMs: 0,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
      };

      if (ruleResult.passed && !judgeConfigured) {
        crossResult = {
          status: 'NOT_CONFIGURED',
          passed: true,
          reasonCode: null,
          detail: '2차 심판을 설정하지 않은 실행(1차 코드 규칙만 적용)',
          adapterName: null,
          durationMs: 0,
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0,
        };
      } else if (ruleResult.passed) {
        try {
          crossResult = await runJudge({
            args,
            judgeKey: keys.judgeKey,
            fact,
            candidate,
          });
          budget.add(crossResult.costUsd);
        } catch (err) {
          runError = { stage: 'CROSS', attemptNo, ...errorRecord(err) };
          crossResult = {
            status: 'API_ERROR',
            passed: false,
            reasonCode: 'CROSS_API_ERROR',
            detail: runError.message,
            adapterName: `${args.judgeProvider}:${args.judgeModel}`,
            durationMs: 0,
            inputTokens: 0,
            outputTokens: 0,
            costUsd: 0,
          };
        }
      }

      // Provisional independent reference audit on Attempt 1 AND final accepted/discarded attempt
      const shouldAudit =
        Boolean(args.auditModel) &&
        (attemptNo === 1 || (ruleResult.passed && crossResult.passed) || attemptNo === maxAttempts);

      let provisionalAudit = null;
      if (shouldAudit) {
        try {
          provisionalAudit = await runProvisionalAudit({
            args,
            auditKey: keys.auditKey,
            fact,
            candidate,
            ruleResult,
          });
        } catch (err) {
          // 감사 호출 오류는 요청을 멈추지 않고 그 시도의 감사만 오류로 기록한다(결과 전체 유실 방지).
          provisionalAudit = {
            status: 'AUDIT_API_ERROR',
            auditModel: args.auditModel,
            semanticVerdict: 'API_ERROR',
            defectType: 'AUDIT_API_ERROR',
            reason: errorRecord(err).message,
            rulePassed: ruleResult.passed,
            overallDefective: !ruleResult.passed,
            defectSource: ruleResult.passed ? 'AUDIT_API_ERROR' : `RULE:${ruleResult.reasonCode}`,
            durationMs: 0, inputTokens: 0, outputTokens: 0, costUsd: 0,
          };
        }
      }
      if (provisionalAudit?.costUsd) budget.add(provisionalAudit.costUsd);

      attempts.push({
        attemptNo,
        genModel: args.genModel,
        genDurationMs: genRes.durationMs,
        genInputTokens: genRes.inputTokens,
        genOutputTokens: genRes.outputTokens,
        genCostUsd: genRes.costUsd,
        rawResponsePreview: parsed ? null : genRes.text.slice(0, 200),
        candidate,
        ruleResult,
        crossResult,
        provisionalAudit,
      });

      if (runError) {
        finalAction = 'API_ERROR';
        break;
      }

      if (ruleResult.passed && crossResult.passed) {
        finalAction = attemptNo === 1 ? 'PASSED' : 'RETRIED_PASSED';
        acceptedCandidate = candidate;
        break;
      }

      if (firstBlockedStage === 'NONE') {
        firstBlockedStage = !ruleResult.passed ? 'RULE' : 'CROSS';
        primaryReasonCode = !ruleResult.passed ? ruleResult.reasonCode : crossResult.reasonCode;
      }

      if (attemptNo < maxAttempts) {
        const failedStage = !ruleResult.passed ? 'RULE' : 'CROSS';
        const reasonCode = !ruleResult.passed ? ruleResult.reasonCode : crossResult.reasonCode;
        const detail = !ruleResult.passed ? ruleResult.detail : crossResult.detail;
        retryFeedback = {
          stage: failedStage,
          reasonCode,
          detail,
          // 등록 자산 ∩ 사실별 허용 목록(T3 당시 허용 목록과 같음). S1이 추가한 서버 전용 장면 태그는 실험 자산에 없어 뺀다.
          allowedTagsHint: reasonCode === 'UNREGISTERED_IMAGE_TAG' ? fact.allowedImageTags.filter((t) => assetTags.has(t)) : null,
        };
      } else {
        finalAction = 'DISCARDED';
      }
    }

    // Track previous question text within the same cluster to realistically test duplication across items
    const qForHistory = acceptedCandidate?.questionText || attempts[0]?.candidate?.questionText;
    if (qForHistory) {
      previousQuestionTexts.push(qForHistory);
    }

    const totalGenDurationMs = attempts.reduce((s, a) => s + a.genDurationMs, 0);
    const totalRuleDurationMs = attempts.reduce((s, a) => s + a.ruleResult.durationMs, 0);
    const totalCrossDurationMs = attempts.reduce((s, a) => s + a.crossResult.durationMs, 0);
    const totalPipelineCostUsd = attempts.reduce((s, a) => s + a.genCostUsd + a.crossResult.costUsd, 0);
    if (runError) {
      console.log(`  [API_ERROR] ${requestId} stage=${runError.stage} attempt=${runError.attemptNo}: ${runError.message.slice(0, 160)}`);
    }

    clusterRecords.push({
      requestId,
      split: args.split,
      mode: args.mode,
      clusterId: cluster.clusterId,
      clusterLabel: cluster.label,
      factId: fact.factId,
      riskFlag: fact.riskFlag,
      taskType: taskProfile.taskType,
      promptTagPolicy: args.promptTagPolicy,
      judgeVersion: args.judgeVersion,
      genModel: args.genModel,
      judgeModel: judgeConfigured ? args.judgeModel : null,
      auditModel: args.auditModel || null,
      maxRetries: args.mode === 'pipeline' ? args.maxRetries : 0,
      totalAttempts: attempts.length,
      firstBlockedStage,
      primaryReasonCode,
      finalAction,
      runError,
      humanBlindStatus: 'PENDING_HUMAN_BLIND_CHECK',
      totalGenDurationMs,
      totalRuleDurationMs,
      totalCrossDurationMs,
      totalPipelineDurationMs: totalGenDurationMs + totalRuleDurationMs + totalCrossDurationMs,
      totalPipelineCostUsd,
      attempts,
    });
  }

  return clusterRecords;
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => next()));
  return results;
}

const COMPLETED_ACTIONS = new Set(['PASSED', 'RETRIED_PASSED', 'DISCARDED']);

function countBy(arr, keyFn) {
  const out = {};
  for (const item of arr) {
    const k = keyFn(item);
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}

export function summarizeRecords(allRecords, { judgeConfigured = true, auditConfigured = true } = {}) {
  // API 오류·비용 상한으로 끝나지 못한 요청은 분모에서 빼고 따로 센다(지어 채우지 않는다).
  const incomplete = allRecords.filter((r) => !COMPLETED_ACTIONS.has(r.finalAction));
  const records = allRecords.filter((r) => COMPLETED_ACTIONS.has(r.finalAction));
  const n = records.length;
  const a1 = records.map((r) => r.attempts[0]);
  const finalAttempts = records.map((r) => r.attempts[r.attempts.length - 1]);

  const countDefective = (arr) => arr.filter((a) => a.provisionalAudit?.overallDefective).length;
  const countSemanticDefective = (arr) =>
    arr.filter((a) => a.provisionalAudit?.semanticVerdict === 'DEFECTIVE').length;

  const s0Def = countDefective(a1);
  const s0SemDef = countSemanticDefective(a1);
  const s0Normal = n - s0Def;

  const s1Passed = a1.filter((a) => a.ruleResult.passed);
  const s1Failed = a1.filter((a) => !a.ruleResult.passed);
  const s1ResDef = countDefective(s1Passed);
  const s1NormalDiscarded = s1Failed.filter((a) => a.provisionalAudit && !a.provisionalAudit.overallDefective).length;

  const s2Passed = a1.filter((a) => a.ruleResult.passed && a.crossResult.passed);
  const s2Failed = a1.filter((a) => !(a.ruleResult.passed && a.crossResult.passed));
  const s2ResDef = countDefective(s2Passed);
  const s2NormalDiscarded = s2Failed.filter((a) => a.provisionalAudit && !a.provisionalAudit.overallDefective).length;

  const s3AcceptedRecs = records.filter((r) => r.finalAction === 'PASSED' || r.finalAction === 'RETRIED_PASSED');
  const s3DiscardedRecs = records.filter((r) => r.finalAction === 'DISCARDED');
  const s3AcceptedAttempts = s3AcceptedRecs.map((r) => r.attempts[r.attempts.length - 1]);
  const s3ResDef = countDefective(s3AcceptedAttempts);
  const s3NormalDiscarded = s3DiscardedRecs.filter(
    (r) => r.attempts[0].provisionalAudit && !r.attempts[0].provisionalAudit.overallDefective
  ).length;

  const avg = (vals) => (vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0);
  const allAudits = records.flatMap((r) => r.attempts.map((a) => a.provisionalAudit).filter(Boolean));
  const auditParseErrors = allAudits.filter((a) => a.status === 'AUDIT_PARSE_ERROR').length;
  const judgeParseErrors = records
    .flatMap((r) => r.attempts)
    .filter((a) => a.crossResult?.reasonCode === 'CROSS_UNPARSEABLE_JSON').length;

  // 1차 시도 분포는 2번째 시도 이후 오류로 끝난 요청의 1차 시도도 포함한다(완료 요청만 세면 1차 통과율이 부풀 수 있음).
  const a1All = allRecords.filter((r) => r.attempts && r.attempts.length > 0).map((r) => r.attempts[0]);
  const firstAttemptRuleOutcome = countBy(a1All, (a) => (a.ruleResult.passed ? 'PASS' : a.ruleResult.reasonCode));
  const firstAttemptCrossOutcome = judgeConfigured
    ? countBy(a1All.filter((a) => a.ruleResult.passed), (a) => (a.crossResult.passed ? 'PASS' : a.crossResult.reasonCode))
    : null;
  const allAttempts = records.flatMap((r) => r.attempts);
  const allAttemptRuleOutcome = countBy(allAttempts, (a) => (a.ruleResult.passed ? 'PASS' : a.ruleResult.reasonCode));
  const unparseableGen = allAttempts.filter((a) => a.rawResponsePreview !== null && a.rawResponsePreview !== undefined).length;

  const out = {
    totalRequestsPlanned: allRecords.length,
    totalRequests: n,
    incompleteRequests: incomplete.length,
    incompleteByAction: countBy(incomplete, (r) => r.finalAction),
    judgeConfigured,
    auditConfigured,
    clusters: new Set(records.map((r) => r.clusterId)).size,
    facts: new Set(records.map((r) => r.factId)).size,
    totalAttempts: allAttempts.length,
    unparseableGeneratorResponses: unparseableGen,
    firstAttemptRuleOutcome,
    firstAttemptCrossOutcome,
    allAttemptRuleOutcome,
    finalActionCounts: countBy(records, (r) => r.finalAction),
    auditParseErrors,
    judgeParseErrors,
    stage0_standalone: {
      accepted: n,
      provisionalDefective: s0Def,
      provisionalSemanticDefective: s0SemDef,
      provisionalRuleDefective: s1Failed.length,
      residualErrorRatePct: Number(((s0Def / n) * 100).toFixed(2)),
      normalDiscardRatePct: 0,
      avgDurationSec: Number((avg(a1.map((a) => a.genDurationMs)) / 1000).toFixed(2)),
      avgCostUsd: Number(avg(a1.map((a) => a.genCostUsd)).toFixed(6)),
    },
    stage1_plusRule: {
      accepted: s1Passed.length,
      rejected: s1Failed.length,
      provisionalResidualDefective: s1ResDef,
      residualErrorRateAmongAcceptedPct: s1Passed.length ? Number(((s1ResDef / s1Passed.length) * 100).toFixed(2)) : 0,
      normalDiscarded: s1NormalDiscarded,
      normalDiscardRatePct: s0Normal ? Number(((s1NormalDiscarded / s0Normal) * 100).toFixed(2)) : 0,
      avgDurationSec: Number((avg(a1.map((a) => a.genDurationMs + a.ruleResult.durationMs)) / 1000).toFixed(2)),
      avgCostUsd: Number(avg(a1.map((a) => a.genCostUsd)).toFixed(6)),
    },
    stage2_plusJudgeNoRetry: {
      accepted: s2Passed.length,
      rejected: s2Failed.length,
      provisionalResidualDefective: s2ResDef,
      residualErrorRateAmongAcceptedPct: s2Passed.length ? Number(((s2ResDef / s2Passed.length) * 100).toFixed(2)) : 0,
      normalDiscarded: s2NormalDiscarded,
      normalDiscardRatePct: s0Normal ? Number(((s2NormalDiscarded / s0Normal) * 100).toFixed(2)) : 0,
      avgDurationSec: Number(
        (avg(a1.map((a) => a.genDurationMs + a.ruleResult.durationMs + a.crossResult.durationMs)) / 1000).toFixed(2)
      ),
      avgCostUsd: Number(avg(a1.map((a) => a.genCostUsd + a.crossResult.costUsd)).toFixed(6)),
    },
    stage3_plusAutoRetry: {
      accepted: s3AcceptedRecs.length,
      passedFirstTry: records.filter((r) => r.finalAction === 'PASSED').length,
      retriedPassed: records.filter((r) => r.finalAction === 'RETRIED_PASSED').length,
      discarded: s3DiscardedRecs.length,
      provisionalResidualDefective: s3ResDef,
      residualErrorRateAmongAcceptedPct: s3AcceptedRecs.length
        ? Number(((s3ResDef / s3AcceptedRecs.length) * 100).toFixed(2))
        : 0,
      normalDiscarded: s3NormalDiscarded,
      normalDiscardRatePct: s0Normal ? Number(((s3NormalDiscarded / s0Normal) * 100).toFixed(2)) : 0,
      avgDurationSec: Number((avg(records.map((r) => r.totalPipelineDurationMs)) / 1000).toFixed(2)),
      avgCostUsd: Number(avg(records.map((r) => r.totalPipelineCostUsd)).toFixed(6)),
      totalPipelineCostUsd: Number(records.reduce((s, r) => s + r.totalPipelineCostUsd, 0).toFixed(4)),
    },
  };
  // 재지 않은 값은 0이 아니라 null로 남긴다(측정하지 않은 0%가 측정한 0%로 읽히지 않도록).
  if (!auditConfigured) {
    out.residualMetricsNote = '잠정 참조 감사를 설정하지 않아 의미·안전 잔존 결함과 정상 폐기율은 측정하지 않았다(null).';
    out.stage0_standalone.provisionalDefective = null;
    out.stage0_standalone.provisionalSemanticDefective = null;
    out.stage0_standalone.residualErrorRatePct = null;
    for (const k of ['stage1_plusRule', 'stage2_plusJudgeNoRetry', 'stage3_plusAutoRetry']) {
      out[k].provisionalResidualDefective = null;
      out[k].residualErrorRateAmongAcceptedPct = null;
      out[k].normalDiscarded = null;
      out[k].normalDiscardRatePct = null;
    }
  }
  if (!judgeConfigured) out.stage2_plusJudgeNoRetry = null;
  if (n === 0) out.emptyNote = '완료된 요청이 없어 단계별 값은 의미가 없다.';
  return out;
}

async function main() {
  const args = parseArgs(process.argv);

  const judgeConfigured = args.judgeProvider !== 'none';
  if (judgeConfigured && args.genModel === args.judgeModel) {
    throw new Error(`자기 채점 금지 위반: 생성 모델(${args.genModel})과 2차 심판 모델(${args.judgeModel})은 반드시 달라야 합니다.`);
  }
  if (args.auditModel && (args.auditModel === args.genModel || (judgeConfigured && args.auditModel === args.judgeModel))) {
    throw new Error(`잠정 참조 모델(${args.auditModel})은 생성 모델 및 2차 심판 모델과 분리되어야 합니다.`);
  }

  const keys = {
    genKey: loadApiKey({ provider: args.genProvider, keyFile: args.keyFile }),
    judgeKey: judgeConfigured ? loadApiKey({ provider: args.judgeProvider, keyFile: args.keyFile }) : '',
    auditKey: args.auditModel ? loadApiKey({ provider: args.auditProvider, keyFile: args.keyFile }) : '',
  };

  const { splitConfig, factMap, assetTags, allAssetSummary, artItems } = loadDataset();
  const splitDef = splitConfig.splits[args.split];
  if (!splitDef) {
    throw new Error(`알 수 없는 split: ${args.split} (DEV 또는 HOLDOUT)`);
  }

  const tasks = TASK_PROFILES.slice(0, args.tasksPerFact);
  const workItems = [];
  for (const cluster of splitDef.clusters) {
    for (const factId of cluster.factIds) {
      const fact = factMap.get(factId);
      workItems.push({ cluster, fact });
    }
  }
  const activeWork = args.limitFacts > 0 ? workItems.slice(0, args.limitFacts) : workItems;

  const outDir = path.join(__dirname, 'results');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath =
    args.out ||
    path.join(
      outDir,
      `${args.split.toLowerCase()}_${args.mode}_${args.judgeVersion}_${args.promptTagPolicy}_${args.genModel.replace(/[^a-z0-9.-]/gi, '_')}.jsonl`
    );
  // 이미 끝난 실측 결과(유료 API 1회 실행분)를 실수로 덮어쓰지 않는다.
  if (fs.existsSync(outPath) && !process.env.ALLOW_OVERWRITE_RESULTS) {
    throw new Error(`결과 파일이 이미 있습니다(덮어쓰기 거부): ${outPath}`);
  }
  const budget = createBudget(args.budgetUsd);

  console.log(
    `[START] split=${args.split} mode=${args.mode} facts=${activeWork.length} tasks/fact=${tasks.length} total=${activeWork.length * tasks.length} gen=${args.genModel} judge=${judgeConfigured ? `${args.judgeModel}(${args.judgeVersion})` : 'NONE'} audit=${args.auditModel || 'NONE'} tagPolicy=${args.promptTagPolicy} httpRetries=${args.httpRetries} budgetUsd=${args.budgetUsd || 'NONE'}`
  );

  const startedAt = Date.now();
  let completedFacts = 0;

  const grouped = await runPool(activeWork, args.concurrency, async ({ cluster, fact }) => {
    const recs = await processFactCluster({
      cluster,
      fact,
      tasks,
      args,
      factMap,
      assetTags,
      allAssetSummary,
      artItems,
      keys,
      budget,
    });
    completedFacts++;
    console.log(
      `  [${completedFacts}/${activeWork.length}] ${fact.factId} (${cluster.clusterId}) -> ${recs.map((r) => r.finalAction).join(', ')}`
    );
    return recs;
  });

  const allRecords = grouped.flat();
  fs.writeFileSync(outPath, allRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  const summary = summarizeRecords(allRecords, { judgeConfigured, auditConfigured: Boolean(args.auditModel) });
  summary.estimatedTotalCostUsd = Number(budget.spent.toFixed(4));
  const summaryPath = outPath.replace(/\.jsonl$/, '.summary.json');
  fs.writeFileSync(
    summaryPath,
    JSON.stringify(
      {
        runAt: new Date().toISOString(),
        wallTimeSec: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
        config: {
          split: args.split,
          mode: args.mode,
          tasksPerFact: args.tasksPerFact,
          maxRetries: args.mode === 'pipeline' ? args.maxRetries : 0,
          genProvider: args.genProvider,
          genModel: args.genModel,
          genTemp: args.genTemp,
          judgeProvider: args.judgeProvider,
          judgeModel: judgeConfigured ? args.judgeModel : null,
          judgeVersion: judgeConfigured ? args.judgeVersion : null,
          auditModel: args.auditModel || null,
          promptTagPolicy: args.promptTagPolicy,
          httpRetries: args.httpRetries,
          budgetUsd: args.budgetUsd || null,
          genMaxTokens: args.genMaxTokens,
          // claude-*-5 계열은 llm_adapters.mjs에서 max_tokens를 최소 2048로 올려 보내고 temperature를 보내지 않는다.
          sentToV5Series: /^claude-(fable|opus|sonnet|haiku)-5/.test(args.genModel) ? { maxTokensMin: 2048, temperature: 'not sent' } : null,
          genEndpointKind: args.genProvider === 'openai-compat' ? 'openai-compat(local/remote)' : 'vendor-default',
        },
        summary,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`[DONE] wall=${((Date.now() - startedAt) / 1000).toFixed(1)}s out=${outPath}`);
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[ERROR]', err.message);
    process.exit(1);
  });
}
