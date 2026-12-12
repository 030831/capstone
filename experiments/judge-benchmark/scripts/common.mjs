import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const SEED = path.resolve(ROOT, '../../server/src/main/resources/seed/seed_facts.json');
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const readJsonl = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
export const factMap = () => new Map(JSON.parse(fs.readFileSync(SEED, 'utf8')).map((f) => [f.factId, f]));
export const DATASETS = ['D_real', 'D_clean', 'D_mut'];
export const loadDataset = (name) => readJsonl(path.join(ROOT, 'datasets', `${name}.jsonl`));
export function verifyFrozen() {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'datasets/MANIFEST.json'), 'utf8'));
  for (const [name, info] of Object.entries(man.datasets)) {
    const h = sha(fs.readFileSync(path.join(ROOT, 'datasets', name)));
    if (h !== info.sha256) throw new Error(`동결 데이터셋 해시 불일치: ${name}`);
  }
  return man;
}
/** 키 모양 문자열 가리기 */
export const redact = (s) => String(s).replace(/sk-ant-[A-Za-z0-9_-]{6,}/g, 'sk-ant-***');
export function wilson(k, n, z = 1.96) {
  if (!n) return [null, null];
  const p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
