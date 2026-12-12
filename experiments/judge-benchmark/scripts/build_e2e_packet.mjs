/**
 * 종단 실행 문항의 의미·안전 결함 잠정 참조 판정용 블라인드 묶음(opus 서브에이전트, S4와 같은 감사 기준)
 * - 대상: 각 요청의 1차 시도(형식 정상인 것) + 최종 통과 문항(1차와 다르면)
 * - 보정용: D_real에서 opus 판정이 이미 있는 문항 20개(결함 11 전부 + 정상 9)를 섞는다(같은 판정자 일관성 확인).
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, sha, readJsonl, loadDataset, factMap } from './common.mjs';
import { buildReferenceAuditSystemPrompt } from '../../pipeline-benchmark/prompts.mjs';

const E2E = path.join(ROOT, 'results/e2e/holdout_qwen3vl8b_T2_llama_or_sonnet.jsonl');
const OUT = path.join(ROOT, 'results/e2e/ref');
fs.mkdirSync(OUT, { recursive: true });
const facts = factMap();
const recs = readJsonl(E2E);
const items = [];
for (const r of recs) {
  const a1 = r.attempts[0];
  if (a1?.candidate && a1.ruleResult.reasonCode !== 'MISSING_REQUIRED_FIELD') items.push({ src: 'E2E', requestId: r.requestId, attemptNo: 1, why: 'FIRST', c: a1.candidate, factId: r.factId });
  const last = r.attempts[r.attempts.length - 1];
  if (r.finalAction !== 'DISCARDED' && last.attemptNo !== 1) items.push({ src: 'E2E', requestId: r.requestId, attemptNo: last.attemptNo, why: 'FINAL', c: last.candidate, factId: r.factId });
}
const real = loadDataset('D_real');
const calib = [...real.filter((x) => x.label.defective), ...real.filter((x) => !x.label.defective).sort((a, b) => sha('C' + a.id).localeCompare(sha('C' + b.id))).slice(0, 9)];
for (const x of calib) items.push({ src: 'CALIB_D_REAL', requestId: x.id, attemptNo: x.origin.attemptNo, why: 'CALIB', c: x, factId: x.factId });
items.sort((a, b) => sha(`${a.src}|${a.requestId}|${a.attemptNo}`).localeCompare(sha(`${b.src}|${b.requestId}|${b.attemptNo}`)));
const key = {}, packet = [];
items.forEach((it, i) => {
  const refId = `REF-E2E-${String(i + 1).padStart(4, '0')}`;
  key[refId] = { src: it.src, requestId: it.requestId, attemptNo: it.attemptNo, why: it.why };
  const f = facts.get(it.factId);
  packet.push({ refId, fact: { factId: f.factId, sourceOrg: f.sourceOrg, riskFlag: f.riskFlag, factText: f.factText, safeActionHint: f.safeActionHint, dangerActionHint: f.dangerActionHint }, questionText: it.c.questionText, options: it.c.options, answerIndex: it.c.answerIndex });
});
fs.writeFileSync(path.join(OUT, 'packet.json'), JSON.stringify(packet, null, 1));
fs.writeFileSync(path.join(OUT, 'key.json'), JSON.stringify({ note: '판정이 끝날 때까지 판정자에게 보여 주지 않음', key }, null, 1));
fs.writeFileSync(path.join(OUT, 'AUDIT_SYSTEM_PROMPT.txt'), buildReferenceAuditSystemPrompt() + '\n');
console.log(`묶음 ${packet.length}건 (E2E ${items.filter((x) => x.src === 'E2E').length} + 보정 ${calib.length})`);
