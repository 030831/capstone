// 인쇄 스튜디오(DESIGN.md 6절): 기초 수학 학습지 · 생활·안전 그림 활동지 · 관찰·IEP 기초 기록 · 학생 로그인 카드를 A4 미리보기로 보고 인쇄합니다.
// 화면에는 고르기 조작부와 미리보기가 있고, 인쇄하면 종이(.ta-print-sheet)만 나갑니다(print.css).
// 주소: #/print?tab=worksheet|safety|summary|cards&set=<묶음>&student=<학생>
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import * as api from '../api.js';
import { printHref } from '../labels.js';
import { activeStudents, isSafetySet } from '../activities/activityLogic.js';
import WorksheetTab from './WorksheetTab.jsx';
import SafetyTab from './SafetyTab.jsx';
import SummaryTab from './SummaryTab.jsx';
import CardsTab from './CardsTab.jsx';
import { ErrorBox, Loading } from './common.jsx';
import { EmptyPanel } from '../panels.jsx';
import { SegmentedTabs } from '../../ui/primitives/index.js';
import { PRINT_TABS, initialPrintState, tabForSet } from './printLogic.js';
import './print.css';

function PrintBody({ classroom, query }) {
  const init = useMemo(() => initialPrintState(query), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [data, setData] = useState({ status: 'loading' });
  const [tab, setTab] = useState(init.tab);
  const [setId, setSetId] = useState(init.setId);
  const [studentId, setStudentId] = useState(init.studentId);
  const [printable, setPrintable] = useState(false);

  // 인쇄 규칙(@media print)이 이 화면에서만 켜지도록 body 에 표지를 붙입니다.
  useEffect(() => {
    document.body.classList.add('ta-print-active');
    return () => document.body.classList.remove('ta-print-active');
  }, []);

  // 주소가 같은 화면 안에서 바뀌면(링크로 들어옴) 그 값으로 다시 맞춥니다.
  const queryKey = [query?.tab, query?.set, query?.student].join('|');
  const firstKey = useRef(queryKey);
  useEffect(() => {
    if (firstKey.current === queryKey) return;
    firstKey.current = queryKey;
    const next = initialPrintState(query);
    setTab(next.tab);
    setSetId(next.setId);
    setStudentId(next.studentId);
  }, [queryKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => {
    let alive = true;
    setData({ status: 'loading' });
    Promise.all([api.listItemSets(classroom.id), api.listStudents(classroom.id)])
      .then(([sets, students]) => alive && setData({ status: 'ok', sets, students: activeStudents(students) }))
      .catch((e) => alive && e.kind !== 'auth' && setData({ status: 'error', error: e.message }));
    return () => {
      alive = false;
    };
  }, [classroom.id]);

  useEffect(() => load(), [load]);

  // 생활·안전 묶음 번호가 수학 탭 주소로 들어왔으면(활동 격자의 "이 활동 인쇄") 알맞은 탭으로 옮깁니다.
  useEffect(() => {
    if (data.status !== 'ok') return;
    const isSafetyId = (id) => data.sets.some((s) => s.id === id && isSafetySet(s));
    const next = tabForSet(tab, setId, isSafetyId);
    if (next !== tab) setTab(next);
  }, [data, tab, setId]);

  // 고른 값을 주소에 남겨 새로 고침·공유해도 같은 종이가 열리게 합니다(화면 이동 없이 주소만 바꿈).
  useEffect(() => {
    const next = printHref({
      tab,
      set: tab === 'worksheet' || tab === 'safety' ? setId : null,
      student: tab === 'summary' ? studentId : null,
    });
    if (window.location.hash !== next) window.history.replaceState(null, '', next);
  }, [tab, setId, studentId]);

  return (
    <section className="ta-page ta-print-root" aria-labelledby="ta-print-title">
      <header className="ta-page-head ta-print-head">
        <div>
          <h1 id="ta-print-title" className="ta-page-title">
            인쇄
          </h1>
          <p className="ta-page-sub">
            학습지, 그림 활동지, 관찰 기록 요약표, 학생 로그인 카드를 A4 종이로 인쇄합니다.
          </p>
        </div>
        <button type="button" className="ta-btn ta-btn-ink" onClick={() => window.print()} disabled={!printable}>
          <Printer size={18} aria-hidden="true" />
          인쇄하기
        </button>
      </header>

      <div className="ta-print-tabs">
        <SegmentedTabs
          idPrefix="ta-print"
          ariaLabel="인쇄할 종이"
          tabs={PRINT_TABS}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div
        id={`ta-print-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`ta-print-tab-${tab}`}
        className="ta-print-panel"
      >
        {data.status === 'loading' && <Loading text="학급 자료를 불러오는 중입니다." />}
        {data.status === 'error' && <ErrorBox message={data.error} onRetry={load} />}
        {data.status === 'ok' && tab === 'worksheet' && (
          <WorksheetTab sets={data.sets} setId={setId} onSetId={setSetId} classroomId={classroom.id} onPrintable={setPrintable} />
        )}
        {data.status === 'ok' && tab === 'safety' && (
          <SafetyTab sets={data.sets} setId={setId} onSetId={setSetId} classroomId={classroom.id} onPrintable={setPrintable} />
        )}
        {data.status === 'ok' && tab === 'summary' && (
          <SummaryTab
            classroom={classroom}
            students={data.students}
            studentId={studentId}
            onStudentId={setStudentId}
            onPrintable={setPrintable}
          />
        )}
        {data.status === 'ok' && tab === 'cards' && (
          <CardsTab classroom={classroom} students={data.students} onPrintable={setPrintable} />
        )}
      </div>
    </section>
  );
}

export default function PrintView({ classroom, query }) {
  if (!classroom) {
    return (
      <section className="ta-page" aria-labelledby="ta-print-title">
        <header className="ta-page-head">
          <h1 id="ta-print-title" className="ta-page-title">
            인쇄
          </h1>
        </header>
        <EmptyPanel illustration="classroom">
          학급이 없습니다. 위쪽에서 학급을 만들면 로그인 카드와 활동지를 인쇄할 수 있습니다.
        </EmptyPanel>
      </section>
    );
  }
  return <PrintBody key={classroom.id} classroom={classroom} query={query} />;
}
