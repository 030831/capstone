/** 로컬 생성기 공통: S4와 같은 생성 프롬프트를 Ollama 네이티브 /api/chat으로 보낸다. */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SEED } from './common.mjs';
import { buildGeneratorSystemPrompt, buildGeneratorUserPrompt, buildAllowedAssetSummary, TASK_PROFILES } from '../../pipeline-benchmark/prompts.mjs';
import { verifyRuleStage } from '../../pipeline-benchmark/rule_verifier.mjs';

const PB = path.resolve(ROOT, '../pipeline-benchmark');
const split = JSON.parse(fs.readFileSync(path.join(PB, 'facts_split.json'), 'utf8'));
const art = JSON.parse(fs.readFileSync(path.resolve(PB, split.artManifestPath), 'utf8'));
export const artItems = art.items;
export const assetTags = new Set(Object.keys(art.items));
export const allAssetSummary = Object.entries(art.items).map(([t, i]) => `- ${t}: ${i.desc}`).join('\n');
export const facts = new Map(JSON.parse(fs.readFileSync(SEED, 'utf8')).map((f) => [f.factId, f]));
export const splitConfig = split;
export { TASK_PROFILES, verifyRuleStage };

export const GEN_SCHEMA = {
  type: 'object',
  properties: {
    factId: { type: 'string' }, questionText: { type: 'string' },
    options: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 },
    answerIndex: { type: 'integer' }, imageTag: { type: 'string' }, rationale: { type: 'string' },
  },
  required: ['factId', 'questionText', 'options', 'answerIndex', 'imageTag', 'rationale'],
};

export function genMessages({ fact, taskType, previousQuestionTexts = [], retryFeedback = null, tagPolicy = 'per-fact' }) {
  const taskProfile = TASK_PROFILES.find((t) => t.taskType === taskType);
  return [
    { role: 'system', content: buildGeneratorSystemPrompt() },
    { role: 'user', content: buildGeneratorUserPrompt({ fact, taskProfile, allAssetSummary, previousQuestionTexts, retryFeedback, tagPolicy, allowedAssetSummary: buildAllowedAssetSummary(fact, artItems) }) },
  ];
}

export function parseCandidate(text, fallbackFactId, previousQuestionTexts) {
  if (!text || !text.trim()) return null;
  let s = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i); if (fence) s = fence[1].trim();
  let p = null;
  try { p = JSON.parse(s); } catch { const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a >= 0 && b > a) { try { p = JSON.parse(s.slice(a, b + 1)); } catch {} } }
  if (!p || typeof p !== 'object') return null;
  return {
    contentType: 'SAFETY_ITEM', factId: typeof p.factId === 'string' ? p.factId.trim() : '',
    questionText: typeof p.questionText === 'string' ? p.questionText.trim() : '',
    options: Array.isArray(p.options) ? p.options.map((o) => String(o ?? '').trim()) : null,
    answerIndex: Number.isInteger(p.answerIndex) ? p.answerIndex : null,
    imageTag: typeof p.imageTag === 'string' ? p.imageTag.trim() : '', rationale: typeof p.rationale === 'string' ? p.rationale.trim() : '',
    previousQuestionTexts, expectedFactId: fallbackFactId,
  };
}

export async function ollamaChat({ endpoint = 'http://127.0.0.1:21434/api/chat', model, messages, think, format, options }) {
  const body = { model, stream: false, messages, options };
  if (think !== undefined) body.think = think;
  if (format) body.format = format;
  const t0 = Date.now();
  let d;
  for (let tries = 0; ; tries++) { // 네트워크(SSH 포워딩) 일시 끊김에 대비해 최대 4회 재시도
    try {
      const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(900000) });
      d = await r.json();
      break;
    } catch (e) {
      if (tries >= 3) throw e;
      console.error(`ollama 재시도 ${tries + 1}: ${String(e.message || e).slice(0, 80)}`);
      await new Promise((s) => setTimeout(s, 10000 * (tries + 1)));
    }
  }
  if (d.error) throw new Error(d.error);
  return { content: d.message?.content || '', thinking: d.message?.thinking || '', doneReason: d.done_reason, evalCount: d.eval_count, promptEvalCount: d.prompt_eval_count, wallMs: Date.now() - t0 };
}
