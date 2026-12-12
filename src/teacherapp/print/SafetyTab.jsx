// ② 생활·안전 그림 활동지: 이 학급에서 쓸 수 있는 승인된 안전 묶음의 문항을 그림 + 질문 + 보기 동그라미로 놓습니다.
// 정답은 종이 어디에도 적지 않습니다.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '../api.js';
import { countText, isSafetySet, safetyTitle, visibleSets } from '../activities/activityLogic.js';
import { isSafetyItem } from '../activities/itemShape.js';
import { PageFrame, SafetySheet } from './Sheets.jsx';
import { ErrorBox, Loading, EmptyBox } from './common.jsx';
import { safetyCountText, safetyPages } from './printLogic.js';
import { PopoverSelect } from '../../ui/primitives/index.js';

export default function SafetyTab({ sets, setId, onSetId, classroomId, onPrintable }) {
  const [state, setState] = useState({ status: 'idle' });
  const usable = useMemo(
    () => visibleSets(sets, classroomId).filter(isSafetySet),
    [sets, classroomId],
  );
  const set = usable.find((s) => s.id === setId) || usable[0] || null;

  const load = useCallback((id) => {
    let alive = true;
    setState({ status: 'loading' });
    api
      .itemSetItems(id)
      .then((items) => alive && setState({ status: 'ok', items: items.filter(isSafetyItem) }))
      .catch((e) => alive && e.kind !== 'auth' && setState({ status: 'error', error: e.message }));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!set) {
      setState({ status: 'idle' });
      return undefined;
    }
    return load(set.id);
  }, [set?.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const pages = state.status === 'ok' ? safetyPages(state.items) : [];
  useEffect(() => {
    onPrintable(pages.length > 0);
    return () => onPrintable(false);
  }, [pages.length, onPrintable]);

  if (usable.length === 0) {
    return (
      <EmptyBox illustration="items" linkHref="#/pipeline" linkText="검증·출제로 가기">
        이 학급에서 쓸 수 있는 생활·안전 묶음이 아직 없습니다. 검증·출제에서 문항을 승인하면 여기에서 그림 활동지로
        인쇄할 수 있습니다.
      </EmptyBox>
    );
  }

  const label = (s) => `${safetyTitle(s)} (${countText(s.itemCount)})`;
  return (
    <>
      <div className="ta-print-controls">
        <div className="ta-field ta-print-field-box">
          <label className="ta-field-label" htmlFor="ta-print-safety-set">
            생활·안전 묶음 고르기
          </label>
          <PopoverSelect
            id="ta-print-safety-set"
            fullWidth
            value={set ? set.id : ''}
            options={usable.map((s) => ({ value: s.id, label: label(s) }))}
            onChange={onSetId}
          />
        </div>
        {state.status === 'ok' && <p className="ta-print-count ta-num">{safetyCountText(state.items.length)}</p>}
        <p className="ta-print-hint">정답은 종이에 적지 않습니다. 학생이 보기 동그라미를 고릅니다.</p>
      </div>

      {state.status === 'loading' && <Loading text="문항을 불러오는 중입니다." />}
      {state.status === 'error' && <ErrorBox message={state.error} onRetry={() => load(set.id)} />}
      {state.status === 'ok' && state.items.length === 0 && (
        <EmptyBox>이 묶음에는 그림 문항이 없습니다. 다른 묶음을 고르세요.</EmptyBox>
      )}
      {pages.length > 0 && (
        <div className="ta-print-stage">
          {pages.map((items, i) => (
            <PageFrame key={i} label={`생활·안전 그림 활동지 ${i + 1}쪽`}>
              <SafetySheet set={set} title={safetyTitle(set)} items={items} pageNo={i + 1} pageCount={pages.length} />
            </PageFrame>
          ))}
        </div>
      )}
    </>
  );
}
