// ③ 수업 관찰·IEP 기초 기록 요약표: 학생 한 명 + 기간을 고르면 활동별 회차 수, 도움 도장 변화, 교사 기준 상태, 관찰 메모가 표로 놓입니다.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '../api.js';
import { PageFrame, SummarySheet } from './Sheets.jsx';
import { EmptyBox, ErrorBox, Loading } from './common.jsx';
import { SUMMARY_PERIODS, buildSummary, periodRange, rangeText, seoulDay, summaryPages } from './printLogic.js';
import { PopoverSelect, SegmentedTabs } from '../../ui/primitives/index.js';

const DAY_MS = 86_400_000;

export default function SummaryTab({ classroom, students, studentId, onStudentId, onPrintable }) {
  const today = useMemo(() => seoulDay(new Date()), []);
  const [period, setPeriod] = useState('2w');
  const [custom, setCustom] = useState({ from: seoulDay(new Date(Date.now() - 27 * DAY_MS)), to: today });
  const [data, setData] = useState({ status: 'idle' });
  const range = periodRange(period, new Date(), custom);

  // 학생을 고르지 않았으면 첫 학생을 고릅니다.
  useEffect(() => {
    if (studentId == null && students.length > 0) onStudentId(students[0].id);
  }, [studentId, students, onStudentId]);

  const student = students.find((s) => s.id === studentId) || null;
  const rangeKey = range ? `${range.from}|${range.to}` : '';

  const load = useCallback(() => {
    if (!studentId || !range) {
      setData({ status: 'idle' });
      return undefined;
    }
    let alive = true;
    setData({ status: 'loading' });
    Promise.all([
      api.studentAssignments(studentId),
      api.studentSessions(studentId),
      api.listStudentNotes(studentId, { limit: 100, from: range.from, to: range.to }).catch((e) => {
        if (e.kind === 'auth') throw e;
        return null;
      }),
    ])
      .then(([assignments, sessions, notes]) => alive && setData({ status: 'ok', assignments, sessions, notes: notes || [], notesFailed: notes == null }))
      .catch((e) => alive && e.kind !== 'auth' && setData({ status: 'error', error: e.message }));
    return () => {
      alive = false;
    };
  }, [studentId, rangeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => load(), [load]);

  const summary = useMemo(
    () => (data.status === 'ok' && range ? buildSummary({ assignments: data.assignments, sessions: data.sessions, notes: data.notes, range }) : null),
    [data, rangeKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const pages = useMemo(() => (summary ? summaryPages(summary) : []), [summary]);

  useEffect(() => {
    onPrintable(Boolean(summary));
    return () => onPrintable(false);
  }, [summary, onPrintable]);

  if (students.length === 0) {
    return (
      <EmptyBox illustration="students" linkHref="#/students" linkText="학생 추가하러 가기">
        아직 학생이 없습니다. 학생을 추가하고 활동을 마치면 관찰 기록 요약표를 인쇄할 수 있습니다.
      </EmptyBox>
    );
  }

  return (
    <>
      <div className="ta-print-controls">
        <div className="ta-field ta-print-field-box">
          <label className="ta-field-label" htmlFor="ta-print-student">
            학생 고르기
          </label>
          <PopoverSelect
            id="ta-print-student"
            fullWidth
            value={studentId ?? ''}
            placeholder="학생을 고르세요"
            options={students.map((s) => ({ value: s.id, label: s.alias }))}
            onChange={(v) => onStudentId(v === '' ? null : Number(v))}
          />
        </div>
        <div className="ta-field ta-print-field-box">
          <span className="ta-field-label" id="ta-print-period-label">
            기간
          </span>
          <SegmentedTabs
            idPrefix="ta-print-period"
            ariaLabel="기간 고르기"
            value={period}
            onChange={setPeriod}
            tabs={SUMMARY_PERIODS.map((p) => ({ id: p.id, label: p.label }))}
          />
        </div>
        {period === 'custom' && (
          <div className="ta-print-dates">
            <div className="ta-field ta-print-field-box">
              <label className="ta-field-label" htmlFor="ta-print-from">
                시작 날짜
              </label>
              <input id="ta-print-from" type="date" className="ta-input" value={custom.from} max={today} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
            </div>
            <div className="ta-field ta-print-field-box">
              <label className="ta-field-label" htmlFor="ta-print-to">
                끝 날짜
              </label>
              <input id="ta-print-to" type="date" className="ta-input" value={custom.to} max={today} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </div>
          </div>
        )}
      </div>
      {range && <p className="ta-print-hint ta-num">기간 {rangeText(range)}</p>}
      {!range && <p className="ta-print-hint">시작 날짜와 끝 날짜를 모두 고르세요.</p>}

      <div id={`ta-print-period-panel-${period}`} role="tabpanel" aria-labelledby={`ta-print-period-tab-${period}`}>
        {data.status === 'loading' && <Loading text="기록을 불러오는 중입니다." />}
        {data.status === 'error' && <ErrorBox message={data.error} onRetry={load} />}
        {data.status === 'ok' && data.notesFailed && (
          <p className="ta-inline-error" role="status">
            관찰 메모를 불러오지 못해 표에서 뺐습니다. 다시 열면 불러옵니다.
          </p>
        )}
        {summary && summary.rows.length === 0 && (
          <EmptyBox illustration="records" linkHref={`#/activities?student=${studentId}`} linkText="활동 주기로 가기">
            {student ? `${student.alias} 학생은 받은 활동이 아직 없습니다.` : '받은 활동이 아직 없습니다.'} 활동을 주고 푼 뒤에 이
            표를 인쇄할 수 있습니다.
          </EmptyBox>
        )}
        {summary && summary.rows.length > 0 && (
          <div className="ta-print-stage">
            {pages.map((page, i) => (
              <PageFrame key={i} label={`관찰·IEP 기초 기록 ${i + 1}쪽`}>
                <SummarySheet
                  student={student}
                  classroomName={classroom.name}
                  range={range}
                  today={today}
                  page={page}
                  pageNo={i + 1}
                  pageCount={pages.length}
                />
              </PageFrame>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
