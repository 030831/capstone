// 회차 결과 화면: 한 회차의 문항별 결과. 맨 위 "이 회차의 기록"에 서버가 규칙으로 만든 요약 문장이 있고,
// 태블릿 회차는 서버가 센 기록을 보여 주고, 종이 회차는 교사가 학생이 적은 값을 옮겨 적습니다.
// 사람의 도움은 두 회차 모두 교사가 고릅니다. 저장하면 요약 문장을 다시 불러옵니다.
import React from 'react';
import { Info, Printer } from 'lucide-react';
import { findStudent, sessionDetail, sessionSummary } from './api';
import {
  formatDateTime,
  itemSetBriefName,
  MEDIUM_LABEL,
  selfReportLabel,
  SESSION_STATUS_LABEL,
  teacherHref,
} from './labels';
import { Crumbs, LoadState, useLoad } from './common';
import ResultItem from './ResultItem';
import PaperFinishForm from './PaperFinishForm';
import SessionSummary from './SessionSummary';

export default function ResultView({ sessionId }) {
  const [state, reload, setData] = useLoad(async () => {
    const detail = await sessionDetail(sessionId);
    const { classroom, student } = await findStudent(detail.studentId);
    return { detail, classroom, student };
  }, [sessionId]);
  const [summaryState, reloadSummary, setSummary] = useLoad(
    () => sessionSummary(sessionId),
    [sessionId],
  );
  // 저장한 뒤 요약을 다시 받습니다. 받는 동안에는 이전 문장을 그대로 둡니다(칸이 깜빡이지 않게).
  const refreshSummary = () =>
    sessionSummary(sessionId).then(
      (summary) => setSummary(summary),
      () => reloadSummary(),
    );

  const data = state.data;

  // 저장 API 가 돌려준 문항 한 줄로 그 문항만 바꿉니다.
  const replaceRow = (row) => {
    setData((d) => ({
      ...d,
      detail: {
        ...d.detail,
        items: d.detail.items.map((r) => (r.itemId === row.itemId ? row : r)),
      },
    }));
    refreshSummary();
  };
  // 종이 회차를 마친 뒤 상태·돌아보기·마친 시각을 바꿉니다.
  const markCompleted = (done) => {
    setData((d) => ({
      ...d,
      detail: {
        ...d.detail,
        status: done.status,
        selfReport: done.selfReport,
        completedAt: done.completedAt,
      },
    }));
    refreshSummary();
  };

  const crumbs = [
    { label: '내 학급', href: '#/teacher' },
    {
      label: data?.classroom.name || '학급',
      href: data && teacherHref('classroom', data.classroom.id),
    },
    { label: data?.student.alias || '학생', href: data && teacherHref('student', data.student.id) },
    { label: data ? `${MEDIUM_LABEL[data.detail.medium]} 회차` : '회차' },
  ];

  return (
    <>
      <Crumbs back={data ? teacherHref('student', data.student.id) : '#/teacher'} items={crumbs} />
      <LoadState state={state} onRetry={reload} />
      {data && (
        <div className="tc-result" data-medium={data.detail.medium}>
          <ResultHeader detail={data.detail} />
          <SessionSummary state={summaryState} />
          <ColumnNotice paper={data.detail.medium === 'PAPER'} />
          <ol className="tc-items">
            {data.detail.items.map((row) => (
              <li key={row.itemId}>
                <ResultItem
                  sessionId={data.detail.sessionId}
                  medium={data.detail.medium}
                  row={row}
                  onSaved={replaceRow}
                />
              </li>
            ))}
          </ol>
          {data.detail.medium === 'PAPER' && data.detail.status === 'IN_PROGRESS' && (
            <PaperFinishForm sessionId={data.detail.sessionId} onCompleted={markCompleted} />
          )}
        </div>
      )}
    </>
  );
}

/** 위쪽: 학생 가명, 묶음, 태블릿/종이, 상태, 날짜, 인쇄 버튼. */
function ResultHeader({ detail }) {
  return (
    <header className="tc-result-head dp-panel">
      <div className="tc-result-title">
        <h1>
          {detail.studentAlias} <span>· 회차 결과</span>
        </h1>
        <button
          type="button"
          className="btn btn-secondary tc-no-print"
          onClick={() => window.print()}
        >
          <Printer size={17} aria-hidden="true" />
          인쇄
        </button>
      </div>
      <dl className="tc-facts">
        <div>
          <dt>묶음</dt>
          <dd>{itemSetBriefName(detail.itemSet) || detail.itemSetCode}</dd>
        </div>
        <div>
          <dt>푼 방식</dt>
          <dd>{MEDIUM_LABEL[detail.medium]}</dd>
        </div>
        <div>
          <dt>상태</dt>
          <dd data-testid="session-status">{SESSION_STATUS_LABEL[detail.status]}</dd>
        </div>
        <div>
          <dt>시작한 날짜</dt>
          <dd>{formatDateTime(detail.startedAt)}</dd>
        </div>
        {detail.completedAt && (
          <div>
            <dt>마친 날짜</dt>
            <dd>{formatDateTime(detail.completedAt)}</dd>
          </div>
        )}
        <div>
          <dt>학생의 돌아보기</dt>
          <dd>{selfReportLabel(detail.selfReport)}</dd>
        </div>
      </dl>
    </header>
  );
}

/** 칸의 뜻: 화면 도움말과 사람의 도움은 서로 다른 기록입니다. */
function ColumnNotice({ paper }) {
  return (
    <p className="dp-notice tc-notice">
      <Info size={17} aria-hidden="true" />
      <span>
        {paper
          ? '종이 회차입니다. 학생이 종이에 적은 값을 옮겨 적고 저장하면 서버가 채점합니다. 틀린 횟수·그림을 누른 횟수·화면 도움말은 태블릿에서만 셉니다.'
          : '틀린 횟수·그림을 누른 횟수·화면 도움말은 태블릿이 센 기록입니다.'}{' '}
        사람의 도움은 옆에서 본 사람이 고르는 기록이며, 화면 도움말과 따로 저장됩니다.
      </span>
    </p>
  );
}
