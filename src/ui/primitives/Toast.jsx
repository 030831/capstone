// 오른쪽 아래 알림(토스트). 계약: logs/thursday-marathon/P2_work/primitives_contract.md
//  - <ToastProvider> 를 앱 맨 위에 한 번 두고, 안쪽 어디서나 const toast = useToast(); toast.show({ tone, title, description, action }) → id, toast.dismiss(id).
//  - 영역은 role="region" aria-label="알림", 각 토스트는 role="status" aria-live="polite"(주의도 polite: 학생 수업 중 소리로 끼어들지 않음).
//  - 성공·안내는 6초 뒤 닫히고, 마우스를 올리거나 포커스가 들어오면 멈춥니다. 주의는 "알림 닫기"를 누를 때까지 남습니다.
//  - 최대 3개. 넘치면 오래된 것부터 닫힙니다. 학생 앱에서는 쓰지 않습니다.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { TONE_LABEL, autoDismissMs, enqueueToast, normalizeTone, remainingAfterPause, removeToast } from './toastLogic.js';
import './Toast.css';

const ToastContext = createContext(null);

const NOOP = Object.freeze({ show: () => null, dismiss: () => {} });

export function useToast() {
  return useContext(ToastContext) || NOOP;
}

const ICONS = { success: CircleCheck, info: Info, caution: TriangleAlert };
const LEAVE_MS = 160;

function ToastItem({ toast, onRemove }) {
  const { id, tone, title, description, action } = toast;
  const Icon = ICONS[tone] || Info;
  const [leaving, setLeaving] = useState(false);
  const total = autoDismissMs(tone);
  const remaining = useRef(total);
  const startedAt = useRef(0);
  const timer = useRef(0);
  const paused = useRef({ hover: false, focus: false });

  const leave = useCallback(() => {
    setLeaving(true);
    clearTimeout(timer.current);
    setTimeout(() => onRemove(id), LEAVE_MS);
  }, [id, onRemove]);

  const start = useCallback(() => {
    if (total === null) return;
    clearTimeout(timer.current);
    startedAt.current = Date.now();
    timer.current = setTimeout(leave, remaining.current);
  }, [total, leave]);

  const stop = useCallback(() => {
    if (total === null) return;
    clearTimeout(timer.current);
    remaining.current = remainingAfterPause(remaining.current, startedAt.current, Date.now());
  }, [total]);

  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, [start]);

  const setPause = (kind, on) => {
    const before = paused.current.hover || paused.current.focus;
    paused.current[kind] = on;
    const now = paused.current.hover || paused.current.focus;
    if (!before && now) stop();
    if (before && !now) start();
  };

  return (
    <div
      className={`ui-toast is-${tone}${leaving ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      data-tone={tone}
      onMouseEnter={() => setPause('hover', true)}
      onMouseLeave={() => setPause('hover', false)}
      onFocus={() => setPause('focus', true)}
      onBlur={() => setPause('focus', false)}
    >
      <span className="ui-toast-icon" aria-hidden="true">
        <Icon size={20} strokeWidth={2.2} />
      </span>
      <div className="ui-toast-body">
        <p className="ui-toast-title">
          <span className="ui-visually-hidden">{TONE_LABEL[tone]}: </span>
          {title}
        </p>
        {description && <p className="ui-toast-desc">{description}</p>}
        {action && (
          <button
            type="button"
            className="ui-toast-action"
            onClick={() => {
              action.onClick?.();
              leave();
            }}
          >
            {action.label}
          </button>
        )}
      </div>
      <button type="button" className="ui-toast-close" onClick={leave} aria-label="알림 닫기">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const seq = useRef(0);

  const dismiss = useCallback((id) => setList((cur) => removeToast(cur, id)), []);
  const show = useCallback((input) => {
    seq.current += 1;
    const id = `toast-${seq.current}`;
    setList((cur) => enqueueToast(cur, { ...input, tone: normalizeTone(input?.tone), id }));
    return id;
  }, []);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="ui-toast-region" role="region" aria-label="알림">
            {list.map((t) => (
              <ToastItem key={t.id} toast={t} onRemove={dismiss} />
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}
