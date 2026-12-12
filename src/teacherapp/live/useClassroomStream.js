// 학급 실시간 연결: 티켓 발급 → EventSource 연결 → classroom 신호를 모아 화면에 알림.
//  - hello 를 받으면 'live', 연결을 시도하는 동안 'connecting', 끊기거나 ping 이 40초 넘게 없으면 'offline'(화면이 10초 새로 고침으로 지냄).
//  - EventSource 는 스스로 다시 연결하지만 티켓은 한 번만 쓸 수 있으므로, 오류가 나면 닫고 새 티켓으로 직접 다시 연결합니다(3초 → 6초 → … 60초).
//  - 화면(탭)이 숨겨지면 연결을 닫고, 돌아오면 바로 다시 연결합니다. 학급을 바꾸거나 화면을 떠나면 이전 연결을 정리합니다.
import { useEffect, useRef, useState } from 'react';
import * as api from '../api.js';
import { PING_TIMEOUT_MS, createCoalescer, parseSignal, planReconnect } from './liveStreamLogic.js';

/**
 * @param {number|null} classroomId
 * @param {(signals: object[]) => void} onSignals  같은 순간에 모인 신호 묶음(약 0.2초 단위). 여기서 /live 등을 다시 읽는다.
 * @returns {{ state: 'live'|'connecting'|'offline' }}
 */
export default function useClassroomStream(classroomId, onSignals) {
  const [state, setState] = useState('connecting');
  const onSignalsRef = useRef(onSignals);
  onSignalsRef.current = onSignals;

  useEffect(() => {
    if (!classroomId || typeof EventSource === 'undefined') {
      setState('offline');
      return undefined;
    }

    let stopped = false;
    let source = null;
    let connectedAt = null;
    let attempt = 0;
    let watchdog = null;
    let retry = null;
    const coalescer = createCoalescer((batch) => onSignalsRef.current?.(batch));

    const closeSource = () => {
      clearTimeout(watchdog);
      watchdog = null;
      if (source) {
        source.close();
        source = null;
      }
    };

    const armWatchdog = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => fail(), PING_TIMEOUT_MS);
    };

    function fail() {
      if (stopped) return;
      const uptime = connectedAt == null ? 0 : Date.now() - connectedAt;
      closeSource();
      connectedAt = null;
      const plan = planReconnect(attempt, uptime);
      attempt = plan.nextAttempt;
      // 정해진 교체(오래 이어진 연결이 끝남)는 새로 고침 방식으로 내려가지 않고 바로 이어 붙입니다.
      setState(plan.rotated ? 'connecting' : 'offline');
      clearTimeout(retry);
      retry = setTimeout(connect, plan.delay);
    }

    async function connect() {
      clearTimeout(retry);
      retry = null;
      if (stopped || document.hidden) return;
      closeSource();
      setState((s) => (s === 'live' ? s : 'connecting'));
      let ticket;
      try {
        ({ ticket } = await api.liveStreamTicket(classroomId));
      } catch {
        fail();
        return;
      }
      if (stopped || document.hidden) return;
      if (!ticket) {
        fail();
        return;
      }
      const es = new EventSource(api.liveStreamUrl(classroomId, ticket));
      source = es;
      es.addEventListener('hello', () => {
        if (stopped || source !== es) return;
        attempt = 0;
        connectedAt = Date.now();
        setState('live');
        armWatchdog();
      });
      es.addEventListener('ping', () => {
        if (stopped || source !== es) return;
        armWatchdog();
      });
      es.addEventListener('classroom', (e) => {
        if (stopped || source !== es) return;
        armWatchdog();
        const signal = parseSignal(e.data);
        if (signal) coalescer.push(signal);
      });
      es.onerror = () => {
        if (stopped || source !== es) return;
        fail();
      };
    }

    const onVisibility = () => {
      if (stopped) return;
      if (document.hidden) {
        // 숨겨진 동안은 연결도 새로 고침도 멈춥니다.
        clearTimeout(retry);
        closeSource();
        coalescer.cancel();
        connectedAt = null;
        setState('offline');
      } else {
        attempt = 0;
        connect();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    setState('connecting');
    connect();

    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(retry);
      closeSource();
      coalescer.cancel();
    };
  }, [classroomId]);

  return { state };
}
