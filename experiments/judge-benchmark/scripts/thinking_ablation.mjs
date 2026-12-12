/**
 * 로컬 qwen3-vl:8b 생각 토큰 고갈(형식 실패) 원인 규명·복구 어블레이션 (15요청 × 4 arm)
 *   node scripts/thinking_ablation.mjs [--arms T0,T1,T2,L]
 * 15요청 = S4 사실별 태그 실행에서 형식 실패가 난 요청 14개 전부 + 전역 태그 실행의 첫 번째 고갈 요청 1개(겹치지 않는 것).
 * 각 요청은 S4 1차 시도와 같은 프롬프트(같은 직전 문항 목록)로 다시 만든다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJsonl } from './common.mjs';
import { facts, assetTags, genMessages, parseCandidate, ollamaChat, verifyRuleStage, GEN_SCHEMA, TASK_PROFILES } from './local_gen.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? [...a, [x.slice(2), arr[i + 1]]] : a), []));
const ARMS = (args.arms || 'T0,T1,T2,L').split(',');
const PB = path.resolve(ROOT, '../pipeline-benchmark/results');
const OUT = path.join(ROOT, 'results/thinking_ablation');
fs.mkdirSync(OUT, { recursive: true });

function loadRun(file) {
  const rows = readJsonl(path.join(PB, file));
  // 사실별 직전 문항 목록 재구성(S4 실행기와 같은 규칙: 통과 문항 또는 1차 시도 문항의 질문)
  const prevById = new Map();
  const byFact = new Map();
  for (const r of rows) { if (!byFact.has(r.factId)) byFact.set(r.factId, []); byFact.get(r.factId).push(r); }
  for (const [, rs] of byFact) {
    rs.sort((a, b) => TASK_PROFILES.findIndex((t) => t.taskType === a.taskType) - TASK_PROFILES.findIndex((t) => t.taskType === b.taskType));
    const prev = [];
    for (const r of rs) {
      prevById.set(r.requestId, [...prev]);
      const acc = r.finalAction === 'PASSED' || r.finalAction === 'RETRIED_PASSED' ? r.attempts[r.attempts.length - 1].candidate : null;
      const q = acc?.questionText || r.attempts[0]?.candidate?.questionText;
      if (q) prev.push(q);
    }
  }
  return { rows, prevById };
}

function selectRequests() {
  const fair = loadRun('holdout_local_qwen3vl8b_fairtags_rules_retry.jsonl');
  const glob = loadRun('holdout_local_qwen3vl8b_global_rules_retry.jsonl');
  const isFmt = (a) => a.candidate === null || a.ruleResult?.reasonCode === 'MISSING_REQUIRED_FIELD';
  const sel = [];
  for (const r of fair.rows) if (r.attempts.some(isFmt)) sel.push({ r, policy: 'per-fact', prev: fair.prevById.get(r.requestId) });
  const ids = new Set(sel.map((s) => s.r.requestId));
  for (const r of glob.rows) {
    if (sel.length >= 15) break;
    const a = r.attempts[0];
    if (a && a.candidate === null && a.genOutputTokens >= 6000 && !ids.has(r.requestId)) sel.push({ r, policy: 'global', prev: glob.prevById.get(r.requestId) });
  }
  return sel.map((s) => ({ requestId: s.r.requestId, factId: s.r.factId, taskType: s.r.taskType, policy: s.policy, previousQuestionTexts: s.prev, s4FirstAttemptOutputTokens: s.r.attempts[0].genOutputTokens }));
}

function judgeFormat(res, fact, prev) {
  const cand = parseCandidate(res.content, fact.factId, prev);
  let rule = cand ? verifyRuleStage(cand, facts, assetTags) : { passed: false, reasonCode: 'UNPARSEABLE' };
  const formatOk = !!cand && rule.reasonCode !== 'MISSING_REQUIRED_FIELD' && rule.reasonCode !== 'UNPARSEABLE';
  return { formatOk, ruleCode: rule.passed ? 'PASS' : rule.reasonCode, candidate: cand };
}

const SEED = 20261210;
const ARM_DEF = {
  T0: { model: 'qwen3-vl:8b', think: true, format: null, options: { temperature: 0.7, seed: SEED, num_ctx: 8192, num_predict: 6000 }, desc: 'S4 설정 재현(생각 켬, 상한 6000, 문맥 8192, 형식 강제 없음)' },
  T1: { model: 'qwen3-vl:8b', think: false, format: GEN_SCHEMA, options: { temperature: 0.7, seed: SEED, num_ctx: 8192, num_predict: 1024 }, desc: 'think:false + JSON 스키마 강제 + 상한 1024' },
  T2: { model: 'qwen3-vl:8b', think: true, format: null, options: { temperature: 0.7, seed: SEED, num_ctx: 16384, num_predict: 12000 }, desc: '생각 유지, 문맥 16384·상한 12000 + 빈 본문이면 think:false·스키마 강제로 1회 복구' },
  L: { model: 'llama3.1:8b', think: undefined, format: GEN_SCHEMA, options: { temperature: 0.7, seed: SEED, num_ctx: 8192, num_predict: 1024 }, desc: '비사고 llama3.1:8b 생성 + JSON 스키마 강제(비교 arm)' },
};

async function main() {
  const reqs = selectRequests();
  fs.writeFileSync(path.join(OUT, 'selected_requests.json'), JSON.stringify(reqs, null, 1));
  console.log(`선택 요청 ${reqs.length}개`);
  for (const arm of ARMS) {
    const def = ARM_DEF[arm];
    const out = path.join(OUT, `${arm}.jsonl`);
    const done = new Set(readJsonl(out).map((x) => x.requestId));
    for (const q of reqs) {
      if (done.has(q.requestId)) continue;
      const fact = facts.get(q.factId);
      const messages = genMessages({ fact, taskType: q.taskType, previousQuestionTexts: q.previousQuestionTexts, tagPolicy: q.policy });
      let rec;
      try {
        const res = await ollamaChat({ model: def.model, messages, think: def.think, format: def.format, options: def.options });
        const fj = judgeFormat(res, fact, q.previousQuestionTexts);
        rec = { arm, requestId: q.requestId, policy: q.policy, doneReason: res.doneReason, evalCount: res.evalCount, promptEvalCount: res.promptEvalCount, thinkingChars: res.thinking.length, contentChars: res.content.length, wallMs: res.wallMs, ...fj };
        if (arm === 'T2' && !res.content.trim()) {
          const fb = await ollamaChat({ model: def.model, messages, think: false, format: GEN_SCHEMA, options: { temperature: 0.7, seed: SEED, num_ctx: 8192, num_predict: 1024 } });
          const fj2 = judgeFormat(fb, fact, q.previousQuestionTexts);
          rec.fallback = { doneReason: fb.doneReason, evalCount: fb.evalCount, thinkingChars: fb.thinking.length, wallMs: fb.wallMs, formatOk: fj2.formatOk, ruleCode: fj2.ruleCode };
          rec.finalFormatOk = fj2.formatOk; rec.candidate = fj2.candidate || rec.candidate; rec.totalWallMs = res.wallMs + fb.wallMs;
        } else { rec.finalFormatOk = fj.formatOk; rec.totalWallMs = res.wallMs; }
      } catch (e) { rec = { arm, requestId: q.requestId, error: String(e.message || e).slice(0, 200), finalFormatOk: false }; }
      fs.appendFileSync(out, JSON.stringify(rec) + '\n');
      console.log(arm, q.requestId, rec.doneReason, rec.evalCount, 'think', rec.thinkingChars, 'ok', rec.finalFormatOk, Math.round((rec.totalWallMs || 0) / 1000) + 's');
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
