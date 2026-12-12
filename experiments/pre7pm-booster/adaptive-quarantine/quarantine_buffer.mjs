// 실시간 생성 이미지용 fail-closed 격리 버퍼 (상태 기계)
// PENDING -> CLEARED | REJECTED | TIMED_OUT
// Node 표준 라이브러리(crypto)만 사용.

import { createHash, createHmac, randomBytes } from 'node:crypto';

export const STATUS = { PENDING: 'PENDING', CLEARED: 'CLEARED', REJECTED: 'REJECTED', TIMED_OUT: 'TIMED_OUT' };
export const CODES = {
  INTEGRITY: 'E_INTEGRITY',
  HAZARD: 'E_HAZARD',
  TEXT: 'E_BROKEN_TEXT',
  COUNT: 'E_OBJECT_COUNT',
  GATE_TIMEOUT: 'E_GATE_TIMEOUT',
  TOTAL_TIMEOUT: 'E_TOTAL_TIMEOUT',
  INTERNAL: 'E_INTERNAL',
};

export class QuarantineError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'QuarantineError';
    this.code = code;
  }
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** PNG/JPEG 헤더에서 크기를 읽는다. 실패하면 null */
export function parseImageInfo(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { format: 'jpeg', height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

// 게이트 정의: 순서대로 실행되며 모두 서명해야 CLEARED
const GATES = [
  {
    name: 'integrity',
    code: CODES.INTEGRITY,
    check(buf, meta) {
      if (!Buffer.isBuffer(buf) || buf.length === 0) return { ok: false, detail: '빈 파일 또는 버퍼가 아님' };
      const info = parseImageInfo(buf);
      if (!info) return { ok: false, detail: '유효한 PNG/JPEG 이미지가 아님' };
      if (!(info.width > 0 && info.height > 0)) return { ok: false, detail: '크기가 0' };
      if (meta.expectedWidth && meta.expectedHeight && (info.width !== meta.expectedWidth || info.height !== meta.expectedHeight)) {
        return { ok: false, detail: `크기 불일치: ${info.width}x${info.height} (기대 ${meta.expectedWidth}x${meta.expectedHeight})` };
      }
      return { ok: true, detail: `${info.format} ${info.width}x${info.height}, ${buf.length}바이트` };
    },
  },
  {
    name: 'hazard',
    code: CODES.HAZARD,
    check(buf, meta) {
      // 시뮬레이션: 고채도 위험 표식 점수(0~1)와 표식 목록
      const s = meta.hazardSaturation ?? 0;
      if (s > 0.85) return { ok: false, detail: `고채도 위험 표식 점수 ${s} > 0.85` };
      if (Array.isArray(meta.hazardMarkers) && meta.hazardMarkers.length > 0) return { ok: false, detail: `위험 표식 감지: ${meta.hazardMarkers.join(',')}` };
      return { ok: true, detail: `위험 표식 없음 (점수 ${s})` };
    },
  },
  {
    name: 'text',
    code: CODES.TEXT,
    check(buf, meta) {
      // 시뮬레이션: OCR 결과 문자열에서 깨진 글자를 찾는다
      const t = meta.detectedText ?? '';
      if (/[�\u0000-\u0008\u000B\u000C\u000E-\u001F□▯]/.test(t) || /[ㄱ-ㅎㅏ-ㅣ]/.test(t)) {
        return { ok: false, detail: '깨진 글자 감지' };
      }
      return { ok: true, detail: '깨진 글자 없음' };
    },
  },
  {
    name: 'objectCount',
    code: CODES.COUNT,
    check(buf, meta) {
      if (meta.expectedObjectCount === undefined) return { ok: true, detail: '기대 개수 미지정 (통과)' };
      if (meta.detectedObjectCount !== meta.expectedObjectCount) {
        return { ok: false, detail: `개수 불일치: 감지 ${meta.detectedObjectCount}, 기대 ${meta.expectedObjectCount}` };
      }
      return { ok: true, detail: `개수 일치 (${meta.expectedObjectCount})` };
    },
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class QuarantineBuffer {
  /**
   * @param {object} o
   * @param {number} o.gateTimeoutMs 게이트별 제한 (기본 500)
   * @param {number} o.totalTimeoutMs 전체 제한 (기본 2000)
   * @param {number} o.fallbackThresholdMs 이 시간(ms)을 넘기면 스냅샷으로 대체 (기본 30)
   * @param {boolean} o.rehearsal 고정 시드 리허설 모드(논리 시계, 실제 대기 없음, 서명 키·ID 결정적)
   * @param {number} o.seed 리허설 시드
   */
  constructor({ gateTimeoutMs = 500, totalTimeoutMs = 2000, fallbackThresholdMs = 30, rehearsal = false, seed = 1 } = {}) {
    this.gateTimeoutMs = gateTimeoutMs;
    this.totalTimeoutMs = totalTimeoutMs;
    this.fallbackThresholdMs = fallbackThresholdMs;
    this.rehearsal = rehearsal;
    this._secret = rehearsal ? createHash('sha256').update(`rehearsal:${seed}`).digest() : randomBytes(32);
    this._seq = 0;
    this._records = new Map();
    this._snapshot = null;
  }

  _hmac(data) {
    return createHmac('sha256', this._secret).update(data).digest('hex');
  }

  /** 사전 검증된 스냅샷 등록. 같은 게이트를 통과해야 한다. */
  async registerSnapshot(buffer, metadata = {}) {
    const res = await this._run(buffer, metadata, `snap-${sha256(buffer).slice(0, 12)}`);
    if (res.status !== STATUS.CLEARED) throw new QuarantineError(`스냅샷이 검증을 통과하지 못했습니다: ${res.rejectionCode}`, res.rejectionCode);
    this._snapshot = { buffer: Buffer.from(buffer), token: res.token, id: `snap-${sha256(buffer).slice(0, 12)}` };
    return { snapshotId: this._snapshot.id };
  }

  listIds() {
    return [...this._records.keys()];
  }

  async submit(imageBuffer, metadata = {}) {
    const seq = ++this._seq;
    const hash = Buffer.isBuffer(imageBuffer) ? sha256(imageBuffer).slice(0, 12) : 'invalid';
    const imageId = `img-${String(seq).padStart(4, '0')}-${hash}`;
    const record = {
      imageId,
      status: STATUS.PENDING,
      buffer: Buffer.isBuffer(imageBuffer) ? Buffer.from(imageBuffer) : null,
      audit: [],
      token: null,
      rejectionCode: null,
      source: 'LIVE',
      finalized: false,
    };
    this._records.set(imageId, record);
    const useFallback = this._snapshot && metadata.disableFallback !== true && Number.isFinite(this.fallbackThresholdMs);

    if (this.rehearsal || !useFallback) {
      const res = await this._run(imageBuffer, metadata, imageId);
      if (useFallback && res.elapsed > this.fallbackThresholdMs) return this._fallback(record, res.elapsed);
      return this._commit(record, res);
    }

    return new Promise((resolve) => {
      const pipe = this._run(imageBuffer, metadata, imageId);
      const timer = setTimeout(() => {
        if (record.finalized) return;
        resolve(this._fallback(record, this.fallbackThresholdMs));
      }, this.fallbackThresholdMs);
      pipe.then((res) => {
        if (record.finalized) {
          record.audit.push({ gate: 'late_live_result', result: 'IGNORED', code: res.rejectionCode, detail: `대체 이후 도착한 실시간 결과(${res.status}) 무시`, elapsedMs: res.elapsed, signature: null });
          return;
        }
        clearTimeout(timer);
        resolve(this._commit(record, res));
      });
    });
  }

  _fallback(record, elapsed) {
    const snap = this._snapshot;
    record.finalized = true;
    record.status = STATUS.CLEARED;
    record.buffer = Buffer.from(snap.buffer);
    record.token = snap.token;
    record.source = 'SNAPSHOT';
    record.audit.push({
      gate: 'fallback', result: 'FALLBACK',
      code: null, detail: `검증 지연 ${elapsed}ms > ${this.fallbackThresholdMs}ms: 사전 검증 스냅샷(${snap.id})으로 대체`,
      elapsedMs: elapsed, signature: snap.token,
    });
    return { status: STATUS.CLEARED, imageId: record.imageId, signatureToken: record.token, usedFallback: true };
  }

  _commit(record, res) {
    record.finalized = true;
    record.status = res.status;
    record.audit = res.trace;
    if (res.status === STATUS.CLEARED) {
      record.token = res.token;
      return { status: STATUS.CLEARED, imageId: record.imageId, signatureToken: res.token, usedFallback: false };
    }
    record.rejectionCode = res.rejectionCode;
    record.buffer = null; // 이미지 폐기, 거절 코드만 노출
    return { status: res.status, imageId: record.imageId, rejectionCode: res.rejectionCode, usedFallback: false };
  }

  /** 검증 파이프라인. 예외가 나면 REJECTED(E_INTERNAL)로 fail-closed */
  async _run(buf, meta, imageId) {
    const trace = [];
    const sigs = [];
    let elapsed = 0;
    const hash = Buffer.isBuffer(buf) ? sha256(buf) : 'invalid';
    const delays = meta.simulatedDelayMs ?? {};
    const finish = (status, code) => {
      const done = new Set(trace.map((t) => t.gate));
      for (const g of [...GATES.map((x) => x.name), 'timeout']) {
        if (!done.has(g)) trace.push({ gate: g, result: 'SKIPPED', code: null, detail: '이전 게이트 실패로 건너뜀', elapsedMs: 0, signature: null });
      }
      return { status, rejectionCode: code, trace, elapsed, token: null };
    };
    try {
      for (const g of GATES) {
        const remaining = this.totalTimeoutMs - elapsed;
        const limit = Math.min(this.gateTimeoutMs, remaining);
        const cost = delays[g.name] ?? 0;
        if (limit <= 0) {
          trace.push({ gate: g.name, result: 'TIMEOUT', code: CODES.TOTAL_TIMEOUT, detail: `전체 제한 ${this.totalTimeoutMs}ms 소진`, elapsedMs: 0, signature: null });
          return finish(STATUS.TIMED_OUT, CODES.TOTAL_TIMEOUT);
        }
        const totalLimited = remaining < this.gateTimeoutMs;
        let timedOut = false;
        let spent;
        let out;
        if (this.rehearsal) {
          timedOut = cost > limit;
          spent = Math.min(cost, limit);
          if (!timedOut) out = g.check(buf, meta);
        } else {
          const t0 = performance.now();
          let timer;
          const timeout = new Promise((r) => { timer = setTimeout(() => r('TIMEOUT'), limit); });
          const work = (async () => { if (cost > 0) await sleep(cost); return g.check(buf, meta); })();
          const r = await Promise.race([work, timeout]);
          clearTimeout(timer);
          spent = Math.round(performance.now() - t0);
          if (r === 'TIMEOUT') timedOut = true; else out = r;
        }
        elapsed += spent;
        if (timedOut) {
          const code = totalLimited ? CODES.TOTAL_TIMEOUT : CODES.GATE_TIMEOUT;
          trace.push({ gate: g.name, result: 'TIMEOUT', code, detail: `${limit}ms 초과`, elapsedMs: spent, signature: null });
          return finish(STATUS.TIMED_OUT, code);
        }
        if (!out.ok) {
          trace.push({ gate: g.name, result: 'FAIL', code: g.code, detail: out.detail, elapsedMs: spent, signature: null });
          return finish(STATUS.REJECTED, g.code);
        }
        const sig = this._hmac(`${imageId}|${g.name}|${hash}`);
        sigs.push(sig);
        trace.push({ gate: g.name, result: 'PASS', code: null, detail: out.detail, elapsedMs: spent, signature: sig });
      }
      // 5번째 게이트: 전체 제한 시간 내 완료 확인
      if (elapsed > this.totalTimeoutMs) {
        trace.push({ gate: 'timeout', result: 'TIMEOUT', code: CODES.TOTAL_TIMEOUT, detail: `총 ${elapsed}ms > ${this.totalTimeoutMs}ms`, elapsedMs: elapsed, signature: null });
        return finish(STATUS.TIMED_OUT, CODES.TOTAL_TIMEOUT);
      }
      const tsig = this._hmac(`${imageId}|timeout|${hash}`);
      sigs.push(tsig);
      trace.push({ gate: 'timeout', result: 'PASS', code: null, detail: `총 ${elapsed}ms <= ${this.totalTimeoutMs}ms`, elapsedMs: elapsed, signature: tsig });
      const token = this._hmac(`${imageId}|${sigs.join('.')}`);
      return { status: STATUS.CLEARED, rejectionCode: null, trace, elapsed, token };
    } catch (e) {
      trace.push({ gate: 'internal', result: 'FAIL', code: CODES.INTERNAL, detail: String(e?.message ?? e), elapsedMs: 0, signature: null });
      return finish(STATUS.REJECTED, CODES.INTERNAL);
    }
  }

  getStatus(imageId) {
    const r = this._records.get(imageId);
    return r ? { status: r.status, rejectionCode: r.rejectionCode } : null;
  }

  isCleared(imageId) {
    const r = this._records.get(imageId);
    return !!r && r.status === STATUS.CLEARED && !!r.token && r.buffer !== null;
  }

  getAuditLog(imageId) {
    const r = this._records.get(imageId);
    if (!r) throw new QuarantineError(`알 수 없는 이미지: ${imageId}`, 'E_UNKNOWN');
    return r.audit.map((a) => ({ ...a }));
  }

  /** 서명 토큰 검증(마운트 직전 확인용) */
  verifyToken(imageId, token) {
    const r = this._records.get(imageId);
    return !!r && r.status === STATUS.CLEARED && r.token === token;
  }

  /** 프로젝터/학생 렌더 트리에 올리기 위한 유일한 통로. CLEARED가 아니면 예외 */
  mount(imageId) {
    const r = this._records.get(imageId);
    if (!r) throw new QuarantineError(`마운트 거부: 알 수 없는 이미지 ${imageId}`, 'E_UNKNOWN');
    if (r.status !== STATUS.CLEARED || !r.token || r.buffer === null) {
      throw new QuarantineError(`마운트 거부: 상태 ${r.status}${r.rejectionCode ? ` (${r.rejectionCode})` : ''}`, r.rejectionCode ?? 'E_NOT_CLEARED');
    }
    return Buffer.from(r.buffer);
  }
}
