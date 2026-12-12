// 잠긴 스펙 복사본 8개가 계획 부속 SHA256SUMS 값과 같은지, spec.data.js 가 JSON 원본과 같은지 확인한다: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { SPEC, SPEC_SHA256, VERIFIER_VERSION } from '../src/domain/visual-math/spec.data.js';

const ROOT = new URL('../', import.meta.url);
const sha = (rel) => createHash('sha256').update(readFileSync(new URL(rel, ROOT))).digest('hex');

// 설계서 부록 「SHA256SUMS 고정 값」 그대로
const LOCKED = {
  'reference/sceneLayout.js': '9caa52f8ccd0758d0b86a556d2e7c24e0122cf110299b136b047bb6561cd3d5b',
  'spec/confusable.json': '03115a1724fc48a25e666f3c4f595a946a8501ce1f5da4c956a333f699030e36',
  'spec/error-codes.json': '9b52b4a6b2346530979b06d5732807b1f12a1074063716dc7fce92ffaa7e3db9',
  'spec/levels.json': '2c701aa6e257ed29ea8acffd796895fe7f25effd285689cdb7b05dee794585c9',
  'spec/objects.json': '2406b6d17517ae241f73ff820c2a79a6f05e3e9ced62e8e65ea0903982f2430b',
  'spec/sentences.json': '6451ab8793081d32687cb27f5f3978d8755882027ddefb0dc759dbe6c3992045',
  'spec/standards.json': 'e199230362bdcb6bbf91fde11e512630b7dfdcb57e61a921c98b3565da8deb59',
  'tests/acceptance/check-problems.mjs': '0e97e246b6e2a00392a6e5e4df7586d782f42086c7ec6b3b0f75ecadd245863b',
};
// 잠긴 경로 → 제품 저장소 복사본 경로
const COPY_OF = {
  'reference/sceneLayout.js': 'src/domain/visual-math/sceneLayout.js',
  'tests/acceptance/check-problems.mjs': 'tests/vendor/visual-math/check-problems.mjs',
};
for (const name of ['confusable', 'error-codes', 'levels', 'objects', 'sentences', 'standards']) COPY_OF[`spec/${name}.json`] = `src/domain/visual-math/spec/${name}.json`;

test('복사본 8개의 sha256 이 잠긴 SHA256SUMS 고정 값과 같다', () => {
  assert.equal(Object.keys(LOCKED).length, 8);
  for (const [locked, copy] of Object.entries(COPY_OF)) assert.equal(sha(copy), LOCKED[locked], `${copy} (원본 ${locked})`);
});

test('계획 부속 SHA256SUMS 파일이 있으면 그 줄과도 같다(읽기만 함)', () => {
  const sums = '/Users/hyunjunkim/intellij/capstone/졸업작품_계획/계획_부속/SHA256SUMS';
  const lines = existsSync(sums) ? readFileSync(sums, 'utf8').trim().split('\n') : [];
  const fromFile = Object.fromEntries(lines.map((l) => l.trim().split(/\s+/)).map(([h, p]) => [p, h]));
  for (const [path, hash] of Object.entries(LOCKED)) {
    if (lines.length) assert.equal(fromFile[path], hash, path);
  }
  assert.ok(lines.length === 0 || lines.length === 13, `SHA256SUMS 줄 수 ${lines.length}`);
});

test('spec.data.js 의 SPEC 은 복사본 JSON 6개를 파싱한 값과 deepStrictEqual', () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`src/domain/visual-math/spec/${name}.json`, ROOT), 'utf8'));
  assert.deepStrictEqual(SPEC, {
    standards: read('standards'),
    levels: read('levels'),
    objects: read('objects'),
    sentences: read('sentences'),
    confusable: read('confusable'),
    errorCodes: read('error-codes'),
  });
});

test('SPEC_SHA256 · VERIFIER_VERSION 이 잠긴 값과 같다', () => {
  assert.deepStrictEqual({ ...SPEC_SHA256 }, LOCKED);
  assert.equal(VERIFIER_VERSION, 'check-problems@0e97e246b6e2');
});

test('스펙 집계: 성취기준 14개(생성형 11) · 33셀 · 사물 100개(그림 8개) · 오답 코드 7개', () => {
  assert.equal(SPEC.standards.length, 14);
  const gen = SPEC.standards.filter((s) => s.generated);
  assert.equal(gen.length, 11);
  assert.equal(gen.reduce((n, s) => n + Object.keys(SPEC.levels[s.code]).length, 0), 33);
  assert.equal(SPEC.objects.length, 100);
  assert.equal(SPEC.objects.filter((o) => o.art).length, 8);
  assert.equal(Object.keys(SPEC.errorCodes).length, 7);
});

test('SPEC 은 얼어 있어 실행 중에 바뀌지 않는다', () => {
  assert.ok(Object.isFrozen(SPEC));
  assert.ok(Object.isFrozen(SPEC.objects[0]));
  assert.throws(() => { 'use strict'; SPEC.objects[0].ko = 'x'; }, TypeError);
});
