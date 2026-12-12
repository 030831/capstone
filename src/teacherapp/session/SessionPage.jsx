// 회차 단독 화면(#/sessions/34). 머리(제목 + 학생 기록으로 돌아가기)와 회차 상세.
import React, { useCallback, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { href } from '../labels.js';
import SessionDetail from './SessionDetail.jsx';
import { pageTitle } from './sessionLogic.js';

export default function SessionPage({ sessionId }) {
  const [info, setInfo] = useState(null);
  const onLoaded = useCallback((s) => {
    setInfo((prev) =>
      prev && prev.alias === s.studentAlias && prev.studentId === s.studentId ? prev : { alias: s.studentAlias, studentId: s.studentId },
    );
  }, []);

  const back = info?.studentId
    ? { to: href('student', info.studentId, sessionId), text: '학생 기록으로 돌아가기' }
    : { to: href('students'), text: '학생 목록으로 돌아가기' };

  return (
    <section className="ta-page ta-ses-pagewrap">
      <div className="ta-page-head">
        <div>
          <h1 className="ta-page-title">{pageTitle(info?.alias)}</h1>
        </div>
        <a className="ta-btn ta-btn-secondary" href={back.to}>
          <ArrowLeft size={16} aria-hidden="true" />
          {back.text}
        </a>
      </div>
      <SessionDetail sessionId={sessionId} layout="page" onLoaded={onLoaded} />
    </section>
  );
}
