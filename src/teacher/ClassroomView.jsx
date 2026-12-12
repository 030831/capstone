// 학급 화면: 살펴볼 것, 학급 코드, 학생 목록과 학생 추가, 활동 주기.
import React from 'react';
import { ExternalLink, KeyRound } from 'lucide-react';
import {
  classroomOverview,
  getClassroom,
  listAssignments,
  listItemSets,
  listStudents,
} from './api';
import { Crumbs, LoadState, useLoad } from './common';
import { StudentList, AddStudentForm } from './ClassroomStudents';
import AssignForm from './AssignForm';
import OverviewPanel from './OverviewPanel';

// 학생 화면 주소. 빌드할 때 서버 주소(VITE_API_BASE)를 정했다면 학생 화면에도 ?api= 로 넘깁니다.
const PLAY_URL =
  './multiplication-worksheet/play.html' +
  (import.meta.env?.VITE_API_BASE
    ? `?api=${encodeURIComponent(import.meta.env.VITE_API_BASE)}`
    : '');

export default function ClassroomView({ classroomId }) {
  const [state, reload, setData] = useLoad(async () => {
    const [classroom, students, assignments, itemSets] = await Promise.all([
      getClassroom(classroomId),
      listStudents(classroomId),
      listAssignments(classroomId),
      listItemSets(),
    ]);
    return { classroom, students, assignments, itemSets };
  }, [classroomId]);
  // 살펴볼 것은 따로 불러옵니다(불러오지 못해도 학급 화면의 나머지는 쓸 수 있게).
  const [overviewState] = useLoad(() => classroomOverview(classroomId), [classroomId]);

  const data = state.data;
  // 학생을 더하거나 활동을 준 뒤에는 그 목록만 다시 받아 화면을 고칩니다(전체를 다시 그리지 않음).
  const refreshStudents = async () => {
    const students = await listStudents(classroomId);
    setData((d) => ({ ...d, students }));
  };
  const refreshAssignments = async () => {
    const assignments = await listAssignments(classroomId);
    setData((d) => ({ ...d, assignments }));
  };

  return (
    <>
      <Crumbs
        back="#/teacher"
        items={[{ label: '내 학급', href: '#/teacher' }, { label: data?.classroom.name || '학급' }]}
      />
      <LoadState state={state} onRetry={reload} />
      {data && (
        <>
          <header className="tc-heading">
            <h1>{data.classroom.name}</h1>
          </header>
          <OverviewPanel state={overviewState} />
          <JoinCodePanel joinCode={data.classroom.joinCode} />
          <section className="tc-section dp-panel" aria-labelledby="tc-students-title">
            <h2 id="tc-students-title">학생</h2>
            <p className="muted">학생을 누르면 그 학생이 받은 활동과 푼 회차를 볼 수 있습니다.</p>
            <StudentList
              students={data.students}
              assignments={data.assignments}
              itemSets={data.itemSets}
            />
            <AddStudentForm classroomId={classroomId} onAdded={refreshStudents} />
          </section>
          <AssignForm
            itemSets={data.itemSets}
            students={data.students}
            onAssigned={refreshAssignments}
          />
        </>
      )}
    </>
  );
}

function JoinCodePanel({ joinCode }) {
  return (
    <section className="tc-joincode dp-panel" aria-labelledby="tc-joincode-title">
      <div>
        <h2 id="tc-joincode-title">
          <KeyRound size={18} aria-hidden="true" />
          학급 코드
        </h2>
        <p className="tc-code" data-testid="join-code">
          {joinCode}
        </p>
        <p className="muted">학생은 이 코드로 들어옵니다.</p>
      </div>
      <a className="btn btn-secondary" href={PLAY_URL} target="_blank" rel="noreferrer">
        학생 화면 열기 (새 창)
        <ExternalLink size={17} aria-hidden="true" />
      </a>
    </section>
  );
}
