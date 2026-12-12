// 학생 실시간 미러링 드로어(오른쪽). 오늘 표에서 학생 줄을 누르면 페이지를 옮기지 않고 열린다.
//  1) 학생이 지금 태블릿에서 보는 문항(틀린 보기가 줄어든 모양·강조된 보기·화면 도움말)을 그대로 보여 준다.
//  2) 이 회차의 도장 줄과, 그 자리에서 혼·말·시 도장 기록.
//  3) 관찰 한 줄 메모(200자) 남기기·지우기.
// 자료는 열 때, 그리고 그 학생과 관련된 신호가 올 때(pulse) 다시 읽는다.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, NotebookPen, Trash2 } from 'lucide-react';
import * as api from '../api.js';
import { href, itemSetName, SLOT_LABEL } from '../labels.js';
import HelpStamp from '../HelpStamp.jsx';
import StudentAvatar from '../../student/avatars.jsx';
import { EmptyState, SlideDrawer, Skeleton, StatusBadge, useToast } from '../../ui/primitives/index.js';
import { recordedMessage, sinceText, stampView, SUPPORT_BUTTONS } from '../today/todayLogic.js';
import StudentMirror from './StudentMirror.jsx';
import { NOTE_MAX, mirrorModel, noteCounter, noteReady, noteTime, positionText, stageBadge } from './mirrorLogic.js';
import './live.css';

/** 30초마다 한 번씩 다시 그려서 "3분 전" 같은 말이 시간이 가면 따라가게 한다. */
function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export default function StudentLiveDrawer({ open, studentId: openId, student, pulse = 0, onClose, onChanged }) {
  // 닫히는 동안(미끄러져 나가는 0.3초)에도 같은 학생을 그리도록 마지막 번호를 기억한다.
  const lastId = useRef(openId);
  if (openId != null) lastId.current = openId;
  const studentId = openId ?? lastId.current ?? null;
  const toast = useToast();
  const now = useNow();
  const [live, setLive] = useState({ status: 'loading', data: null, message: '', fetchedAt: 0 });
  const [itemsBySet, setItemsBySet] = useState({}); // itemSetId → { status, items }
  const [notes, setNotes] = useState({ status: 'loading', list: [], message: '' });
  const [pickedItemId, setPickedItemId] = useState(null);
  const [saving, setSaving] = useState(null);
  const [text, setText] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState('');
  const liveSeq = useRef(0);
  const noteSeq = useRef(0);
  const noteRef = useRef(null);
  const itemsRef = useRef({});
  const firstPulse = useRef(pulse);
  itemsRef.current = itemsBySet;

  const loadItems = useCallback((setId) => {
    setItemsBySet((m) => (m[setId]?.status === 'ok' ? m : { ...m, [setId]: { status: 'loading', items: m[setId]?.items || [] } }));
    api
      .itemSetItems(setId)
      .then((items) => setItemsBySet((m) => ({ ...m, [setId]: { status: 'ok', items } })))
      .catch((e) => setItemsBySet((m) => ({ ...m, [setId]: { status: 'error', items: [], message: e.message } })));
  }, []);

  const loadLive = useCallback(
    async (quiet) => {
      if (studentId == null) return;
      const mine = ++liveSeq.current;
      if (!quiet) setLive({ status: 'loading', data: null, message: '', fetchedAt: 0 });
      try {
        const data = await api.studentLive(studentId);
        if (mine !== liveSeq.current) return;
        setLive({ status: 'ok', data, message: '', fetchedAt: Date.now() });
        const setId = data?.session?.itemSet?.id;
        if (setId != null && itemsRef.current[setId]?.status !== 'ok') loadItems(setId);
      } catch (e) {
        if (mine !== liveSeq.current || e.kind === 'auth') return;
        // 조용히 다시 읽다 실패하면 이전 화면을 그대로 두고, 처음 읽기에 실패했을 때만 오류를 보인다.
        setLive((s) => (quiet && s.data ? s : { status: 'error', data: null, message: e.message, fetchedAt: 0 }));
      }
    },
    [studentId, loadItems],
  );

  const loadNotes = useCallback(
    async (quiet) => {
      if (studentId == null) return;
      const mine = ++noteSeq.current;
      if (!quiet) setNotes({ status: 'loading', list: [], message: '' });
      try {
        const list = await api.listStudentNotes(studentId, { limit: 5 });
        if (mine !== noteSeq.current) return;
        setNotes({ status: 'ok', list: Array.isArray(list) ? list.slice(0, 5) : [], message: '' });
      } catch (e) {
        if (mine !== noteSeq.current || e.kind === 'auth') return;
        setNotes((s) => (quiet && s.status === 'ok' ? s : { status: 'error', list: [], message: e.message }));
      }
    },
    [studentId],
  );

  // 열릴 때(또는 다른 학생으로 바뀔 때) 처음부터 읽는다.
  useEffect(() => {
    if (!open || studentId == null) return;
    firstPulse.current = pulse;
    setPickedItemId(null);
    setText('');
    setNoteError('');
    loadLive(false);
    loadNotes(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, studentId, loadLive, loadNotes]);

  // 그 학생과 관련된 신호가 오거나 10초 새로 고침이 한 번 돌 때마다 조용히 다시 읽는다.
  useEffect(() => {
    if (!open || pulse === firstPulse.current) return;
    firstPulse.current = pulse;
    loadLive(true);
    loadNotes(true);
  }, [pulse, open, loadLive, loadNotes]);

  const data = live.data;
  const session = data?.session || null;
  const paper = data?.paperSession || null;
  const current = session?.current || null;
  const itemSetId = session?.itemSet?.id ?? null;
  const itemsState = itemSetId != null ? itemsBySet[itemSetId] : null;
  const bodyItem = useMemo(
    () => itemsState?.items?.find((it) => it.itemId === current?.itemId) || null,
    [itemsState, current?.itemId],
  );
  const model = useMemo(() => (bodyItem && current ? mirrorModel(bodyItem, current) : null), [bodyItem, current]);

  // 도장 대상: 눌러 고른 문항(아직 이 회차에 있으면), 없으면 지금 푸는 문항
  const sessionItems = session?.items || [];
  const targetItem =
    sessionItems.find((it) => it.itemId === pickedItemId) ||
    sessionItems.find((it) => it.itemId === current?.itemId) ||
    null;

  const record = async (level) => {
    if (!session || !targetItem || saving) return;
    setSaving(level);
    try {
      await api.recordSupport(session.sessionId, targetItem.itemId, level);
      toast.show({ tone: 'success', title: recordedMessage(targetItem.label, level) });
      await loadLive(true);
      onChanged?.();
    } catch (e) {
      if (e.kind !== 'auth') toast.show({ tone: 'caution', title: '도장을 기록하지 못했습니다', description: e.message });
    } finally {
      setSaving(null);
    }
  };

  const submitNote = async (e) => {
    e?.preventDefault();
    if (!noteReady(text) || noteBusy || studentId == null) return;
    setNoteBusy(true);
    setNoteError('');
    try {
      const body = { text: text.trim() };
      if (session) body.sessionId = session.sessionId;
      if (session && targetItem) body.itemId = targetItem.itemId;
      const saved = await api.addStudentNote(studentId, body);
      setText('');
      setNotes((s) => ({ status: 'ok', list: [saved, ...s.list.filter((n) => n.id !== saved.id)].slice(0, 5), message: '' }));
      toast.show({ tone: 'success', title: '관찰 메모를 남겼습니다' });
      noteRef.current?.focus();
    } catch (err) {
      if (err.kind !== 'auth') setNoteError(err.message);
    } finally {
      setNoteBusy(false);
    }
  };

  const removeNote = async (note) => {
    try {
      await api.deleteNote(note.id);
      setNotes((s) => ({ ...s, list: s.list.filter((n) => n.id !== note.id) }));
      toast.show({ tone: 'info', title: '관찰 메모를 지웠습니다' });
      loadNotes(true);
    } catch (err) {
      if (err.kind !== 'auth') toast.show({ tone: 'caution', title: '메모를 지우지 못했습니다', description: err.message });
    }
  };

  const alias = data?.alias || student?.alias || '학생';
  const avatar = data?.avatar || student?.avatar;
  const stage = model ? stageBadge(model.promptStage, model.safety, model.triedCount) : null;
  const elapsed =
    session && live.fetchedAt && session.idleSeconds != null
      ? session.idleSeconds + Math.max(0, (now - live.fetchedAt) / 1000)
      : session?.idleSeconds;

  const title = (
    <span className="tl-title">
      {avatar && <StudentAvatar id={avatar} size={36} />}
      <span className="tl-title-name">{alias}</span>
    </span>
  );
  const description = session
    ? [itemSetName(session.itemSet), positionText(session)].filter(Boolean).join(' · ')
    : '지금 태블릿으로 푸는 활동 없음';

  return (
    <SlideDrawer
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      className="tl-drawer"
      testId="student-live-drawer"
      closeLabel="학생 창 닫기"
      footer={
        studentId != null && (
          <a className="ta-btn ta-btn-secondary tl-foot-link" href={href('student', studentId)} onClick={onClose}>
            <ExternalLink size={16} aria-hidden="true" />
            학생 기록 전체 보기
          </a>
        )
      }
    >
      {live.status === 'loading' && (
        <div className="tl-loading" role="status" aria-label="학생 화면을 불러오는 중입니다">
          <Skeleton width="60%" height={16} />
          <Skeleton width="100%" height={260} radius={16} />
          <Skeleton lines={2} />
        </div>
      )}

      {live.status === 'error' && (
        <div className="ta-error-box" role="alert">
          <div>
            <p>학생 화면을 불러오지 못했습니다. {live.message}</p>
            <button type="button" className="ta-btn ta-btn-secondary" onClick={() => loadLive(false)}>
              다시 시도
            </button>
          </div>
        </div>
      )}

      {live.status === 'ok' && (
        <>
          <section className="tl-card" aria-labelledby="tl-screen-h" data-testid="drawer-screen">
            <div className="tl-card-head">
              <h3 id="tl-screen-h" className="tl-h">
                지금 태블릿 화면
              </h3>
              {session && (
                <span className="tl-since ta-num" data-testid="drawer-since">
                  마지막 답 {sinceText(elapsed, session.lastAnsweredAt != null)}
                </span>
              )}
            </div>

            {session && current && (
              <>
                <div className="tl-badges">
                  <StatusBadge tone="neutral">{current.label}</StatusBadge>
                  {stage && (
                    <StatusBadge tone={stage.tone} data-testid="drawer-stage">
                      {stage.text}
                    </StatusBadge>
                  )}
                  {current.hintOpened && (
                    <StatusBadge tone="tangerine" data-testid="drawer-hint">
                      화면 도움말 열림
                    </StatusBadge>
                  )}
                  {current.wrongCount > 0 && <StatusBadge tone="neutral">틀린 답 {current.wrongCount}번</StatusBadge>}
                </div>
                {model ? (
                  <StudentMirror model={model} slotName={model.slotLabel ? SLOT_LABEL[model.slotLabel] || '' : ''} />
                ) : itemsState?.status === 'error' ? (
                  <p className="ta-inline-error" role="status">
                    문항 그림을 불러오지 못했습니다. {itemsState.message}
                  </p>
                ) : (
                  <Skeleton width="100%" height={260} radius={16} />
                )}
              </>
            )}

            {session && !current && (
              <p className="tl-done">이 회차의 문항을 모두 풀었습니다. 학생이 마치기를 누르면 회차가 끝납니다.</p>
            )}

            {!session && (
              <EmptyState
                compact
                illustration="classroom"
                title={paper ? '종이로 푸는 중입니다' : '지금 풀고 있는 활동이 없습니다'}
                description={
                  paper
                    ? `${itemSetName(paper.itemSet)}을 종이로 풀고 있어 태블릿 화면은 없습니다. 학생 기록에서 결과를 넣을 수 있습니다.`
                    : '학생이 태블릿에서 활동을 시작하면 그 화면이 여기에 나타납니다.'
                }
              />
            )}
          </section>

          {session && (
            <section className="tl-card" aria-labelledby="tl-stamp-h">
              <div className="tl-card-head">
                <h3 id="tl-stamp-h" className="tl-h">
                  이 회차 도장
                </h3>
              </div>
              <div className="tl-stamps">
                {sessionItems.map((it) => {
                  const v = stampView(it, current?.itemId);
                  const picked = targetItem?.itemId === it.itemId;
                  return (
                    <HelpStamp
                      key={it.itemId}
                      stamp={v.stamp}
                      size="lg"
                      empty={v.empty}
                      current={v.current}
                      className={picked ? 'tl-stamp-target' : ''}
                      data-testid="drawer-stamp"
                      data-item-label={it.label}
                      aria-pressed={v.clickable ? picked : undefined}
                      onClick={v.clickable ? () => setPickedItemId(it.itemId) : undefined}
                    />
                  );
                })}
              </div>
              {targetItem && (
                <>
                  <p className="tl-sub" id="tl-support-h">
                    <strong>{targetItem.label}</strong>에서 옆에서 본 도움을 기록합니다
                  </p>
                  <div className="tl-support" role="group" aria-labelledby="tl-support-h">
                    {SUPPORT_BUTTONS.map((b) => (
                      <button
                        key={b.value}
                        type="button"
                        className={`ta-today-support-btn tone-${b.tone}`}
                        aria-pressed={(targetItem.supportLevel || 'NOT_OBSERVED') === b.value}
                        disabled={saving != null}
                        onClick={() => record(b.value)}
                        data-testid={`drawer-support-${b.value}`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          <section className="tl-card" aria-labelledby="tl-note-h">
            <div className="tl-card-head">
              <h3 id="tl-note-h" className="tl-h">
                관찰 한 줄 메모
              </h3>
            </div>
            <form onSubmit={submitNote} className="tl-note-form">
              <label className="ta-visually-hidden" htmlFor="tl-note-text">
                관찰 메모
              </label>
              <textarea
                id="tl-note-text"
                ref={noteRef}
                className="tl-textarea"
                rows={2}
                maxLength={NOTE_MAX}
                value={text}
                placeholder="예: 보기를 소리 내어 읽고 골랐습니다"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submitNote(e);
                }}
              />
              <div className="tl-note-bar">
                <span className="tl-counter ta-num" aria-live="off">
                  {noteCounter(text)}
                </span>
                <button type="submit" className="ta-btn ta-btn-primary" disabled={!noteReady(text) || noteBusy} data-testid="drawer-note-save">
                  <NotebookPen size={16} aria-hidden="true" />
                  메모 남기기
                </button>
              </div>
              {noteError && (
                <p className="ta-form-error" role="alert">
                  {noteError}
                </p>
              )}
            </form>
            {notes.status === 'loading' && <Skeleton lines={2} />}
            {notes.status === 'error' && <p className="ta-muted">메모를 불러오지 못했습니다. {notes.message}</p>}
            {notes.status === 'ok' && notes.list.length === 0 && <p className="tl-empty-note">아직 남긴 메모가 없습니다.</p>}
            {notes.list.length > 0 && (
              <ul className="tl-notes" aria-label="최근 관찰 메모">
                {notes.list.map((n) => (
                  <li key={n.id} className="tl-note" data-testid="drawer-note">
                    <div className="tl-note-main">
                      <p className="tl-note-meta ta-num">
                        <span>{noteTime(n.createdAt)}</span>
                        {n.itemLabel && <StatusBadge size="sm">{n.itemLabel}</StatusBadge>}
                      </p>
                      <p className="tl-note-text">{n.text}</p>
                    </div>
                    <button
                      type="button"
                      className="ta-icon-btn ta-icon-btn-sm tl-note-del"
                      onClick={() => removeNote(n)}
                      aria-label={`메모 지우기: ${n.text.slice(0, 20)}`}
                      title="메모 지우기"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </SlideDrawer>
  );
}

