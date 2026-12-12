// 오른쪽에서 밀려 나오는 드로어(범용 부품). 교사 앱 내 계정·보안 드로어가 처음 쓰고, 다음 단계 디자인 시스템이 재사용합니다.
//  - role="dialog" aria-modal="true", 제목으로 이름을 붙입니다(aria-labelledby).
//  - 열 때 안의 첫 번째 누를 수 있는 것(또는 initialFocusRef)에 포커스, 닫을 때 열기 전 포커스(보통 연 버튼)로 돌려줍니다.
//  - Tab/Shift+Tab 은 드로어 안에서만 돕니다(포커스 트랩). Escape·바깥(흐린 배경) 누르기로 닫힙니다.
//  - 움직임은 미끄러짐 0.32초뿐이고, prefers-reduced-motion 이면 없앱니다(tokens.css 전역 규칙 + 아래 CSS).
import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './SlideDrawer.css';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(root) {
  if (!root) return [];
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter(
    (el) => !el.hasAttribute('inert') && el.getClientRects().length > 0,
  );
}

const CLOSE_MS = 320; // tokens.css --duration-slow 와 같은 값

/**
 * @param {boolean} open
 * @param {() => void} onClose
 * @param {string} title         드로어 제목(h2)
 * @param {React.ReactNode} [description]  제목 아래 한 줄
 * @param {React.ReactNode} [footer]       아래에 붙는 영역
 * @param {React.RefObject} [initialFocusRef]
 * @param {string} [closeLabel]  닫기 버튼 이름(기본 "닫기")
 * @param {string} [className]
 * @param {string} [testId]
 */
export default function SlideDrawer({
  open,
  onClose,
  title,
  description,
  footer,
  children,
  initialFocusRef,
  closeLabel = '닫기',
  className = '',
  testId,
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef(null);
  const returnRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  // 열기·닫기: 닫을 때는 미끄러져 나간 뒤에 없앱니다.
  useEffect(() => {
    if (open) {
      returnRef.current = document.activeElement;
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [open]);

  // 열린 뒤 첫 포커스, 닫힌 뒤 포커스 돌려주기, 바탕 스크롤 잠금.
  useEffect(() => {
    if (!open || !mounted) return undefined;
    const panel = panelRef.current;
    const target = initialFocusRef?.current || focusables(panel)[0] || panel;
    target?.focus({ preventScroll: true });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      const back = returnRef.current;
      if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
    };
  }, [open, mounted, initialFocusRef]);

  // 키 처리는 문서 전체에서 받습니다. 드로어 안의 버튼이 눌린 뒤 사라지면(예: 원격 로그아웃한 기기 줄)
  // 포커스가 body 로 빠지는데, 그때도 Escape 로 닫히고 Tab 이 드로어 안으로 돌아와야 하기 때문입니다.
  useEffect(() => {
    if (!open || !mounted) return undefined;
    const onDocKeyDown = (e) => onKeyDown(e);
    document.addEventListener('keydown', onDocKeyDown);
    return () => document.removeEventListener('keydown', onDocKeyDown);
  });

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onCloseRef.current?.();
      return;
    }
    if (e.key !== 'Tab') return;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      e.preventDefault();
      (focusables(panel)[0] || panel).focus();
      return;
    }
    const list = focusables(panelRef.current);
    if (list.length === 0) {
      e.preventDefault();
      panelRef.current?.focus();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div className={`ui-drawer-root${shown ? ' is-open' : ''}`}>
      <div className="ui-drawer-backdrop" aria-hidden="true" onClick={() => onCloseRef.current?.()} />
      <section
        ref={panelRef}
        className={`ui-drawer-panel ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        data-testid={testId}
      >
        <header className="ui-drawer-head">
          <div className="ui-drawer-titles">
            <h2 id={titleId} className="ui-drawer-title">
              {title}
            </h2>
            {description && (
              <p id={descId} className="ui-drawer-desc">
                {description}
              </p>
            )}
          </div>
          <button type="button" className="ui-drawer-close" onClick={() => onCloseRef.current?.()} aria-label={closeLabel}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="ui-drawer-body">{children}</div>
        {footer && <footer className="ui-drawer-foot">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}
