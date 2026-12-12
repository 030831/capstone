// 브라우저 기본 <select> 를 대신하는 펼침 목록(범용 부품). 계약: logs/thursday-marathon/P2_work/primitives_contract.md
//  - 트리거는 button(aria-haspopup="listbox" aria-expanded aria-controls). 목록은 role="listbox", 항목은 role="option" aria-selected,
//    활성 항목은 aria-activedescendant 로 알립니다. 목록이 열리면 포커스가 목록으로 가고, 닫으면 트리거로 돌아옵니다.
//  - 키: 트리거에서 ↓ ↑ Enter Space(열기), Home End. 목록에서 ↑ ↓(비활성 건너뜀) Home End Enter/Space(고르기) Escape(닫고 트리거로) Tab(닫기),
//    글자를 치면 그 글자로 시작하는 항목으로 이동(typeahead). 바깥을 누르면 닫힙니다.
//  - 목록은 body 에 붙여 표·스크롤 영역에 잘리지 않고, 아래가 모자라면 위로 펼칩니다. 좁은 화면에서도 가장자리를 넘지 않습니다.
//  - options 에 group 글자를 주면 같은 group 끼리 제목 아래로 묶어 보여 줍니다(기존 <optgroup> 대체).
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import {
  EMPTY_TYPEAHEAD,
  computePlacement,
  findSelectedIndex,
  initialActiveIndex,
  lastEnabled,
  firstEnabled,
  listKeyAction,
  triggerKeyAction,
  typeaheadStep,
} from './selectLogic.js';
import './PopoverSelect.css';

export default function PopoverSelect({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  labelledBy,
  placeholder = '고르세요',
  disabled = false,
  size = 'md',
  align = 'start',
  footerAction,
  testId,
  className = '',
  fullWidth = false,
}) {
  const autoId = useId();
  const triggerId = id || `ui-select-${autoId}`;
  const listId = `${triggerId}-list`;
  const triggerRef = useRef(null);
  const popRef = useRef(null);
  const footRef = useRef(null);
  const typeRef = useRef(EMPTY_TYPEAHEAD);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState(null);

  // 키보드가 도는 목록 = 항목들 + (있으면) 맨 아래 별도 동작
  const nav = useMemo(
    () => (footerAction ? [...options, { label: footerAction.label, footer: true }] : options),
    [options, footerAction],
  );
  const selectedIndex = findSelectedIndex(options, value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  const close = useCallback((focusTrigger) => {
    setOpen(false);
    setPlace(null);
    typeRef.current = EMPTY_TYPEAHEAD;
    if (focusTrigger) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const openList = useCallback(
    (where = 'selected') => {
      if (disabled) return;
      let index = initialActiveIndex(options, value);
      if (where === 'first') index = firstEnabled(nav);
      if (where === 'last') index = lastEnabled(nav);
      setActive(index);
      setPlace(null);
      setOpen(true);
    },
    [disabled, options, value, nav],
  );

  const commit = (index) => {
    const entry = nav[index];
    if (!entry || entry.disabled) return;
    if (entry.footer) {
      close(true);
      footerAction.onSelect?.();
      return;
    }
    close(true);
    if (entry.value !== value) onChange?.(entry.value);
  };

  // 위치 계산: 먼저 숨긴 채로 그려 크기를 재고, 같은 프레임 안에 좌표를 정한다.
  const measure = useCallback(() => {
    const trig = triggerRef.current;
    const pop = popRef.current;
    if (!trig || !pop) return;
    // 목록 상자 자체가 스크롤 영역이다(키보드로 닿는 요소가 스크롤 영역이어야 접근성 검사를 통과한다)
    const contentHeight = pop.scrollHeight + (pop.offsetHeight - pop.clientHeight);
    setPlace(
      computePlacement({
        triggerRect: trig.getBoundingClientRect(),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        contentHeight,
        contentWidth: pop.scrollWidth,
        align,
      }),
    );
  }, [align]);

  useLayoutEffect(() => {
    if (open && !place) measure();
  }, [open, place, measure]);

  // 열린 동안: 크기·스크롤이 바뀌면 다시 자리를 잡고, 바깥을 누르면 닫는다.
  useEffect(() => {
    if (!open) return undefined;
    let raf = 0;
    const again = (e) => {
      if (popRef.current && e?.target instanceof Node && popRef.current.contains(e.target)) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    const onDown = (e) => {
      if (popRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return;
      close(false);
    };
    window.addEventListener('resize', again);
    window.addEventListener('scroll', again, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', again);
      window.removeEventListener('scroll', again, true);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open, measure, close]);

  // 열리면 목록으로 포커스(활성 항목은 aria-activedescendant 로 알림)
  useEffect(() => {
    if (open && place) popRef.current?.focus({ preventScroll: true });
  }, [open, place]);

  // 활성 항목이 보이게
  useEffect(() => {
    if (!open || active < 0) return;
    popRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, place]);

  const onTriggerKeyDown = (e) => {
    if (disabled || open) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const action = triggerKeyAction(e.key);
    if (!action) return;
    e.preventDefault();
    openList(action.active);
  };

  const onListKeyDown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // 글자 입력: 이미 글자를 모으는 중이면 Space 도 글자로 본다
    const typing = e.key.length === 1 && (e.key !== ' ' || typeRef.current.buffer !== '');
    if (typing) {
      const { state, index } = typeaheadStep(typeRef.current, e.key, Date.now(), nav, active);
      typeRef.current = state;
      e.preventDefault();
      if (index !== null) setActive(index);
      return;
    }
    const act = listKeyAction({ key: e.key, options: nav, active });
    if (act.preventDefault) e.preventDefault();
    if (e.key === 'Tab') {
      // 닫고 트리거로 포커스를 옮긴 뒤 브라우저의 Tab 이동이 이어지게 한다
      close(true);
      return;
    }
    if (act.commit) {
      commit(active);
      return;
    }
    if (act.close) {
      close(act.focusTrigger);
      return;
    }
    if (act.active !== active) setActive(act.active);
  };

  const onListBlur = (e) => {
    const next = e.relatedTarget;
    if (next && (popRef.current?.contains(next) || triggerRef.current === next)) return;
    // 포커스가 다른 곳으로 갔다(예: 창 전환). 닫기만 한다.
    if (open && next) close(false);
  };

  const optionDomId = (i) => `${listId}-o${i}`;
  const rect = place ? { top: place.top, left: place.left, width: place.width } : null;

  let lastGroup = null;
  const rows = options.map((o, i) => {
    const head = o.group && o.group !== lastGroup ? o.group : null;
    lastGroup = o.group || null;
    return { o, i, head };
  });

  const popover =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popRef}
            id={listId}
            role="listbox"
            tabIndex={0}
            aria-labelledby={labelledBy}
            aria-label={labelledBy ? undefined : ariaLabel || triggerRef.current?.labels?.[0]?.textContent?.trim() || placeholder}
            aria-activedescendant={active >= 0 ? optionDomId(active) : undefined}
            className={`ui-select-pop${place ? ` is-${place.side}` : ''}${footerAction ? ' has-foot' : ''}`}
            style={
              place
                ? { top: rect.top, left: rect.left, minWidth: rect.width, maxWidth: 'calc(100vw - 16px)', maxHeight: place.maxHeight }
                : { visibility: 'hidden', top: 0, left: 0 }
            }
            onKeyDown={onListKeyDown}
            onBlur={onListBlur}
          >
            <div className="ui-select-scroll" role="presentation">
              {rows.map(({ o, i, head }) => (
                <React.Fragment key={`${String(o.value)}-${i}`}>
                  {head && (
                    <div className="ui-select-group" role="presentation">
                      {head}
                    </div>
                  )}
                  <div
                    id={optionDomId(i)}
                    role="option"
                    aria-selected={i === selectedIndex}
                    aria-disabled={o.disabled || undefined}
                    data-index={i}
                    data-value={String(o.value)}
                    className={`ui-select-option${i === active ? ' is-active' : ''}${i === selectedIndex ? ' is-selected' : ''}${o.disabled ? ' is-disabled' : ''}`}
                    onMouseMove={() => !o.disabled && i !== active && setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => !o.disabled && commit(i)}
                  >
                    {o.icon && (
                      <span className="ui-select-option-icon" aria-hidden="true">
                        {o.icon}
                      </span>
                    )}
                    <span className="ui-select-option-text">
                      <span className="ui-select-option-label">{o.label}</span>
                      {o.description && <span className="ui-select-option-desc">{o.description}</span>}
                    </span>
                    <span className="ui-select-option-check" aria-hidden="true">
                      {i === selectedIndex && <Check size={16} strokeWidth={2.6} />}
                    </span>
                  </div>
                </React.Fragment>
              ))}
            </div>
            {footerAction && (
              <div ref={footRef} className="ui-select-foot" role="presentation">
                <div
                  id={optionDomId(options.length)}
                  role="option"
                  aria-selected="false"
                  data-index={options.length}
                  data-footer="true"
                  className={`ui-select-option ui-select-option-footer${active === options.length ? ' is-active' : ''}`}
                  onMouseMove={() => active !== options.length && setActive(options.length)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => commit(options.length)}
                >
                  {footerAction.icon && (
                    <span className="ui-select-option-icon" aria-hidden="true">
                      {footerAction.icon}
                    </span>
                  )}
                  <span className="ui-select-option-text">
                    <span className="ui-select-option-label">{footerAction.label}</span>
                  </span>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className={`ui-select-trigger is-${size}${fullWidth ? ' is-full' : ''}${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={labelledBy ? undefined : ariaLabel}
        aria-labelledby={labelledBy}
        data-testid={testId}
        disabled={disabled}
        onClick={() => (open ? close(false) : openList('selected'))}
        onKeyDown={onTriggerKeyDown}
      >
        {selected?.icon && (
          <span className="ui-select-trigger-icon" aria-hidden="true">
            {selected.icon}
          </span>
        )}
        <span className={`ui-select-trigger-text${selected ? '' : ' is-placeholder'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="ui-select-chevron" size={16} strokeWidth={2.4} aria-hidden="true" />
      </button>
      {popover}
    </>
  );
}
