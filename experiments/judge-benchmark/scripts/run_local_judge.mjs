/**
 * 로컬 심판 실행기 (집 PC Ollama, SSH 포워딩 127.0.0.1:21434 → 11434, API 비용 $0)
 *   node scripts/run_local_judge.mjs --judge llama3.1:8b --conds evidence,noevidence --datasets D_real,D_mut,D_clean
 * 결과: results/local/<judge>__<cond>__<dataset>.jsonl (이어서 실행 가능: 끝난 id는 건너뜀)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, factMap, loadDataset, verifyFrozen, readJsonl } from './common.mjs';
import { systemPrompt, userPrompt, parseVerdict, JUDGE_OUTPUT_SCHEMA } from './judge_prompts.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? [...a, [x.slice(2), arr[i + 1]]] : a), []));
const JUDGE = args.judge;
const ENDPOINT = args.endpoint || 'http://127.0.0.1:21434/api/chat';
const CONDS = (args.conds || 'evidence,noevidence').split(',');
const DSS = (args.datasets || 'D_real,D_mut,D_clean').split(',');
const CONC = Number(args.concurrency || 2);
const isThinking = /qwen3/.test(JUDGE);
const NUM_PREDICT = Number(args['num-predict'] || (isThinking ? 4096 : 300));
const OUTDIR = path.join(ROOT, 'results/local');
fs.mkdirSync(OUTDIR, { recursive: true });

async function judgeOne(cond, item, fact) {
  const body = {
    model: JUDGE, stream: false, format: JUDGE_OUTPUT_SCHEMA,
    messages: [{ role: 'system', content: systemPrompt(cond) }, { role: 'user', content: userPrompt(cond, item, fact) }],
    options: { temperature: 0, seed: 20261210, num_ctx: 8192, num_predict: NUM_PREDICT },
  };
  if (isThinking) body.think = false; // 이 체크포인트는 무시함(M3 확인) — 기록용으로 그대로 보냄
  const t0 = Date.now();
  for (let tries = 0; tries < 3; tries++) {
    try {
      const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000) });
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      const content = d.message?.content || '';
      return {
        verdict: parseVerdict(content), content: content.slice(0, 600), thinkingChars: (d.message?.thinking || '').length,
        doneReason: d.done_reason, evalCount: d.eval_count, promptEvalCount: d.prompt_eval_count,
        wallMs: Date.now() - t0, totalMs: Math.round((d.total_duration || 0) / 1e6), httpTries: tries + 1,
      };
    } catch (e) {
      if (tries === 2) return { verdict: { parseOk: false, status: null }, error: String(e.message || e).slice(0, 200), wallMs: Date.now() - t0, httpTries: tries + 1 };
      await new Promise((s) => setTimeout(s, 5000));
    }
  }
}

async function main() {
  verifyFrozen();
  const facts = factMap();
  for (const ds of DSS) for (const cond of CONDS) {
    const out = path.join(OUTDIR, `${JUDGE.replace(/[:/]/g, '_')}__${cond}__${ds}.jsonl`);
    const done = new Set(readJsonl(out).filter((r) => !r.error).map((r) => r.itemId));
    const todo = loadDataset(ds).filter((x) => !done.has(x.id));
    console.log(`${JUDGE} ${cond} ${ds}: 남은 ${todo.length}건`);
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const item = todo[i++];
        const res = await judgeOne(cond, item, facts.get(item.factId));
        fs.appendFileSync(out, JSON.stringify({ judge: JUDGE, cond, dataset: ds, itemId: item.id, at: new Date().toISOString(), ...res }) + '\n');
      }
    };
    await Promise.all(Array.from({ length: CONC }, worker));
  }
  console.log('완료');
}
main().catch((e) => { console.error(e); process.exit(1); });
