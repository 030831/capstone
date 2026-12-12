/**
 * 최선 로컬 구성 1개 Hold-out 120요청 종단 실행 (생성 → 1차 규칙 → 2차 심판 → 재생성 최대 2회)
 *   node scripts/e2e_local.mjs --gen T2|L --judge llama-evidence|cascade-or --out results/e2e/<name>.jsonl
 * 2차 심판: llama-evidence = llama3.1:8b 근거 있음(로컬 $0), cascade-or = llama 통과분만 claude-sonnet-4-6 동기 재심(하나라도 막으면 막음)
 * 유료 호출은 api_spend_ledger.json 누적 $2.20 하드 캡을 매 호출 전에 확인한다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJsonl, redact } from './common.mjs';
import { facts, assetTags, genMessages, parseCandidate, ollamaChat, verifyRuleStage, GEN_SCHEMA, TASK_PROFILES, splitConfig } from './local_gen.mjs';
import { systemPrompt, userPrompt, parseVerdict, isFlagged, JUDGE_OUTPUT_SCHEMA } from './judge_prompts.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? [...a, [x.slice(2), arr[i + 1]]] : a), []));
const GEN = args.gen, JUDGE = args.judge, OUT = path.resolve(ROOT, args.out);
const CONC = Number(args.concurrency || 2), MAX_RETRIES = 2, SEED = 20261210;
const LEDGER = path.resolve(ROOT, '../../../../logs/thursday-marathon/api_spend_ledger.json');
const KEYFILE = path.join(process.env.HOME, 'Downloads/claude_api.md');
fs.mkdirSync(path.dirname(OUT), { recursive: true });

async function generate(messages) {
  if (GEN === 'L') {
    const r = await ollamaChat({ model: 'llama3.1:8b', messages, format: GEN_SCHEMA, options: { temperature: 0.7, seed: SEED, num_ctx: 8192, num_predict: 1024 } });
    return { ...r, fallbackUsed: false };
  }
  if (GEN === 'T2') {
    const r = await ollamaChat({ model: 'qwen3-vl:8b', messages, think: true, options: { temperature: 0.7, seed: SEED, num_ctx: 16384, num_predict: 12000 } });
    if (r.content.trim()) return { ...r, fallbackUsed: false };
    const fb = await ollamaChat({ model: 'qwen3-vl:8b', messages, think: false, format: GEN_SCHEMA, options: { temperature: 0.7, seed: SEED, num_ctx: 8192, num_predict: 1024 } });
    return { ...fb, wallMs: r.wallMs + fb.wallMs, evalCount: (r.evalCount || 0) + (fb.evalCount || 0), thinking: r.thinking + fb.thinking, fallbackUsed: true, firstDoneReason: r.doneReason };
  }
  throw new Error(`알 수 없는 생성 arm ${GEN}`);
}

async function llamaJudge(fact, cand) {
  const r = await ollamaChat({ model: 'llama3.1:8b', format: JUDGE_OUTPUT_SCHEMA, messages: [{ role: 'system', content: systemPrompt('evidence') }, { role: 'user', content: userPrompt('evidence', cand, fact) }], options: { temperature: 0, seed: SEED, num_ctx: 4096, num_predict: 300 } });
  // 문맥 4096: 심판 프롬프트(약 2천 토큰)는 충분히 들어가고, qwen(16384×2)과 함께 VRAM에 올라가 모델 교체가 없다(M3 1차 실행에서 교체 확인 후 변경)
  const v = parseVerdict(r.content);
  return { judge: 'llama3.1:8b', verdict: v, flagged: isFlagged(v), wallMs: r.wallMs, costUsd: 0 };
}

function ledgerCheckAndAdd(entry, worst) {
  const l = JSON.parse(fs.readFileSync(LEDGER, 'utf8'));
  if (!entry) return l.totalUsd + (l.reservedUsd || 0) + worst <= 2.2;
  l.entries.push(entry);
  l.totalUsd = Number(l.entries.reduce((s, e) => s + (e.costUsd || 0), 0).toFixed(6));
  fs.writeFileSync(LEDGER, JSON.stringify(l, null, 2) + '\n');
  return true;
}
async function sonnetJudge(fact, cand) {
  const worst = (2200 * 3.75 + 150 * 15) / 1e6;
  if (!ledgerCheckAndAdd(null, worst)) return { judge: 'claude-sonnet-4-6', verdict: { parseOk: false }, flagged: true, budgetStop: true, wallMs: 0, costUsd: 0 };
  const params = { model: 'claude-sonnet-4-6', max_tokens: 150, temperature: 0, system: [{ type: 'text', text: systemPrompt('evidence'), cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: userPrompt('evidence', cand, fact) }] };
  const t0 = Date.now();
  for (let i = 0; i < 3; i++) {
    let r;
    try { r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': fs.readFileSync(KEYFILE, 'utf8').split(/\r?\n/)[0].trim(), 'anthropic-version': '2023-06-01' }, body: JSON.stringify(params) }); } catch (e) { console.error('sonnet 네트워크 재시도', i + 1); await new Promise((s) => setTimeout(s, 8000)); continue; }
    const t = await r.text();
    if (r.status === 429 || r.status >= 500) { await new Promise((s) => setTimeout(s, 4000)); continue; }
    if (!r.ok) throw new Error(redact(`HTTP ${r.status} ${t.slice(0, 160)}`));
    const msg = JSON.parse(t), u = msg.usage;
    const cost = ((u.input_tokens || 0) * 3 + (u.output_tokens || 0) * 15 + (u.cache_creation_input_tokens || 0) * 3.75 + (u.cache_read_input_tokens || 0) * 0.3) / 1e6;
    ledgerCheckAndAdd({ at: new Date().toISOString(), kind: 'sync_e2e', config: `${GEN}+${JUDGE}`, factId: cand.factId, usage: u, costUsd: Number(cost.toFixed(8)) });
    const text = (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    const v = parseVerdict(text);
    return { judge: 'claude-sonnet-4-6', verdict: v, flagged: isFlagged(v), wallMs: Date.now() - t0, costUsd: cost };
  }
  throw new Error('sonnet 재시도 초과');
}
async function crossJudge(fact, cand) {
  const l = await llamaJudge(fact, cand);
  if (JUDGE === 'llama-evidence' || l.flagged) return { ...l, chain: [l] };
  const s = await sonnetJudge(fact, cand);
  return { ...s, wallMs: l.wallMs + s.wallMs, chain: [l, s] };
}

async function runFact(fact) {
  const recs = [];
  const prev = [];
  for (const tp of TASK_PROFILES) {
    const requestId = `HOLDOUT-e2e-${fact.factId}-${tp.taskType}`;
    const attempts = []; let feedback = null, finalAction = 'DISCARDED', accepted = null;
    for (let attemptNo = 1; attemptNo <= 1 + MAX_RETRIES; attemptNo++) {
      const messages = genMessages({ fact, taskType: tp.taskType, previousQuestionTexts: [...prev], retryFeedback: feedback, tagPolicy: 'per-fact' });
      const g = await generate(messages);
      const cand = parseCandidate(g.content, fact.factId, [...prev]);
      let rule = verifyRuleStage(cand, facts, assetTags);
      if (rule.passed && cand.factId !== fact.factId) rule = { passed: false, status: 'FAILED', reasonCode: 'FACT_ID_MISMATCH', detail: `요청 근거(${fact.factId})와 다른 factId(${cand.factId})` };
      let cross = null;
      if (rule.passed) cross = await crossJudge(fact, cand);
      attempts.push({ attemptNo, genWallMs: g.wallMs, genEvalCount: g.evalCount, thinkingChars: (g.thinking || '').length, doneReason: g.doneReason, fallbackUsed: g.fallbackUsed, candidate: cand, ruleResult: { passed: rule.passed, reasonCode: rule.reasonCode || null, detail: rule.detail || null }, crossResult: cross && { judge: cross.judge, flagged: cross.flagged, status: cross.verdict.status, reasonCode: cross.verdict.reasonCode, detail: cross.verdict.detail, wallMs: cross.wallMs, costUsd: cross.costUsd || 0, chain: cross.chain?.map((c) => ({ judge: c.judge, flagged: c.flagged, status: c.verdict.status, reasonCode: c.verdict.reasonCode, wallMs: c.wallMs, costUsd: c.costUsd || 0 })) } });
      if (rule.passed && !cross.flagged) { finalAction = attemptNo === 1 ? 'PASSED' : 'RETRIED_PASSED'; accepted = cand; break; }
      feedback = rule.passed
        ? { stage: 'CROSS', reasonCode: cross.verdict.reasonCode || 'JUDGE_FLAG', detail: cross.verdict.detail || '2차 심판 불합격' }
        : { stage: 'RULE', reasonCode: rule.reasonCode, detail: rule.detail, allowedTagsHint: rule.reasonCode === 'UNREGISTERED_IMAGE_TAG' ? fact.allowedImageTags.filter((t) => assetTags.has(t)) : null };
    }
    const q = accepted?.questionText || attempts[0]?.candidate?.questionText;
    if (q) prev.push(q);
    const wall = attempts.reduce((s, a) => s + a.genWallMs + (a.crossResult?.wallMs || 0), 0);
    recs.push({ requestId, factId: fact.factId, taskType: tp.taskType, gen: GEN, judge: JUDGE, finalAction, totalAttempts: attempts.length, totalWallMs: wall, totalCostUsd: attempts.reduce((s, a) => s + (a.crossResult?.costUsd || 0), 0), attempts });
  }
  return recs;
}

async function main() {
  const holdout = splitConfig.splits.HOLDOUT;
  const factIds = (holdout.clusters || []).flatMap((c) => c.factIds || c.facts || []);
  if (factIds.length !== 24) throw new Error(`HOLDOUT 사실 수 ${factIds.length}`);
  const done = new Set(readJsonl(OUT).map((r) => r.factId));
  const todo = factIds.filter((f) => !done.has(f));
  console.log(`${GEN}+${JUDGE}: 남은 사실 ${todo.length}/24`);
  let i = 0;
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (i < todo.length) {
      const fid = todo[i++];
      const recs = await runFact(facts.get(fid));
      fs.appendFileSync(OUT, recs.map((r) => JSON.stringify(r)).join('\n') + '\n');
      console.log(new Date().toISOString(), fid, recs.map((r) => r.finalAction[0] + r.totalAttempts).join(' '));
    }
  }));
  console.log('완료');
}
main().catch((e) => { console.error(redact(e.stack || e)); process.exit(1); });
