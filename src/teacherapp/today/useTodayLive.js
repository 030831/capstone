// 오늘 화면의 자료 읽기: /live(학생 줄) + overview(수업 뒤 목록) + today-summary(요약 카드).
//  - 실시간 연결이 'live' 이면 신호가 올 때만 다시 읽고, 연결이 없거나 끊기면 10초마다 다시 읽는다(폴링 폴백).
//  - 새로 고치는 동안 이전 자료를 그대로 둔다(표를 비우거나 깜빡이지 않는다).
//  - 화면(탭)이 숨겨지면 멈추고, 돌아오면 바로 한 번 불러온다.
//  - 요청이 겹치면 가장 나중에 보낸 요청의 답만 쓴다.
import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../api.js';
import { refreshDelay } from './todayLogic.js';

const EMPTY = { data: null, overview: null, summary: null, error: '', lastOkAt: null, ready: false };

export default function useTodayLive(classroomId, streamState) {
  const [state, setState] = useState(EMPTY);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);
  const timer = useRef(null);
  const lastAttempt = useRef(NaN);
  const loadRef = useRef(null);
  const streamRef = useRef(streamState);
  streamRef.current = streamState;
  const prevStream = useRef(streamState);

  const load = useCallback(async () => {
    if (!classroomId) return;
    const mine = ++seq.current;
    clearTimeout(timer.current);
    setRefreshing(true);
    lastAttempt.current = Date.now();
    const [live, overview, summary] = await Promise.allSettled([
      api.classroomLive(classroomId),
      api.classroomOverview(classroomId),
      api.todaySummary(classroomId),
    ]);
    if (mine !== seq.current) return;
    const failed = live.status !== 'fulfilled';
    setState((s) => {
      const next = { ...s, ready: true };
      if (live.status === 'fulfilled') {
        next.data = live.value;
        next.error = '';
        next.lastOkAt = new Date();
      } else if (live.reason?.kind !== 'auth') {
        next.error = live.reason?.message || '서버에 연결하지 못했습니다.';
      }
      // 수업 뒤 목록과 요약 카드는 덤이다. 못 불러오면 이전 값을 둔다.
      if (overview.status === 'fulfilled') next.overview = overview.value;
      if (summary.status === 'fulfilled') next.summary = summary.value;
      return next;
    });
    setRefreshing(false);
    // 실시간으로 이어져 있으면 신호를 기다린다. 끊겼거나 읽기에 실패했으면 10초 뒤에 다시 읽는다.
    if (!document.hidden && (streamRef.current !== 'live' || failed)) {
      timer.current = setTimeout(() => loadRef.current?.(), refreshDelay(lastAttempt.current, Date.now()));
    }
  }, [classroomId]);
  loadRef.current = load;

  useEffect(() => {
    setState(EMPTY);
    load();
    const onVisibility = () => {
      if (document.hidden) {
        clearTimeout(timer.current);
      } else {
        load();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      seq.current += 1;
      clearTimeout(timer.current);
    };
  }, [load]);

  // 연결 상태가 바뀌면: 이어지면 놓친 것을 한 번 읽고 10초 새로 고침을 멈추고, 끊기면 바로 한 번 읽고 10초 새로 고침을 시작한다.
  useEffect(() => {
    const before = prevStream.current;
    prevStream.current = streamState;
    if (before === streamState) return;
    if (streamState === 'live') {
      clearTimeout(timer.current);
      loadRef.current?.();
    } else if (before === 'live') {
      loadRef.current?.();
    }
  }, [streamState]);

  return { ...state, refreshing, reload: load };
}
