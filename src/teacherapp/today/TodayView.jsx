// 교사 앱 · 오늘(수업 중) 화면. 기준: docs/design/DESIGN.md 6절.
// 맨 위 요약 카드 4장 → 학생 표(한 명이 한 줄) → 수업 뒤 확인할 기록.
// "살펴볼 것"(화면 도움말이 열린 채 풀이 중, 3분 넘게 무응답)인 줄만 왼쪽 귤색 띠가 붙고 맨 위로 올라온다.
// 학생 줄을 누르면 페이지를 옮기지 않고 오른쪽에 학생 미러링 드로어가 열린다.
// 자료는 실시간 연결(SSE)이 이어져 있으면 신호가 올 때만, 끊기면 10초마다 다시 읽는다.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCheck, ChevronRight, CircleAlert, Hourglass, RefreshCw, Users } from 'lucide-react';
import { orderLiveStudents } from '../labels.js';
import HelpStamp, { StampLegend } from '../HelpStamp.jsx';
import StudentAvatar from '../../student/avatars.jsx';
import { LiveDot } from '../../ui/primitives/index.js';
import StampPopover from './StampPopover.jsx';
import StudentLiveDrawer from '../live/StudentLiveDrawer.jsx';
import useClassroomStream from '../live/useClassroomStream.js';
import { batchTouchesStudent, streamLabel } from '../live/liveStreamLogic.js';
import useTodayLive from './useTodayLive.js';
import { EmptyPanel, SkeletonRows } from '../panels.jsx';
import {
  countLook,
  countWeb,
  lastUpdateNote,
  liveRowModel,
  overviewHref,
  overviewKindLabel,
  overviewShown,
  OVERVIEW_SHOWN,
  recordedMessage,
  refreshErrorLine,
  summaryCards,
} from './todayLogic.js';
import './today.css';

function StateBox({ children }) {
  return <div className="ta-empty ta-today-state">{children}</div>;
}

function LiveRow({ model, openKey, selected, onStampClick, onOpenStudent }) {
  const cls = `ta-today-row${model.look ? ' is-look' : ''}${selected ? ' is-selected' : ''}`;
  return (
    <tr
      className={cls}
      data-testid="live-row"
      data-student-id={model.studentId}
      data-look={model.look ? 'true' : 'false'}
      // 줄의 빈 곳을 눌러도 학생 창이 열린다(안의 버튼·링크는 각자 동작).
      onClick={(e) => {
        if (e.target.closest('button, a')) return;
        onOpenStudent(model.studentId, e.currentTarget.querySelector('.ta-today-student'));
      }}
    >
      <th scope="row" className="ta-today-c-student">
        <button
          type="button"
          className="ta-today-student"
          aria-haspopup="dialog"
          data-testid="open-student-drawer"
          onClick={(e) => onOpenStudent(model.studentId, e.currentTarget)}
        >
          <StudentAvatar id={model.avatar} size={40} />
          <span className="ta-today-alias">{model.alias}</span>
          <ChevronRight size={16} aria-hidden="true" className="ta-today-student-go" />
        </button>
      </th>
      <td className="ta-today-c-activity">{model.activity || <span className="ta-muted">—</span>}</td>
      <td className="ta-today-c-stamps">
        {model.stamps.length > 0 ? (
          <div className="ta-today-stamps">
            {model.stamps.map((s) => {
              const key = `${model.studentId}-${s.itemId}`;
              return (
                <HelpStamp
                  key={s.itemId}
                  stamp={s.stamp}
                  size="lg"
                  empty={s.empty}
                  current={s.current}
                  data-testid="live-stamp"
                  data-item-label={s.label}
                  data-stamp-key={key}
                  aria-haspopup={s.clickable ? 'dialog' : undefined}
                  aria-expanded={s.clickable ? openKey === key : undefined}
                  onClick={s.clickable ? (e) => onStampClick(e.currentTarget, model, s) : undefined}
                />
              );
            })}
          </div>
        ) : (
          model.stampNote && <span className="ta-today-note">{model.stampNote}</span>
        )}
      </td>
      <td className="ta-today-c-status">
        {model.look && <span className="ta-visually-hidden">살펴볼 것: </span>}
        {model.statusText && <span className="ta-today-status">{model.statusText}</span>}
        {model.action && (
          <a className="ta-today-action" href={model.action.href}>
            {model.action.text}
          </a>
        )}
      </td>
    </tr>
  );
}

function AfterList({ items }) {
  const [expanded, setExpanded] = useState(false);
  const shown = overviewShown(items, expanded);
  const rest = items.length - OVERVIEW_SHOWN;
  return (
    <section className="ta-today-after" aria-labelledby="ta-today-after-h" data-testid="today-after">
      <h2 id="ta-today-after-h" className="ta-h2">
        수업 뒤에 확인할 기록
      </h2>
      <ul className="ta-today-after-list">
        {shown.map((it, i) => (
          <li key={`${it.kind}-${it.assignmentId}-${it.sessionId ?? 'x'}-${i}`}>
            <a className="ta-today-after-row" href={overviewHref(it)} data-testid="today-after-item">
              <span className="ta-today-after-kind">{overviewKindLabel(it.kind)}</span>
              <span className="ta-today-after-main">
                <strong>{it.studentAlias}</strong>
                {it.itemSet && <span className="ta-muted"> {it.itemSet.unitLabel} {it.itemSet.unitPlace}</span>}
                <span className="ta-today-after-text">{it.text}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" className="ta-today-after-go" />
            </a>
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <button type="button" className="ta-btn ta-btn-quiet" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? '줄여서 보기' : `나머지 ${rest}건 보기`}
        </button>
      )}
    </section>
  );
}

const CARD_ICON = { active: Users, look: CircleAlert, done: CheckCheck, approvals: Hourglass };

function SummaryCards({ cards }) {
  return (
    <ul className="ta-today-cards" aria-label="오늘 요약">
      {cards.map((c) => {
        const Icon = CARD_ICON[c.key];
        const inner = (
          <>
            <span className="ta-card-top">
              <span className="ta-card-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={2.3} />
              </span>
              <span className="ta-card-label">{c.label}</span>
              {c.href && <ChevronRight size={18} aria-hidden="true" className="ta-card-go" />}
            </span>
            <span className="ta-card-value ta-num">
              {c.value}
              {c.unit && <span className="ta-card-unit">{c.unit}</span>}
            </span>
            <span className="ta-card-hint">{c.hint}</span>
          </>
        );
        return (
          <li key={c.key} className={`ta-card is-${c.tone}`} data-testid={`today-card-${c.key}`}>
            {c.href ? (
              <a className="ta-card-body is-link" href={c.href} data-testid="today-card-link-approvals">
                {inner}
              </a>
            ) : (
              <div className="ta-card-body">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function TodayView({ classroom }) {
  const classroomId = classroom?.id ?? null;
  const reloadRef = useRef(null);
  const drawerRef = useRef(null);
  const [drawerPulse, setDrawerPulse] = useState(0);

  // 실시간 신호: 약 0.2초 단위로 묶여 오면 /live·요약을 다시 읽고, 열린 학생 창이 그 학생 것이면 그 창도 다시 읽게 한다.
  const onSignals = useCallback((batch) => {
    reloadRef.current?.();
    const id = drawerRef.current;
    if (id != null && batchTouchesStudent(batch, id)) setDrawerPulse((n) => n + 1);
  }, []);
  const { state: streamState } = useClassroomStream(classroomId, onSignals);
  const { data, overview, summary, error, lastOkAt, ready, refreshing, reload } = useTodayLive(classroomId, streamState);
  reloadRef.current = reload;

  const [open, setOpen] = useState(null); // { key, studentId, itemId, sessionId, anchor }
  const [drawerStudentId, setDrawerStudentId] = useState(null);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef(null);
  drawerRef.current = drawerStudentId;

  const students = useMemo(() => orderLiveStudents(data?.students), [data]);
  const rows = useMemo(() => students.map(liveRowModel), [students]);
  const lookCount = useMemo(() => countLook(data?.students), [data]);
  const cards = useMemo(
    () => summaryCards({ summary, lookCount, webCount: countWeb(data?.students) }),
    [summary, lookCount, data],
  );
  const drawerStudent = drawerStudentId != null ? data?.students.find((s) => s.studentId === drawerStudentId) || null : null;

  // 10초 새로 고침으로 지낼 때(실시간 연결이 없을 때)는 한 번 읽을 때마다 열린 학생 창도 다시 읽는다.
  useEffect(() => {
    if (streamState !== 'live' && drawerRef.current != null && lastOkAt) setDrawerPulse((n) => n + 1);
  }, [lastOkAt, streamState]);

  // 학급을 바꾸면 열린 창을 닫는다.
  useEffect(() => {
    setOpen(null);
    setDrawerStudentId(null);
    setNotice('');
  }, [classroomId]);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const openStudent = useCallback((studentId, anchor) => {
    anchor?.focus?.({ preventScroll: true });
    setOpen(null);
    setDrawerStudentId(studentId);
  }, []);

  const closePopover = useCallback(() => {
    setOpen((cur) => {
      if (cur) {
        const key = cur.key;
        // 닫힌 뒤 포커스는 누른 도장으로 돌아간다(표가 다시 그려져도 같은 도장을 찾는다).
        setTimeout(() => {
          document.querySelector(`[data-stamp-key="${key}"]`)?.focus();
        }, 0);
      }
      return null;
    });
  }, []);

  const onStampClick = useCallback(
    (anchor, model, stampRow) => {
      const key = `${model.studentId}-${stampRow.itemId}`;
      if (open?.key === key) {
        closePopover();
        return;
      }
      setOpen({ key, studentId: model.studentId, itemId: stampRow.itemId, sessionId: model.sessionId, anchor });
    },
    [open, closePopover],
  );

  // 열린 창의 학생·문항이 새 자료에서 사라지면(회차가 끝남 등) 닫는다.
  const popStudent = open ? data?.students.find((s) => s.studentId === open.studentId) : null;
  const popItem =
    popStudent?.webSession && popStudent.webSession.sessionId === open?.sessionId
      ? popStudent.webSession.items.find((i) => i.itemId === open.itemId)
      : null;
  useEffect(() => {
    if (open && data && !popItem) setOpen(null);
  }, [open, data, popItem]);

  const onSaved = useCallback(
    (level) => {
      const label = popItem?.label || '';
      const message = recordedMessage(label, level);
      closePopover();
      clearTimeout(noticeTimer.current);
      setNotice(message);
      noticeTimer.current = setTimeout(() => setNotice(''), 8000);
      reload();
    },
    [popItem, closePopover, reload],
  );

  if (!classroom) {
    return (
      <section className="ta-page ta-today">
        <h1 className="ta-page-title">오늘</h1>
        <EmptyPanel illustration="classroom" className="ta-today-state">
          아직 학급이 없습니다. 위쪽의 학급 고르기에서 학급을 만들면 수업 중인 학생을 이 화면에서 볼 수 있습니다.
        </EmptyPanel>
      </section>
    );
  }

  const clock = lastUpdateNote(lastOkAt);

  return (
    <section className="ta-page ta-today" aria-busy={!ready}>
      <div className="ta-today-head">
        <div className="ta-today-titles">
          <h1 className="ta-page-title">오늘</h1>
          <p className="ta-page-sub">학생 줄을 누르면 지금 태블릿 화면을 옆에서 볼 수 있고, 도장을 누르면 도움을 기록할 수 있습니다.</p>
        </div>
        <div className="ta-today-refresh">
          <span className="ta-today-refresh-note ta-num" data-testid="today-refresh-note" data-stream={streamState}>
            <LiveDot state={streamState} label={streamLabel(streamState)} />
            {clock && <span className="ta-today-clock">{clock}</span>}
          </span>
          <button type="button" className="ta-btn ta-btn-secondary" onClick={reload} aria-busy={refreshing}>
            <RefreshCw size={16} aria-hidden="true" className={refreshing ? 'ta-today-spin' : undefined} />
            지금 새로 고침
          </button>
        </div>
      </div>

      <SummaryCards cards={cards} />

      {/* 도움을 기록한 결과를 화면 낭독기와 화면에 알린다. */}
      <p className="ta-today-notice" role="status" aria-live="polite" data-testid="today-notice">
        {notice}
      </p>

      {!ready && (
        <StateBox>
          <p className="ta-today-loading" role="status">
            <span className="ta-spinner" aria-hidden="true" /> 수업 중인 학생을 불러오는 중입니다
          </p>
          <SkeletonRows count={3} />
        </StateBox>
      )}

      {ready && !data && (
        <div className="ta-error-box" role="alert">
          <div>
            <p>수업 중인 학생을 불러오지 못했습니다. {error}</p>
            <button type="button" className="ta-btn ta-btn-secondary" onClick={reload}>
              다시 시도
            </button>
          </div>
        </div>
      )}

      {data && data.students.length === 0 && (
        <EmptyPanel
          illustration="students"
          className="ta-today-state"
          action={
            <a className="ta-btn ta-btn-primary" href="#/students">
              학생 추가하기
            </a>
          }
        >
          아직 학생이 없습니다. 학생을 추가하면 입장 카드를 인쇄할 수 있습니다.
        </EmptyPanel>
      )}

      {data && data.students.length > 0 && (
        <>
          {error && (
            <p className="ta-inline-error ta-today-refresh-error" role="status" data-testid="today-refresh-error">
              {refreshErrorLine(error, lastOkAt)}
            </p>
          )}

          <div className="ta-today-wrap" role="region" aria-label="수업 중인 학생 표" tabIndex={0}>
            <table className="ta-today-table">
              <caption className="ta-visually-hidden">
                학생마다 지금 하는 활동, 문항 도장, 지금 상태. 살펴볼 것이 있는 학생이 맨 위에 있습니다.
              </caption>
              <thead>
                <tr>
                  <th scope="col">학생</th>
                  <th scope="col">지금 하는 활동</th>
                  <th scope="col">문항 도장</th>
                  <th scope="col">지금 상태</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <LiveRow
                    key={m.studentId}
                    model={m}
                    openKey={open?.key}
                    selected={m.studentId === drawerStudentId}
                    onStampClick={onStampClick}
                    onOpenStudent={openStudent}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <StampLegend medium="WEB" className="ta-today-legend" />

          {overview?.items?.length > 0 && <AfterList items={overview.items} />}
        </>
      )}

      {open && popStudent && popItem && (
        <StampPopover
          key={open.key}
          anchor={open.anchor}
          student={popStudent}
          item={popItem}
          sessionId={open.sessionId}
          onClose={closePopover}
          onSaved={onSaved}
        />
      )}

      <StudentLiveDrawer
        open={drawerStudentId != null}
        studentId={drawerStudentId}
        student={drawerStudent}
        pulse={drawerPulse}
        onClose={() => setDrawerStudentId(null)}
        onChanged={reload}
      />
    </section>
  );
}
