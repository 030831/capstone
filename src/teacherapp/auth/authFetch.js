// 교사 앱 요청의 인증 처리 핵심(순수 함수). fetch 를 주입받으므로 브라우저 없이 단위 테스트합니다(tests/teacherapp-auth.test.mjs).
//  - 모든 요청에 credentials: 'include'(Refresh 쿠키는 서버가 Path=/api/auth 로만 보냅니다).
//  - 401 이 오면 POST /api/auth/refresh 를 한 번만 부르고(동시에 401 이 여러 개 와도 같은 약속을 함께 기다림),
//    새 Access 토큰으로 원래 요청을 한 번 다시 보냅니다. 갱신에 실패하면 토큰을 지우고 onExpired 를 한 번 부릅니다.
//  - 로그인·가입·시연 로그인·refresh·logout 요청은 { auth: false } 로 보내 갱신을 시도하지 않습니다.
// 기준: logs/thursday-marathon/P1_work/api_contract.md

export const REFRESH_PATH = '/api/auth/refresh';
export const AUTH_HEADER = 'X-Neulbom-Auth';

/**
 * 서버 요청에서 난 오류.
 *  kind: 'network'(서버에 닿지 못함) | 'auth'(401) | 'http'(그 밖의 오류 응답)
 *  fieldErrors: 검증 오류일 때 [{ field, message }], retryAfterSeconds: 429 일 때 기다릴 초
 */
export class ApiError extends Error {
  constructor(kind, message, status = 0, code = null, extra = {}) {
    super(message);
    this.kind = kind;
    this.status = status;
    this.code = code;
    this.fieldErrors = Array.isArray(extra.fieldErrors) ? extra.fieldErrors : null;
    this.retryAfterSeconds = extra.retryAfterSeconds ?? null;
    // 서버 ProblemDetail 본문 전체(추가 속성 포함, 예: 422 CANDIDATE_EDIT_RULE_FAILED 의 ruleReasonCode·ruleDetail)
    this.problem = extra.problem && typeof extra.problem === 'object' ? extra.problem : null;
    this.ruleReasonCode = this.problem?.ruleReasonCode ?? null;
    this.ruleDetail = this.problem?.ruleDetail ?? null;
  }
}

/** Retry-After 헤더(초 또는 HTTP 날짜) 또는 본문 retryAfterSeconds → 기다릴 초(정수, 1 이상). 모르면 null. */
export function parseRetryAfter(headerValue, body, now = Date.now()) {
  const fromBody = Number(body?.retryAfterSeconds);
  if (Number.isFinite(fromBody) && fromBody > 0) return Math.ceil(fromBody);
  if (headerValue == null || headerValue === '') return null;
  const raw = String(headerValue).trim();
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const s = Math.ceil(Number(raw));
    return s > 0 ? s : null;
  }
  const at = Date.parse(raw);
  if (Number.isNaN(at)) return null;
  const s = Math.ceil((at - now) / 1000);
  return s > 0 ? s : null;
}

/** 기다릴 시간을 말로: 45 → "45초", 60 → "1분", 90 → "1분 30초". */
export function formatWait(seconds) {
  const s = Math.max(1, Math.ceil(Number(seconds) || 0));
  if (s < 60) return `${s}초`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}분 ${r}초` : `${m}분`;
}

/** 429 안내 문장. */
export function rateLimitMessage(seconds) {
  return seconds
    ? `요청이 너무 많습니다. ${formatWait(seconds)} 뒤에 다시 시도해 주세요.`
    : '요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요.';
}

async function readJson(res) {
  try {
    return await res.json();
  } catch {
    return null; // 본문이 없는 응답(204 등)
  }
}

function headerOf(res, name) {
  try {
    return res.headers?.get?.(name) ?? null;
  } catch {
    return null;
  }
}

/**
 * 응답을 데이터 또는 ApiError 로 바꿉니다.
 * → { ok: true, data } | { ok: false, error: ApiError }
 */
export async function interpretResponse(res, { auth = true } = {}) {
  const data = await readJson(res);
  if (res.ok) return { ok: true, data };
  const extra = { fieldErrors: data?.fieldErrors, problem: data };
  if (res.status === 429) {
    const seconds = parseRetryAfter(headerOf(res, 'Retry-After'), data);
    return {
      ok: false,
      error: new ApiError('http', rateLimitMessage(seconds), 429, data?.code ?? 'RATE_LIMITED', {
        ...extra,
        retryAfterSeconds: seconds,
      }),
    };
  }
  if (res.status === 401 && auth) {
    return {
      ok: false,
      error: new ApiError('auth', '로그인 시간이 지났습니다. 다시 로그인하세요.', 401, data?.code ?? null),
    };
  }
  const message = data?.detail || `요청을 처리하지 못했습니다(HTTP ${res.status}).`;
  return { ok: false, error: new ApiError('http', message, res.status, data?.code ?? null, extra) };
}

/**
 * 인증 전송기.
 * @param {object} o
 * @param {Function} o.fetchImpl  fetch 와 같은 모양의 함수
 * @param {string}   o.baseUrl    서버 주소(끝 / 없이)
 * @param {Function} o.getToken   지금 Access 토큰
 * @param {Function} o.setToken   토큰 저장(null 이면 지움)
 * @param {Function} [o.onExpired]   갱신 실패로 로그인이 끝났을 때(한 번의 갱신 실패에 한 번)
 * @param {Function} [o.onRefreshed] 갱신 성공 시 AuthResponse 를 받음
 * @param {Function} [o.withLock]  (task) => Promise. 같은 브라우저의 다른 탭과 갱신을 한 줄로 세우는 잠금.
 *   서버는 이미 회전된 쿠키가 다시 오면 탈취로 보고 그 기기의 로그인을 모두 끊습니다. 교사 앱 탭 두 개가
 *   같은 순간에 갱신하면 둘째 탭이 옛 쿠키를 보내 그렇게 되므로, 탭끼리 차례로 갱신하게 합니다(둘째 탭은
 *   첫째 탭이 받아 둔 새 쿠키를 보냅니다). 없으면 잠그지 않습니다.
 */
export function createAuthTransport({
  fetchImpl,
  baseUrl = '',
  getToken,
  setToken,
  onExpired,
  onRefreshed,
  withLock = (task) => task(),
}) {
  let inflight = null;
  const expiredFor = new WeakSet();

  function rawFetch(path, init, token) {
    const headers = { ...(init.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetchImpl(baseUrl + path, { ...init, headers, credentials: 'include' });
  }

  /** Refresh 쿠키로 새 Access 토큰을 받습니다. 동시에 불러도 서버 요청은 한 번입니다. → AuthResponse | null */
  function refresh() {
    if (!inflight) {
      inflight = withLock(async () => {
        try {
          const res = await fetchImpl(baseUrl + REFRESH_PATH, {
            method: 'POST',
            credentials: 'include',
            headers: { Accept: 'application/json', [AUTH_HEADER]: '1' },
          });
          // 실패 응답도 본문을 끝까지 읽습니다. 읽지 않으면 브라우저가 그 요청을 끝나지 않은 것으로 남겨 둡니다.
          const data = await readJson(res);
          if (!res.ok || !data?.accessToken) return null;
          setToken(data.accessToken);
          onRefreshed?.(data);
          return data;
        } catch {
          return null;
        }
      }).finally(() => {
        inflight = null;
      });
    }
    return inflight;
  }

  function expireOnce(key) {
    if (expiredFor.has(key)) return;
    expiredFor.add(key);
    setToken(null);
    onExpired?.();
  }

  /**
   * 요청을 보냅니다. 네트워크 오류는 그대로 던집니다(호출한 쪽에서 문장으로 바꿈).
   * @param {string} path
   * @param {RequestInit} init  method, headers, body(문자열), signal
   * @param {{ auth?: boolean }} opts  auth=false 면 토큰을 붙이지 않고 401 이어도 갱신하지 않습니다.
   * @returns {Promise<Response>}
   */
  async function send(path, init = {}, { auth = true } = {}) {
    const sentToken = auth ? getToken() : null;
    const first = await rawFetch(path, init, sentToken);
    if (first.status !== 401 || !auth) return first;

    // 그사이 다른 요청이 이미 토큰을 갱신했다면 갱신 없이 새 토큰으로 다시 보냅니다.
    const current = getToken();
    let next = current && current !== sentToken ? current : null;
    if (!next) {
      const pending = refresh();
      const data = await pending;
      if (!data) {
        expireOnce(pending);
        return first;
      }
      next = getToken() || data.accessToken;
    }
    const second = await rawFetch(path, init, next);
    if (second.status === 401) expireOnce(second);
    return second;
  }

  return { send, refresh };
}
