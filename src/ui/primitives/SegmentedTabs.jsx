// 알약형 활성 표시가 미끄러지는 탭(범용 부품). 계약: logs/thursday-marathon/P2_work/primitives_contract.md
//  - role="tablist", 탭은 role="tab" aria-selected aria-controls(패널 id = `${idPrefix}-panel-${id}`, 패널은 쓰는 쪽이 그린다), 로빙 tabindex.
//  - ←/→(좌우 끝은 반대쪽으로 순환), Home, End 로 이동하면서 곧바로 선택합니다(자동 활성).
//  - 활성 알약은 transform 으로 미끄러지고, 움직임 줄이기 설정이면 즉시 이동합니다.
//  - 좁은 화면(520px 이하)에서는 한 줄에 못 들어가면 줄을 바꾸고, 아주 좁으면 세로로 쌓습니다. 글자는 잘리지 않습니다.
import React, { useLayoutEffect, useRef, useState } from 'react';
import { activeTabIndex, nextTabIndex, panelId, tabId, tabIndexFor } from './tabsLogic.js';
import './SegmentedTabs.css';

export default function SegmentedTabs({
  idPrefix,
  tabs,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  fullWidth = false,
  className = '',
}) {
  const listRef = useRef(null);
  const btnRefs = useRef([]);
  const [pill, setPill] = useState(null);
  const [ready, setReady] = useState(false);
  const current = activeTabIndex(tabs, value);

  const measure = () => {
    const btn = btnRefs.current[current];
    if (!btn) return;
    setPill({ x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight });
  };

  useLayoutEffect(() => {
    measure();
    // 첫 자리는 미끄러지지 않고 바로 놓는다
    const raf = requestAnimationFrame(() => setReady(true));
    const list = listRef.current;
    let ro;
    if (list && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(list);
      btnRefs.current.forEach((b) => b && ro.observe(b));
    }
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, tabs.length, size]);

  const onKeyDown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const from = btnRefs.current.findIndex((b) => b === document.activeElement);
    const next = nextTabIndex(tabs.length, from >= 0 ? from : current, e.key);
    if (next === null) return;
    e.preventDefault();
    btnRefs.current[next]?.focus();
    if (tabs[next].id !== value) onChange?.(tabs[next].id);
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`ui-tabs is-${size}${fullWidth ? ' is-full' : ''}${className ? ` ${className}` : ''}`}
      onKeyDown={onKeyDown}
    >
      {pill && (
        <span
          className={`ui-tabs-pill${ready ? ' is-ready' : ''}`}
          aria-hidden="true"
          style={{ width: pill.w, height: pill.h, transform: `translate(${pill.x}px, ${pill.y}px)` }}
        />
      )}
      {tabs.map((t, i) => {
        const selected = i === current;
        return (
          <button
            key={t.id}
            ref={(el) => {
              btnRefs.current[i] = el;
            }}
            id={tabId(idPrefix, t.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(idPrefix, t.id)}
            tabIndex={tabIndexFor(tabs, value, i)}
            className={`ui-tab${selected ? ' is-selected' : ''}`}
            onClick={() => t.id !== value && onChange?.(t.id)}
          >
            {t.icon && (
              <span className="ui-tab-icon" aria-hidden="true">
                {t.icon}
              </span>
            )}
            <span className="ui-tab-text">
              <span className="ui-tab-label">{t.label}</span>
              {t.hint && <span className="ui-tab-hint">{t.hint}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
