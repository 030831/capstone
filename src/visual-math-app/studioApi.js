// 시각 수학 & 오답 원인 처방 스튜디오 풀스택 영속 어댑터 (Spring Boot MySQL 8080 ↔ 오프라인 로컬 폴백)
// fetchImpl 과 storage 를 주입받아 브라우저 없이도 단위 테스트(tests/visual-math-studio.test.mjs)에서 검증한다.

export const LOCAL_STORAGE_KEY = 'neulbom:visual-math-studio:v2';
const PROBE_TIMEOUT_MS = 2500;

export function resolveStudioApiBase({
  search = '',
  hostname = '127.0.0.1',
  protocol = 'http:',
} = {}) {
  const params = new URLSearchParams(search);
  const explicit = params.get('api');
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }
  if (!hostname || hostname.endsWith('.github.io')) {
    return null;
  }
  if (hostname === '127.0.0.1' || hostname === 'localhost') {
    const proto = protocol === 'https:' ? 'https:' : 'http:';
    return `${proto}//${hostname}:8080`;
  }
  return null;
}

function readLocalStore(storage) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalStore(storage, mapObj) {
  if (!storage) return;
  try {
    storage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(mapObj));
  } catch {
    // 저장 용량 제한 시 메모리 상태 유지
  }
}

export function mergeStudentWithSaved(baseStudent, saved) {
  const baseOriginReq = baseStudent.historyBaseRequest || baseStudent.currentRequest;
  if (!saved || typeof saved !== 'object') {
    return {
      ...baseStudent,
      historyBaseRequest: baseOriginReq,
    };
  }
  const level = [1, 2, 3].includes(Number(saved.level))
    ? Number(saved.level)
    : baseStudent.currentRequest.level;
  const standard =
    typeof saved.standard === 'string' && saved.standard.length > 0
      ? saved.standard
      : baseStudent.currentRequest.standard;
  const seed = Number.isFinite(Number(saved.seed))
    ? Number(saved.seed)
    : baseStudent.currentRequest.seed;
  const favorites =
    Array.isArray(saved.favorites) && saved.favorites.length > 0
      ? saved.favorites
      : baseStudent.currentRequest.favorites;
  const constraints =
    saved.nMax != null && Number.isFinite(Number(saved.nMax))
      ? { nMax: Number(saved.nMax) }
      : {};
  const history =
    Array.isArray(saved.latestHistory) && saved.latestHistory.length === 8
      ? saved.latestHistory
      : baseStudent.history;

  const baseRecent = Array.isArray(baseStudent.recentSessions) ? baseStudent.recentSessions : [];
  const savedRecent = Array.isArray(saved.recentSessions) ? saved.recentSessions : [];
  const mergedRecent =
    savedRecent.length > 0
      ? [...baseRecent.slice(0, Math.max(0, 5 - savedRecent.length)), ...savedRecent].slice(-5)
      : baseRecent;

  const baseCount = baseStudent.sessionCount ?? baseRecent.length;
  const savedCount = Number(saved.sessionCount) || 0;
  const hasNewCompletedSession = savedRecent.length > 0;
  const preserveBasePlan =
    baseStudent.currentRequest?.plan &&
    standard === baseStudent.currentRequest.standard &&
    level === baseStudent.currentRequest.level &&
    seed === baseStudent.currentRequest.seed;

  const nextRequest = {
    standard,
    level,
    seed,
    favorites,
    ...(preserveBasePlan ? { plan: baseStudent.currentRequest.plan } : {}),
    ...(Object.keys(constraints).length > 0 ? { constraints } : {}),
  };

  return {
    ...baseStudent,
    themeId: typeof saved.themeId === 'string' && saved.themeId ? saved.themeId : baseStudent.themeId,
    sessionCount: hasNewCompletedSession
      ? Math.max(baseCount + savedRecent.length, savedCount)
      : Math.max(baseCount, savedCount),
    currentRequest: nextRequest,
    historyBaseRequest: hasNewCompletedSession ? nextRequest : baseOriginReq,
    history,
    recentSessions: mergedRecent,
  };
}

export function createStudioSyncClient({
  apiBase = null,
  fetchImpl = typeof fetch === 'function' ? fetch.bind(globalThis) : null,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
} = {}) {
  let accessToken = null;
  let tokenInflight = null;

  async function fetchWithTimeout(url, options = {}) {
    if (!fetchImpl) throw new Error('NO_FETCH');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      return await fetchImpl(url, {
        ...options,
        credentials: 'include',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  const COOKIE_FLAG_KEY = 'neulbom:studio-has-cookie';

  async function loginViaDemo() {
    try {
      const cfgRes = await fetchWithTimeout(`${apiBase}/api/public/auth/config`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        if (cfg && cfg.demoLoginEnabled === false) {
          return null;
        }
      }
    } catch {
      // 공개 설정 엔드포인트가 없는 모의(mock) 환경에서는 바로 demo-login 진행
    }

    try {
      const demoRes = await fetchWithTimeout(`${apiBase}/api/auth/teacher/demo-login`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      if (demoRes.ok) {
        const body = await demoRes.json();
        if (body?.accessToken) {
          accessToken = body.accessToken;
          try {
            storage?.setItem(COOKIE_FLAG_KEY, '1');
          } catch {
            // 무시
          }
          return accessToken;
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  // 새 브라우저 세션(쿠키 없음)에서는 401 콘솔 로그를 유발하는 /refresh 대신 demo-login 을 바로 호출
  async function ensureToken({ forceDemo = false } = {}) {
    if (!apiBase || !fetchImpl) return null;
    if (!forceDemo && accessToken) return accessToken;
    if (tokenInflight) return tokenInflight;

    tokenInflight = (async () => {
      const hasCookieHint = !forceDemo && storage?.getItem?.(COOKIE_FLAG_KEY) === '1';
      if (hasCookieHint) {
        try {
          const refreshRes = await fetchWithTimeout(`${apiBase}/api/auth/refresh`, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'X-Neulbom-Auth': '1',
            },
          });
          if (refreshRes.ok) {
            const body = await refreshRes.json();
            if (body?.accessToken) {
              accessToken = body.accessToken;
              return accessToken;
            }
          }
          try {
            storage?.setItem(COOKIE_FLAG_KEY, '0');
          } catch {
            // 무시
          }
        } catch {
          // 로컬 서버 미기동 시 아래 demo-login 시도
        }
      }
      return loginViaDemo();
    })().finally(() => {
      tokenInflight = null;
    });

    return tokenInflight;
  }

  async function authedJson(path, method, payload) {
    let token = await ensureToken();
    if (!token) return null;

    const sendWith = async (bearer) => {
      const headers = {
        Accept: 'application/json',
        Authorization: `Bearer ${bearer}`,
      };
      if (payload !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      return fetchWithTimeout(`${apiBase}${path}`, {
        method,
        headers,
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
      });
    };

    let res = await sendWith(token);
    if (res.status === 401) {
      accessToken = null;
      token = await ensureToken({ forceDemo: true });
      if (!token) return null;
      res = await sendWith(token);
    }
    if (!res.ok) return null;
    return res.json();
  }

  function saveLocalSnapshot(studentKey, snapshot) {
    const all = readLocalStore(storage);
    const prev = all[studentKey] || {};
    all[studentKey] = {
      ...prev,
      ...snapshot,
      updatedAt: new Date().toISOString(),
    };
    writeLocalStore(storage, all);
    return all[studentKey];
  }

  async function hydrateStudents(initialStudents) {
    const localMap = readLocalStore(storage);
    let merged = initialStudents.map((st) => mergeStudentWithSaved(st, localMap[st.id]));

    if (!apiBase || !fetchImpl) {
      return { students: merged, syncMode: 'local' };
    }

    try {
      const remote = await authedJson('/api/teacher/visual-math/state', 'GET');
      if (!remote || !Array.isArray(remote.students)) {
        return { students: merged, syncMode: 'local' };
      }
      const remoteMap = new Map(remote.students.map((item) => [item.studentKey, item]));
      merged = initialStudents.map((baseSt) => {
        const saved = remoteMap.get(baseSt.id) || localMap[baseSt.id];
        if (!saved) return mergeStudentWithSaved(baseSt, null);
        saveLocalSnapshot(baseSt.id, saved);
        return mergeStudentWithSaved(baseSt, saved);
      });
      return { students: merged, syncMode: 'server' };
    } catch {
      return { students: merged, syncMode: 'local' };
    }
  }

  async function persistPrescription(student, request, themeId) {
    const payload = {
      alias: student.alias,
      gradeLabel: student.gradeLabel,
      themeId,
      standard: request.standard,
      level: request.level,
      seed: request.seed,
      nMax: request.constraints?.nMax ?? null,
      favorites: request.favorites,
      history: student.history,
    };

    saveLocalSnapshot(student.id, {
      ...payload,
      latestHistory: student.history,
    });

    if (!apiBase || !fetchImpl) {
      return { ok: true, syncMode: 'local', data: null };
    }
    try {
      const saved = await authedJson(
        `/api/teacher/visual-math/students/${encodeURIComponent(student.id)}/prescription`,
        'PUT',
        payload,
      );
      if (saved) {
        saveLocalSnapshot(student.id, saved);
        return { ok: true, syncMode: 'server', data: saved };
      }
    } catch {
      // 네트워크 단절 시 로컬 스냅샷으로 무중단 유지
    }
    return { ok: true, syncMode: 'local', data: null };
  }

  async function persistCompletedSession({
    student,
    medium = 'WEB',
    themeId,
    request,
    dslSha256,
    attempts,
    prescription,
  }) {
    const safeHash =
      typeof dslSha256 === 'string' && /^[0-9a-f]{64}$/.test(dslSha256)
        ? dslSha256
        : '0'.repeat(64);

    const firstTryCorrect = attempts.filter((r) => !r.errorCode).length;
    const soloCount = attempts.filter((r) => (r.supportStamp ?? '혼') === '혼').length;
    const modeledCount = attempts.filter((r) => r.supportStamp === '시').length;
    const verbalCount = Math.max(0, attempts.length - soloCount - modeledCount);

    const localBrief = {
      sessionId: Date.now(),
      medium,
      standard: request.standard,
      level: request.level,
      firstTryCorrect,
      soloCount,
      verbalCount,
      modeledCount,
      diagnosedCause: prescription.recordFacts.primaryCause || 'NONE',
      recommendedMove: prescription.move || 'hold',
      dslSha256: safeHash,
      createdAt: new Date().toISOString(),
    };

    const all = readLocalStore(storage);
    const prev = all[student.id] || {};
    const prevRecent = Array.isArray(prev.recentSessions)
      ? prev.recentSessions
      : Array.isArray(student.recentSessions)
        ? student.recentSessions
        : [];
    const nextSessionCount = (student.sessionCount ?? prevRecent.length) + 1;
    const nextRecent = [...prevRecent, localBrief].slice(-5);

    saveLocalSnapshot(student.id, {
      alias: student.alias,
      gradeLabel: student.gradeLabel,
      themeId,
      standard: request.standard,
      level: request.level,
      seed: request.seed,
      nMax: request.constraints?.nMax ?? null,
      favorites: request.favorites,
      latestHistory: attempts,
      sessionCount: nextSessionCount,
      recentSessions: nextRecent,
    });

    if (!apiBase || !fetchImpl) {
      return {
        ok: true,
        syncMode: 'local',
        sessionCount: nextSessionCount,
        recentSessions: nextRecent,
      };
    }

    try {
      const saved = await authedJson(
        `/api/teacher/visual-math/students/${encodeURIComponent(student.id)}/sessions`,
        'POST',
        {
          alias: student.alias,
          gradeLabel: student.gradeLabel,
          medium,
          themeId,
          standard: request.standard,
          level: request.level,
          seed: request.seed,
          nMax: request.constraints?.nMax ?? null,
          favorites: request.favorites,
          dslSha256: safeHash,
          attempts,
          diagnosedCause: localBrief.diagnosedCause,
          recommendedMove: localBrief.recommendedMove,
          recordSentences: prescription.sentences,
        },
      );
      if (saved) {
        saveLocalSnapshot(student.id, saved);
        const merged = mergeStudentWithSaved(student, saved);
        return {
          ok: true,
          syncMode: 'server',
          sessionCount: merged.sessionCount,
          recentSessions: merged.recentSessions,
        };
      }
    } catch {
      // 오프라인 폴백
    }

    return {
      ok: true,
      syncMode: 'local',
      sessionCount: nextSessionCount,
      recentSessions: nextRecent,
    };
  }

  return {
    hydrateStudents,
    persistPrescription,
    persistCompletedSession,
  };
}
