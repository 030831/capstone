// 종이로 푼 결과를 넣는 격자 줄. 칸마다 입력칸이 있고 Tab 으로 이어서 친다(문항마다 저장 버튼 없음).
// 한 문항의 입력칸에서 포커스가 그 문항 밖으로 나가면 서버에 저장하고, 그 칸이 도장으로 바뀐다.
// 그 문항의 빈칸이 모두 차고 1.2초 동안 더 치지 않아도 저장한다(포커스는 그대로).
import React, { useEffect, useRef, useState } from 'react';
import * as api from '../api.js';
import { formatShortDay, PAPER_SELF_REPORT_OPTIONS, stampInfo, stampOfRow } from '../labels.js';
import HelpStamp from '../HelpStamp.jsx';
import MediumMark from './MediumMark.jsx';
import { PopoverSelect } from '../../ui/primitives/index.js';
import {
  allFilled,
  cellNote,
  initialPaperCells,
  paperFailedMessage,
  paperInputLabel,
  paperSavedMessage,
  paperSavingMessage,
  paperSlotCaption,
  planPaperCommit,
  sessionDate,
  showsInputs,
  sortedBlanks,
} from './gridLogic.js';

const AUTO_SAVE_MS = 1200;

export default function PaperRow({
  session,
  detail,
  columns,
  selected,
  onSelect,
  onAfterSave,
  onCompleted,
  announce,
  focusKey,
  latest,
}) {
  const [cells, setCells] = useState(() => initialPaperCells(detail.items));
  const cellsRef = useRef(cells);
  const timers = useRef({});
  const tokens = useRef({});
  const pending = useRef(new Set());
  const rowRef = useRef(null);
  const [selfReport, setSelfReport] = useState('');
  const [finishing, setFinishing] = useState(false);
  const sessionId = detail.sessionId;
  const itemById = Object.fromEntries(detail.items.map((it) => [it.itemId, it]));
  const itemBySeq = new Map(detail.items.map((it) => [it.seq, it]));

  const patch = (itemId, p) => {
    const next = { ...cellsRef.current, [itemId]: { ...cellsRef.current[itemId], ...p } };
    cellsRef.current = next;
    setCells(next);
  };

  useEffect(
    () => () => {
      Object.values(timers.current).forEach(clearTimeout);
    },
    [],
  );

  useEffect(() => {
    if (focusKey) rowRef.current?.querySelector('input')?.focus();
  }, [focusKey]);

  const commit = async (itemId, leave) => {
    clearTimeout(timers.current[itemId]);
    const item = itemById[itemId];
    const cell = cellsRef.current[itemId];
    if (!item || !cell) return;
    const plan = planPaperCommit(item, cell);
    if (plan.action === 'skip') {
      if (leave && cell.editing) patch(itemId, { editing: false });
      return;
    }
    if (plan.action === 'error') {
      patch(itemId, { status: 'error', error: plan.error, editing: true });
      announce(paperFailedMessage(item.label, plan.error));
      return;
    }
    const token = (tokens.current[itemId] || 0) + 1;
    tokens.current[itemId] = token;
    patch(itemId, { status: 'saving', error: '' });
    announce(paperSavingMessage(item.label));
    const job = api
      .savePaperAnswer(sessionId, itemId, plan.values)
      .then((row) => {
        if (tokens.current[itemId] !== token) return;
        const current = cellsRef.current[itemId];
        const unchangedSince =
          planPaperCommit(item, { ...current, savedKey: plan.key }).action === 'skip';
        patch(itemId, {
          stamp: stampOfRow(row),
          savedKey: plan.key,
          status: 'idle',
          error: '',
          editing: leave && unchangedSince ? false : current.editing,
        });
        announce(paperSavedMessage(item.label));
        onAfterSave(sessionId);
      })
      .catch((err) => {
        if (tokens.current[itemId] !== token) return;
        patch(itemId, { status: 'error', error: err.message, editing: true });
        announce(paperFailedMessage(item.label, err.message));
      });
    pending.current.add(job);
    job.finally(() => pending.current.delete(job));
    await job;
  };

  const onInput = (itemId, index, raw) => {
    const cell = cellsRef.current[itemId];
    const value = raw.replace(/\D/g, '');
    const inputs = cell.inputs.map((v, i) => (i === index ? value : v));
    patch(itemId, {
      inputs,
      editing: true,
      status: cell.status === 'error' ? 'idle' : cell.status,
      error: '',
    });
    clearTimeout(timers.current[itemId]);
    if (allFilled(inputs)) {
      timers.current[itemId] = setTimeout(() => commit(itemId, false), AUTO_SAVE_MS);
    }
  };

  const onCellBlur = (e, itemId) => {
    if (!e.currentTarget.contains(e.relatedTarget)) commit(itemId, true);
  };

  const startEdit = (itemId) => patch(itemId, { editing: true, autoFocus: true });

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await Promise.all(detail.items.map((it) => commit(it.itemId, true)));
      await Promise.all([...pending.current]);
      const bad = detail.items.find((it) => cellsRef.current[it.itemId]?.status === 'error');
      if (bad) {
        announce(`${bad.label}의 값을 확인한 뒤 다시 마쳐 주세요.`);
        return;
      }
      await api.completePaperSession(sessionId, selfReport || null);
      announce('종이로 푼 결과를 마쳤습니다.');
      onCompleted(sessionId);
    } catch (err) {
      announce(`마치지 못했습니다. ${err.message}`);
    } finally {
      setFinishing(false);
    }
  };

  const onRowClick = (e) => {
    if (e.target.closest('input,button,select,a,label')) return;
    onSelect(sessionId);
  };
  const onRowKey = (e) => {
    if (e.target === e.currentTarget && e.key === 'Enter') onSelect(sessionId);
  };

  return (
    <tr
      ref={rowRef}
      className={`ta-stu-session-row ta-stu-paper-row${selected ? ' is-selected' : ''}`}
      data-testid="grid-session-row"
      data-session-id={sessionId}
      data-paper="true"
      tabIndex={0}
      aria-current={selected ? 'true' : undefined}
      onClick={onRowClick}
      onKeyDown={onRowKey}
    >
      <th scope="row" className="ta-stu-date">
        <span className="ta-num">{formatShortDay(sessionDate(session))}</span>
        <MediumMark medium="PAPER" />
        <span className="ta-stu-date-state">입력 중</span>
        {latest && <span className="ta-stu-latest-mark">가장 최근</span>}
      </th>
      {columns.map((col) => {
        const item = itemBySeq.get(col.seq);
        if (!item) {
          return (
            <td key={col.seq} className="ta-stu-cell">
              <HelpStamp size="sm" empty stamp={{ label: col.label }} />
            </td>
          );
        }
        const cell = cells[item.itemId];
        if (!showsInputs(cell)) {
          const name = `${stampInfo(cell.stamp, 'PAPER').name}. 눌러서 고치기`;
          return (
            <td key={col.seq} className="ta-stu-cell">
              <HelpStamp
                size="sm"
                medium="PAPER"
                stamp={{ ...cell.stamp, label: item.label }}
                name={name}
                onClick={() => startEdit(item.itemId)}
              />
            </td>
          );
        }
        const blanks = sortedBlanks(item);
        const note = cellNote(cell);
        return (
          <td key={col.seq} className="ta-stu-cell ta-stu-cell-paper">
            <div className="ta-stu-paper-cell" onBlur={(e) => onCellBlur(e, item.itemId)}>
              {blanks.map((b, i) => {
                const caption = paperSlotCaption(item, b);
                return (
                  <label key={b.seq} className="ta-stu-paper-blank">
                    {caption && (
                      <span className="ta-stu-slot" aria-hidden="true">
                        {caption}
                      </span>
                    )}
                    <input
                      className="ta-input ta-stu-paper-input"
                      data-testid="paper-input"
                      data-item-label={item.label}
                      data-blank-seq={b.seq}
                      aria-label={paperInputLabel(item, b)}
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={4}
                      autoFocus={cell.autoFocus && i === 0}
                      value={cell.inputs[i] ?? ''}
                      onChange={(e) => onInput(item.itemId, i, e.target.value)}
                    />
                  </label>
                );
              })}
              {note && (
                <span
                  className={`ta-stu-cell-note${cell.status === 'error' ? ' is-error' : ''}`}
                  title={cell.error || undefined}
                >
                  {note}
                </span>
              )}
            </div>
          </td>
        );
      })}
      <td className="ta-stu-end">
        <div className="ta-stu-end-paper">
          <label className="ta-visually-hidden" htmlFor={`ta-stu-sr-${sessionId}`}>
            돌아보기
          </label>
          <PopoverSelect
            id={`ta-stu-sr-${sessionId}`}
            value={selfReport}
            options={PAPER_SELF_REPORT_OPTIONS}
            onChange={setSelfReport}
            align="end"
          />
          <button
            type="button"
            className="ta-btn ta-btn-ink"
            aria-disabled={finishing}
            onClick={finish}
          >
            {finishing ? '마치는 중' : '마치기'}
          </button>
        </div>
      </td>
      <td className="ta-stu-fill" aria-hidden="true" />
    </tr>
  );
}
