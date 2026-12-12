// 학생 앱 루트 컴포넌트: 들어가기 → 내 활동 → 문제 풀이(기초 수학 + 승인된 생활·안전 AI 문항) → 마치기.
import React, { useCallback, useEffect, useState } from 'react';
import {
  AUTH_EXPIRED_EVENT,
  clearStudentSession,
  completeSession,
  getSavedStudent,
  getToken,
  listMyAssignments,
  newRequestId,
  startOrResumeSession,
  submitAnswer,
} from './api.js';
import EntryScreen from './EntryScreen.jsx';
import FinishScreen from './FinishScreen.jsx';
import HomeScreen from './HomeScreen.jsx';
import ProblemScreen from './ProblemScreen.jsx';
import { createItemState, normalizeItem, parseStudentRoute } from './logic.js';
import { stopSpeaking } from './tts.js';

export default function StudentApp() {
  const initialRoute = parseStudentRoute(typeof window !== 'undefined' ? window.location.hash : '');

  const [screen, setScreen] = useState(() => {
    if (initialRoute.view === 'join') return 'entry';
    return getToken() ? 'home' : 'entry';
  });
  const [joinCodeFromUrl, setJoinCodeFromUrl] = useState(
    initialRoute.view === 'join' ? initialRoute.joinCode : '',
  );
  const [entryNotice, setEntryNotice] = useState('');
  const [student, setStudent] = useState(() => getSavedStudent());

  // 내 활동
  const [assignments, setAssignments] = useState(null);
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeError, setHomeError] = useState('');
  const [homeNotice, setHomeNotice] = useState('');

  // 현재 회차
  const [session, setSession] = useState(null);
  const [items, setItems] = useState([]);
  const [statesById, setStatesById] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState('');

  // 마치기
  const [finishBusy, setFinishBusy] = useState(false);
  const [finishError, setFinishError] = useState('');
  const [finishCompleted, setFinishCompleted] = useState(false);

  const loadAssignments = useCallback(async () => {
    setHomeLoading(true);
    setHomeError('');
    try {
      const list = await listMyAssignments();
      setAssignments(list);
    } catch (err) {
      if (err.kind !== 'auth') {
        setHomeError(err.message || '활동을 불러오지 못했습니다.');
      }
    } finally {
      setHomeLoading(false);
    }
  }, []);

  const openAssignment = useCallback(async (assignmentId) => {
    stopSpeaking();
    setSessionLoading(true);
    setSessionError('');
    setFinishCompleted(false);
    setFinishError('');
    try {
      const res = await startOrResumeSession(assignmentId);
      const normItems = (res.items || []).map(normalizeItem);
      const progressById = Object.fromEntries((res.results || []).map((p) => [p.itemId, p]));
      const nextStates = {};
      for (const it of normItems) {
        nextStates[it.id] = createItemState(it, progressById[it.id]);
      }
      const firstUnsolved = normItems.findIndex((it) => !nextStates[it.id].done);
      setSession(res);
      setItems(normItems);
      setStatesById(nextStates);
      setCurrentIndex(firstUnsolved >= 0 ? firstUnsolved : 0);
      setScreen('problem');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `#/a/${assignmentId}`);
      }
    } catch (err) {
      if (err.kind !== 'auth') {
        setSessionError(err.message || '문제를 불러오지 못했습니다.');
        setScreen('home');
        setHomeError(err.message || '문제를 불러오지 못했습니다.');
      }
    } finally {
      setSessionLoading(false);
    }
  }, []);

  // 401 만료 이벤트 처리
  useEffect(() => {
    const onExpired = () => {
      stopSpeaking();
      setStudent(null);
      setSession(null);
      setAssignments(null);
      setEntryNotice('다시 들어와 주세요.');
      setJoinCodeFromUrl('');
      setScreen('entry');
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  // 초기 로드(이미 로그인된 상태)
  useEffect(() => {
    if (screen !== 'home' || !getToken()) return;
    if (initialRoute.view === 'activity' && initialRoute.assignmentId) {
      openAssignment(initialRoute.assignmentId);
      return;
    }
    loadAssignments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoggedIn = async (loggedStudent) => {
    setStudent(loggedStudent);
    setEntryNotice('');
    setJoinCodeFromUrl('');
    setHomeNotice('');
    setScreen('home');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#/');
    }
    await loadAssignments();
  };

  const handleLogout = () => {
    stopSpeaking();
    clearStudentSession();
    setStudent(null);
    setSession(null);
    setAssignments(null);
    setEntryNotice('');
    setJoinCodeFromUrl('');
    setScreen('entry');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#/');
    }
  };

  const handleTapGroup = (itemId, groupIdx) => {
    setStatesById((prev) => {
      const cur = prev[itemId];
      if (!cur) return prev;
      const already = cur.tappedGroups.includes(groupIdx);
      const nextTapped = already
        ? cur.tappedGroups.filter((g) => g !== groupIdx)
        : [...cur.tappedGroups, groupIdx];
      return {
        ...prev,
        [itemId]: {
          ...cur,
          tappedGroups: nextTapped,
          tapCount: cur.tapCount + 1,
        },
      };
    });
  };

  const handleSelectOption = (itemId, value) => {
    setStatesById((prev) => {
      const cur = prev[itemId];
      if (!cur || cur.done || cur.sending || cur.pendingSubmit) return prev;
      return {
        ...prev,
        [itemId]: {
          ...cur,
          selected: value,
        },
      };
    });
  };

  const dispatchSubmission = async (itemId, payload) => {
    if (!session) return;
    setStatesById((prev) => {
      const cur = prev[itemId];
      if (!cur) return prev;
      return {
        ...prev,
        [itemId]: { ...cur, sending: true },
      };
    });

    try {
      const res = await submitAnswer(session.sessionId, itemId, payload);
      setStatesById((prev) => {
        const cur = prev[itemId];
        if (!cur) return prev;
        const nextTried = cur.triedByBlank.map((arr) => [...arr]);
        const nextSolved = [...cur.solvedValues];

        if (res.correct) {
          nextSolved[payload.blankSeq] = payload.value;
          const isDone = res.itemStatus === 'CORRECT';
          return {
            ...prev,
            [itemId]: {
              ...cur,
              currentBlank: res.currentBlank,
              selected: null,
              triedByBlank: nextTried,
              solvedValues: nextSolved,
              done: isDone,
              wrongCount: res.wrongCount,
              hintOpened: res.hintOpened,
              hintText: isDone ? '' : cur.hintText,
              feedback: isDone ? 'correct' : 'next',
              sending: false,
              pendingSubmit: null,
            },
          };
        }

        const blankTried = nextTried[payload.blankSeq] || [];
        if (!blankTried.includes(payload.value)) {
          blankTried.push(payload.value);
        }
        nextTried[payload.blankSeq] = blankTried;
        return {
          ...prev,
          [itemId]: {
            ...cur,
            currentBlank: res.currentBlank,
            selected: null,
            triedByBlank: nextTried,
            solvedValues: nextSolved,
            done: false,
            wrongCount: res.wrongCount,
            hintOpened: res.hintOpened,
            hintText: res.hint || cur.hintText,
            feedback: 'retry',
            sending: false,
            pendingSubmit: null,
          },
        };
      });
    } catch (err) {
      if (err.kind === 'auth') return;
      setStatesById((prev) => {
        const cur = prev[itemId];
        if (!cur) return prev;
        return {
          ...prev,
          [itemId]: {
            ...cur,
            sending: false,
            pendingSubmit: payload,
          },
        };
      });
    }
  };

  const handleConfirm = (itemId) => {
    const cur = statesById[itemId];
    if (!cur || cur.done || cur.selected == null || cur.sending || cur.pendingSubmit) return;
    const payload = {
      blankSeq: cur.currentBlank,
      value: cur.selected,
      tapCount: cur.tapCount,
      clientRequestId: newRequestId(),
    };
    dispatchSubmission(itemId, payload);
  };

  const handleResend = (itemId) => {
    const cur = statesById[itemId];
    if (!cur || !cur.pendingSubmit || cur.sending) return;
    dispatchSubmission(itemId, cur.pendingSubmit);
  };

  const handleNext = () => {
    stopSpeaking();
    const allSolved = items.every((it) => statesById[it.id]?.done);
    if (currentIndex + 1 < items.length && !allSolved) {
      setCurrentIndex((i) => i + 1);
      return;
    }
    if (currentIndex + 1 < items.length) {
      setCurrentIndex((i) => i + 1);
      return;
    }
    setFinishError('');
    setFinishCompleted(false);
    setScreen('finish');
  };

  const handleComplete = async (selfReport) => {
    if (!session || finishBusy) return;
    setFinishBusy(true);
    setFinishError('');
    try {
      await completeSession(session.sessionId, selfReport);
      setFinishCompleted(true);
    } catch (err) {
      if (err.kind !== 'auth') {
        setFinishError('보내지 못했습니다. 다시 눌러 봅시다.');
      }
    } finally {
      setFinishBusy(false);
    }
  };

  const handleExitToHome = async () => {
    stopSpeaking();
    setSession(null);
    setScreen('home');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#/');
    }
    await loadAssignments();
  };

  if (screen === 'entry') {
    return (
      <EntryScreen
        initialJoinCode={joinCodeFromUrl}
        notice={entryNotice}
        onLoggedIn={handleLoggedIn}
      />
    );
  }

  if (screen === 'problem' && session && items.length > 0) {
    return (
      <ProblemScreen
        items={items}
        statesById={statesById}
        currentIndex={currentIndex}
        onSelectIndex={(idx) => {
          stopSpeaking();
          setCurrentIndex(idx);
        }}
        onExit={handleExitToHome}
        onTapGroup={handleTapGroup}
        onSelectOption={handleSelectOption}
        onConfirm={handleConfirm}
        onResend={handleResend}
        onNext={handleNext}
      />
    );
  }

  if (screen === 'finish' && session) {
    return (
      <FinishScreen
        unitTitle={session.unit?.title}
        completed={finishCompleted}
        busy={finishBusy}
        error={finishError}
        onComplete={handleComplete}
        onBackToSession={() => setScreen('problem')}
        onBackHome={handleExitToHome}
      />
    );
  }

  return (
    <HomeScreen
      student={student}
      assignments={assignments}
      loading={homeLoading || sessionLoading}
      error={homeError || sessionError}
      notice={homeNotice}
      onReload={loadAssignments}
      onSelectAssignment={(a) => openAssignment(a.assignmentId)}
      onLogout={handleLogout}
    />
  );
}
