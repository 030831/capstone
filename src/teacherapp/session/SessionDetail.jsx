// 회차 상세(한 번 푼 기록). 학생 한 명 화면의 오른쪽 패널(layout 'side')과 회차 단독 화면(layout 'page')이 함께 씁니다.
// 설계 기준: docs/design/DESIGN.md 6절 "회차".
//  - 머리: 활동 이름, 방식(태블릿/종이), 시작 시각, 상태, 돌아보기
//  - 문항 목록(도장 + 번호): page 는 왼쪽 세로 목록, side 는 위쪽 가로 도장 줄. 화살표 키로 옮길 수 있다.
//  - 고른 문항: 학생이 본 그림, 정답(교사용), 낸 답, 이유, 화면 기록, 옆에서 본 도움
//  - 이 회차의 기록: 서버 요약 문장 + 근거 문항 칩
// 판정하는 말을 쓰지 않는다. 안전 문항은 보기의 0부터 번호를 보이지 않는다(sessionLogic.js).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Eraser,
  FileText,
  HandHelping,
  Lightbulb,
  MessageSquareText,
  MousePointerClick,
  Printer,
  RefreshCw,
  Replace,
} from 'lucide-react';
import * as api from '../api.js';
import HelpStamp from '../HelpStamp.jsx';
import { EmptyPanel, SkeletonRows } from '../panels.jsx';
import ItemPicture from '../../ui/picture/ItemPicture.jsx';
import SafetyPicture from '../../ui/picture/SafetyPicture.jsx';
import {
  MEDIUM_LABEL,
  SUPPORT_CHOICES,
  formatDateTime,
  itemSetName,
  printHref,
  selfReportLabel,
  stampInfo,
  stampOfRow,
  supportLabel,
} from '../labels.js';
import {
  PAPER_NO_SCREEN_TEXT,
  allItemsText,
  answerText,
  attemptView,
  evidenceView,
  isSafetyRow,
  moveIndex,
  paperValueView,
  reasonSplit,
  reasonToggleText,
  resolveSelected,
  sentenceIconName,
  sortedItems,
  statusText,
  supportNotice,
  tabletFacts,
  wrongView,
} from './sessionLogic.js';
import './session.css';

const SENTENCE_ICONS = {
  ClipboardList,
  HandHelping,
  Lightbulb,
  MousePointerClick,
  FileText,
  Replace,
  MessageSquareText,
};

function reduceMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * props
 *  - sessionId: 회차 번호
 *  - layout: 'side'(학생 화면 오른쪽 패널, 폭 460~560px) | 'page'(회차 단독 화면)
 *  - onChanged: 사람의 도움을 기록하거나 지웠을 때 부르는 함수(바깥 격자를 새로 고치게)
 *  - onLoaded: 회차를 불러올 때마다 부르는 함수(session) — 회차 단독 화면이 가명·학생 번호를 알아내는 데 씁니다
 */
export default function SessionDetail({ sessionId, layout = 'side', onChanged, onLoaded }) {
  const [session, setSession] = useState({ state: 'loading', data: null, error: null });
  const [summary, setSummary] = useState({ state: 'loading', data: null, error: null });
  const [selected, setSelected] = useState(null);
  const [focusTick, setFocusTick] = useState(0);
  const [live, setLive] = useState('');
  const [supportError, setSupportError] = useState('');
  const [saving, setSaving] = useState(false);
  const requestRef = useRef(0);
  const titleRef = useRef(null);
  const listRef = useRef(null);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  /** 회차와 요약을 함께 불러옵니다. quiet 이면 화면을 불러오는 중으로 바꾸지 않고 값만 갈아 끼웁니다. */
  const load = useCallback(
    async ({ quiet = false } = {}) => {
      const id = ++requestRef.current;
      if (!quiet) {
        setSession({ state: 'loading', data: null, error: null });
        setSummary({ state: 'loading', data: null, error: null });
      }
      const [s, m] = await Promise.allSettled([api.getSession(sessionId), api.getSessionSummary(sessionId)]);
      if (id !== requestRef.current) return { ok: false, stale: true };
      let ok = true;
      if (s.status === 'fulfilled') {
        setSession({ state: 'ready', data: s.value, error: null });
        onLoadedRef.current?.(s.value);
      } else {
        ok = false;
        setSession((prev) =>
          quiet && prev.data ? prev : { state: 'error', data: null, error: s.reason },
        );
      }
      if (m.status === 'fulfilled') setSummary({ state: 'ready', data: m.value, error: null });
      else {
        ok = false;
        setSummary((prev) => (quiet && prev.data ? prev : { state: 'error', data: null, error: m.reason }));
      }
      return { ok, stale: false };
    },
    [sessionId],
  );

  useEffect(() => {
    setSelected(null);
    setLive('');
    setSupportError('');
    load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  const items = useMemo(() => sortedItems(session.data?.items), [session.data]);
  const selectedLabel = resolveSelected(items, selected);
  const row = items.find((r) => r.label === selectedLabel) || null;
  const medium = session.data?.medium || 'WEB';

  // 근거 칩을 눌렀을 때만 문항 제목으로 포커스를 옮깁니다.
  useEffect(() => {
    if (focusTick === 0) return;
    const el = titleRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    // 학생 화면 오른쪽 패널처럼 자기 안에서 스크롤되는 상자 안이면 그 상자만 움직인다.
    // 창 전체를 움직이면 옆의 기록 격자가 화면 밖으로 밀려난다.
    const behavior = reduceMotion() ? 'auto' : 'smooth';
    const box = scrollBoxOf(el);
    if (box) {
      const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 8;
      box.scrollTo({ top, behavior });
    } else {
      el.scrollIntoView({ behavior, block: 'start' });
    }
  }, [focusTick]);

  const goToItem = (label) => {
    setSelected(label);
    setFocusTick((t) => t + 1);
  };

  const onListKeyDown = (event) => {
    const index = items.findIndex((r) => r.label === selectedLabel);
    const next = moveIndex(index, event.key, items.length);
    if (next == null) return;
    event.preventDefault();
    const target = items[next];
    setSelected(target.label);
    // 새로 고른 버튼으로 포커스를 따라 보냅니다.
    requestAnimationFrame(() => {
      listRef.current?.querySelector(`[data-item-label="${CSS.escape(target.label)}"]`)?.focus();
    });
  };

  const recordSupport = async (level) => {
    if (!row || saving) return;
    if (level === row.supportLevel) return;
    setSaving(true);
    setSupportError('');
    try {
      await api.recordSupport(sessionId, row.itemId, level);
      const result = await load({ quiet: true });
      if (result.stale) return;
      if (!result.ok) {
        setSupportError('도움은 기록했지만 화면을 새로 불러오지 못했습니다. 아래 다시 불러오기를 누르세요.');
      }
      onChanged?.();
      setLive(supportNotice(row.label, level));
    } catch (e) {
      setSupportError(`${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  // ---------- 상태 화면 ----------

  if (session.state === 'loading') {
    return (
      <div className={`ta-ses ta-ses-${layout}`} data-testid="session-detail" aria-busy="true">
        <p className="ta-ses-state" role="status">
          <span className="ta-spinner" aria-hidden="true" />
          회차 기록을 불러오는 중입니다.
        </p>
        <SkeletonRows count={4} avatar={false} />
      </div>
    );
  }
  if (session.state === 'error') {
    return (
      <div className={`ta-ses ta-ses-${layout}`} data-testid="session-detail">
        <div className="ta-error-box" role="alert">
          <div>
            <p>
              <strong>회차 기록을 불러오지 못했습니다.</strong>
            </p>
            <p>{session.error?.message}</p>
            <button type="button" className="ta-btn ta-btn-secondary" onClick={() => load()}>
              <RefreshCw size={16} aria-hidden="true" />
              다시 시도
            </button>
          </div>
        </div>
      </div>
    );
  }

  const data = session.data;
  const title = itemSetName(data.itemSet) || data.itemSetCode || `회차 ${data.sessionId}`;
  const stampSize = layout === 'page' ? 'md' : items.length > 8 ? 'sm' : 'md';

  return (
    <div className={`ta-ses ta-ses-${layout}`} data-testid="session-detail">
      <header className="ta-ses-head">
        <h2 className="ta-h2 ta-ses-name">{title}</h2>
        <dl className="ta-ses-meta">
          <div>
            <dt>방식</dt>
            <dd>{MEDIUM_LABEL[data.medium] || data.medium}</dd>
          </div>
          <div>
            <dt>시작</dt>
            <dd className="ta-num">{formatDateTime(data.startedAt || data.completedAt)}</dd>
          </div>
          <div>
            <dt>상태</dt>
            <dd>{statusText(data.status)}</dd>
          </div>
          <div>
            <dt>돌아보기</dt>
            <dd>{selfReportLabel(data.selfReport)}</dd>
          </div>
        </dl>
      </header>

      {items.length === 0 ? (
        <EmptyPanel
          illustration="items"
          className="ta-ses-empty"
          action={
            <button type="button" className="ta-btn ta-btn-secondary" onClick={() => load()}>
              <RefreshCw size={16} aria-hidden="true" />
              다시 불러오기
            </button>
          }
        >
          이 회차에는 문항이 없습니다. 활동 화면에서 묶음의 문항을 확인한 뒤 다시 불러오세요.
        </EmptyPanel>
      ) : (
        <div className="ta-ses-work">
          <nav className="ta-ses-nav" aria-label="문항">
            <ul className="ta-ses-list" ref={listRef} onKeyDown={onListKeyDown}>
              {items.map((r) => {
                const current = r.label === selectedLabel;
                const info = stampInfo(stampOfRow(r), data.medium);
                return (
                  <li key={r.itemId}>
                    <button
                      type="button"
                      className={`ta-ses-item${current ? ' is-current' : ''}`}
                      data-testid="ses-item"
                      data-item-label={r.label}
                      aria-current={current ? 'true' : undefined}
                      aria-label={info.name}
                      tabIndex={current ? 0 : -1}
                      onClick={() => setSelected(r.label)}
                    >
                      <span className="ta-ses-item-stamp" aria-hidden="true">
                        <HelpStamp stamp={stampOfRow(r)} medium={data.medium} size={stampSize} current={current} />
                      </span>
                      <span className="ta-ses-item-text" aria-hidden="true">
                        <span className="ta-ses-item-label">{r.label}</span>
                        <span className="ta-ses-item-result">{info.result}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="ta-ses-keyhint">방향키로 문항을 옮길 수 있습니다.</p>
          </nav>

          {row && (
            <ItemPanel
              key={row.itemId}
              row={row}
              medium={medium}
              titleRef={titleRef}
              saving={saving}
              live={live}
              supportError={supportError}
              onSupport={recordSupport}
              onReload={() => load({ quiet: true })}
            />
          )}
        </div>
      )}

      <SummarySection
        state={summary}
        itemCount={items.length}
        onRetry={() => load({ quiet: true })}
        onGoItem={goToItem}
        sessionId={data.sessionId}
        studentId={data.studentId}
      />
    </div>
  );
}

// ---------- 고른 문항 ----------

/** 그림 상자의 폭이 좁으면(휴대폰 폭) 수학 그림을 작게 그려 묶음이 잘리지 않게 합니다. */
const MD_PICTURE_MIN_WIDTH = 420;

function usePictureSize(ref) {
  const [size, setSize] = useState('md');
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setSize(el.clientWidth > 0 && el.clientWidth < MD_PICTURE_MIN_WIDTH ? 'sm' : 'md');
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

function ItemPanel({ row, medium, titleRef, saving, live, supportError, onSupport, onReload }) {
  const picRef = useRef(null);
  const picSize = usePictureSize(picRef);
  const paper = medium === 'PAPER';
  const safety = isSafetyRow(row);
  const info = stampInfo(stampOfRow(row), medium);
  const answer = answerText(row);
  const attempts = paper ? [] : attemptView(row);
  const wrongs = wrongView(row, medium);
  const facts = tabletFacts(row);
  const picture = row.picture || {};

  return (
    <article className="ta-ses-itempanel" aria-labelledby={`ta-ses-title-${row.itemId}`} data-item-label={row.label}>
      <header className="ta-ses-itemhead">
        <h3 id={`ta-ses-title-${row.itemId}`} className="ta-ses-title" tabIndex={-1} ref={titleRef}>
          {row.label}
        </h3>
        <span className="ta-ses-result">
          {row.status === 'CORRECT' && <Check size={16} aria-hidden="true" />}
          {info.result}
        </span>
      </header>

      <div className="ta-ses-cols">
        <div className="ta-ses-col">
          <section className="ta-ses-sec" aria-labelledby={`ta-ses-pic-${row.itemId}`}>
            <h4 id={`ta-ses-pic-${row.itemId}`} className="ta-ses-sec-title">
              학생이 본 그림
            </h4>
            <div
              className={`ta-ses-pic${safety ? ' is-safety' : ''}`}
              role="region"
              aria-label={`${row.label} 그림`}
              tabIndex={0}
              ref={picRef}
            >
              {safety ? (
                <SafetyPicture imageTag={picture.obj} factId={row.factId} role={row.role} showSourceCode />
              ) : (
                <ItemPicture
                  pic={picture.pic}
                  obj={picture.obj}
                  perGroup={picture.perGroup ?? row.perGroup}
                  groupCount={picture.groupCount ?? row.groupCount}
                  handle={picture.handle}
                  size={picSize}
                />
              )}
            </div>
            <p className="ta-ses-text">{row.text}</p>
          </section>

          {answer && (
            <section className="ta-ses-sec" aria-labelledby={`ta-ses-ans-${row.itemId}`}>
              <h4 id={`ta-ses-ans-${row.itemId}`} className="ta-ses-sec-title">
                정답(교사용)
              </h4>
              <p className="ta-ses-answer ta-num" data-testid="ses-answer">
                {answer}
              </p>
            </section>
          )}
        </div>

        <div className="ta-ses-col">
          {!paper && (
            <section className="ta-ses-sec" aria-labelledby={`ta-ses-att-${row.itemId}`}>
              <h4 id={`ta-ses-att-${row.itemId}`} className="ta-ses-sec-title">
                낸 답
              </h4>
              {attempts.length === 0 ? (
                <p className="ta-ses-none">아직 낸 답이 없습니다.</p>
              ) : (
                <ul className="ta-ses-attempts">
                  {attempts.map((line) => (
                    <li key={line.blankSeq}>
                      {line.slotName && <span className="ta-ses-slot">{line.slotName}</span>}
                      {safety ? (
                        <ol className="ta-ses-order" data-testid="attempt-line">
                          {line.steps.map((s, i) => (
                            <li key={i}>
                              <span className="ta-ses-no ta-num" aria-hidden="true">
                                {i + 1}
                              </span>
                              <span className="ta-ses-order-text">{s.text}</span>
                              {i === line.steps.length - 1 && line.solved && (
                                <span className="ta-ses-solved">
                                  <Check size={18} strokeWidth={3} aria-hidden="true" />
                                  맞힘
                                </span>
                              )}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <span
                          className="ta-ses-attempt ta-num"
                          data-testid="attempt-line"
                          role="group"
                          aria-label={`${line.slotName ? `${line.slotName} ` : ''}${line.readText}`}
                        >
                          {line.steps.map((s, i) => (
                            <span key={i} className="ta-ses-step" aria-hidden="true">
                              {i > 0 && <span className="ta-ses-arrow">→</span>}
                              <span className="ta-ses-val">{s.text}</span>
                            </span>
                          ))}
                          {line.solved && <Check className="ta-ses-ok" size={18} strokeWidth={3} aria-hidden="true" />}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {wrongs.length > 0 && (
            <section className="ta-ses-sec" aria-labelledby={`ta-ses-wr-${row.itemId}`}>
              <h4 id={`ta-ses-wr-${row.itemId}`} className="ta-ses-sec-title">
                {safety ? '다른 답으로 고른 보기' : '틀린 값과 가능한 이유'}
              </h4>
              <ul className="ta-ses-wrongs" data-testid="ses-wrong-values">
                {wrongs.map((w) => (
                  <WrongRow key={w.key} w={w} />
                ))}
              </ul>
            </section>
          )}

          <section className="ta-ses-sec" aria-labelledby={`ta-ses-tab-${row.itemId}`}>
            <h4 id={`ta-ses-tab-${row.itemId}`} className="ta-ses-sec-title">
              {paper ? '종이 기록' : '태블릿 기록'}
            </h4>
            {paper ? (
              <div data-testid="ses-paper-record">
                <p className="ta-ses-none">{PAPER_NO_SCREEN_TEXT}</p>
                <PaperValues row={row} />
              </div>
            ) : (
              <dl className="ta-ses-facts" data-testid="ses-tablet-facts">
                {facts.map((f) => (
                  <div key={f.key}>
                    <dt>{f.name}</dt>
                    <dd className="ta-num">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className="ta-ses-sec" aria-labelledby={`ta-ses-sup-${row.itemId}`}>
            <h4 id={`ta-ses-sup-${row.itemId}`} className="ta-ses-sec-title">
              옆에서 본 도움
            </h4>
            <div className="ta-ses-support" role="group" aria-label={`${row.label} 옆에서 본 도움`}>
              {SUPPORT_CHOICES.map((c) => {
                const pressed = row.supportLevel === c.value;
                return (
                  <button
                    key={c.value}
                    type="button"
                    className={`ta-ses-sbtn tone-${c.value.toLowerCase()}${pressed ? ' is-pressed' : ''}`}
                    aria-pressed={pressed}
                    aria-disabled={saving ? 'true' : undefined}
                    onClick={() => onSupport(c.value)}
                  >
                    {pressed && <Check size={16} strokeWidth={3} aria-hidden="true" />}
                    {c.label}
                  </button>
                );
              })}
              <button
                type="button"
                className="ta-ses-sbtn ta-ses-clear"
                aria-disabled={saving || row.supportLevel === 'NOT_OBSERVED' ? 'true' : undefined}
                onClick={() => {
                  if (row.supportLevel !== 'NOT_OBSERVED') onSupport('NOT_OBSERVED');
                }}
              >
                <Eraser size={16} aria-hidden="true" />
                기록 지우기
              </button>
            </div>
            <p className="ta-ses-support-now">
              지금 기록: <strong>{supportLabel(row.supportLevel)}</strong>
            </p>
            <p className="ta-ses-live" role="status" aria-live="polite">
              {live}
            </p>
            {supportError && (
              <p className="ta-inline-error" role="alert">
                {supportError}{' '}
                <button type="button" className="ta-link-btn" onClick={onReload}>
                  다시 불러오기
                </button>
              </p>
            )}
          </section>
        </div>
      </div>
    </article>
  );
}

function WrongRow({ w }) {
  const [open, setOpen] = useState(false);
  const { shown, hidden, hiddenCount } = reasonSplit(w.sentences);
  const listId = React.useId();
  const times = w.times > 1 ? `(${w.times}번)` : '';
  return (
    <li className="ta-ses-wrong">
      {w.kind === 'safety' ? (
        <p className="ta-ses-wrong-line">
          {w.text} <span className="ta-ses-times ta-num">{times}</span>
        </p>
      ) : (
        <>
          <p className="ta-ses-wrong-line ta-num">
            {w.slotName && <span className="ta-ses-slot">{w.slotName}</span>}
            <span className="ta-ses-wrong-val">{w.value}</span>
            <span className="ta-ses-times">{times}</span>
          </p>
          <ul className="ta-ses-reasons">
            {shown.map((s, i) => (
              <li key={i}>
                {w.lead} {s}
              </li>
            ))}
            {open &&
              hidden.map((s, i) => (
                <li key={`h${i}`} id={i === 0 ? listId : undefined}>
                  {w.lead} {s}
                </li>
              ))}
          </ul>
          {hiddenCount > 0 && (
            <button
              type="button"
              className="ta-ses-more"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
              {reasonToggleText(hiddenCount, open)}
            </button>
          )}
        </>
      )}
    </li>
  );
}

function PaperValues({ row }) {
  const values = paperValueView(row);
  return (
    <ul className="ta-ses-paper">
      {values.map((v) => (
        <li key={v.blankSeq}>
          {v.slotName && <span className="ta-ses-slot">{v.slotName}</span>}
          <span className={`ta-ses-paper-val ta-num${v.written ? '' : ' is-empty'}`}>{v.text}</span>
          {v.written && v.correct && (
            <span className="ta-ses-paper-flag">
              <Check size={16} strokeWidth={3} aria-hidden="true" />
              맞힘
            </span>
          )}
          {v.written && !v.correct && <span className="ta-ses-paper-flag">다른 답</span>}
        </li>
      ))}
    </ul>
  );
}

// ---------- 이 회차의 기록 ----------

function SummarySection({ state, itemCount, onRetry, onGoItem, sessionId, studentId }) {
  const data = state.data;
  return (
    <section className="ta-ses-summary" aria-labelledby="ta-ses-summary-title" data-testid="summary-sentences">
      <h3 id="ta-ses-summary-title" className="ta-ses-summary-title">
        이 회차의 기록
      </h3>
      {state.state === 'loading' && (
        <p className="ta-ses-state" role="status">
          <span className="ta-spinner" aria-hidden="true" />
          기록을 불러오는 중입니다.
        </p>
      )}
      {state.state === 'error' && (
        <div className="ta-error-box" role="alert">
          <div>
            <p>
              <strong>이 회차의 기록을 불러오지 못했습니다.</strong>
            </p>
            <p>{state.error?.message}</p>
            <button type="button" className="ta-btn ta-btn-secondary" onClick={onRetry}>
              <RefreshCw size={16} aria-hidden="true" />
              다시 시도
            </button>
          </div>
        </div>
      )}
      {data && (
        <>
          <ul className="ta-ses-sentences">
            {(data.sentences || []).map((s, i) => {
              const Icon = SENTENCE_ICONS[sentenceIconName(s.kind)] || ClipboardList;
              const ev = evidenceView(s, itemCount);
              return (
                <li key={`${s.kind}-${i}`} data-kind={s.kind}>
                  <Icon className="ta-ses-kind" size={18} aria-hidden="true" />
                  <div className="ta-ses-sentence">
                    <p className="ta-ses-sentence-text">{s.text}</p>
                    {ev.all && (
                      <p className="ta-ses-all" data-testid="evidence-all">
                        {allItemsText(ev.count)}
                      </p>
                    )}
                    {!ev.all && ev.labels.length > 0 && (
                      <ul className="ta-ses-chips" aria-label="근거 문항">
                        {ev.labels.map((label) => (
                          <li key={label}>
                            <button
                              type="button"
                              className="ta-ses-chip"
                              data-testid="evidence-chip"
                              data-item-label={label}
                              aria-label={`${label} 문항 보기`}
                              onClick={() => onGoItem(label)}
                            >
                              {label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {data.notice && (
            <p className="ta-ses-notice" data-testid="summary-notice">
              {data.notice}
            </p>
          )}
        </>
      )}
      <p className="ta-ses-printrow">
        <a className="ta-btn ta-btn-secondary" href={printHref({ tab: 'record', session: sessionId, student: studentId })}>
          <Printer size={16} aria-hidden="true" />
          회차 기록 인쇄
        </a>
      </p>
    </section>
  );
}

/** el 을 감싼 것 중 세로로 스크롤되는 가장 가까운 상자(없으면 null). */
function scrollBoxOf(el) {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}
