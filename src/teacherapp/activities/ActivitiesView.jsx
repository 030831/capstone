// 활동(DESIGN.md 6절 "활동 · 인쇄"): 묶음이 선반처럼 장소 그림과 함께 놓이고, 열면 문항이 학생 화면 모양 그대로 작게 보이며,
// 여기서 학생을 골라 활동을 줍니다. 서버 값: item-sets, items, classroom assignments, assign (api.js).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import * as api from '../api.js';
import { assignResultMessage } from '../labels.js';
import MiniProblem from './MiniProblem.jsx';
import ShelfCard from './ShelfCard.jsx';
import GivePanel from './GivePanel.jsx';
import { EmptyPanel, SkeletonBlock } from '../panels.jsx';
import {
  activeStudents,
  buildShelves,
  cardOfSet,
  countText,
  effectiveSelection,
  eligibleIds,
  namesById,
  openedTitle,
  preselectedIds,
  receivedStudentIds,
  toggleAll,
  toggleId,
} from './activityLogic.js';
import './activities.css';

function Loading({ text }) {
  return (
    <>
      <p className="ta-act-loading" role="status">
        <span className="ta-spinner" aria-hidden="true" />
        {text}
      </p>
      <SkeletonBlock height={140} />
    </>
  );
}

function ErrorBox({ message, onRetry }) {
  return (
    <div className="ta-error-box" role="alert">
      <div>
        <p>{message}</p>
        <button type="button" className="ta-btn ta-btn-secondary" onClick={onRetry}>
          다시 불러오기
        </button>
      </div>
    </div>
  );
}

function Shelf({ title, id, kind, cards, openSetId, onOpen, empty }) {
  return (
    <section
      className={`ta-act-shelf is-${kind}`}
      data-testid="activity-shelf"
      data-shelf={kind}
      aria-labelledby={id}
    >
      <h2 id={id} className="ta-h2">
        {title}
      </h2>
      {cards.length > 0 ? (
        <ul className="ta-act-grid">
          {cards.map((c) => (
            <ShelfCard key={c.key} card={c} openSetId={openSetId} onOpen={onOpen} />
          ))}
        </ul>
      ) : (
        <div className="ta-act-shelf-empty">{empty}</div>
      )}
    </section>
  );
}

function ActivitiesBody({ classroom, query }) {
  const [data, setData] = useState({ status: 'loading' });
  const [openSetId, setOpenSetId] = useState(null);
  const [itemsBySet, setItemsBySet] = useState({});
  const [selected, setSelected] = useState([]);
  const [giving, setGiving] = useState(false);
  const [message, setMessage] = useState('');
  const [giveError, setGiveError] = useState('');
  const headingRef = useRef(null);
  const focusOnOpen = useRef(false);

  const load = useCallback(() => {
    let alive = true;
    setData({ status: 'loading' });
    // 서버가 학급으로 거른 목록(수학 + 이 학급 안전 묶음 + 공용). buildShelves 의 거르기는 한 번 더 지키는 장치입니다.
    Promise.all([
      api.listItemSets(classroom.id),
      api.listStudents(classroom.id),
      api.classroomAssignments(classroom.id),
    ])
      .then(([sets, students, assignments]) => {
        if (alive) setData({ status: 'ok', sets, students, assignments });
      })
      .catch((e) => {
        if (alive && e.kind !== 'auth') setData({ status: 'error', error: e.message });
      });
    return () => {
      alive = false;
    };
  }, [classroom.id]);

  useEffect(() => load(), [load]);

  const students = useMemo(
    () => (data.status === 'ok' ? activeStudents(data.students) : []),
    [data],
  );
  const shelves = useMemo(
    () => (data.status === 'ok' ? buildShelves(data.sets, classroom.id) : { math: [], safety: [] }),
    [data, classroom.id],
  );
  const names = useMemo(() => namesById(students), [students]);

  // 주소의 ?student= 학생을 미리 고릅니다(학생 목록을 불러온 뒤 한 번).
  useEffect(() => {
    if (data.status === 'ok') setSelected(preselectedIds(query?.student, data.students));
  }, [data.status, data.students, query?.student]);

  const openCard = cardOfSet(shelves, openSetId);
  const openSet = openCard?.sets.find((s) => s.id === openSetId) || null;
  const received = useMemo(
    () =>
      data.status === 'ok' && openSetId
        ? receivedStudentIds(data.assignments, openSetId)
        : new Set(),
    [data, openSetId],
  );
  const eligible = useMemo(() => eligibleIds(students, received), [students, received]);
  const effective = effectiveSelection(selected, eligible);

  const loadItems = useCallback((setId) => {
    setItemsBySet((m) => ({ ...m, [setId]: { status: 'loading' } }));
    api
      .itemSetItems(setId)
      .then((items) => setItemsBySet((m) => ({ ...m, [setId]: { status: 'ok', items } })))
      .catch((e) => {
        if (e.kind !== 'auth')
          setItemsBySet((m) => ({ ...m, [setId]: { status: 'error', error: e.message } }));
      });
  }, []);

  const openSetById = (setId, moveFocus) => {
    if (setId == null) return;
    setMessage('');
    setGiveError('');
    focusOnOpen.current = Boolean(moveFocus);
    setOpenSetId(setId);
    if (!itemsBySet[setId] || itemsBySet[setId].status === 'error') loadItems(setId);
  };

  // 카드를 눌러 열면 펼친 부분의 제목으로 포커스를 옮깁니다(칩으로 종류만 바꿀 때는 옮기지 않음).
  useEffect(() => {
    if (openSetId != null && focusOnOpen.current) {
      focusOnOpen.current = false;
      headingRef.current?.focus();
    }
  }, [openSetId]);

  const give = async () => {
    if (!openSetId || effective.length === 0) return;
    setGiving(true);
    setGiveError('');
    setMessage('');
    try {
      const result = await api.assignItemSet(openSetId, effective);
      setMessage(assignResultMessage(result, names));
      setData((d) => ({ ...d, assignments: [...d.assignments, ...(result.created || [])] }));
      api
        .classroomAssignments(classroom.id)
        .then((assignments) => setData((d) => ({ ...d, assignments })))
        .catch(() => {});
    } catch (e) {
      if (e.kind !== 'auth')
        setGiveError(`${e.message} 학생을 다시 고르고 활동 주기를 눌러 주세요.`);
    } finally {
      setGiving(false);
    }
  };

  const preStudent = students.find((s) => s.id === Number(query?.student));
  const itemsState = openSetId ? itemsBySet[openSetId] : null;
  const noSets = data.status === 'ok' && shelves.math.length === 0 && shelves.safety.length === 0;

  return (
    <section className="ta-page ta-act" aria-labelledby="ta-act-title">
      <header className="ta-page-head">
        <div>
          <h1 id="ta-act-title" className="ta-page-title">
            활동
          </h1>
          <p className="ta-page-sub">
            묶음을 열면 학생 화면에 보이는 모습 그대로 문항을 볼 수 있습니다. 학생을 골라 활동을
            줍니다.
          </p>
        </div>
      </header>

      {data.status === 'loading' && <Loading text="활동 묶음을 불러오는 중입니다." />}
      {data.status === 'error' && <ErrorBox message={data.error} onRetry={load} />}

      {data.status === 'ok' && (
        <>
          {preStudent && (
            <p className="ta-act-pre" role="status">
              {preStudent.alias} 학생을 미리 골라 두었습니다. 줄 묶음을 고르세요.
            </p>
          )}
          {noSets && (
            <EmptyPanel illustration="items">
              줄 수 있는 활동 묶음이 아직 없습니다. 서버에 문항 묶음이 들어오면 이곳에 놓입니다.
            </EmptyPanel>
          )}
          {!noSets && (
            <div className="ta-act-shelves">
              <Shelf
                id="ta-act-math"
                kind="math"
                title="기초 수학"
                cards={shelves.math}
                openSetId={openSetId}
                onOpen={openSetById}
                empty={<p className="ta-act-shelf-note">줄 수 있는 기초 수학 묶음이 없습니다.</p>}
              />
              <Shelf
                id="ta-act-safety"
                kind="safety"
                title="생활·안전"
                cards={shelves.safety}
                openSetId={openSetId}
                onOpen={openSetById}
                empty={
                  <div className="ta-act-shelf-note">
                    <p>검증·출제에서 승인한 문항이 여기에 놓입니다.</p>
                    <a className="ta-btn ta-btn-secondary" href="#/pipeline">
                      검증·출제로 가기
                    </a>
                  </div>
                }
              />
            </div>
          )}

          {openSet && (
            <div id="ta-act-detail" className="ta-act-detail" data-testid="act-detail">
              <>
                <div className="ta-act-detail-head">
                  <div>
                    <h2 ref={headingRef} tabIndex={-1} className="ta-h2 ta-act-detail-title">
                      {openedTitle(openCard, openSet)}
                    </h2>
                    <p className="ta-muted ta-num">{countText(openSet.itemCount)}</p>
                  </div>
                  <button
                    type="button"
                    className="ta-btn ta-btn-quiet"
                    onClick={() => setOpenSetId(null)}
                  >
                    <X size={18} aria-hidden="true" />
                    닫기
                  </button>
                </div>
                <div className="ta-act-detail-body">
                  <div className="ta-act-detail-items">
                    {(!itemsState || itemsState.status === 'loading') && (
                      <Loading text="문항을 불러오는 중입니다." />
                    )}
                    {itemsState?.status === 'error' && (
                      <ErrorBox message={itemsState.error} onRetry={() => loadItems(openSetId)} />
                    )}
                    {itemsState?.status === 'ok' &&
                      (itemsState.items.length === 0 ? (
                        <p className="ta-empty-text">이 묶음에는 문항이 없습니다.</p>
                      ) : (
                        <div className="ta-act-items">
                          {itemsState.items.map((it) => (
                            <MiniProblem key={it.itemId} item={it} />
                          ))}
                        </div>
                      ))}
                  </div>
                  <GivePanel
                    setTitle={openedTitle(openCard, openSet)}
                    students={students}
                    received={received}
                    eligible={eligible}
                    selected={effective}
                    onToggle={(id) =>
                      setSelected((cur) => toggleId(effectiveSelection(cur, eligible), id))
                    }
                    onToggleAll={() =>
                      setSelected((cur) => toggleAll(effectiveSelection(cur, eligible), eligible))
                    }
                    onGive={give}
                    giving={giving}
                    message={message}
                    error={giveError}
                  />
                </div>
              </>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default function ActivitiesView({ classroom, query }) {
  if (!classroom) {
    return (
      <section className="ta-page" aria-labelledby="ta-act-title">
        <header className="ta-page-head">
          <h1 id="ta-act-title" className="ta-page-title">
            활동
          </h1>
        </header>
        <EmptyPanel illustration="classroom">
          학급이 없습니다. 위쪽에서 학급을 만들면 학생에게 활동을 줄 수 있습니다.
        </EmptyPanel>
      </section>
    );
  }
  return <ActivitiesBody key={classroom.id} classroom={classroom} query={query} />;
}
