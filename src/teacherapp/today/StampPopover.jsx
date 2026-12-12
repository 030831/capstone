// 도장을 누르면 그 자리에 뜨는 작은 창(DESIGN.md 6절 오늘).
// 문항 지시문, 학생이 본 그림, 낸 답, 화면 도움말 여부, 옆에서 본 도움을 한 번에 기록하는 버튼 4개.
// 표를 감싼 영역이 넘침을 잘라 내므로 document.body 로 꺼내(portal) position: fixed 로 도장 옆에 놓는다.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import * as api from '../api.js';
import ItemPicture from '../../ui/picture/ItemPicture.jsx';
import SafetyPicture from '../../ui/picture/SafetyPicture.jsx';
import { attemptSummary, hintLine, isSafetyItem, pickItem, SUPPORT_BUTTONS } from './todayLogic.js';

const GAP = 8;
const MARGIN = 8;

function placement(anchorRect, w, h) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = Math.min(Math.max(MARGIN, anchorRect.left), Math.max(MARGIN, vw - w - MARGIN));
  const below = anchorRect.bottom + GAP;
  const above = anchorRect.top - GAP - h;
  let top;
  if (below + h <= vh - MARGIN) top = below;
  else if (above >= MARGIN) top = above;
  else top = Math.max(MARGIN, Math.min(below, vh - h - MARGIN));
  return { left: Math.round(left), top: Math.round(top) };
}

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export default function StampPopover({ anchor, student, item, sessionId, onClose, onSaved }) {
  const rootRef = useRef(null);
  const firstRef = useRef(null);
  const [pos, setPos] = useState(null);
  const [detail, setDetail] = useState({ state: 'loading', row: null, message: '' });
  const [saving, setSaving] = useState(null);
  const [saveError, setSaveError] = useState('');
  const titleId = `ta-today-pop-title-${student.studentId}-${item.itemId}`;

  // 학생이 본 그림과 낸 답: 회차 상세에서 이 문항만 가져온다.
  useEffect(() => {
    let alive = true;
    setDetail({ state: 'loading', row: null, message: '' });
    api
      .getSession(sessionId)
      .then((d) => {
        if (!alive) return;
        const row = pickItem(d, item.itemId);
        setDetail(row ? { state: 'ok', row, message: '' } : { state: 'error', row: null, message: '이 문항의 기록을 찾지 못했습니다. 지금 새로 고침을 누른 뒤 다시 눌러 주세요.' });
      })
      .catch((e) => {
        if (alive) setDetail({ state: 'error', row: null, message: e.message });
      });
    return () => {
      alive = false;
    };
  }, [sessionId, item.itemId]);

  const reposition = useCallback(() => {
    const root = rootRef.current;
    if (!root || !anchor) return;
    if (!anchor.isConnected) {
      onClose();
      return;
    }
    const next = placement(anchor.getBoundingClientRect(), root.offsetWidth, root.offsetHeight);
    setPos((prev) => (prev && prev.left === next.left && prev.top === next.top ? prev : next));
  }, [anchor, onClose]);

  // 렌더 때마다(새로 고침으로 줄이 움직였을 수 있음) 자리를 다시 잰다. 같으면 상태가 바뀌지 않는다.
  useLayoutEffect(() => {
    reposition();
  });

  useEffect(() => {
    const onMove = () => reposition();
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    let ro;
    if (typeof ResizeObserver !== 'undefined' && rootRef.current) {
      ro = new ResizeObserver(onMove);
      ro.observe(rootRef.current);
    }
    return () => {
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
      ro?.disconnect();
    };
  }, [reposition]);

  // 열리면 첫 버튼에 포커스(창이 스크롤되지 않게)
  useEffect(() => {
    firstRef.current?.focus({ preventScroll: true });
  }, []);

  // Esc, 바깥 누르기로 닫기
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e) => {
      const t = e.target;
      if (rootRef.current?.contains(t)) return;
      // 도장을 다시 누르면 도장의 onClick 이 열고 닫는다.
      if (t instanceof Element && t.closest('[data-stamp-key]')) return;
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [onClose]);

  // Tab 이 창 밖으로 나가지 않고 창 안에서 돈다.
  const onKeyDown = (e) => {
    if (e.key !== 'Tab') return;
    const nodes = rootRef.current?.querySelectorAll(FOCUSABLE);
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const pressedValue = item.supportLevel || 'NOT_OBSERVED';
  const row = detail.row;
  const hint = row ? row.hintOpened === true : item.hintOpened === true;
  const attempts = row ? attemptSummary(row) : [];

  const save = async (level) => {
    if (saving) return;
    setSaving(level);
    setSaveError('');
    try {
      await api.recordSupport(sessionId, item.itemId, level);
      onSaved(level);
    } catch (e) {
      if (e.kind === 'auth') return;
      setSaveError(`저장하지 못했습니다. ${e.message} 같은 버튼을 다시 눌러 주세요.`);
      setSaving(null);
    }
  };

  return createPortal(
    <div
      ref={rootRef}
      className="ta-today-pop"
      data-testid="stamp-popover"
      role="dialog"
      aria-labelledby={titleId}
      style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, opacity: 0 }}
      onKeyDown={onKeyDown}
    >
      <h2 id={titleId} className="ta-today-pop-title">
        {student.alias} · <span className="ta-num">{item.label}</span>
      </h2>

      {row?.text && <p className="ta-today-pop-text">{row.text}</p>}

      {detail.state === 'loading' && (
        <p className="ta-today-pop-loading" role="status">
          <span className="ta-spinner" aria-hidden="true" /> 그림과 낸 답을 불러오는 중입니다
        </p>
      )}
      {detail.state === 'error' && <p className="ta-inline-error">그림과 낸 답을 불러오지 못했습니다. {detail.message}</p>}

      {row?.picture && (
        <div className={`ta-today-pop-pic ${isSafetyItem(row) ? 'is-safety' : ''}`}>
          {isSafetyItem(row) ? (
            <SafetyPicture imageTag={row.picture.obj} factId={row.factId} role={row.role} showSourceCode />
          ) : (
            <ItemPicture
              pic={row.picture.pic}
              obj={row.picture.obj}
              perGroup={row.picture.perGroup}
              groupCount={row.picture.groupCount}
              handle={row.picture.handle}
              size="sm"
            />
          )}
        </div>
      )}

      {row && (
        <dl className="ta-today-pop-facts">
          <div>
            <dt>낸 답</dt>
            <dd>
              {attempts.length === 0 ? (
                <span className="ta-muted">아직 낸 답이 없습니다.</span>
              ) : (
                <ul className="ta-today-attempts">
                  {attempts.map((a) => (
                    <li key={a.blankSeq} data-testid="today-attempt">
                      {a.slotLabel && <span className="ta-muted">{a.slotLabel} </span>}
                      <span className="ta-num">{a.text}</span>
                      {a.solved && (
                        <>
                          <span aria-hidden="true"> ✓</span>
                          <span className="ta-visually-hidden"> (맞힘)</span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
          <div>
            <dt>화면 도움말</dt>
            <dd>{hintLine(hint)}</dd>
          </div>
        </dl>
      )}

      <div className="ta-today-pop-actions">
        <p className="ta-today-pop-actions-title" id={`${titleId}-support`}>
          옆에서 본 도움
        </p>
        <div className="ta-today-support" role="group" aria-labelledby={`${titleId}-support`}>
          {SUPPORT_BUTTONS.map((b, i) => {
            const pressed = pressedValue === b.value;
            return (
              <button
                key={b.value}
                ref={i === 0 ? firstRef : undefined}
                type="button"
                className={`ta-today-support-btn tone-${b.tone}`}
                aria-pressed={pressed}
                disabled={saving != null}
                onClick={() => save(b.value)}
              >
                {pressed && <Check size={16} strokeWidth={3} aria-hidden="true" />}
                {b.label}
              </button>
            );
          })}
        </div>
        {saving && (
          <p className="ta-today-pop-saving" role="status">
            저장하는 중입니다
          </p>
        )}
        {saveError && (
          <p className="ta-inline-error" role="alert" data-testid="stamp-popover-error">
            {saveError}
          </p>
        )}
        <button type="button" className="ta-btn ta-btn-quiet ta-today-pop-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>,
    document.body,
  );
}
