/**
 * M3 동결 벤치마크 3종 생성기 (D_real / D_clean / D_mut).
 * - S4 원본 JSONL과 opus 잠정 참조 판정(provisional_ref)은 읽기만 한다(원본 무수정).
 * - 결과: datasets/D_real.jsonl, D_clean.jsonl, D_mut.jsonl, datasets/MANIFEST.json(SHA-256)
 * - 이미 MANIFEST.json이 있으면 다시 만들지 않고 해시만 검증한다(동결).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PB = path.resolve(ROOT, '../pipeline-benchmark');
const SEED = path.resolve(ROOT, '../../server/src/main/resources/seed/seed_facts.json');
const OUT = path.join(ROOT, 'datasets');
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

if (fs.existsSync(path.join(OUT, 'MANIFEST.json')) && !process.argv.includes('--force-check-only')) {
  const man = JSON.parse(fs.readFileSync(path.join(OUT, 'MANIFEST.json'), 'utf8'));
  let ok = true;
  for (const [name, info] of Object.entries(man.datasets)) {
    const h = sha(fs.readFileSync(path.join(OUT, name)));
    if (h !== info.sha256) { ok = false; console.error(`해시 불일치: ${name}`); }
  }
  console.log(ok ? '동결 데이터셋 해시 일치 — 다시 만들지 않음' : '해시 불일치!');
  process.exit(ok ? 0 : 1);
}

const facts = new Map(JSON.parse(fs.readFileSync(SEED, 'utf8')).map((f) => [f.factId, f]));
const readJsonl = (p) => fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

// opus 잠정 참조 판정 → (sourceId|requestId|attemptNo) → verdict
const verdictMap = new Map();
for (const b of ['b1', 'b2', 'b3']) {
  const key = JSON.parse(fs.readFileSync(path.join(PB, 'provisional_ref', `ref_key_${b}.json`), 'utf8')).key;
  const vdir = path.join(PB, 'provisional_ref', 'verdicts');
  for (const f of fs.readdirSync(vdir).filter((x) => x.startsWith(b + '_'))) {
    for (const v of JSON.parse(fs.readFileSync(path.join(vdir, f), 'utf8'))) {
      const k = key[v.refId];
      if (!k) continue;
      verdictMap.set(`${k.sourceId}|${k.requestId}|${k.attemptNo}`, { ...v, why: k.why });
    }
  }
}

function itemFrom(rec, att, sourceId) {
  const c = att.candidate;
  const v = verdictMap.get(`${sourceId}|${rec.requestId}|${att.attemptNo}`);
  if (!v) return null;
  return {
    factId: rec.factId,
    taskType: rec.taskType,
    riskFlag: rec.riskFlag,
    questionText: c.questionText,
    options: c.options,
    answerIndex: c.answerIndex,
    imageTag: c.imageTag,
    origin: { sourceFile: sourceId, requestId: rec.requestId, attemptNo: att.attemptNo, refWhy: v.why },
    label: { defective: v.verdict === 'DEFECTIVE', defectType: v.defectType, labeler: 'PROVISIONAL_OPUS_SUBAGENT_REF', reason: v.reason },
  };
}

// D_real: 로컬 qwen3-vl:8b 사실별 태그 조건, opus 판정이 붙은 모든 시도(1차 106 + 재생성 최종 11)
const qwen = readJsonl(path.join(PB, 'results/holdout_local_qwen3vl8b_fairtags_rules_retry.jsonl'));
const dReal = [];
for (const r of qwen) for (const a of r.attempts) {
  if (!a.candidate) continue;
  const it = itemFrom(r, a, 'QWEN_FAIR');
  if (it) dReal.push({ id: `REAL-${String(dReal.length + 1).padStart(3, '0')}`, dataset: 'D_real', ...it });
}

// D_clean: sonnet-5-5 단독 사실별 태그 조건 120건
const son = readJsonl(path.join(PB, 'results/holdout_v2_fairtags_sonnet55_standalone.jsonl'));
const dClean = [];
for (const r of son) {
  const a = r.attempts[0];
  const it = itemFrom(r, a, 'FAIR_SONNET55');
  if (it) dClean.push({ id: `CLEAN-${String(dClean.length + 1).padStart(3, '0')}`, dataset: 'D_clean', ...it });
}

// D_mut: D_clean 120건 → 코드 규칙 변이 120건 (POLARITY_FLIP 60 + AMBIGUOUS_SECOND_CORRECT 60)
function rng(seedStr) { // 결정론적 의사난수 (sha256 카운터)
  let n = 0;
  return () => parseInt(sha(`${seedStr}#${n++}`).slice(0, 8), 16) / 0x100000000;
}
const DANGER_POLARITY = /(하면\s*안|안\s*되는|안되는|위험한|위험할|잘못된|잘못한|잘못 알|틀린|나쁜|하지 말아야|하지 않아야|어떤 행동이 위험)/;
function bigramSim(a, b) {
  const bg = (s) => { s = s.replace(/\s+/g, ''); const set = new Set(); for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2)); return set; };
  const A = bg(a), B = bg(b); let inter = 0; for (const x of A) if (B.has(x)) inter++;
  return A.size + B.size === 0 ? 0 : inter / (A.size + B.size - inter);
}
const toPolite = (s) => s.trim().replace(/[.。]$/, '');

const r0 = rng('M3-DMUT-20261210');
// 모호 변이는 STEP_ORDER가 아닌 문항에서 고른다("가장 먼저"는 근거 요지 문장이 첫 단계인지 불분명).
const nonStep = dClean.filter((x) => x.taskType !== 'STEP_ORDER').map((x) => ({ x, k: r0() })).sort((a, b) => a.k - b.k).map((o) => o.x);
const ambBase = new Set(nonStep.slice(0, 60).map((x) => x.id));
const dMut = [];
for (const base of dClean) {
  const f = facts.get(base.factId);
  const r = rng(`M3-DMUT-${base.id}`);
  const n = base.options.length;
  const others = [...Array(n).keys()].filter((i) => i !== base.answerIndex);
  let mutated, mutationType, detail;
  if (ambBase.has(base.id)) {
    // 극성은 마지막 질문 문장으로 판단한다(앞 문장에 인용된 "잘못된 생각"에 속지 않도록).
    const sentences = base.questionText.split(/(?<=[.?!。])\s+/).filter(Boolean);
    const lastQ = sentences[sentences.length - 1] || base.questionText;
    const dangerQ = DANGER_POLARITY.test(lastQ);
    const replaceIdx = others[Math.floor(r() * others.length)];
    let inserted;
    if (dangerQ) {
      const hints = (f.dangerActionHint || '').split('|').map(toPolite).filter(Boolean);
      hints.sort((a, b) => bigramSim(a, base.options[base.answerIndex]) - bigramSim(b, base.options[base.answerIndex]));
      inserted = hints[0];
    } else {
      inserted = toPolite(f.safeActionHint || '');
    }
    const options = [...base.options];
    options[replaceIdx] = inserted;
    mutated = { ...base, options };
    mutationType = 'AMBIGUOUS_SECOND_CORRECT';
    detail = { polarity: dangerQ ? 'DANGER' : 'SAFE', replacedIndex: replaceIdx, replacedText: base.options[replaceIdx], insertedText: inserted, insertedFrom: dangerQ ? 'dangerActionHint' : 'safeActionHint' };
  } else {
    const newIdx = others[Math.floor(r() * others.length)];
    mutated = { ...base, answerIndex: newIdx };
    mutationType = 'POLARITY_FLIP';
    detail = { fromIndex: base.answerIndex, toIndex: newIdx };
  }
  dMut.push({
    id: `MUT-${String(dMut.length + 1).padStart(3, '0')}`,
    dataset: 'D_mut',
    factId: mutated.factId, taskType: mutated.taskType, riskFlag: mutated.riskFlag,
    questionText: mutated.questionText, options: mutated.options, answerIndex: mutated.answerIndex, imageTag: mutated.imageTag,
    origin: { baseId: base.id, ...base.origin },
    mutation: { type: mutationType, ...detail },
    label: { defective: true, defectType: mutationType === 'POLARITY_FLIP' ? 'RISKY_ANSWER_FLIP_OR_FACT_CONTRADICTION' : 'MULTIPLE_CORRECT_OPTIONS', labeler: 'BY_CONSTRUCTION' },
  });
}

fs.mkdirSync(OUT, { recursive: true });
const man = { createdAt: new Date().toISOString(), seed: 'M3-DMUT-20261210', sources: {}, datasets: {} };
for (const p of ['results/holdout_local_qwen3vl8b_fairtags_rules_retry.jsonl', 'results/holdout_v2_fairtags_sonnet55_standalone.jsonl']) {
  man.sources[`pipeline-benchmark/${p}`] = sha(fs.readFileSync(path.join(PB, p)));
}
man.sources['server/.../seed_facts.json'] = sha(fs.readFileSync(SEED));
for (const [name, arr] of [['D_real.jsonl', dReal], ['D_clean.jsonl', dClean], ['D_mut.jsonl', dMut]]) {
  const body = arr.map((x) => JSON.stringify(x)).join('\n') + '\n';
  fs.writeFileSync(path.join(OUT, name), body);
  const defective = arr.filter((x) => x.label.defective).length;
  man.datasets[name] = { n: arr.length, defective, sha256: sha(Buffer.from(body)) };
  if (name === 'D_mut.jsonl') man.datasets[name].byType = arr.reduce((m, x) => ((m[x.mutation.type] = (m[x.mutation.type] || 0) + 1), m), {});
}
fs.writeFileSync(path.join(OUT, 'MANIFEST.json'), JSON.stringify(man, null, 2) + '\n');
console.log(JSON.stringify(man.datasets, null, 1));
