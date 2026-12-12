// 학생 화면: 받은 활동(종이로 푼 결과 넣기, 교사가 정하는 기준)과 회차 목록(최신순).
// 회차를 누르면 회차 결과 화면으로 갑니다.
import React, { useState } from 'react';
import { ChevronRight, ClipboardPen, FileText, Tablet } from 'lucide-react';
import {
  createPaperSession,
  findStudent,
  listItemSets,
  studentAssignments,
  studentSessions,
} from './api';
import {
  correctCountLine,
  findItemSet,
  formatDateTime,
  itemSetBriefName,
  itemSetTitle,
  itemSetVariantLabel,
  MEDIUM_LABEL,
  selfReportLabel,
  SESSION_STATUS_LABEL,
  supportCountsLine,
  teacherHref,
} from './labels';
import { Avatar, Crumbs, LoadState, useLoad } from './common';
import CriterionPanel from './CriterionPanel';

export default function StudentView({ studentId }) {
  const [state, reload, setData] = useLoad(async () => {
    const [{ classroom, student }, sessions, assignments, itemSets] = await Promise.all([
      findStudent(studentId),
      studentSessions(studentId),
      studentAssignments(studentId),
      listItemSets(),
    ]);
    return { classroom, student, sessions, assignments, itemSets };
  }, [studentId]);

  const data = state.data;
  // 기준을 저장·삭제하면 서버가 돌려준 그 활동 한 줄로 바꿉니다.
  const replaceAssignment = (next) =>
    setData((d) => ({
      ...d,
      assignments: d.assignments.map((a) => (a.assignmentId === next.assignmentId ? next : a)),
    }));

  return (
    <>
      <Crumbs
        back={data ? teacherHref('classroom', data.classroom.id) : '#/teacher'}
        items={[
          { label: '내 학급', href: '#/teacher' },
          {
            label: data?.classroom.name || '학급',
            href: data && teacherHref('classroom', data.classroom.id),
          },
          { label: data?.student.alias || '학생' },
        ]}
      />
      <LoadState state={state} onRetry={reload} />
      {data && (
        <>
          <header className="tc-heading tc-heading-student">
            <Avatar avatar={data.student.avatar} size={30} />
            <h1>{data.student.alias}</h1>
          </header>
          <AssignmentList
            assignments={data.assignments}
            sessions={data.sessions}
            onChange={replaceAssignment}
          />
          <SessionList sessions={data.sessions} itemSets={data.itemSets} />
        </>
      )}
    </>
  );
}

/**
 * 받은 활동. 활동마다 "종이로 푼 결과 넣기"(새 종이 회차를 만들고 회차 결과 화면으로)와 "기준" 칸.
 * assignments 는 서버의 "학생이 받은 활동" 목록(기준 상태 포함), sessions 는 이 학생의 회차 목록(회차 수를 셈).
 */
function AssignmentList({ assignments, sessions, onChange }) {
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState('');

  const startPaper = async (assignmentId) => {
    if (busyId !== null) return; // 만드는 중에는 한 번만(버튼을 disabled 로 바꾸면 포커스가 사라짐)
    setBusyId(assignmentId);
    setMessage('');
    try {
      const session = await createPaperSession(assignmentId);
      window.location.hash = teacherHref('result', session.sessionId);
    } catch (err) {
      setMessage(err.message);
      setBusyId(null);
    }
  };

  return (
    <section className="tc-section dp-panel" aria-labelledby="tc-assignments-title">
      <h2 id="tc-assignments-title">받은 활동</h2>
      {assignments.length === 0 ? (
        <p className="tc-empty">
          아직 받은 활동이 없습니다. 학급 화면의 "활동 주기"에서 줄 수 있습니다.
        </p>
      ) : (
        <ul className="tc-rows">
          {assignments.map((a) => {
            const name = itemSetBriefName(a.itemSet) || a.itemSet?.code;
            const count = sessions.filter((s) => s.assignmentId === a.assignmentId).length;
            return (
              <li key={a.assignmentId} className="tc-assignment" data-testid={`assignment-${a.assignmentId}`}>
                <div className="tc-assignment-row">
                  <span>
                    <strong>{name}</strong>
                    <span className="tc-meta">
                      {a.itemCount}문항 · 회차 {count}개
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-disabled={busyId !== null}
                    onClick={() => startPaper(a.assignmentId)}
                    aria-label={`${name}: 종이로 푼 결과 넣기`}
                  >
                    <ClipboardPen size={17} aria-hidden="true" />
                    {busyId === a.assignmentId ? '만드는 중…' : '종이로 푼 결과 넣기'}
                  </button>
                </div>
                <CriterionPanel progress={a} name={name} onChange={onChange} />
              </li>
            );
          })}
        </ul>
      )}
      <p className="tc-live" aria-live="polite">
        {message}
      </p>
    </section>
  );
}

/** 회차 목록(서버가 최신순으로 줌). */
function SessionList({ sessions, itemSets }) {
  return (
    <section className="tc-section dp-panel" aria-labelledby="tc-sessions-title">
      <h2 id="tc-sessions-title">회차</h2>
      {sessions.length === 0 ? (
        <p className="tc-empty">아직 푼 회차가 없습니다.</p>
      ) : (
        <ul className="tc-rows">
          {sessions.map((s) => (
            <li key={s.sessionId}>
              <SessionRow session={s} set={findItemSet(itemSets, s.itemSetCode)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SessionRow({ session: s, set }) {
  const web = s.medium === 'WEB';
  const MediumIcon = web ? Tablet : FileText;
  return (
    <a className="tc-card tc-session-row" href={teacherHref('result', s.sessionId)}>
      <span className="tc-session-head">
        <strong>{set ? itemSetTitle(set) : s.itemSetCode}</strong>
        <span className="tc-tags">
          {set && <span className="dp-chip">{itemSetVariantLabel(set)}</span>}
          <span className={`tc-tag tc-medium-${s.medium.toLowerCase()}`}>
            <MediumIcon size={14} aria-hidden="true" />
            {MEDIUM_LABEL[s.medium]}
          </span>
          <span className={`tc-tag tc-session-${s.status.toLowerCase()}`}>
            {SESSION_STATUS_LABEL[s.status]}
          </span>
        </span>
      </span>
      <dl className="tc-session-facts">
        <div>
          <dt>맞힌 문항</dt>
          <dd>{correctCountLine(s.correctItemCount, s.itemCount)}</dd>
        </div>
        <div>
          <dt>사람의 도움</dt>
          <dd>{supportCountsLine(s.supportCounts)}</dd>
        </div>
        {web && (
          <div>
            <dt>태블릿 기록</dt>
            <dd>
              틀린 횟수 합계 {s.wrongCountTotal}번 · 화면 도움말이 열린 문항 {s.hintOpenedItemCount}
              개
            </dd>
          </div>
        )}
        <div>
          <dt>학생의 돌아보기</dt>
          <dd>{selfReportLabel(s.selfReport)}</dd>
        </div>
        <div>
          <dt>날짜</dt>
          <dd>{formatDateTime(s.startedAt)}</dd>
        </div>
      </dl>
      <ChevronRight size={20} aria-hidden="true" className="tc-card-arrow" />
    </a>
  );
}
