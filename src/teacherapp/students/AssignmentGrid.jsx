// 받은 활동 하나의 기록 격자: 머리(활동 이름·지시·기준), 격자(날짜 × 문항 도장 × 돌아보기), 격자 아래(상태 문장·버튼·기준 양식).
// 오래된 회차가 위, 가장 최근이 아래라서 같은 문항의 도장이 "말 → 혼"으로 바뀐 것이 세로로 읽힌다(DESIGN.md 9절 3번).
// 회차 줄을 누르면 오른쪽(좁은 화면은 아래)에 그 회차의 상세가 펼쳐진다.
import React, { useEffect, useState } from 'react';
import { ClipboardPenLine, PenLine, Printer, Trash2, X } from 'lucide-react';
import * as api from '../api.js';
import { formatShortDay, itemSetName, printHref, reviewDueLine } from '../labels.js';
import HelpStamp from '../HelpStamp.jsx';
import SessionDetail from '../session/SessionDetail.jsx';
import MediumMark from './MediumMark.jsx';
import CriterionForm from './CriterionForm.jsx';
import PaperRow from './PaperRow.jsx';
import {
  activePaperSession,
  columnWidth,
  GRID_DATE_W,
  GRID_END_W,
  GRID_END_W_PAPER,
  gridColumns,
  gridRow,
  instructionLine,
  selfReportShort,
} from './gridLogic.js';

function SessionRow({ row, selected, latest, onSelect }) {
  const onClick = (e) => {
    if (e.target.closest('button,a,input,select')) return;
    onSelect(row.sessionId);
  };
  const onKey = (e) => {
    if (e.target === e.currentTarget && e.key === 'Enter') onSelect(row.sessionId);
  };
  const end = selfReportShort(row);
  return (
    <tr
      className={`ta-stu-session-row${selected ? ' is-selected' : ''}`}
      data-testid="grid-session-row"
      data-session-id={row.sessionId}
      tabIndex={0}
      aria-current={selected ? 'true' : undefined}
      onClick={onClick}
      onKeyDown={onKey}
    >
      <th scope="row" className="ta-stu-date">
        <span className="ta-num">{formatShortDay(row.date)}</span>
        <MediumMark medium={row.medium} />
        {latest && <span className="ta-stu-latest-mark">가장 최근</span>}
      </th>
      {row.cells.map((c) => (
        <td key={c.seq} className="ta-stu-cell">
          {c.stamp ? (
            <HelpStamp size="sm" medium={row.medium} stamp={c.stamp} />
          ) : (
            <HelpStamp size="sm" empty stamp={{ label: c.label }} />
          )}
        </td>
      ))}
      <td className="ta-stu-end">
        {end ? (
          <span className={row.inProgress ? 'ta-chip' : undefined}>{end}</span>
        ) : (
          <>
            <span aria-hidden="true">—</span>
            <span className="ta-visually-hidden">고르지 않음</span>
          </>
        )}
      </td>
      <td className="ta-stu-fill" aria-hidden="true" />
    </tr>
  );
}

export default function AssignmentGrid({
  group,
  studentId,
  selectedSessionId,
  onSelect,
  onReload,
}) {
  const { assignment, assignmentId } = group;
  const [criterionOpen, setCriterionOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [live, setLive] = useState('');
  const [paperDetail, setPaperDetail] = useState(null);
  const [creating, setCreating] = useState(false);
  const [focusKey, setFocusKey] = useState(0);
  const [rev, setRev] = useState(0);

  const active = activePaperSession(group.sessions);
  const activeId = active?.sessionId ?? null;

  // 진행 중인 종이 회차가 있으면 문항·칸 값을 불러와 이어서 입력할 수 있게 한다.
  useEffect(() => {
    if (activeId == null) {
      setPaperDetail(null);
      return undefined;
    }
    if (paperDetail?.sessionId === activeId) return undefined;
    let cancelled = false;
    api
      .getSession(activeId)
      .then((d) => {
        if (!cancelled) setPaperDetail(d);
      })
      .catch((e) => {
        if (!cancelled) setLive(`종이 회차를 불러오지 못했습니다. ${e.message}`);
      });
    return () => {
      cancelled = true;
    };
    // paperDetail 은 비교용으로만 읽는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  const paperReady = active && paperDetail?.sessionId === activeId ? paperDetail : null;
  const columns = gridColumns(group, paperReady ? paperReady.items : []);
  const widths = Object.fromEntries(
    columns.map((c) => [c.seq, columnWidth(paperReady?.items, c.seq)]),
  );
  const endW = paperReady ? GRID_END_W_PAPER : GRID_END_W;
  const tableMin = GRID_DATE_W + endW + columns.reduce((sum, c) => sum + widths[c.seq], 0);
  const selectedHere = group.sessions.some((s) => s.sessionId === selectedSessionId);
  const name = itemSetName(assignment.itemSet);
  const instruction = instructionLine(assignment);
  const reviewLine = reviewDueLine(assignment.review);
  const hasCriterion = Boolean(assignment.criterion);

  const createPaper = async () => {
    if (creating) return;
    if (activeId != null) {
      setLive('진행 중인 종이 회차에 이어서 입력합니다.');
      setFocusKey((k) => k + 1);
      return;
    }
    setCreating(true);
    try {
      const detail = await api.createPaperSession(assignmentId);
      setPaperDetail(detail);
      await onReload();
      setLive('종이 회차를 만들었습니다. 칸에 숫자를 적고 Tab 키로 넘어갑니다.');
      setFocusKey((k) => k + 1);
    } catch (e) {
      setLive(`종이 회차를 만들지 못했습니다. ${e.message}`);
    } finally {
      setCreating(false);
    }
  };

  const afterPaperSave = (sessionId) => {
    onReload();
    if (sessionId === selectedSessionId) setRev((r) => r + 1);
  };

  const afterPaperComplete = async (sessionId) => {
    setPaperDetail(null);
    await onReload();
    onSelect(sessionId);
  };

  const removeCriterion = async () => {
    setDeleteError('');
    try {
      await api.deleteCriterion(assignmentId);
      setConfirmDelete(false);
      setLive('기준을 없앴습니다.');
      await onReload();
    } catch (e) {
      setDeleteError(e.message);
    }
  };

  const saved = async () => {
    setCriterionOpen(false);
    setLive('기준을 저장했습니다.');
    await onReload();
  };

  return (
    <section
      className={`ta-stu-sec${selectedHere ? ' has-detail' : ''}`}
      aria-labelledby={`ta-stu-h-${assignmentId}`}
    >
      <div className="ta-stu-gridcol" data-testid="record-grid" data-assignment-id={assignmentId}>
        <header className="ta-stu-grid-head">
          <div className="ta-stu-grid-title">
            <h2 id={`ta-stu-h-${assignmentId}`} className="ta-h2">
              {name}
            </h2>
            {instruction && <p className="ta-stu-instruction">{instruction}</p>}
          </div>
          <div className="ta-stu-criterion">
            {assignment.criterionText && (
              <p className="ta-stu-criterion-text">{assignment.criterionText}</p>
            )}
            <div className="ta-stu-criterion-actions">
              <button
                type="button"
                className="ta-btn ta-btn-secondary"
                aria-expanded={criterionOpen}
                onClick={() => {
                  setConfirmDelete(false);
                  setCriterionOpen((v) => !v);
                }}
              >
                <PenLine size={17} aria-hidden="true" />
                {hasCriterion ? '기준 고치기' : '기준 정하기'}
              </button>
              {hasCriterion && (
                <button
                  type="button"
                  className="ta-btn ta-btn-quiet"
                  onClick={() => {
                    setCriterionOpen(false);
                    setDeleteError('');
                    setConfirmDelete(true);
                  }}
                >
                  <Trash2 size={17} aria-hidden="true" />
                  기준 없애기
                </button>
              )}
            </div>
          </div>
        </header>

        <p className="ta-stu-live" role="status" aria-live="polite" data-testid="grid-live">
          {live}
        </p>

        <div
          className="ta-table-wrap ta-stu-gridwrap"
          role="region"
          aria-label={`${name} 기록 격자`}
          tabIndex={0}
        >
          <table className="ta-stu-grid" style={{ minWidth: tableMin }}>
            <colgroup>
              <col style={{ width: GRID_DATE_W }} />
              {columns.map((c) => (
                <col key={c.seq} style={{ width: widths[c.seq] }} />
              ))}
              <col style={{ width: endW }} />
              <col />
            </colgroup>
            <caption className="ta-visually-hidden">
              {name}: 회차마다 문항 도장. 위가 오래된 회차, 아래가 가장 최근 회차입니다.
            </caption>
            <thead>
              <tr>
                <th scope="col" className="ta-stu-date-head">
                  날짜
                </th>
                {columns.map((c) => (
                  <th key={c.seq} scope="col" className="ta-stu-col-head">
                    {c.label}
                  </th>
                ))}
                <th scope="col" className="ta-stu-end-head">
                  돌아보기
                </th>
                <td className="ta-stu-fill" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {group.sessions.length === 0 && (
                <tr>
                  <td colSpan={columns.length + 3} className="ta-stu-grid-empty">
                    아직 푼 회차가 없습니다. 학생이 태블릿으로 풀거나, 종이로 푼 결과를 넣을 수
                    있습니다.
                  </td>
                </tr>
              )}
              {group.sessions.map((s, index) => {
                const latest = group.sessions.length > 1 && index === group.sessions.length - 1;
                if (paperReady && s.sessionId === activeId) {
                  return (
                    <PaperRow
                      key={s.sessionId}
                      session={s}
                      detail={paperReady}
                      columns={columns}
                      selected={s.sessionId === selectedSessionId}
                      onSelect={onSelect}
                      onAfterSave={afterPaperSave}
                      onCompleted={afterPaperComplete}
                      announce={setLive}
                      focusKey={focusKey}
                      latest={latest}
                    />
                  );
                }
                return (
                  <SessionRow
                    key={s.sessionId}
                    row={gridRow(s, columns)}
                    selected={s.sessionId === selectedSessionId}
                    latest={latest}
                    onSelect={onSelect}
                  />
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="ta-stu-foot">
          <p className="ta-stu-status" data-testid="grid-status">
            {assignment.statusText}
          </p>
          {reviewLine && <p className="ta-stu-status">{reviewLine}</p>}
          <div className="ta-stu-foot-actions">
            <button
              type="button"
              className="ta-btn ta-btn-secondary"
              aria-disabled={creating}
              onClick={createPaper}
            >
              <ClipboardPenLine size={18} aria-hidden="true" />
              종이로 푼 결과 넣기
            </button>
            <a
              className="ta-btn ta-btn-quiet"
              href={printHref({ tab: 'worksheet', set: assignment.itemSet?.id })}
            >
              <Printer size={18} aria-hidden="true" />이 활동 인쇄
            </a>
          </div>
        </div>

        {confirmDelete && (
          <div className="ta-stu-confirm" role="group" aria-label="기준 없애기 확인">
            <p>이 활동의 기준을 없앱니다. 마친 회차의 기록은 그대로 남습니다.</p>
            <div className="ta-stu-form-actions">
              <button type="button" className="ta-btn ta-btn-ink" onClick={removeCriterion}>
                없애기
              </button>
              <button
                type="button"
                className="ta-btn ta-btn-secondary"
                onClick={() => setConfirmDelete(false)}
              >
                취소
              </button>
            </div>
            <p className="ta-form-error" role="alert">
              {deleteError}
            </p>
          </div>
        )}

        {criterionOpen && (
          <CriterionForm
            assignmentId={assignmentId}
            criterion={assignment.criterion}
            itemCount={assignment.itemCount}
            onSaved={saved}
            onClose={() => setCriterionOpen(false)}
          />
        )}
      </div>

      {selectedHere && (
        <aside className="ta-stu-detail" aria-label="선택한 회차">
          <div className="ta-stu-detail-bar">
            <span>선택한 회차</span>
            <button type="button" className="ta-btn ta-btn-quiet" onClick={() => onSelect(null)}>
              <X size={17} aria-hidden="true" />
              닫기
            </button>
          </div>
          <div className="ta-stu-detail-body">
            <SessionDetail
              key={`${selectedSessionId}-${rev}`}
              sessionId={selectedSessionId}
              layout="side"
              onChanged={onReload}
            />
          </div>
        </aside>
      )}
    </section>
  );
}
