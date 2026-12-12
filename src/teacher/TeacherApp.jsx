// 교사 화면의 입구: 로그인 여부를 보고, 주소(#/teacher/...)에 맞는 화면을 고릅니다.
//   #/teacher          학급 목록
//   #/teacher/c/{id}   학급 화면(학급 코드, 학생, 활동 주기)
//   #/teacher/s/{id}   학생 화면(회차 목록, 종이로 푼 결과 넣기)
//   #/teacher/r/{id}   회차 결과 화면
import React, { useEffect, useState } from 'react';
import { LogOut, Server } from 'lucide-react';
import { AUTH_EXPIRED_EVENT, getToken, logout } from './api';
import { parseTeacherRoute } from './labels';
import LoginView from './LoginView';
import ClassListView from './ClassListView';
import ClassroomView from './ClassroomView';
import StudentView from './StudentView';
import ResultView from './ResultView';
import './teacher.css';

/** 지금 주소의 교사 화면. 주소가 바뀌면(hashchange) 다시 읽습니다. */
function useTeacherRoute() {
  const [route, setRoute] = useState(() => parseTeacherRoute(window.location.hash));
  useEffect(() => {
    const change = () => setRoute(parseTeacherRoute(window.location.hash));
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  return route;
}

export default function TeacherApp() {
  const route = useTeacherRoute();
  const [loggedIn, setLoggedIn] = useState(() => Boolean(getToken()));
  const [notice, setNotice] = useState('');

  // 어느 화면에서든 서버가 401 을 주면(api.js 가 신호를 보냄) 로그인 화면으로 바꿉니다.
  useEffect(() => {
    const expired = () => {
      setLoggedIn(false);
      setNotice('로그인이 끝났습니다. 다시 로그인해 주세요.');
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, expired);
  }, []);

  if (!loggedIn) {
    return (
      <div className="design-proto tc-app">
        <LoginView
          notice={notice}
          onLoggedIn={() => {
            setNotice('');
            setLoggedIn(true);
          }}
        />
      </div>
    );
  }

  const signOut = () => {
    logout();
    setNotice('로그아웃했습니다.');
    setLoggedIn(false);
  };

  return (
    <div className="design-proto tc-app">
      <div className="tc-topbar">
        <span className="eyebrow">교사 화면</span>
        <button type="button" className="btn btn-ghost tc-logout" onClick={signOut}>
          <LogOut size={17} aria-hidden="true" />
          로그아웃
        </button>
      </div>
      {/* 사이트 하단의 "이 브라우저에만 저장"은 자료 설계 화면 이야기라, 교사 화면에서는 여기서 바로잡습니다. */}
      <p className="tc-server-note">
        <Server size={15} aria-hidden="true" />
        교사 화면의 기록은 서버에 저장됩니다.
      </p>
      {/* key 를 주소로 두어 화면이 바뀌면 입력 중이던 상태가 남지 않게 합니다. */}
      {route.view === 'classes' && <ClassListView />}
      {route.view === 'classroom' && <ClassroomView key={route.id} classroomId={route.id} />}
      {route.view === 'student' && <StudentView key={route.id} studentId={route.id} />}
      {route.view === 'result' && <ResultView key={route.id} sessionId={route.id} />}
    </div>
  );
}
