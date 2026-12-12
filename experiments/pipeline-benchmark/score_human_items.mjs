#!/usr/bin/env node
/**
 * 사람 2인 블라인드 채점(human_item_eval.html, 271문항) 집계기.
 *
 * 사용 (채점자 CSV 2개만 넣으면 최종 마크다운 표가 나온다)
 *   node score_human_items.mjs --rater1 human_grades_rater_a.csv --rater2 human_grades_rater_b.csv [--out report.md]
 *
 * 입력
 *   --rater1 / --rater2   human_item_eval.html 의 [채점 CSV 내보내기] 결과 (human_grades_rater_a.csv 등)
 *   --key                 human_blind_key.json (기본값: 같은 폴더)
 *   --holdout-pipeline    Hold-out 경량 파이프라인 원본 JSONL (기본값: results/holdout_v2_haiku_pipeline.jsonl)
 *   --holdout-standalone  Hold-out 상위 단독 원본 JSONL (기본값: results/holdout_v2_sonnet55_standalone.jsonl)
 *   --out                 마크다운 저장 경로(선택, .md 만). RESULTS.md·입력 파일은 덮어쓰기 거부.
 *   --bootstrap-b / --seed  클러스터 부트스트랩 반복 수(기본 10000)·시드(기본 20261210). 같은 시드면 같은 결과.
 *
 * 출력(마크다운)
 *   0) 집계 규칙  1) 채점 현황  2) 채점자 간 일치율(%)·Cohen's kappa(3범주·이진)  3) 불일치 문항 목록
 *   4) A0/A1/A2/A3/B0/B2 군별 사람 기준 잔존 오류율
 *      - 두 채점자 합의/DISAGREE 분포, 낙관·보수 두 경계의 k/n, Wilson 95% 구간(0/n 이면 Rule-of-3 상한 3/n)
 *      - 12개 주제 클러스터 단위 부트스트랩 95% 구간과 클러스터별 오류율 범위(최소~최대)
 *
 * 합의 규칙 (코드 consensusOf 와 출력 0절이 같은 문장을 쓴다)
 *   두 사람이 같은 값 → 그 값. 다른 값 → DISAGREE 로 따로 센다.
 *   낙관 경계 = 두 사람 모두 DEFECTIVE 인 문항만 결함.  보수 경계 = 한 사람이라도 DEFECTIVE 이면 결함.
 *   UNCLEAR 는 결함으로 세지 않고 분모에는 포함한다. 한 명이라도 미채점이면 그 문항은 일치도·오류율에서 제외하고 건수를 드러낸다.
 *
 * html 내보내기 형식 (human_item_eval.html 의 btnExportCsv 핸들러를 코드로 대조한 결과)
 *   열: blindId,factId,raterId,humanVerdict,defectCategory,humanNote,gradedAt / UTF-8 BOM / 줄바꿈 LF /
 *   쉼표·큰따옴표·줄바꿈이 든 칸만 큰따옴표로 감싸고 " 는 "" / 미채점은 humanVerdict=PENDING_HUMAN_BLIND_CHECK, defectCategory 빈 칸.
 *   주의: html 은 결함 분류 라디오만 눌러도 humanVerdict=DEFECTIVE 로 저장하되 gradedAt 은 비워 둔다.
 *   집계기는 그런 행을 DEFECTIVE 로 읽되 경고 목록에 올린다(채점자에게 확인 필요).
 *
 * 검증
 *   node score_human_items.mjs --self-test
 *     공개된 값(Newcombe 1998, 위키백과 kappa 예제 등)과 경계 사례, 군 분모 assert(120/90/89/119/120/61) 를 검증한다.
 *     가상 수치는 화면 검증용일 뿐 RESULTS.md 나 어떤 파일에도 쓰지 않는다. 사람 채점 열은 PENDING_HUMAN_BLIND_CHECK 로 유지된다.
 *
 * 표준 라이브러리만 사용한다.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_KEY = path.join(HERE, 'human_blind_key.json');
const ARM_PIPELINE = 'holdout_v2_haiku_pipeline';
const ARM_STANDALONE = 'holdout_v2_sonnet55_standalone';
const DEFAULT_PIPELINE = path.join(HERE, 'results', `${ARM_PIPELINE}.jsonl`);
const DEFAULT_STANDALONE = path.join(HERE, 'results', `${ARM_STANDALONE}.jsonl`);
const PROTECTED_BASENAMES = ['RESULTS.MD', 'HUMAN_BLIND_KEY.JSON', 'HUMAN_ITEM_EVAL.HTML', 'HUMAN_BLIND_ITEMS.CSV'];

const Z95 = 1.959963984540054;
const VERDICTS = ['VALID', 'DEFECTIVE', 'UNCLEAR'];
const PENDING = 'PENDING_HUMAN_BLIND_CHECK';
const DEFAULT_SEED = 20261210;
const DEFAULT_BOOTSTRAP_B = 10000;
/** RESULTS.md 4-1절 표의 분모. 원본 JSONL 에서 재구성한 군 크기가 이 값과 다르면 집계를 중단한다. */
export const EXPECTED_SIZES = { A0: 120, A1: 90, A2: 89, A3: 119, B0: 120, B2: 61 };

/* ───────────────────────── 통계 ───────────────────────── */

/** Wilson 95% 점수 구간. n=0 이면 null. */
export function wilson(k, n, z = Z95) {
  if (!(n > 0)) return null;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { p, low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

/** Rule-of-3: 관측 0/n 일 때만 의미 있는 95% 상한 3/n (1 초과 시 1). */
export function ruleOf3Upper(k, n) {
  if (!(n > 0) || k !== 0) return null;
  return Math.min(1, 3 / n);
}

/** (a,b) 쌍 목록 → 일치율·Cohen's kappa. */
export function cohenKappa(pairs) {
  const n = pairs.length;
  if (n === 0) return { n: 0, agree: 0, po: NaN, pe: NaN, kappa: NaN };
  let agree = 0;
  const c1 = new Map();
  const c2 = new Map();
  for (const [a, b] of pairs) {
    if (a === b) agree++;
    c1.set(a, (c1.get(a) || 0) + 1);
    c2.set(b, (c2.get(b) || 0) + 1);
  }
  const cats = new Set([...c1.keys(), ...c2.keys()]);
  let pe = 0;
  for (const c of cats) pe += ((c1.get(c) || 0) / n) * ((c2.get(c) || 0) / n);
  const po = agree / n;
  // 우연 일치가 1(두 채점자 모두 한 범주만 사용)이면 kappa 분모가 0 → 완전 일치만 1, 아니면 0
  const kappa = Math.abs(1 - pe) < 1e-12 ? (Math.abs(1 - po) < 1e-12 ? 1 : 0) : (po - pe) / (1 - pe);
  return { n, agree, po, pe, kappa };
}

/** 시드 고정 의사난수(mulberry32, Tommy Ettinger). 0 이상 1 미만. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 정렬된 배열의 q 분위수 (선형 보간, R type 7). */
export function quantileSorted(sorted, q) {
  if (sorted.length === 0) return NaN;
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * 클러스터 단위 부트스트랩(percentile) 95% 구간.
 * clusters: [{n, cons, strict}] — 주제 클러스터마다 (채점 완료 문항 수, 보수 결함 수, 엄격 결함 수).
 * 클러스터를 같은 개수만큼 복원추출하고 합산 비율 Σk/Σn 을 구한다. Σn=0 인 추출은 버리고 skipped 로 센다.
 * 보수·엄격 비율은 같은 추출로 함께 계산한다. 시드가 같으면 결과가 같다.
 */
export function clusterBootstrap(clusters, { B = DEFAULT_BOOTSTRAP_B, seed = DEFAULT_SEED } = {}) {
  const m = clusters.length;
  const totalN = clusters.reduce((s, c) => s + c.n, 0);
  if (m === 0 || totalN === 0) return null;
  const rng = mulberry32(seed);
  const cons = [];
  const strict = [];
  let skipped = 0;
  for (let b = 0; b < B; b++) {
    let n = 0;
    let kc = 0;
    let ks = 0;
    for (let i = 0; i < m; i++) {
      const c = clusters[Math.floor(rng() * m)];
      n += c.n; kc += c.cons; ks += c.strict;
    }
    if (n === 0) { skipped++; continue; }
    cons.push(kc / n);
    strict.push(ks / n);
  }
  const summarize = (arr) => {
    arr.sort((x, y) => x - y);
    return { low: quantileSorted(arr, 0.025), high: quantileSorted(arr, 0.975), mean: arr.reduce((s, x) => s + x, 0) / arr.length };
  };
  return { B, seed, used: cons.length, skipped, clusters: m, cons: summarize(cons), strict: summarize(strict) };
}

const pct = (x, d = 2) => `${(x * 100).toFixed(d)}%`;

export function fmtRate(k, n) {
  if (!(n > 0)) return 'n=0 (계산 불가)';
  const w = wilson(k, n);
  let s = `${k}/${n} = ${pct(k / n)} (Wilson ${pct(w.low)}~${pct(w.high)}`;
  const r3 = ruleOf3Upper(k, n);
  if (r3 !== null) s += `, Rule-of-3 상한 3/${n} = ${pct(r3)}`;
  return s + ')';
}

/* ───────────────────────── CSV / JSONL 입력 ───────────────────────── */

/** RFC4180 수준 CSV 파서 → {header, rows(배열의 배열)}. BOM·따옴표·따옴표 안 쉼표/줄바꿈·CRLF 처리. */
export function parseCsvTable(text) {
  const src = text.replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQ = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQ) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else inQ = false;
      } else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  if (rows.length === 0) return { header: [], rows: [] };
  return { header: rows[0].map((h) => h.trim()), rows: rows.slice(1) };
}

/** 헤더 이름 → 값 객체 배열. */
export function parseCsv(text) {
  const { header, rows } = parseCsvTable(text);
  return rows.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const findHeader = (header, prefix) => header.find((h) => h === prefix || h.startsWith(`${prefix}(`));

/**
 * 채점자 CSV 본문 → {grades: Map(blindId → {verdict|'', category, note}), raterIds, missingRows, implicitDefective, rowCount}
 *  - humanVerdict 가 PENDING_HUMAN_BLIND_CHECK 이거나 빈 칸이면 미채점.
 *  - 키에 없는 blindId, 중복 blindId, 알 수 없는 판정 값, blindId/humanVerdict 열 누락, 빈 CSV 는 오류.
 *  - 키에는 있으나 CSV 에 없는 blindId 는 missingRows 로 센다(미채점 취급).
 */
export function parseRaterCsvText(text, keyItems, label = 'CSV') {
  const { header, rows } = parseCsvTable(text);
  if (header.length === 0) throw new Error(`빈 CSV 입니다: ${label}`);
  const hId = findHeader(header, 'blindId');
  const hVerdict = findHeader(header, 'humanVerdict');
  if (!hId) throw new Error(`blindId 열이 없습니다: ${label}`);
  if (!hVerdict) throw new Error(`humanVerdict 열이 없습니다: ${label} (채점자 CSV 가 맞는지 확인하세요)`);
  if (rows.length === 0) throw new Error(`채점 행이 없습니다: ${label}`);
  const col = (prefix) => header.findIndex((h) => h === prefix || h.startsWith(`${prefix}(`));
  const iId = col('blindId');
  const iVerdict = col('humanVerdict');
  const iRater = col('raterId');
  const iCat = col('defectCategory');
  const iNote = col('humanNote');
  const iAt = col('gradedAt');
  const cellAt = (r, i) => (i < 0 ? '' : (r[i] ?? '').trim());

  const grades = new Map();
  const raterIds = new Set();
  const implicitDefective = [];
  for (const r of rows) {
    const id = cellAt(r, iId);
    if (!id) throw new Error(`blindId 가 빈 행이 있습니다: ${label}`);
    if (!Object.hasOwn(keyItems, id)) throw new Error(`키 파일에 없는 blindId: ${id} (${label})`);
    if (grades.has(id)) throw new Error(`중복 blindId: ${id} (${label})`);
    const rid = cellAt(r, iRater);
    if (rid) raterIds.add(rid);
    const v = cellAt(r, iVerdict).toUpperCase();
    let verdict = '';
    if (VERDICTS.includes(v)) verdict = v;
    else if (v !== '' && v !== PENDING) throw new Error(`알 수 없는 humanVerdict "${v}" (${id}, ${label})`);
    // html 은 결함 분류 라디오만 눌러도 DEFECTIVE 로 저장하고 gradedAt 은 비워 둔다.
    if (verdict && iAt >= 0 && cellAt(r, iAt) === '') implicitDefective.push(id);
    grades.set(id, { verdict, category: cellAt(r, iCat).toUpperCase(), note: cellAt(r, iNote) });
  }
  const missingRows = Object.keys(keyItems).filter((id) => !grades.has(id)).length;
  return { grades, raterIds: [...raterIds], missingRows, implicitDefective, rowCount: rows.length };
}

export function loadRaterCsv(csvPath, keyItems) {
  return parseRaterCsvText(fs.readFileSync(csvPath, 'utf8'), keyItems, csvPath);
}

export function loadJsonl(p) {
  return fs.readFileSync(p, 'utf8').trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
}

/* ───────────────────────── 군(arm) 분류 ───────────────────────── */

export const GROUPS = [
  { id: 'A0', label: '경량 단독 (Haiku 1차 시도 전체)' },
  { id: 'A1', label: '+1차 코드 규칙 7종 (무재시도, 1차 시도 중 규칙 통과)' },
  { id: 'A2', label: '+2차 이종 LLM 심판 (무재시도, 1차 시도 중 규칙·심판 통과)' },
  { id: 'A3', label: '+자동 재생성 (최종 승인 시도, 폐기 제외)' },
  { id: 'B0', label: '상위 단독 (Sonnet-5-5 전체)' },
  { id: 'B2', label: '상위 +1차 규칙 +2차 심판 (규칙·심판 통과)' },
];

const ACCEPTED = new Set(['PASSED', 'RETRIED_PASSED']);

/**
 * 원본 JSONL 에서 군별 (requestId, attemptNo) 목록을 만든다.
 * 반환: {A0:[{arm, requestId, attemptNo}], ...}
 */
export function classifyGroups(pipelineRecs, standaloneRecs) {
  const g = Object.fromEntries(GROUPS.map((x) => [x.id, []]));
  for (const rec of pipelineRecs) {
    const a1 = rec.attempts[0];
    const ref1 = { arm: ARM_PIPELINE, requestId: rec.requestId, attemptNo: a1.attemptNo };
    g.A0.push(ref1);
    if (a1.ruleResult?.passed) {
      g.A1.push(ref1);
      if (a1.crossResult?.status === 'PASSED') g.A2.push(ref1);
    }
    if (ACCEPTED.has(rec.finalAction)) {
      const last = rec.attempts[rec.attempts.length - 1];
      g.A3.push({ arm: ARM_PIPELINE, requestId: rec.requestId, attemptNo: last.attemptNo });
    }
  }
  for (const rec of standaloneRecs) {
    const a1 = rec.attempts[0];
    const ref1 = { arm: ARM_STANDALONE, requestId: rec.requestId, attemptNo: a1.attemptNo };
    g.B0.push(ref1);
    if (a1.ruleResult?.passed && a1.crossResult?.status === 'PASSED') g.B2.push(ref1);
  }
  return g;
}

/**
 * 키 파일의 필드(arm·isFirstAttempt·isFinalAttempt·rulePassed·crossStatus·finalAction)만으로 군별 blindId 집합을 다시 만든다.
 * classifyGroups(JSONL 기준)와 독립된 두 번째 경로이며, 둘이 어긋나면 집계를 중단한다.
 */
export function groupsFromKey(keyItems) {
  const g = Object.fromEntries(GROUPS.map((x) => [x.id, new Set()]));
  for (const [id, k] of Object.entries(keyItems)) {
    const pass2 = k.rulePassed === true && k.crossStatus === 'PASSED';
    if (k.arm === ARM_PIPELINE) {
      if (k.isFirstAttempt) {
        g.A0.add(id);
        if (k.rulePassed === true) g.A1.add(id);
        if (pass2) g.A2.add(id);
      }
      if (k.isFinalAttempt && ACCEPTED.has(k.finalAction)) g.A3.add(id);
    } else if (k.arm === ARM_STANDALONE && k.isFirstAttempt) {
      g.B0.add(id);
      if (pass2) g.B2.add(id);
    }
  }
  return g;
}

/** 키 항목을 (arm|requestId|attemptNo) → blindId 로 색인하고, JSONL 과 키의 규칙 판정이 일치하는지 점검한다. */
export function indexKey(keyItems, pipelineRecs, standaloneRecs) {
  const idx = new Map();
  for (const [blindId, k] of Object.entries(keyItems)) {
    const s = `${k.arm}|${k.requestId}|${k.attemptNo}`;
    if (idx.has(s)) throw new Error(`키 파일에 같은 시도가 중복됨: ${s}`);
    idx.set(s, blindId);
  }
  const problems = [];
  for (const [arm, recs] of [[ARM_PIPELINE, pipelineRecs], [ARM_STANDALONE, standaloneRecs]]) {
    for (const rec of recs) {
      for (const att of rec.attempts) {
        const id = idx.get(`${arm}|${rec.requestId}|${att.attemptNo}`);
        if (!id) continue; // 후보 문항이 없어 블라인드 시트에서 제외된 시도 (build_human_eval.mjs 동일 규칙)
        const k = keyItems[id];
        const rp = att.ruleResult?.passed ?? false;
        const cs = att.crossResult?.status ?? 'SKIPPED';
        if (k.rulePassed !== rp || k.crossStatus !== cs || k.finalAction !== rec.finalAction) {
          problems.push(`${id}: 키(rule=${k.rulePassed}, cross=${k.crossStatus}, final=${k.finalAction}) ≠ JSONL(rule=${rp}, cross=${cs}, final=${rec.finalAction})`);
        }
      }
    }
  }
  return { idx, problems };
}

/** JSONL 기준 군(classifyGroups)과 키 기준 군(groupsFromKey)이 같은 blindId 집합인지 비교한다. 다르면 설명 문자열 배열을 돌려준다. */
export function crossCheckGroups(groups, idx, keyItems) {
  const fromKey = groupsFromKey(keyItems);
  const problems = [];
  for (const { id } of GROUPS) {
    const a = new Set();
    for (const ref of groups[id]) {
      const b = idx.get(`${ref.arm}|${ref.requestId}|${ref.attemptNo}`);
      if (b) a.add(b);
    }
    const onlyJsonl = [...a].filter((x) => !fromKey[id].has(x));
    const onlyKey = [...fromKey[id]].filter((x) => !a.has(x));
    if (onlyJsonl.length || onlyKey.length) {
      problems.push(`${id}: JSONL 에만 ${onlyJsonl.length}건(${onlyJsonl.slice(0, 3).join(',')}), 키에만 ${onlyKey.length}건(${onlyKey.slice(0, 3).join(',')})`);
    }
  }
  return problems;
}

/** 군 크기가 RESULTS.md 4-1절 분모와 같은지 검사. 다르면 오류를 던진다. */
export function assertGroupSizes(groups, expected = EXPECTED_SIZES) {
  const sizes = Object.fromEntries(GROUPS.map(({ id }) => [id, groups[id].length]));
  const bad = GROUPS.filter(({ id }) => sizes[id] !== expected[id]).map(({ id }) => `${id}: 재구성 ${sizes[id]} ≠ RESULTS.md ${expected[id]}`);
  if (bad.length) throw new Error(`군 분모가 RESULTS.md 4-1절과 다릅니다 → ${bad.join(' / ')}`);
  return sizes;
}

/* ───────────────────────── 집계 ───────────────────────── */

/** 한 문항의 두 채점자 판정 → 합의 상태. 한 명이라도 미채점이면 null. */
export function consensusOf(v1, v2) {
  if (!v1 || !v2) return null;
  const agree = v1 === v2;
  return {
    agree,
    value: agree ? v1 : 'DISAGREE',
    hasDefective: v1 === 'DEFECTIVE' || v2 === 'DEFECTIVE', // 보수 경계에서 결함
    bothDefective: v1 === 'DEFECTIVE' && v2 === 'DEFECTIVE', // 낙관 경계에서 결함
    anyUnclear: v1 === 'UNCLEAR' || v2 === 'UNCLEAR',
  };
}

export function aggregate({ keyItems, rater1, rater2, groups, idx, bootstrap = {} }) {
  const ids = Object.keys(keyItems);
  const v = (r, id) => r.get(id)?.verdict || '';
  const graded1 = ids.filter((id) => v(rater1, id)).length;
  const graded2 = ids.filter((id) => v(rater2, id)).length;
  const both = ids.filter((id) => v(rater1, id) && v(rater2, id));

  const triple = both.map((id) => [v(rater1, id), v(rater2, id)]);
  const binary = both.map((id) => [v(rater1, id) === 'DEFECTIVE' ? 'D' : 'N', v(rater2, id) === 'DEFECTIVE' ? 'D' : 'N']);
  const agreement = { ids: both, three: cohenKappa(triple), binary: cohenKappa(binary) };
  // 판정 값 분포 (채점자별)
  const dist = (r) => Object.fromEntries(VERDICTS.map((x) => [x, ids.filter((id) => v(r, id) === x).length]));

  const catOf = (r, id) => (v(r, id) === 'DEFECTIVE' ? (r.get(id)?.category || '') : '');
  const disagreements = both
    .filter((id) => v(rater1, id) !== v(rater2, id))
    .map((id) => ({
      blindId: id,
      factId: keyItems[id].factId,
      clusterId: keyItems[id].clusterId,
      arm: keyItems[id].arm,
      attemptNo: keyItems[id].attemptNo,
      r1: v(rater1, id),
      r1Cat: catOf(rater1, id),
      r2: v(rater2, id),
      r2Cat: catOf(rater2, id),
    }));

  const clusterIds = [...new Set(ids.map((id) => keyItems[id].clusterId || 'UNKNOWN'))].sort();

  const rows = GROUPS.map(({ id: gid, label }) => {
    const refs = groups[gid];
    const r = {
      gid, label, definedN: refs.length, total: 0, missingKey: 0, graded: 0,
      cons: 0, strict: 0, unclear: 0,
      agreeValid: 0, agreeDefective: 0, agreeUnclear: 0, disagreeWithD: 0, disagreeNoD: 0,
      clusters: new Map(clusterIds.map((c) => [c, { clusterId: c, n: 0, cons: 0, strict: 0 }])),
    };
    for (const ref of refs) {
      const blindId = idx.get(`${ref.arm}|${ref.requestId}|${ref.attemptNo}`);
      if (!blindId) { r.missingKey++; continue; }
      r.total++;
      const c = consensusOf(v(rater1, blindId), v(rater2, blindId));
      if (!c) continue;
      r.graded++;
      const cl = r.clusters.get(keyItems[blindId].clusterId || 'UNKNOWN');
      cl.n++;
      if (c.hasDefective) { r.cons++; cl.cons++; }
      if (c.bothDefective) { r.strict++; cl.strict++; }
      if (c.anyUnclear) r.unclear++;
      if (c.agree) {
        if (c.value === 'VALID') r.agreeValid++;
        else if (c.value === 'DEFECTIVE') r.agreeDefective++;
        else r.agreeUnclear++;
      } else if (c.hasDefective) r.disagreeWithD++;
      else r.disagreeNoD++;
    }
    const cl = [...r.clusters.values()];
    r.clusterList = cl;
    const nonEmpty = cl.filter((x) => x.n > 0);
    const range = (key) => {
      if (nonEmpty.length === 0) return null;
      const rates = nonEmpty.map((x) => x[key] / x.n);
      return { min: Math.min(...rates), max: Math.max(...rates), m: nonEmpty.length };
    };
    r.range = { cons: range('cons'), strict: range('strict') };
    r.boot = clusterBootstrap(cl, bootstrap);
    return r;
  });

  return {
    graded1, graded2, bothGraded: both.length, totalItems: ids.length,
    dist1: dist(rater1), dist2: dist(rater2),
    agreement, disagreements, rows, clusterIds,
  };
}

/* ───────────────────────── 마크다운 ───────────────────────── */

const RULE_LINES = [
  '**합의**: 두 채점자가 같은 값을 고르면 그 값을 합의로 한다. 값이 다르면 `DISAGREE` 로 따로 센다(표 4-1).',
  '**낙관 경계**: 두 사람 모두 `DEFECTIVE` 인 문항만 결함으로 센다. **보수 경계**: 한 사람이라도 `DEFECTIVE` 이면 결함으로 센다. 실제 오류율은 두 경계 사이에 있다고 읽는다(표 4-2).',
  '`UNCLEAR` 는 결함으로 세지 않고 분모에는 포함한다. 한 사람이라도 `UNCLEAR` 를 고른 문항 수는 따로 적는다.',
  '두 채점자 중 한 명이라도 채점하지 않은 문항은 일치도와 오류율에서 제외하고, 제외 건수는 `채점 완료/대상` 열에 드러낸다.',
  '오류율 = 결함 `k` / 채점 완료 `n`. 구간은 Wilson 95% 점수 구간이며, 관측 `0/n` 이면 Rule-of-3 상한 `3/n` 을 함께 적는다(“오류 0% 보장”이 아니다).',
  '클러스터 부트스트랩: 12개 주제 클러스터를 복원추출(같은 시드면 같은 결과)해 합산 비율을 반복 계산하고 2.5~97.5 백분위수를 95% 구간으로 쓴다. 클러스터 단위 상관(같은 주제의 문항은 닮는다)을 반영하려는 것이다(표 4-3).',
];

const cell = (x) => (x === null || x === undefined || x === '' ? '-' : x);
const rg = (r) => (r ? `${pct(r.min, 1)}~${pct(r.max, 1)} (${r.m}개)` : 'n=0');
const bs = (ci) => (ci ? `${pct(ci.low)}~${pct(ci.high)}${ci.high === 0 ? ' †' : ''}` : 'n=0');

export function renderMarkdown(res, meta) {
  const L = [];
  L.push('# 사람 2인 블라인드 채점 집계 (Hold-out 271문항)');
  L.push('');
  L.push(`- 채점자 파일: \`${meta.rater1Name}\` × \`${meta.rater2Name}\``);
  L.push(`- 군 분류 근거: Hold-out 원본 JSONL (\`${ARM_PIPELINE}.jsonl\`, \`${ARM_STANDALONE}.jsonl\`) + 키 파일 이중 대조`);
  if (meta.sizeCheck) L.push(`- 군 분모 검증: ${meta.sizeCheck}`);
  L.push('');
  L.push('## 0. 집계 규칙');
  L.push('');
  for (const line of RULE_LINES) L.push(`- ${line}`);
  L.push('');

  L.push('## 1. 채점 현황');
  L.push('');
  L.push('| 항목 | 값 |');
  L.push('|---|---:|');
  L.push(`| 전체 블라인드 문항 | ${res.totalItems} |`);
  L.push(`| 채점자 1 채점 완료 (VALID ${res.dist1.VALID} / DEFECTIVE ${res.dist1.DEFECTIVE} / UNCLEAR ${res.dist1.UNCLEAR}) | ${res.graded1} |`);
  L.push(`| 채점자 2 채점 완료 (VALID ${res.dist2.VALID} / DEFECTIVE ${res.dist2.DEFECTIVE} / UNCLEAR ${res.dist2.UNCLEAR}) | ${res.graded2} |`);
  L.push(`| 두 채점자 모두 완료 (집계 대상) | ${res.bothGraded} |`);
  if (res.bothGraded < res.totalItems) {
    L.push('');
    L.push(`> 주의: 두 채점자 모두 채점하지 않은 문항 ${res.totalItems - res.bothGraded}건은 일치율과 오류율에서 제외되었습니다. 제외된 문항은 군별 표의 \`채점 완료/대상\` 열에 드러납니다.`);
  }
  for (const w of meta.warnings || []) {
    L.push('');
    L.push(`> 주의: ${w}`);
  }
  L.push('');

  L.push("## 2. 채점자 간 일치도");
  L.push('');
  if (res.bothGraded === 0) {
    L.push(`> 두 채점자가 모두 채점한 문항이 없어 일치도는 \`${PENDING}\` 상태입니다.`);
  } else {
    const t = res.agreement.three;
    const b = res.agreement.binary;
    L.push("| 비교 기준 | 문항 수 | 일치 | 단순 일치율 | Cohen's kappa |");
    L.push('|---|---:|---:|---:|---:|');
    L.push(`| 3범주 (VALID / DEFECTIVE / UNCLEAR) | ${t.n} | ${t.agree} | ${pct(t.po, 1)} | ${t.kappa.toFixed(4)} |`);
    L.push(`| 이진 (DEFECTIVE 여부) | ${b.n} | ${b.agree} | ${pct(b.po, 1)} | ${b.kappa.toFixed(4)} |`);
  }
  L.push('');

  L.push(`## 3. 불일치 문항 (${res.disagreements.length}건)`);
  L.push('');
  if (res.disagreements.length === 0) {
    L.push(res.bothGraded === 0 ? '채점 결과가 없어 목록이 비어 있습니다.' : '불일치 문항 없음.');
  } else {
    L.push('| blindId | factId | 클러스터 | 시도 | 채점자 1 | 채점자 2 |');
    L.push('|---|---|---|---:|---|---|');
    for (const d of res.disagreements) {
      const a = d.r1 + (d.r1Cat && d.r1Cat !== 'NONE' ? ` (${d.r1Cat})` : '');
      const bb = d.r2 + (d.r2Cat && d.r2Cat !== 'NONE' ? ` (${d.r2Cat})` : '');
      L.push(`| ${d.blindId} | ${d.factId} | ${cell(d.clusterId)} | ${d.attemptNo} | ${a} | ${bb} |`);
    }
  }
  L.push('');

  L.push('## 4. 군별 사람 기준 잔존 오류율');
  L.push('');
  if (res.bothGraded === 0) {
    L.push('| 군 | 사람 블라인드 오류율 |');
    L.push('|---|---|');
    for (const r of res.rows) L.push(`| ${r.gid}. ${r.label} | \`${PENDING}\` |`);
    L.push('');
    return L.join('\n');
  }

  L.push('### 4-1. 두 채점자 합의 / DISAGREE 분포');
  L.push('');
  L.push('| 군 | 채점 완료/대상 | 합의 VALID | 합의 DEFECTIVE | 합의 UNCLEAR | DISAGREE (한 명이 DEFECTIVE) | DISAGREE (DEFECTIVE 없음) | UNCLEAR 포함 문항 |');
  L.push('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const r of res.rows) {
    L.push(`| **${r.gid}**. ${r.label} | ${r.graded}/${r.total} | ${r.agreeValid} | ${r.agreeDefective} | ${r.agreeUnclear} | ${r.disagreeWithD} | ${r.disagreeNoD} | ${r.unclear} |`);
  }
  L.push('');
  L.push('### 4-2. 오류율 (낙관·보수 두 경계, Wilson 95% 구간)');
  L.push('');
  L.push('| 군 | 채점 완료/대상 | 낙관 경계 (두 명 모두 DEFECTIVE) | 보수 경계 (한 명이라도 DEFECTIVE) |');
  L.push('|---|---:|---|---|');
  for (const r of res.rows) {
    L.push(`| **${r.gid}**. ${r.label} | ${r.graded}/${r.total} | ${fmtRate(r.strict, r.graded)} | ${fmtRate(r.cons, r.graded)} |`);
  }
  const notes = res.rows.filter((r) => r.missingKey > 0 || r.total !== r.definedN);
  for (const r of notes) {
    L.push('');
    L.push(`> ${r.gid}: JSONL 정의상 ${r.definedN}건이나 블라인드 시트에 ${r.total}건만 있음 (후보 문항이 없는 시도 ${r.missingKey}건 제외).`);
  }
  L.push('');

  const b0 = res.rows.find((r) => r.boot)?.boot;
  L.push(`### 4-3. 12개 주제 클러스터 기준 구간 (부트스트랩 ${b0 ? b0.B : DEFAULT_BOOTSTRAP_B}회, 시드 ${b0 ? b0.seed : DEFAULT_SEED})`);
  L.push('');
  L.push('| 군 | 낙관 경계 부트스트랩 95% | 보수 경계 부트스트랩 95% | 클러스터별 오류율 범위 (낙관) | 클러스터별 오류율 범위 (보수) |');
  L.push('|---|---|---|---|---|');
  for (const r of res.rows) {
    L.push(`| **${r.gid}** | ${bs(r.boot?.strict)} | ${bs(r.boot?.cons)} | ${rg(r.range.strict)} | ${rg(r.range.cons)} |`);
  }
  L.push('');
  L.push('> 범위 열의 `(m개)` 는 채점 완료 문항이 1건 이상인 클러스터 수입니다. 클러스터당 문항이 적어(군당 약 5~10건) 클러스터별 비율은 변동이 큽니다.');
  L.push('> `†` 는 모든 복원추출에서 결함이 0건이라 구간이 0 으로 붕괴한 경우입니다. 이때는 4-2 의 Wilson 상한과 Rule-of-3 상한을 기준으로 읽습니다.');
  L.push('');

  L.push('### 4-4. 클러스터별 결함 수 (보수 경계 k/n, 괄호는 낙관 경계 k)');
  L.push('');
  L.push(`| 클러스터 | ${res.rows.map((r) => r.gid).join(' | ')} |`);
  L.push(`|---|${res.rows.map(() => '---:').join('|')}|`);
  for (const cid of res.clusterIds) {
    const cells = res.rows.map((r) => {
      const c = r.clusters.get(cid);
      return c.n === 0 ? '-' : `${c.cons}/${c.n} (${c.strict})`;
    });
    L.push(`| ${cid} | ${cells.join(' | ')} |`);
  }
  L.push('');
  return L.join('\n');
}

/* ───────────────────────── 실행(입출력) ───────────────────────── */

/** --out 이 보호 대상(RESULTS.md·키·html·원본 CSV·입력 파일)이거나 .md 가 아니면 오류. */
export function assertSafeOut(out, protectedPaths = []) {
  const abs = path.resolve(out);
  if (PROTECTED_BASENAMES.includes(path.basename(abs).toUpperCase())) {
    throw new Error(`${path.basename(abs)} 는 이 도구가 덮어쓰지 않습니다. 다른 파일 이름을 지정하세요.`);
  }
  if (path.extname(abs).toLowerCase() !== '.md') throw new Error('--out 은 .md 파일만 허용합니다.');
  // 심볼릭 링크로 RESULTS.md 등을 가리키는 경우까지 막는다.
  let real = abs;
  try { real = fs.realpathSync(abs); } catch { /* 아직 없는 파일 */ }
  if (PROTECTED_BASENAMES.includes(path.basename(real).toUpperCase())) {
    throw new Error(`${path.basename(real)} 를 가리키는 경로에는 쓰지 않습니다.`);
  }
  const prot = new Set(protectedPaths.filter(Boolean).map((p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } }));
  if (prot.has(real) || prot.has(abs)) throw new Error(`입력 파일을 덮어쓸 수 없습니다: ${out}`);
  return abs;
}

/** 옵션 → 집계. 출력·저장은 하지 않고 {md, res, warnings} 를 돌려준다. */
export function runScore(opts) {
  if (!opts.rater1 || !opts.rater2) throw new Error('--rater1 과 --rater2 가 모두 필요합니다.');
  const keyPath = opts.key || DEFAULT_KEY;
  const pipePath = opts.holdoutPipeline || DEFAULT_PIPELINE;
  const standPath = opts.holdoutStandalone || DEFAULT_STANDALONE;
  const outAbs = opts.out ? assertSafeOut(opts.out, [opts.rater1, opts.rater2, keyPath, pipePath, standPath]) : null;
  for (const p of [opts.rater1, opts.rater2]) if (!fs.existsSync(p)) throw new Error(`파일을 찾을 수 없습니다: ${p}`);
  if (fs.realpathSync(opts.rater1) === fs.realpathSync(opts.rater2)) throw new Error('채점자 1·2 에 같은 파일이 지정되었습니다.');

  const key = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
  const pipe = loadJsonl(pipePath);
  const stand = loadJsonl(standPath);
  if (key.totalBlindItems !== undefined && key.totalBlindItems !== Object.keys(key.items).length) {
    throw new Error(`키 파일의 totalBlindItems(${key.totalBlindItems}) 와 실제 항목 수(${Object.keys(key.items).length}) 가 다릅니다.`);
  }
  const { idx, problems } = indexKey(key.items, pipe, stand);
  if (problems.length) throw new Error(`키 파일과 JSONL 이 일치하지 않습니다:\n${problems.slice(0, 10).join('\n')}`);

  const groups = classifyGroups(pipe, stand);
  const crossProblems = crossCheckGroups(groups, idx, key.items);
  if (crossProblems.length) throw new Error(`JSONL 기준 군과 키 기준 군이 다릅니다:\n${crossProblems.join('\n')}`);
  const usingDefaults = !opts.holdoutPipeline && !opts.holdoutStandalone;
  const warnings = [];
  let sizeCheck;
  if (usingDefaults) {
    const sizes = assertGroupSizes(groups);
    sizeCheck = `${GROUPS.map(({ id }) => `${id} ${sizes[id]}`).join(' / ')} (RESULTS.md 4-1절과 일치, JSONL·키 이중 재구성 일치)`;
  } else {
    warnings.push('JSONL 경로를 직접 지정해 RESULTS.md 4-1절 분모(120/90/89/119/120/61) 검증을 건너뛰었습니다.');
  }

  const r1 = loadRaterCsv(opts.rater1, key.items);
  const r2 = loadRaterCsv(opts.rater2, key.items);
  if (r1.raterIds.length && r2.raterIds.length && r1.raterIds.some((x) => r2.raterIds.includes(x))) {
    throw new Error(`두 CSV 의 raterId 가 같습니다 (${r1.raterIds.join(',')}). 서로 다른 채점자의 파일을 넣어야 합니다.`);
  }
  for (const [name, r] of [['채점자 1', r1], ['채점자 2', r2]]) {
    if (r.missingRows > 0) warnings.push(`${name} CSV 에 키 파일의 ${r.missingRows}개 blindId 행이 없습니다(미채점으로 처리).`);
    if (r.implicitDefective.length > 0) {
      warnings.push(`${name} CSV 의 ${r.implicitDefective.length}개 행은 채점 시각(gradedAt)이 비어 있는데 판정이 있습니다. html 에서 판정 버튼 없이 결함 분류만 눌러도 이렇게 저장됩니다. 채점자에게 확인하세요: ${r.implicitDefective.slice(0, 20).join(', ')}${r.implicitDefective.length > 20 ? ' …' : ''}`);
    }
  }

  const bootstrap = {
    B: opts.bootstrapB !== undefined ? Number(opts.bootstrapB) : DEFAULT_BOOTSTRAP_B,
    seed: opts.seed !== undefined ? Number(opts.seed) : DEFAULT_SEED,
  };
  if (!Number.isInteger(bootstrap.B) || bootstrap.B < 100) throw new Error('--bootstrap-b 는 100 이상의 정수여야 합니다.');
  if (!Number.isFinite(bootstrap.seed)) throw new Error('--seed 는 숫자여야 합니다.');
  const res = aggregate({ keyItems: key.items, rater1: r1.grades, rater2: r2.grades, groups, idx, bootstrap });
  const md = renderMarkdown(res, {
    rater1Name: path.basename(opts.rater1), rater2Name: path.basename(opts.rater2), sizeCheck, warnings,
  });
  return { md, res, warnings, outAbs };
}

/* ───────────────────────── 자체 검증 ───────────────────────── */

function near(actual, expected, tol, msg) {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: 기대 ${expected}, 실제 ${actual}`);
}

export function runSelfTest({ log = console.log } = {}) {
  let checks = 0;
  const ok = () => { checks++; };

  // 1) Wilson 구간
  //    - 닫힌 형태: k=0 의 상한 = z²/(n+z²), k=n 의 하한 = n/(n+z²)
  for (const n of [1, 3, 61, 89, 90, 120, 271]) {
    near(wilson(0, n).high, (Z95 * Z95) / (n + Z95 * Z95), 1e-12, `Wilson 0/${n} 상한`);
    near(wilson(0, n).low, 0, 1e-12, `Wilson 0/${n} 하한`);
    near(wilson(n, n).low, n / (n + Z95 * Z95), 1e-12, `Wilson ${n}/${n} 하한`);
    near(wilson(n, n).high, 1, 1e-12, `Wilson ${n}/${n} 상한`);
  }
  ok();
  //    - 공개값: Newcombe RG (1998) Stat Med 17:857-872 Table II — 81/263 → 0.2553~0.3662, 15/148 → 0.0624~0.1605, 0/20 → 0.0000~0.1611, 0/10 → 0.0000~0.2775
  const newcombe = [[81, 263, 0.2553, 0.3662], [15, 148, 0.0624, 0.1605], [0, 20, 0, 0.1611], [0, 10, 0, 0.2775]];
  for (const [k, n, lo, hi] of newcombe) {
    const w = wilson(k, n);
    near(w.low, lo, 5e-5, `Wilson ${k}/${n} 하한`); near(w.high, hi, 5e-5, `Wilson ${k}/${n} 상한`);
  }
  ok();
  //    - 교과서 관용 예: 50/100 → 0.4038~0.5962
  let w = wilson(50, 100);
  near(w.low, 0.4038, 5e-5, 'Wilson 50/100 하한'); near(w.high, 0.5962, 5e-5, 'Wilson 50/100 상한'); ok();
  //    - RESULTS.md 4-1절에 이미 기재된 구간 (3/120 → 0.85~7.09%, 0/89 → 4.14%, 0/120 → 3.10%, 0/61 → 5.92%)
  w = wilson(3, 120);
  assert.equal(pct(w.low), '0.85%'); assert.equal(pct(w.high), '7.09%');
  assert.equal(pct(wilson(0, 89).high), '4.14%');
  assert.equal(pct(wilson(0, 120).high), '3.10%');
  assert.equal(pct(wilson(0, 61).high), '5.92%'); ok();
  //    - 경계: n=0 은 null, 0<=low<=p<=high<=1
  assert.equal(wilson(0, 0), null); assert.equal(wilson(0, -1), null); ok();
  for (const [k, n] of [[0, 1], [1, 1], [1, 271], [270, 271], [135, 271]]) {
    const x = wilson(k, n);
    assert.ok(x.low >= 0 && x.high <= 1 && x.low <= x.p + 1e-12 && x.p <= x.high + 1e-12, `Wilson ${k}/${n} 범위`);
  }
  ok();

  // 2) Rule-of-3
  near(ruleOf3Upper(0, 89), 3 / 89, 1e-15, 'Rule-of-3 0/89');
  assert.equal(pct(ruleOf3Upper(0, 89)), '3.37%');           // RESULTS.md A2 표기
  assert.equal(pct(ruleOf3Upper(0, 120)), '2.50%');          // RESULTS.md B0 표기
  assert.equal(pct(ruleOf3Upper(0, 61)), '4.92%');           // RESULTS.md B2 표기
  assert.equal(ruleOf3Upper(1, 90), null);                    // 0 이 아니면 적용 안 함
  assert.equal(ruleOf3Upper(0, 2), 1);                        // 상한은 1 을 넘지 않음
  assert.equal(ruleOf3Upper(0, 0), null);
  assert.ok(fmtRate(0, 89).includes('Rule-of-3 상한 3/89 = 3.37%'));
  assert.ok(!fmtRate(1, 90).includes('Rule-of-3'));
  assert.ok(fmtRate(0, 0).includes('n=0')); ok();
  assert.ok(fmtRate(5, 5).includes('5/5 = 100.00%') && !fmtRate(5, 5).includes('Rule-of-3')); ok();

  // 3) Cohen's kappa
  //    위키백과 Cohen's kappa 2×2 예시(50명 보조금 심사): 20/5/10/15 → po=0.7, pe=0.5, kappa=0.4
  let k = cohenKappa([...Array(20).fill(['a', 'a']), ...Array(5).fill(['a', 'b']), ...Array(10).fill(['b', 'a']), ...Array(15).fill(['b', 'b'])]);
  near(k.po, 0.7, 1e-12, 'po'); near(k.pe, 0.5, 1e-12, 'pe'); near(k.kappa, 0.4, 1e-12, 'kappa 2x2'); ok();
  //    수계산 벡터: 45/15/5/35 → po=0.80, pe=0.50, kappa=0.60
  k = cohenKappa([...Array(45).fill(['5', '5']), ...Array(15).fill(['5', 'u']), ...Array(5).fill(['u', '5']), ...Array(35).fill(['u', 'u'])]);
  near(k.po, 0.8, 1e-12, 'po'); near(k.pe, 0.5, 1e-12, 'pe'); near(k.kappa, 0.6, 1e-12, 'kappa 45/15/5/35'); ok();
  //    3범주 수계산: 혼동행렬 [[10,2,0],[1,8,1],[0,2,6]] → po=24/30, pe=308/900, kappa=0.69595...
  const m3 = [[10, 2, 0], [1, 8, 1], [0, 2, 6]];
  const cats = ['VALID', 'DEFECTIVE', 'UNCLEAR'];
  const p3 = [];
  m3.forEach((row, i) => row.forEach((c, j) => { for (let t = 0; t < c; t++) p3.push([cats[i], cats[j]]); }));
  k = cohenKappa(p3);
  near(k.po, 24 / 30, 1e-12, 'po 3x3'); near(k.pe, 308 / 900, 1e-12, 'pe 3x3');
  near(k.kappa, (24 / 30 - 308 / 900) / (1 - 308 / 900), 1e-12, 'kappa 3x3'); near(k.kappa, 0.69595, 5e-6, 'kappa 3x3 값'); ok();
  //    경계: 완전 일치 → 1, 완전 반대 → -1, 한 범주만 사용 → 일치 1 / 0, 빈 입력 → NaN, 우연 수준 → 0
  assert.equal(cohenKappa(Array(10).fill(['x', 'x'])).kappa, 1);
  assert.equal(cohenKappa([['a', 'b'], ['b', 'a']]).kappa, -1);
  assert.equal(cohenKappa([['a', 'a'], ['a', 'a'], ['a', 'a']]).kappa, 1);
  assert.equal(cohenKappa([['a', 'a'], ['a', 'a'], ['a', 'a'], ['a', 'a']]).agree, 4);
  assert.ok(Number.isNaN(cohenKappa([]).kappa));
  near(cohenKappa([['a', 'a'], ['a', 'b'], ['b', 'a'], ['b', 'b']]).kappa, 0, 1e-12, '독립 → 0'); ok();

  // 4) 난수·부트스트랩
  //    - 같은 시드 → 같은 수열, 다른 시드 → 다른 수열, 값은 [0,1), 평균 ≈ 0.5
  const ra = mulberry32(7); const rb = mulberry32(7); const rc = mulberry32(8);
  let sum = 0; let same = true; let diff = false;
  for (let i = 0; i < 100000; i++) {
    const a = ra(); const b = rb(); const c = rc();
    if (a !== b) same = false;
    if (a !== c) diff = true;
    assert.ok(a >= 0 && a < 1);
    sum += a;
  }
  assert.ok(same && diff); near(sum / 100000, 0.5, 0.005, 'mulberry32 평균'); ok();
  //    - 분위수(type 7): [1,2,3,4] 의 0.5 → 2.5, 0.25 → 1.75
  assert.equal(quantileSorted([1, 2, 3, 4], 0.5), 2.5); assert.equal(quantileSorted([1, 2, 3, 4], 0.25), 1.75);
  assert.equal(quantileSorted([5], 0.975), 5); assert.ok(Number.isNaN(quantileSorted([], 0.5))); ok();
  //    - 닫힌 형태: 클러스터 (0/10)·(10/10) 두 개 → 합산 비율은 0(25%)·0.5(50%)·1(25%) → 2.5% 분위수 0, 97.5% 분위수 1, 평균 0.5
  let bt = clusterBootstrap([{ n: 10, cons: 0, strict: 0 }, { n: 10, cons: 10, strict: 5 }], { B: 20000, seed: 1 });
  assert.equal(bt.cons.low, 0); assert.equal(bt.cons.high, 1); near(bt.cons.mean, 0.5, 0.01, '부트스트랩 평균 보수'); near(bt.strict.mean, 0.25, 0.01, '부트스트랩 평균 엄격');
  assert.equal(bt.skipped, 0); assert.equal(bt.used, 20000); ok();
  //    - 모든 클러스터 비율이 같으면 구간이 그 비율로 붕괴
  bt = clusterBootstrap(Array.from({ length: 12 }, () => ({ n: 5, cons: 1, strict: 0 })), { B: 500, seed: 3 });
  near(bt.cons.low, 0.2, 1e-12, '동일 비율 하한'); near(bt.cons.high, 0.2, 1e-12, '동일 비율 상한'); assert.equal(bt.strict.high, 0); ok();
  //    - 재현성: 같은 시드 → 같은 구간, 다른 시드 → (거의 확실히) 다른 구간. 빈 입력 → null
  const sample = [{ n: 8, cons: 1, strict: 0 }, { n: 9, cons: 0, strict: 0 }, { n: 7, cons: 3, strict: 1 }, { n: 10, cons: 2, strict: 2 }];
  assert.deepEqual(clusterBootstrap(sample, { B: 2000, seed: 42 }), clusterBootstrap(sample, { B: 2000, seed: 42 }));
  assert.notDeepEqual(clusterBootstrap(sample, { B: 2000, seed: 42 }).cons, clusterBootstrap(sample, { B: 2000, seed: 43 }).cons);
  assert.equal(clusterBootstrap([], {}), null); assert.equal(clusterBootstrap([{ n: 0, cons: 0, strict: 0 }], {}), null); ok();
  //    - 일부 클러스터가 비어 있는 경우(n=0)도 Σn=0 추출만 버리고 계산
  bt = clusterBootstrap([{ n: 0, cons: 0, strict: 0 }, { n: 4, cons: 2, strict: 2 }], { B: 4000, seed: 5 });
  assert.ok(bt.skipped > 0 && bt.skipped + bt.used === 4000); near(bt.cons.low, 0.5, 1e-12, '빈 클러스터 포함 하한'); ok();

  // 5) CSV 파서: BOM·따옴표·쉼표·따옴표 이스케이프·줄바꿈·CRLF·빈 입력
  const rowsCsv = parseCsv('﻿blindId,humanNote,x\r\nB1,"a,b ""q"" \nz",1\r\nB2,,2\r\n');
  assert.equal(rowsCsv.length, 2); assert.equal(rowsCsv[0].humanNote, 'a,b "q" \nz'); assert.equal(rowsCsv[1].x, '2'); ok();
  assert.deepEqual(parseCsvTable(''), { header: [], rows: [] });
  assert.deepEqual(parseCsvTable('﻿'), { header: [], rows: [] });
  assert.deepEqual(parseCsvTable('a,b\n').rows, []);
  assert.equal(parseCsv('a,b\n1').length, 1); assert.equal(parseCsv('a,b\n1')[0].b, ''); ok();
  // html 내보내기와 같은 방식(csvCell)으로 만든 줄을 되읽는다
  const csvCell = (x) => { const s = x == null ? '' : String(x); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const tricky = '메모, "인용" 과\n줄바꿈';
  assert.equal(parseCsv(`a,n\n1,${csvCell(tricky)}\n`)[0].n, tricky); ok();

  // 6) 군 분류·집계 종단 검증 (합성 데이터 — 임시 폴더에만 기록)
  const mkAtt = (n, rulePass, cross) => ({
    attemptNo: n,
    candidate: { questionText: 'q', options: ['a', 'b', 'c'], answerIndex: 0, imageTag: 't' },
    ruleResult: { passed: rulePass },
    crossResult: { status: cross },
  });
  const pipe = [
    { requestId: 'H1', finalAction: 'PASSED', attempts: [mkAtt(1, true, 'PASSED')] },
    { requestId: 'H2', finalAction: 'PASSED', attempts: [mkAtt(1, true, 'PASSED')] },
    { requestId: 'H3', finalAction: 'RETRIED_PASSED', attempts: [mkAtt(1, false, 'SKIPPED'), mkAtt(2, true, 'PASSED')] },
    { requestId: 'H4', finalAction: 'RETRIED_PASSED', attempts: [mkAtt(1, true, 'FAILED'), mkAtt(2, true, 'PASSED')] },
    { requestId: 'H5', finalAction: 'DISCARDED', attempts: [mkAtt(1, false, 'SKIPPED'), mkAtt(2, false, 'SKIPPED')] },
    { requestId: 'H6', finalAction: 'PASSED', attempts: [mkAtt(1, true, 'PASSED')] },
  ];
  const stand = [
    { requestId: 'S1', finalAction: 'PASSED', attempts: [mkAtt(1, true, 'PASSED')] },
    { requestId: 'S2', finalAction: 'PASSED', attempts: [mkAtt(1, true, 'PASSED')] },
    { requestId: 'S3', finalAction: 'DISCARDED', attempts: [mkAtt(1, false, 'SKIPPED')] },
    { requestId: 'S4', finalAction: 'PASSED', attempts: [mkAtt(1, true, 'PASSED')] },
  ];
  const clusterOf = { H1: 'x', H2: 'x', H3: 'y', H4: 'y', H5: 'z', H6: 'z', S1: 'x', S2: 'x', S3: 'y', S4: 'y' };
  // build_human_eval.mjs 와 같은 규칙: 첫 시도 + 마지막 시도
  const keyItems = {};
  let seq = 0;
  const addKey = (arm, rec) => {
    for (const i of new Set([0, rec.attempts.length - 1])) {
      const att = rec.attempts[i];
      keyItems[`BLIND-${String(++seq).padStart(4, '0')}`] = {
        arm, requestId: rec.requestId, factId: `F-${rec.requestId}`, clusterId: clusterOf[rec.requestId], taskType: 'SAFE_ACTION',
        attemptNo: att.attemptNo, isFirstAttempt: att.attemptNo === 1, isFinalAttempt: i === rec.attempts.length - 1,
        rulePassed: att.ruleResult.passed, crossStatus: att.crossResult.status, finalAction: rec.finalAction,
      };
    }
  };
  pipe.forEach((r) => addKey(ARM_PIPELINE, r));
  stand.forEach((r) => addKey(ARM_STANDALONE, r));
  assert.equal(Object.keys(keyItems).length, 13); ok();

  const { idx, problems } = indexKey(keyItems, pipe, stand);
  assert.deepEqual(problems, []); ok();
  const groups = classifyGroups(pipe, stand);
  const sizes = Object.fromEntries(Object.entries(groups).map(([g, a]) => [g, a.length]));
  assert.deepEqual(sizes, { A0: 6, A1: 4, A2: 3, A3: 5, B0: 4, B2: 3 }); ok();
  assert.deepEqual(groups.A3.filter((r) => r.requestId === 'H3'), [{ arm: ARM_PIPELINE, requestId: 'H3', attemptNo: 2 }]); ok();
  assert.deepEqual(crossCheckGroups(groups, idx, keyItems), []);       // JSONL 경로 = 키 경로
  assert.deepEqual(Object.fromEntries(Object.entries(groupsFromKey(keyItems)).map(([g, s]) => [g, s.size])), sizes); ok();
  const tamperedKey = JSON.parse(JSON.stringify(keyItems));
  tamperedKey['BLIND-0001'].isFirstAttempt = false;                     // 키만 바꾸면 두 경로가 어긋난다
  assert.ok(crossCheckGroups(groups, indexKey(tamperedKey, pipe, stand).idx, tamperedKey).length > 0); ok();
  // 군 분모 assert 는 어긋나면 던진다
  assert.throws(() => assertGroupSizes(groups), /군 분모가 RESULTS\.md 4-1절과 다릅니다/);
  assert.deepEqual(assertGroupSizes(groups, sizes), sizes); ok();

  // 키-JSONL 불일치 탐지
  const tampered = JSON.parse(JSON.stringify(keyItems));
  tampered['BLIND-0001'].rulePassed = !tampered['BLIND-0001'].rulePassed;
  assert.equal(indexKey(tampered, pipe, stand).problems.length, 1); ok();
  const dupKey = JSON.parse(JSON.stringify(keyItems));
  dupKey['BLIND-0099'] = { ...dupKey['BLIND-0001'] };
  assert.throws(() => indexKey(dupKey, pipe, stand), /같은 시도가 중복됨/); ok();

  // consensusOf 진리표
  assert.equal(consensusOf('', 'VALID'), null);
  assert.deepEqual(consensusOf('VALID', 'VALID'), { agree: true, value: 'VALID', hasDefective: false, bothDefective: false, anyUnclear: false });
  assert.deepEqual(consensusOf('DEFECTIVE', 'VALID'), { agree: false, value: 'DISAGREE', hasDefective: true, bothDefective: false, anyUnclear: false });
  assert.deepEqual(consensusOf('UNCLEAR', 'DEFECTIVE'), { agree: false, value: 'DISAGREE', hasDefective: true, bothDefective: false, anyUnclear: true });
  assert.deepEqual(consensusOf('DEFECTIVE', 'DEFECTIVE'), { agree: true, value: 'DEFECTIVE', hasDefective: true, bothDefective: true, anyUnclear: false }); ok();

  // 가상 채점 (V=VALID, D=DEFECTIVE, U=UNCLEAR) — 수식 검증 전용
  const byReq = (req, att) => Object.entries(keyItems).find(([, kk]) => kk.requestId === req && kk.attemptNo === att)[0];
  const plan = [
    ['H1', 1, 'V', 'V'], ['H2', 1, 'V', 'V'], ['H3', 1, 'D', 'D'], ['H3', 2, 'V', 'V'],
    ['H4', 1, 'D', 'D'], ['H4', 2, 'V', 'V'], ['H5', 1, 'D', 'D'], ['H5', 2, 'D', 'D'],
    ['H6', 1, 'D', 'V'], ['S1', 1, 'V', 'V'], ['S2', 1, 'D', 'D'], ['S3', 1, 'D', 'D'], ['S4', 1, 'V', 'U'],
  ];
  const full = { V: 'VALID', D: 'DEFECTIVE', U: 'UNCLEAR' };
  const HEADER = 'blindId,factId,raterId,humanVerdict,defectCategory,humanNote,gradedAt';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'score-human-selftest-'));
  try {
    // html 내보내기와 같은 모양(BOM, LF, 미채점=PENDING, 빈 분류) 으로 쓴다
    const raterText = (raterId, col, { skip = new Set(), mutate = (l) => l } = {}) => {
      const lines = [HEADER];
      for (const id of Object.keys(keyItems)) {
        if (skip.has(id)) continue;
        const p = plan.find(([r, a]) => byReq(r, a) === id);
        const verdict = p ? full[p[col]] : PENDING;
        const at = p ? '2026-12-10T00:00:00.000Z' : '';
        lines.push(mutate([id, keyItems[id].factId, raterId, verdict, verdict === 'DEFECTIVE' ? 'AMBIGUOUS' : (verdict === 'VALID' ? 'NONE' : ''), p && p[col] === 'D' ? csvCell('메모, "쉼표"') : '', at].join(',')));
      }
      return '﻿' + lines.join('\n') + '\n';
    };
    const f1 = path.join(tmp, 'r1.csv');
    const f2 = path.join(tmp, 'r2.csv');
    fs.writeFileSync(f1, raterText('RATER_A', 2), 'utf8');
    fs.writeFileSync(f2, raterText('RATER_B', 3), 'utf8');
    const r1 = loadRaterCsv(f1, keyItems);
    const r2 = loadRaterCsv(f2, keyItems);
    assert.deepEqual(r1.raterIds, ['RATER_A']);
    assert.equal(r1.rowCount, 13); assert.equal(r1.missingRows, 0); assert.deepEqual(r1.implicitDefective, []);
    assert.equal(r1.grades.get(byReq('H3', 1)).note, '메모, "쉼표"'); ok();
    const res = aggregate({ keyItems, rater1: r1.grades, rater2: r2.grades, groups, idx, bootstrap: { B: 2000, seed: 9 } });

    // 일치율: 13건 중 불일치 2건(H6, S4) → 11/13
    assert.equal(res.bothGraded, 13);
    assert.equal(res.agreement.three.agree, 11);
    near(res.agreement.three.po * 100, 84.6153846, 1e-6, '3범주 일치율');
    near(res.agreement.three.kappa, 65 / 91, 1e-12, '3범주 kappa (수계산 65/91)');
    near(res.agreement.binary.kappa, 72 / 85, 1e-12, '이진 kappa (수계산 72/85)'); ok();
    assert.deepEqual(res.disagreements.map((d) => [d.blindId, d.r1, d.r2]).sort(), [[byReq('H6', 1), 'DEFECTIVE', 'VALID'], [byReq('S4', 1), 'VALID', 'UNCLEAR']].sort()); ok();
    // html 은 UNCLEAR 도 결함 분류를 채워 저장할 수 있으나, 불일치 표에는 DEFECTIVE 의 분류만 싣는다
    assert.equal(res.disagreements.find((d) => d.blindId === byReq('S4', 1)).r2Cat, ''); ok();

    // 군별 오류율 (수계산) — [군, 대상, 보수 k, 엄격 k, UNCLEAR]
    const expected = { A0: [6, 4, 3, 0], A1: [4, 2, 1, 0], A2: [3, 1, 0, 0], A3: [5, 1, 0, 0], B0: [4, 2, 2, 1], B2: [3, 1, 1, 1] };
    for (const r of res.rows) {
      const [n, cons, strict, unc] = expected[r.gid];
      assert.deepEqual([r.graded, r.cons, r.strict, r.unclear], [n, cons, strict, unc], `군 ${r.gid} 집계`);
      assert.equal(r.graded, r.total);
      // 합의/DISAGREE 분포의 합 = 채점 문항 수, 결함 수와 일관
      assert.equal(r.agreeValid + r.agreeDefective + r.agreeUnclear + r.disagreeWithD + r.disagreeNoD, r.graded);
      assert.equal(r.agreeDefective, r.strict); assert.equal(r.agreeDefective + r.disagreeWithD, r.cons);
    }
    ok();
    // 클러스터별 수계산 (A0: x=H1,H2 → 0/2, y=H3,H4 → 2/2(엄격 2), z=H5,H6 → 2/2(엄격 1))
    const a0 = res.rows.find((r) => r.gid === 'A0');
    assert.deepEqual(a0.clusterList.map((c) => [c.clusterId, c.n, c.cons, c.strict]), [['x', 2, 0, 0], ['y', 2, 2, 2], ['z', 2, 2, 1]]);
    assert.deepEqual(a0.range.cons, { min: 0, max: 1, m: 3 }); assert.deepEqual(a0.range.strict, { min: 0, max: 1, m: 3 });
    // A1: x=H1,H2 → 0/2, y=H4 → 1/1, z=H6 → 1/1
    const a1 = res.rows.find((r) => r.gid === 'A1');
    assert.deepEqual(a1.clusterList.map((c) => [c.n, c.cons]), [[2, 0], [1, 1], [1, 1]]);
    // 클러스터 합 = 군 합
    for (const r of res.rows) {
      assert.equal(r.clusterList.reduce((s, c) => s + c.n, 0), r.graded);
      assert.equal(r.clusterList.reduce((s, c) => s + c.cons, 0), r.cons);
      assert.equal(r.clusterList.reduce((s, c) => s + c.strict, 0), r.strict);
    }
    ok();

    // 마크다운 표: 0/n 셀에 Rule-of-3, 가상 수치를 포함하므로 반드시 임시 문자열로만 검사
    const md = renderMarkdown(res, { rater1Name: 'r1', rater2Name: 'r2' });
    assert.ok(md.includes('0/3 = 0.00% (Wilson 0.00%~56.15%, Rule-of-3 상한 3/3 = 100.00%)'), 'A2 낙관 0/3 표기');
    assert.ok(md.includes('0/5 = 0.00% (Wilson 0.00%~43.45%, Rule-of-3 상한 3/5 = 60.00%)'), 'A3 낙관 0/5 표기');
    assert.ok(md.includes('불일치 문항 (2건)') && md.includes('| 이진 (DEFECTIVE 여부) | 13 | 12 |'));
    assert.ok(md.includes('## 0. 집계 규칙') && md.includes('DISAGREE') && md.includes('낙관 경계') && md.includes('보수 경계'));
    assert.ok(md.includes('### 4-3.') && md.includes('### 4-4.') && md.includes('(3개)')); ok();

    // 미채점 처리: 채점자 2 가 한 문항 미채점이면 그 문항은 군 집계에서 빠진다
    const target = byReq('H1', 1);
    fs.writeFileSync(f2, raterText('RATER_B', 3, { mutate: (l) => (l.startsWith(target + ',') ? l.replace(',VALID,', `,${PENDING},`) : l) }), 'utf8');
    const res2 = aggregate({ keyItems, rater1: r1.grades, rater2: loadRaterCsv(f2, keyItems).grades, groups, idx, bootstrap: { B: 200 } });
    assert.equal(res2.bothGraded, 12);
    assert.equal(res2.rows.find((r) => r.gid === 'A0').graded, 5);
    assert.equal(res2.rows.find((r) => r.gid === 'A0').total, 6); ok();

    // 한 채점자만 채점: 오류율·kappa 는 만들지 않고 PENDING 으로 표시, 채점 현황에는 건수가 남는다
    const onlyOne = parseRaterCsvText(raterText('RATER_B', 3, { mutate: (l) => l.replace(/,(VALID|DEFECTIVE|UNCLEAR),[A-Z_]*,/, `,${PENDING},,`) }), keyItems, 'one');
    const res1 = aggregate({ keyItems, rater1: r1.grades, rater2: onlyOne.grades, groups, idx, bootstrap: { B: 200 } });
    assert.equal(res1.graded1, 13); assert.equal(res1.graded2, 0); assert.equal(res1.bothGraded, 0);
    const md1 = renderMarkdown(res1, { rater1Name: 'a', rater2Name: 'b' });
    assert.ok(md1.includes(PENDING) && !/\d+\/\d+ = /.test(md1) && md1.includes('| 채점자 1 채점 완료 (VALID 6 / DEFECTIVE 7 / UNCLEAR 0) | 13 |')); ok();

    // 아직 채점 전(두 파일 모두 PENDING): 모든 열이 PENDING_HUMAN_BLIND_CHECK 로 출력되고 가상 수치가 섞이지 않는다
    const empty = new Map();
    const resEmpty = aggregate({ keyItems, rater1: empty, rater2: empty, groups, idx });
    const mdEmpty = renderMarkdown(resEmpty, { rater1Name: '-', rater2Name: '-' });
    assert.equal(resEmpty.bothGraded, 0);
    assert.equal((mdEmpty.match(new RegExp(PENDING, 'g')) || []).length >= GROUPS.length, true);
    assert.ok(!/\d+\/\d+ = /.test(mdEmpty)); ok();

    // n=0 군(해당 군 문항이 하나도 채점되지 않음)은 계산 불가로 표기하고 구간을 만들지 않는다
    const onlyH1 = new Map([[byReq('H1', 1), { verdict: 'VALID', category: '', note: '' }]]);
    const resN0 = aggregate({ keyItems, rater1: onlyH1, rater2: onlyH1, groups, idx, bootstrap: { B: 200 } });
    const b0Row = resN0.rows.find((r) => r.gid === 'B0');
    assert.equal(b0Row.graded, 0); assert.equal(b0Row.boot, null);
    const mdN0 = renderMarkdown(resN0, { rater1Name: 'a', rater2Name: 'b' });
    assert.ok(mdN0.includes('n=0 (계산 불가)') && mdN0.includes('| **B0** | n=0 | n=0 | n=0 | n=0 |')); ok();

    // 입력 오류 방어
    const bad = (text, re, label) => assert.throws(() => parseRaterCsvText(text, keyItems, 'bad'), re, label);
    bad('', /빈 CSV/, '0바이트');
    bad('﻿', /빈 CSV/, 'BOM 만');
    bad(`${HEADER}\n`, /채점 행이 없습니다/, '헤더만');
    bad('blindId,factId\nBLIND-0001,F\n', /humanVerdict 열이 없습니다/, '판정 열 없음');
    bad('humanVerdict\nVALID\n', /blindId 열이 없습니다/, '아이디 열 없음');
    bad('blindId,humanVerdict\nBLIND-9999,VALID\n', /키 파일에 없는 blindId/, '알 수 없는 문항 ID');
    bad('blindId,humanVerdict\nBLIND-0001,MAYBE\n', /알 수 없는 humanVerdict/, '알 수 없는 판정');
    bad('blindId,humanVerdict\nBLIND-0001,VALID\nBLIND-0001,VALID\n', /중복 blindId/, '중복 행');
    bad('blindId,humanVerdict\nBLIND-0001,VALID\nBLIND-0001,DEFECTIVE\n', /중복 blindId/, '충돌하는 중복 행');
    bad('blindId,humanVerdict\n,VALID\n', /blindId 가 빈 행/, '빈 ID');
    bad('blindId,humanVerdict\n__proto__,VALID\n', /키 파일에 없는 blindId/, '프로토타입 이름');
    ok();
    // 소문자·공백·human_blind_items.csv 의 긴 헤더 이름도 읽는다
    let t = parseRaterCsvText('blindId,raterId,humanVerdict(VALID|DEFECTIVE|UNCLEAR),defectCategory(NONE|X)\nBLIND-0001,A, defective ,x\n', keyItems, 't');
    assert.equal(t.grades.get('BLIND-0001').verdict, 'DEFECTIVE'); assert.equal(t.grades.get('BLIND-0001').category, 'X');
    assert.equal(t.missingRows, 12); assert.deepEqual(t.implicitDefective, []); ok();   // gradedAt 열이 없으면 암묵 판정 검사를 하지 않는다
    // CRLF + BOM + 빈 줄
    t = parseRaterCsvText('﻿blindId,humanVerdict\r\n\r\nBLIND-0002,VALID\r\n', keyItems, 't');
    assert.equal(t.grades.get('BLIND-0002').verdict, 'VALID'); ok();
    // 판정 버튼 없이 결함 분류만 눌러 저장된 행(gradedAt 빈 칸) 탐지
    t = parseRaterCsvText(`${HEADER}\nBLIND-0001,F,RATER_A,DEFECTIVE,FACT_CONTRADICTION,,\nBLIND-0002,F,RATER_A,VALID,NONE,,2026-12-10T00:00:00.000Z\n`, keyItems, 't');
    assert.deepEqual(t.implicitDefective, ['BLIND-0001']); ok();

    // --out 보호: RESULTS.md·키·html·입력 CSV·비 .md 는 거부 (실제 파일은 건드리지 않는다)
    const base = { rater1: f1, rater2: f2 };
    for (const out of [path.join(tmp, 'RESULTS.md'), path.join(HERE, 'RESULTS.md'), path.join(tmp, 'results.MD'), path.join(HERE, 'human_blind_key.json'), path.join(HERE, 'human_item_eval.html'), path.join(HERE, 'human_blind_items.csv'), f1, path.join(tmp, 'x.txt')]) {
      assert.throws(() => runScore({ ...base, out }), /덮어쓰지 않습니다|입력 파일을 덮어쓸 수 없습니다|\.md 파일만/, `out=${out}`);
    }
    assert.ok(!fs.existsSync(path.join(tmp, 'RESULTS.md')));
    const link = path.join(tmp, 'link.md');
    try {
      fs.symlinkSync(path.join(HERE, 'RESULTS.md'), link);
      assert.throws(() => runScore({ ...base, out: link }), /가리키는 경로에는 쓰지 않습니다/);
    } catch (e) { if (e.code !== 'EPERM' && e.code !== 'EEXIST') throw e; }
    ok();
    // 같은 파일·같은 raterId 거부, 옵션 누락
    assert.throws(() => runScore({ rater1: f1, rater2: f1 }), /같은 파일/);
    assert.throws(() => runScore({ rater1: f1 }), /--rater2/);
    const f2same = path.join(tmp, 'r2same.csv');
    fs.writeFileSync(f2same, raterText('RATER_A', 3), 'utf8');
    assert.throws(() => runScore({ rater1: f1, rater2: f2same }), /raterId 가 같습니다/); ok();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 7) 실제 저장소 파일 구조 정합성 (채점 값은 읽지 않음 — 사람 채점 전이므로 오류율은 만들지 않는다)
  if (fs.existsSync(DEFAULT_KEY) && fs.existsSync(DEFAULT_PIPELINE) && fs.existsSync(DEFAULT_STANDALONE)) {
    const key = JSON.parse(fs.readFileSync(DEFAULT_KEY, 'utf8'));
    const p = loadJsonl(DEFAULT_PIPELINE);
    const s = loadJsonl(DEFAULT_STANDALONE);
    assert.equal(Object.keys(key.items).length, key.totalBlindItems);
    assert.equal(key.totalBlindItems, 271);
    const real = indexKey(key.items, p, s);
    assert.deepEqual(real.problems, [], '실제 키 파일과 JSONL 판정 불일치');
    const g = classifyGroups(p, s);
    // RESULTS.md 4-1절의 분모와 일치해야 한다: A0 120 / A1 90 / A2 89 / A3 119 / B0 120 / B2 61
    const realSizes = assertGroupSizes(g);
    assert.deepEqual(realSizes, { A0: 120, A1: 90, A2: 89, A3: 119, B0: 120, B2: 61 }, 'RESULTS.md 분모와 군 크기 불일치');
    assert.deepEqual(crossCheckGroups(g, real.idx, key.items), [], 'JSONL 기준 군과 키 기준 군 불일치');
    for (const [gid, refs] of Object.entries(g)) {
      const missing = refs.filter((r) => !real.idx.has(`${r.arm}|${r.requestId}|${r.attemptNo}`));
      assert.equal(missing.length, 0, `군 ${gid} 에 블라인드 시트에 없는 시도 ${missing.length}건`);
    }
    const clusters = new Set(Object.values(key.items).map((x) => x.clusterId));
    assert.equal(clusters.size, 12, '주제 클러스터 수');
    // 271 = Hold-out 1차 120 + 재시도 최종 31 + 상위 단독 120
    const armCount = (arm) => Object.values(key.items).filter((x) => x.arm === arm).length;
    assert.equal(armCount(ARM_PIPELINE), 151); assert.equal(armCount(ARM_STANDALONE), 120);
    ok();
  }

  log(`[SELF-TEST PASSED] ${checks}개 검증 묶음 통과 (Wilson·Rule-of-3·Cohen's kappa·부트스트랩·CSV 파서·합의 규칙·군 분류/분모 assert·마크다운 표·입력 오류·--out 보호)`);
  log('※ 위 검증은 공개 값과 가상 채점 벡터로 수식만 확인한 것입니다. 어떤 파일에도 쓰지 않았으며, 실제 RESULTS.md 의 사람 채점 열은 PENDING_HUMAN_BLIND_CHECK 그대로입니다.');
  return checks;
}

/* ───────────────────────── CLI ───────────────────────── */

function parseArgs(argv) {
  const opts = {};
  const valued = ['--rater1', '--rater2', '--key', '--holdout-pipeline', '--holdout-standalone', '--out', '--bootstrap-b', '--seed'];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--self-test') opts.selfTest = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (valued.includes(a)) {
      if (i + 1 >= argv.length) throw new Error(`${a} 값이 없습니다.`);
      opts[a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = argv[++i];
    } else throw new Error(`알 수 없는 옵션: ${a}`);
  }
  return opts;
}

const USAGE = `사용법:
  node score_human_items.mjs --self-test
  node score_human_items.mjs --rater1 human_grades_rater_a.csv --rater2 human_grades_rater_b.csv [--out report.md]
    [--key human_blind_key.json] [--holdout-pipeline <jsonl>] [--holdout-standalone <jsonl>] [--bootstrap-b 10000] [--seed 20261210]`;

export function main(argv, { log = console.log } = {}) {
  const opts = parseArgs(argv);
  if (opts.help) { log(USAGE); return 0; }
  if (opts.selfTest) { runSelfTest({ log }); return 0; }
  if (!opts.rater1 || !opts.rater2) {
    log(USAGE);
    log(`\n현재 공식 상태: 사람 블라인드 오류율·일치율·kappa 는 모두 \`${PENDING}\` 입니다. 채점자 CSV 2개를 넣으면 표가 만들어집니다.`);
    return 0;
  }
  const { md, outAbs } = runScore(opts);
  log(md);
  if (outAbs) {
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    fs.writeFileSync(outAbs, md, 'utf8');
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.error(`오류: ${e.message}`);
    process.exitCode = 1;
  }
}
