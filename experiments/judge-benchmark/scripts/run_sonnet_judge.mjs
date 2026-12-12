/**
 * 상용 이종 심판 claude-sonnet-4-6 실행기 (비용 잠금).
 *   node scripts/run_sonnet_judge.mjs --mode count            # 무료 count_tokens로 입력 토큰·최악 비용 계산만
 *   node scripts/run_sonnet_judge.mjs --mode batch [--dry]    # 우선순위대로 상한 안에서 Message Batches 발송·수거
 *   node scripts/run_sonnet_judge.mjs --mode sync             # 배치 미완료분 등 남은 것 동기 호출
 * 원장: logs/thursday-marathon/api_spend_ledger.json (누적 $2.20 하드 캡)
 * 캐시: results/sonnet/cache/<key>.json (같은 요청은 다시 보내지 않음)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, sha, factMap, loadDataset, verifyFrozen, redact } from './common.mjs';
import { systemPrompt, userPrompt, parseVerdict } from './judge_prompts.mjs';

const MODEL = 'claude-sonnet-4-6';
const PRICE = { in: 3.0, out: 15.0, cacheWrite: 3.75, cacheRead: 0.3 }; // USD / 1M
const MAX_TOKENS = 150;
const CAP = 2.2;
const LEDGER = path.resolve(ROOT, '../../../../logs/thursday-marathon/api_spend_ledger.json');
const CACHE = path.join(ROOT, 'results/sonnet/cache');
const STATE = path.join(ROOT, 'results/sonnet/batch_state.json');
const KEYFILE = path.join(process.env.HOME, 'Downloads/claude_api.md');
const PRIORITY = [['evidence', 'D_real'], ['evidence', 'D_mut'], ['evidence', 'D_clean'], ['noevidence', 'D_real'], ['noevidence', 'D_mut'], ['noevidence', 'D_clean']];

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? [...a, [x.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
const apiKey = () => fs.readFileSync(KEYFILE, 'utf8').split(/\r?\n/)[0].trim();
const headers = () => ({ 'content-type': 'application/json', 'x-api-key': apiKey(), 'anthropic-version': '2023-06-01' });

function loadLedger() {
  if (!fs.existsSync(LEDGER)) return { capUsd: CAP, note: '종량제 Anthropic API 누적 원장 (M3에서 처음 생성; M1·M2 호출 0건)', totalUsd: 0, reservedUsd: 0, entries: [] };
  return JSON.parse(fs.readFileSync(LEDGER, 'utf8'));
}
function saveLedger(l) {
  l.totalUsd = Number(l.entries.reduce((s, e) => s + (e.costUsd || 0), 0).toFixed(6));
  fs.writeFileSync(LEDGER, JSON.stringify(l, null, 2) + '\n');
}
const costOf = (u, batch) => {
  const c = ((u.input_tokens || 0) * PRICE.in + (u.output_tokens || 0) * PRICE.out + (u.cache_creation_input_tokens || 0) * PRICE.cacheWrite + (u.cache_read_input_tokens || 0) * PRICE.cacheRead) / 1e6;
  return batch ? c * 0.5 : c;
};

function buildJobs() {
  const facts = factMap();
  const jobs = [];
  for (const [cond, ds] of PRIORITY) {
    const sys = systemPrompt(cond);
    for (const item of loadDataset(ds)) {
      const user = userPrompt(cond, item, facts.get(item.factId));
      const params = { model: MODEL, max_tokens: MAX_TOKENS, temperature: 0, system: sys, messages: [{ role: 'user', content: user }] };
      const key = sha(JSON.stringify(params)).slice(0, 40);
      jobs.push({ key, cond, ds, itemId: item.id, params });
    }
  }
  return jobs;
}
const cached = (key) => fs.existsSync(path.join(CACHE, `${key}.json`));
function saveResult(job, msg, mode, costUsd) {
  const text = (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const rec = { key: job.key, cond: job.cond, dataset: job.ds, itemId: job.itemId, model: MODEL, mode, stopReason: msg.stop_reason, usage: msg.usage, costUsd, text, verdict: parseVerdict(text), at: new Date().toISOString() };
  fs.writeFileSync(path.join(CACHE, `${job.key}.json`), JSON.stringify(rec, null, 1));
}

async function countTokens(jobs) {
  const out = {};
  // 같은 system은 한 번만 세고, user 길이 차이는 개별로 센다(무료 endpoint)
  for (const j of jobs) {
    const r = await fetch('https://api.anthropic.com/v1/messages/count_tokens', { method: 'POST', headers: headers(), body: JSON.stringify({ model: MODEL, system: j.params.system, messages: j.params.messages }) });
    const t = await r.text();
    if (!r.ok) throw new Error(redact(`count_tokens HTTP ${r.status}: ${t.slice(0, 200)}`));
    out[j.key] = JSON.parse(t).input_tokens;
  }
  return out;
}
// 최악 비용: 캐시가 한 번도 안 맞고 매번 캐시 쓰기(1.25배)가 일어나며 출력이 상한 150토큰을 다 쓴다고 가정
const worstCost = (inTok, batch) => ((inTok * PRICE.cacheWrite + MAX_TOKENS * PRICE.out) / 1e6) * (batch ? 0.5 : 1);
// 실제 발송 본문: 키 계산용 params와 같되 system 블록에 프롬프트 캐시 표시만 붙인다
const sendParams = (p) => ({ ...p, system: [{ type: 'text', text: p.system, cache_control: { type: 'ephemeral' } }] });

async function main() {
  verifyFrozen();
  fs.mkdirSync(CACHE, { recursive: true });
  const jobs = buildJobs();
  const tokFile = path.join(ROOT, 'results/sonnet/count_tokens.json');
  let tok = fs.existsSync(tokFile) ? JSON.parse(fs.readFileSync(tokFile, 'utf8')) : {};
  const missing = jobs.filter((j) => tok[j.key] == null);
  if (missing.length) { Object.assign(tok, await countTokens(missing)); fs.writeFileSync(tokFile, JSON.stringify(tok)); }

  const ledger = loadLedger();
  const pending = jobs.filter((j) => !cached(j.key));
  const summary = {};
  for (const j of jobs) { const k = `${j.cond}/${j.ds}`; summary[k] ??= { n: 0, inTok: 0, done: 0 }; summary[k].n++; summary[k].inTok += tok[j.key]; if (cached(j.key)) summary[k].done++; }
  const totalIn = pending.reduce((s, j) => s + tok[j.key], 0);
  console.log(JSON.stringify({ summary, pending: pending.length, pendingInputTokens: totalIn, worstBatchUsd: pending.reduce((s, j) => s + worstCost(tok[j.key], true), 0).toFixed(4), worstSyncUsd: pending.reduce((s, j) => s + worstCost(tok[j.key], false), 0).toFixed(4), ledgerTotalUsd: ledger.totalUsd, capUsd: CAP }, null, 1));
  if (args.mode === 'count') return;

  const isBatch = args.mode === 'batch';
  // 우선순위 순서대로 최악 비용이 상한 안에 드는 만큼만 고른다
  let room = CAP - ledger.totalUsd - (ledger.reservedUsd || 0);
  const chosen = [];
  for (const j of pending) { const w = worstCost(tok[j.key], isBatch); if (w > room) break; room -= w; chosen.push(j); }
  console.log(`선택 ${chosen.length}/${pending.length}건, 최악 비용 ${(CAP - ledger.totalUsd - (ledger.reservedUsd || 0) - room).toFixed(4)} USD, 남는 여유 ${room.toFixed(4)} USD`);
  if (args.dry || !chosen.length) return;

  if (isBatch) {
    let state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : null;
    if (!state || state.status === 'collected') {
      const reserve = chosen.reduce((s, j) => s + worstCost(tok[j.key], true), 0);
      const body = { requests: chosen.map((j) => ({ custom_id: j.key, params: sendParams(j.params) })) };
      const r = await fetch('https://api.anthropic.com/v1/messages/batches', { method: 'POST', headers: headers(), body: JSON.stringify(body) });
      const t = await r.text();
      if (!r.ok) throw new Error(redact(`batch create HTTP ${r.status}: ${t.slice(0, 300)}`));
      const b = JSON.parse(t);
      state = { batchId: b.id, createdAt: new Date().toISOString(), keys: chosen.map((j) => j.key), reservedUsd: reserve, status: 'submitted' };
      fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
      ledger.reservedUsd = (ledger.reservedUsd || 0) + reserve;
      ledger.entries.push({ at: state.createdAt, kind: 'batch_reserve_note', batchId: b.id, requests: chosen.length, reservedWorstUsd: Number(reserve.toFixed(6)), costUsd: 0 });
      saveLedger(ledger);
      console.log(`배치 발송 ${b.id} (${chosen.length}건), 최악 비용 예약 ${reserve.toFixed(4)} USD`);
    }
    // 수거 대기 (최대 45분)
    const deadline = new Date(state.createdAt).getTime() + 45 * 60 * 1000;
    let info;
    while (true) {
      const r = await fetch(`https://api.anthropic.com/v1/messages/batches/${state.batchId}`, { headers: headers() });
      info = JSON.parse(await r.text());
      console.log(new Date().toISOString(), info.processing_status, JSON.stringify(info.request_counts));
      if (info.processing_status === 'ended') break;
      if (Date.now() > deadline) {
        await fetch(`https://api.anthropic.com/v1/messages/batches/${state.batchId}/cancel`, { method: 'POST', headers: headers() });
        console.log('45분 초과 → 배치 취소 요청, 처리된 결과만 수거 후 나머지는 동기 전환');
        for (let i = 0; i < 40; i++) { await new Promise((s) => setTimeout(s, 15000)); const rr = await fetch(`https://api.anthropic.com/v1/messages/batches/${state.batchId}`, { headers: headers() }); info = JSON.parse(await rr.text()); if (info.processing_status === 'ended') break; }
        break;
      }
      await new Promise((s) => setTimeout(s, 30000));
    }
    if (info.results_url) {
      const r = await fetch(info.results_url, { headers: headers() });
      const lines = (await r.text()).split('\n').filter(Boolean);
      const byKey = new Map(jobs.map((j) => [j.key, j]));
      let ok = 0, actual = 0;
      for (const l of lines) {
        const x = JSON.parse(l);
        if (x.result?.type !== 'succeeded') continue;
        const job = byKey.get(x.custom_id);
        const c = costOf(x.result.message.usage, true);
        saveResult(job, x.result.message, 'batch', c);
        ledger.entries.push({ at: new Date().toISOString(), kind: 'batch_result', batchId: state.batchId, key: x.custom_id, cond: job.cond, dataset: job.ds, itemId: job.itemId, usage: x.result.message.usage, costUsd: Number(c.toFixed(8)) });
        ok++; actual += c;
      }
      ledger.reservedUsd = Math.max(0, (ledger.reservedUsd || 0) - state.reservedUsd);
      saveLedger(ledger);
      state.status = 'collected'; state.collected = ok; state.actualUsd = actual;
      fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
      console.log(`수거 ${ok}건, 실제 ${actual.toFixed(4)} USD, 원장 누적 ${ledger.totalUsd} USD`);
    }
    return;
  }

  // 동기 모드: 한 건씩, 매 호출 전에 상한 재확인
  let n = 0;
  for (const j of chosen) {
    if (args.limit && n >= Number(args.limit)) break;
    const l2 = loadLedger();
    if (l2.totalUsd + (l2.reservedUsd || 0) + worstCost(tok[j.key], false) > CAP) { console.log('상한 도달 → 정지'); break; }
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: headers(), body: JSON.stringify(sendParams(j.params)) });
    const t = await r.text();
    if (!r.ok) { console.log(redact(`HTTP ${r.status} ${t.slice(0, 160)}`)); if (r.status === 429 || r.status >= 500) { await new Promise((s) => setTimeout(s, 5000)); continue; } break; }
    const msg = JSON.parse(t);
    const c = costOf(msg.usage, false);
    saveResult(j, msg, 'sync', c);
    l2.entries.push({ at: new Date().toISOString(), kind: 'sync', key: j.key, cond: j.cond, dataset: j.ds, itemId: j.itemId, usage: msg.usage, costUsd: Number(c.toFixed(8)) });
    saveLedger(l2);
    if (++n % 20 === 0) console.log(`동기 ${n}건, 누적 ${l2.totalUsd} USD`);
  }
  console.log(`동기 완료 ${n}건`);
}
main().catch((e) => { console.error(redact(e.stack || e)); process.exit(1); });
