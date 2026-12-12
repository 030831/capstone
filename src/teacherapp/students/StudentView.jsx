// 학생 한 명(#/students/12, #/students/12/s/34): 위에 그림·가명과 "활동 주기", 그 아래 받은 활동마다 기록 격자 하나.
// 기준: docs/design/DESIGN.md 6절 "학생(수업 뒤)", src/teacherapp/students/students.css
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Lock, LockOpen, NotebookPen, Printer, Send } from 'lucide-react';
import * as api from '../api.js';
import { formatDateTime, href, printHref } from '../labels.js';
import { StatusBadge } from '../../ui/primitives/index.js';
import { StampLegend } from '../HelpStamp.jsx';
import { EmptyPanel, SkeletonRows } from '../panels.jsx';
import StudentAvatar from '../../student/avatars.jsx';
import AssignmentGrid from './AssignmentGrid.jsx';
import { findSessionGroup, mergeAssignments } from './gridLogic.js';
import './students.css';

export default function StudentView({ studentId, sessionId = null }) {
  const [student, setStudent] = useState(null);
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState(null);
  const [reloadError, setReloadError] = useState('');
  const [notes, setNotes] = useState({ status: 'loading', list: [] });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const fetchAll = useCallback(async () => {
    const [assignments, sessions] = await Promise.all([
      api.studentAssignments(studentId),
      api.studentSessions(studentId),
    ]);
    return mergeAssignments(assignments, sessions);
  }, [studentId]);

  const load = useCallback(async () => {
    setError(null);
    setGroups(null);
    try {
      const [who, merged] = await Promise.all([api.getStudent(studentId), fetchAll()]);
      if (!alive.current) return;
      setStudent(who);
      setGroups(merged);
    } catch (e) {
      if (alive.current && e.kind !== 'auth') setError(e.message);
    }
  }, [studentId, fetchAll]);

  // 화면을 다시 그리지 않고 값만 새로 받는다(종이 입력 중에도 입력칸이 유지된다).
  const reload = useCallback(async () => {
    try {
      const merged = await fetchAll();
      if (alive.current) {
        setGroups(merged);
        setReloadError('');
      }
    } catch (e) {
      if (alive.current && e.kind !== 'auth') setReloadError(e.message);
    }
  }, [fetchAll]);

  useEffect(() => {
    load();
  }, [load]);

  // 최근 관찰 메모(실패해도 기록 격자는 그대로 보입니다).
  useEffect(() => {
    let alive = true;
    setNotes({ status: 'loading', list: [] });
    api
      .listStudentNotes(studentId, { limit: 6 })
      .then((list) => alive && setNotes({ status: 'ok', list }))
      .catch((e) => alive && e.kind !== 'auth' && setNotes({ status: 'error', list: [], message: e.message }));
    return () => {
      alive = false;
    };
  }, [studentId]);

  const select = useCallback(
    (id) => {
      window.location.hash = href('student', studentId, id || undefined);
    },
    [studentId],
  );

  const title = student?.alias || '학생';
  const sessionMissing = groups && sessionId != null && !findSessionGroup(groups, sessionId);

  return (
    <section className="ta-page ta-stu-page" aria-labelledby="ta-stu-title">
      <a className="ta-stu-back" href={href('students')}>
        <ChevronLeft size={18} aria-hidden="true" />
        학생
      </a>
      <header className="ta-page-head ta-stu-head">
        <div className="ta-stu-headline">
          {student && <StudentAvatar id={student.avatar} size={56} />}
          <div>
            <h1 id="ta-stu-title" className="ta-page-title">
              {title}
            </h1>
            {student && (
              <p className="ta-stu-headmeta">
                <StatusBadge
                  tone={student.hasPin ? 'leaf' : 'neutral'}
                  size="sm"
                  icon={student.hasPin ? <Lock size={12} /> : <LockOpen size={12} />}
                >
                  {student.hasPin ? 'PIN 있음' : 'PIN 없음'}
                </StatusBadge>
                {groups && <span className="ta-muted">받은 활동 {groups.length}개</span>}
              </p>
            )}
          </div>
        </div>
        <div className="ta-stu-headactions">
          <a className="ta-btn ta-btn-secondary" href={printHref({ tab: 'summary', student: studentId })}>
            <Printer size={18} aria-hidden="true" />
            관찰 기록 인쇄
          </a>
          <a className="ta-btn ta-btn-primary" href={`#/activities?student=${studentId}`}>
            <Send size={18} aria-hidden="true" />
            활동 주기
          </a>
        </div>
      </header>

      {error ? (
        <div className="ta-error-box" role="alert">
          <div>
            <p>{error}</p>
            <button type="button" className="ta-btn ta-btn-secondary" onClick={load}>
              다시 시도
            </button>
          </div>
        </div>
      ) : groups == null ? (
        <>
          <p className="ta-stu-loading" role="status">
            <span className="ta-spinner" aria-hidden="true" />
            기록을 불러오는 중입니다.
          </p>
          <SkeletonRows count={4} avatar={false} />
        </>
      ) : groups.length === 0 ? (
        <EmptyPanel
          illustration="records"
          testId="student-empty"
          action={
            <a className="ta-btn ta-btn-primary" href={`#/activities?student=${studentId}`}>
              <Send size={18} aria-hidden="true" />
              활동 주기
            </a>
          }
        >
          아직 받은 활동이 없습니다.
        </EmptyPanel>
      ) : (
        <>
          <StampLegend className="ta-stu-legend" />
          {reloadError && (
            <p className="ta-inline-error" role="alert">
              기록을 새로 받지 못했습니다. {reloadError}{' '}
              <button type="button" className="ta-link-btn" onClick={reload}>
                다시 시도
              </button>
            </p>
          )}
          {sessionMissing && (
            <p className="ta-inline-error" role="status">
              {sessionId}번 회차는 이 학생의 기록에 없습니다.{' '}
              <a href={href('student', studentId)}>선택 해제</a>
            </p>
          )}
          {groups.map((g) => (
            <AssignmentGrid
              key={g.assignmentId}
              group={g}
              studentId={studentId}
              selectedSessionId={sessionId}
              onSelect={select}
              onReload={reload}
            />
          ))}
        </>
      )}

      <section className="ta-stu-notes" aria-labelledby="ta-stu-notes-title" data-testid="student-notes">
        <h2 id="ta-stu-notes-title" className="ta-h2">
          <NotebookPen size={20} aria-hidden="true" />
          최근 관찰 메모
        </h2>
        {notes.status === 'loading' ? (
          <p className="ta-muted">불러오는 중입니다.</p>
        ) : notes.status === 'error' ? (
          <p className="ta-muted">관찰 메모를 불러오지 못했습니다. {notes.message}</p>
        ) : notes.list.length === 0 ? (
          <p className="ta-muted">아직 남긴 관찰 메모가 없습니다. 오늘 화면에서 학생을 눌러 한 줄 메모를 남길 수 있습니다.</p>
        ) : (
          <ul className="ta-stu-notelist">
            {notes.list.map((n) => (
              <li key={n.id}>
                <span className="ta-stu-notedate ta-num">{formatDateTime(n.createdAt)}</span>
                <span className="ta-stu-notetext">{n.text}</span>
                {n.itemLabel && <span className="ta-chip">{n.itemLabel}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
