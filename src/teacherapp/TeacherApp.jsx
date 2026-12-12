// 교사 앱 최상위: 로그인 여부(쿠키로 조용히 복구), 학급 목록·현재 학급, 첫 학급 마법사, 주소(해시)에 따른 화면 고르기.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as api from './api.js';
import { parseRoute } from './labels.js';
import AuthScreen, { AuthChecking } from './auth/AuthScreen.jsx';
import OnboardingWizard from './auth/OnboardingWizard.jsx';
import Shell from './Shell.jsx';
import PipelineView from './pipeline/PipelineView.jsx';
import PendingView from './PendingView.jsx';
import TodayView from './today/TodayView.jsx';
import StudentsView from './students/StudentsView.jsx';
import StudentView from './students/StudentView.jsx';
import SessionPage from './session/SessionPage.jsx';
import ActivitiesView from './activities/ActivitiesView.jsx';
import PrintView from './print/PrintView.jsx';
import { ToastProvider } from '../ui/primitives/index.js';

function useRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

// 알림(토스트)은 로그인 화면 위에서도 쓸 수 있게 맨 위에 한 번 둡니다.
export default function TeacherApp() {
  return (
    <ToastProvider>
      <TeacherAppBody />
    </ToastProvider>
  );
}

function TeacherAppBody() {
  const route = useRoute();
  // 'checking': 토큰이 없어 Refresh 쿠키로 로그인 상태를 확인하는 중 | 'in' | 'out'
  const [auth, setAuth] = useState(() => (api.getToken() ? 'in' : 'checking'));
  const [teacher, setTeacher] = useState(null);
  const [classrooms, setClassrooms] = useState(null);
  const [classroomError, setClassroomError] = useState(null);
  const [classroomId, setClassroomId] = useState(() => api.savedClassroomId());
  const [onboarding, setOnboarding] = useState(() => api.onboardingState());
  const justSignedIn = useRef(false);

  const signOutLocal = useCallback(() => {
    setAuth('out');
    setTeacher(null);
    setClassrooms(null);
    setOnboarding(null);
  }, []);

  useEffect(() => {
    window.addEventListener(api.AUTH_EXPIRED_EVENT, signOutLocal);
    return () => window.removeEventListener(api.AUTH_EXPIRED_EVENT, signOutLocal);
  }, [signOutLocal]);

  // 처음 열 때 토큰이 없으면 쿠키로 조용히 한 번 갱신해 봅니다. 그동안은 로그인 화면 대신 차분한 확인 화면.
  useEffect(() => {
    if (auth !== 'checking') return undefined;
    let live = true;
    api.restoreSession().then((data) => {
      if (!live) return;
      if (data?.accessToken) {
        if (data.teacher) setTeacher(data.teacher);
        setAuth('in');
      } else {
        setAuth('out');
      }
    });
    return () => {
      live = false;
    };
  }, [auth]);

  // 로그인돼 있는데 프로필(칩에 보일 이름·학교)을 모르면 가져옵니다.
  useEffect(() => {
    if (auth !== 'in' || teacher) return undefined;
    let live = true;
    api
      .getAccount()
      .then((t) => live && t && setTeacher(t))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [auth, teacher]);

  const loadClassrooms = useCallback(async () => {
    setClassroomError(null);
    try {
      const list = await api.listClassrooms();
      setClassrooms(list);
      setClassroomId((cur) => {
        const keep = list.find((c) => c.id === cur);
        const next = keep ? keep.id : (list[0]?.id ?? null);
        api.saveClassroomId(next);
        return next;
      });
    } catch (e) {
      if (e.kind !== 'auth') setClassroomError(e.message);
    }
  }, []);

  useEffect(() => {
    if (auth === 'in') loadClassrooms();
  }, [auth, loadClassrooms]);

  // 학급이 하나도 없는 교사가 막 로그인했으면 첫 학급 마법사가 있는 "오늘"로 보냅니다.
  useEffect(() => {
    if (classrooms == null || !justSignedIn.current) return;
    justSignedIn.current = false;
    if (classrooms.length === 0 && onboarding !== 'dismissed') window.location.hash = '#/today';
  }, [classrooms, onboarding]);

  const chooseClassroom = (id) => {
    setClassroomId(id);
    api.saveClassroomId(id);
  };

  const addClassroom = async (name) => {
    const created = await api.createClassroom(name);
    setClassrooms((list) => [...(list || []), created]);
    chooseClassroom(created.id);
    return created;
  };

  // 학급 이름·입장 코드를 바꾼 뒤 목록의 그 학급만 새 값으로 바꾼다(학급을 다시 고르거나 목록을 다시 읽지 않는다).
  const updateClassroom = useCallback((updated) => {
    if (!updated?.id) return;
    setClassrooms((list) => (list || []).map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
  }, []);

  const finishOnboarding = useCallback(() => {
    api.setOnboardingState('dismissed');
    setOnboarding('dismissed');
    window.location.hash = '#/today';
  }, []);

  if (auth === 'checking') return <AuthChecking />;

  if (auth !== 'in') {
    return (
      <AuthScreen
        onSignedIn={(data, { isNew } = {}) => {
          setTeacher(data?.teacher || null);
          setClassrooms(null);
          justSignedIn.current = true;
          if (isNew) {
            // 방금 가입: 첫 학급 마법사를 보여 줍니다(가입 때 만든 학급이 있으면 그 학급으로).
            api.setOnboardingState('pending');
            setOnboarding('pending');
            if (data?.classroom?.id) {
              setClassroomId(data.classroom.id);
              api.saveClassroomId(data.classroom.id);
            }
            window.location.hash = '#/today';
          } else {
            const state = api.onboardingState();
            setOnboarding(state);
            if (route.view === 'login') window.location.hash = '#/pipeline';
          }
          setAuth('in');
        }}
      />
    );
  }

  const classroom = classrooms?.find((c) => c.id === classroomId) || null;
  const view = route.view === 'login' ? 'today' : route.view;
  // 첫 학급 마법사: 방금 가입했거나(pending) 학급이 하나도 없을 때, "오늘" 화면의 빈 자리에 보여 줍니다. 닫거나 마치면 이 탭에서는 다시 띄우지 않습니다.
  const showOnboarding =
    classrooms != null &&
    onboarding !== 'dismissed' &&
    (onboarding === 'pending' || classrooms.length === 0) &&
    view === 'today';

  return (
    <Shell
      view={view}
      classrooms={classrooms}
      classroom={classroom}
      classroomError={classroomError}
      onRetryClassrooms={loadClassrooms}
      onChooseClassroom={chooseClassroom}
      onAddClassroom={addClassroom}
      onClassroomUpdated={updateClassroom}
      teacher={teacher}
      onTeacherUpdated={setTeacher}
      onboarding={showOnboarding}
      onLogout={async () => {
        await api.logout();
        signOutLocal();
      }}
      onSignedOutAll={signOutLocal}
    >
      {showOnboarding ? (
        <OnboardingWizard classroom={classroom} onAddClassroom={addClassroom} onDone={finishOnboarding} />
      ) : view === 'pipeline' ? (
        <PipelineView classroom={classroom} />
      ) : view === 'today' ? (
        <TodayView classroom={classroom} />
      ) : view === 'students' ? (
        <StudentsView classroom={classroom} />
      ) : view === 'student' ? (
        <StudentView
          key={route.id}
          studentId={route.id}
          sessionId={route.sessionId}
          classroom={classroom}
        />
      ) : view === 'session' ? (
        <SessionPage key={route.id} sessionId={route.id} />
      ) : view === 'activities' ? (
        <ActivitiesView classroom={classroom} query={route.query} />
      ) : view === 'print' ? (
        <PrintView classroom={classroom} query={route.query} />
      ) : (
        <PendingView view={view} />
      )}
    </Shell>
  );
}
