// ① 기초 수학 학습지: 수학 묶음 하나를 고르면 문항이 A4 한두 장에 놓입니다.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '../api.js';
import { countText, isSafetySet, visibleSets } from '../activities/activityLogic.js';
import { itemSetName } from '../labels.js';
import { PageFrame, WorksheetSheet } from './Sheets.jsx';
import { ErrorBox, Loading, EmptyBox } from './common.jsx';
import { worksheetCountText, worksheetPages } from './printLogic.js';
import { PopoverSelect } from '../../ui/primitives/index.js';

export default function WorksheetTab({ sets, setId, onSetId, classroomId, onPrintable }) {
  const [state, setState] = useState({ status: 'idle' });
  const usable = useMemo(
    () => visibleSets(sets, classroomId).filter((s) => !isSafetySet(s)),
    [sets, classroomId],
  );
  const set = usable.find((s) => s.id === setId) || usable[0] || null;

  const load = useCallback((id) => {
    let alive = true;
    setState({ status: 'loading' });
    api
      .itemSetItems(id)
      .then((items) => alive && setState({ status: 'ok', items }))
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

  const pages = state.status === 'ok' ? worksheetPages(state.items) : [];
  useEffect(() => {
    onPrintable(pages.length > 0);
    return () => onPrintable(false);
  }, [pages.length, onPrintable]);

  if (usable.length === 0) {
    return (
      <EmptyBox illustration="items" linkHref="#/activities" linkText="활동으로 가기">
        인쇄할 기초 수학 묶음이 아직 없습니다. 서버에 문항 묶음이 들어오면 여기에서 고를 수 있습니다.
      </EmptyBox>
    );
  }

  return (
    <>
      <div className="ta-print-controls">
        <div className="ta-field ta-print-field-box">
          <label className="ta-field-label" htmlFor="ta-print-set">
            활동 묶음 고르기
          </label>
          <PopoverSelect
            id="ta-print-set"
            fullWidth
            value={set ? set.id : ''}
            options={usable.map((s) => ({ value: s.id, label: `${itemSetName(s)} (${countText(s.itemCount)})` }))}
            onChange={onSetId}
          />
        </div>
        {state.status === 'ok' && <p className="ta-print-count ta-num">{worksheetCountText(state.items.length)}</p>}
      </div>

      {state.status === 'loading' && <Loading text="문항을 불러오는 중입니다." />}
      {state.status === 'error' && <ErrorBox message={state.error} onRetry={() => load(set.id)} />}
      {state.status === 'ok' && state.items.length === 0 && (
        <EmptyBox>이 묶음에는 문항이 없습니다. 다른 묶음을 고르세요.</EmptyBox>
      )}
      {pages.length > 0 && (
        <div className="ta-print-stage">
          {pages.map((items, i) => (
            <PageFrame key={i} label={`기초 수학 학습지 ${i + 1}쪽`}>
              <WorksheetSheet set={set} unitTitle={set.unit?.title} items={items} pageNo={i + 1} pageCount={pages.length} />
            </PageFrame>
          ))}
        </div>
      )}
    </>
  );
}
