// 학생 목록(#/students): 학생마다 그림·가명·PIN 배지·받은 활동 수·가장 최근 회차 도장 줄.
// 학생 추가·편집·PIN·보관/복원은 서랍(StudentDrawer)에서 합니다. 기준: docs/design/DESIGN.md 6·10절, students.css
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArchiveRestore, Archive, KeyRound, Pencil, Printer, UserPlus } from 'lucide-react';
import * as api from '../api.js';
import { formatShortDay, href, itemSetName, printHref } from '../labels.js';
import HelpStamp from '../HelpStamp.jsx';
import { EmptyPanel, SkeletonRows } from '../panels.jsx';
import MediumMark from './MediumMark.jsx';
import StudentAvatar from '../../student/avatars.jsx';
import StudentDrawer from './StudentDrawer.jsx';
import { SegmentedTabs, StatusBadge, useToast } from '../../ui/primitives/index.js';
import { Lock, LockOpen } from 'lucide-react';
import { sessionDate } from './gridLogic.js';
import {
  ARCHIVE_BODY,
  ARCHIVE_CONFIRM_NOTE,
  RESTORE_BODY,
  ROSTER_FILTERS,
  activityCountText,
  describeUpdateError,
  filterRoster,
  mergeRoster,
  patchRosterRow,
  pinBadgeText,
  rosterCounts,
  rosterMessages,
} from './rosterLogic.js';
import './students.css';

function LatestSession({ session }) {
  if (!session) return <span className="ta-muted">아직 푼 회차가 없습니다</span>;
  return (
    <div className="ta-stu-latest">
      <div className="ta-stu-latest-meta">
        <span className="ta-num">{formatShortDay(sessionDate(session))}</span>
        <MediumMark medium={session.medium} />
        <span className="ta-muted">{itemSetName(session.itemSet)}</span>
        {session.status === 'IN_PROGRESS' && <span className="ta-chip">푸는 중</span>}
      </div>
      <div className="ta-stu-stamps">
        {(session.items || []).map((it) => (
          <HelpStamp
            key={it.itemId}
            size="sm"
            medium={session.medium}
            stamp={{
              label: it.label,
              status: it.status,
              supportLevel: it.supportLevel,
              hintOpened: it.hintOpened === true,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function StudentCard({ row, onEdit, onPin, onArchive, onRestore, busy }) {
  return (
    <li
      className={`ta-stu-card${row.archived ? ' is-archived' : ''}`}
      data-testid="student-row"
      data-student-id={row.id}
    >
      <a className="ta-stu-card-main" href={href('student', row.id)} aria-label={`${row.alias} 학생 기록 열기`}>
        <StudentAvatar id={row.avatar} size={56} />
        <span className="ta-stu-card-name">
          <span className="ta-stu-card-alias">{row.alias}</span>
          <span className="ta-stu-badges">
            <StatusBadge
              tone={row.hasPin ? 'leaf' : 'neutral'}
              size="sm"
              icon={row.hasPin ? <Lock size={12} /> : <LockOpen size={12} />}
            >
              {pinBadgeText(row.hasPin)}
            </StatusBadge>
            {row.archived && <StatusBadge tone="blocked" size="sm">보관 중</StatusBadge>}
          </span>
        </span>
      </a>
      <div className="ta-stu-card-count ta-num">{activityCountText(row.assignmentCount)}</div>
      <div className="ta-stu-card-latest">
        {row.archived ? (
          <span className="ta-muted">보관 중입니다. 기록은 그대로 남아 있습니다.</span>
        ) : row.assignmentCount === 0 && !row.latestSession ? (
          <span className="ta-muted">받은 활동이 없습니다</span>
        ) : (
          <LatestSession session={row.latestSession} />
        )}
      </div>
      <div className="ta-stu-card-actions">
        <button type="button" className="ta-btn ta-btn-quiet ta-btn-sm" onClick={() => onEdit(row)} aria-label={`${row.alias} 이름·그림 고치기`}>
          <Pencil size={16} aria-hidden="true" />
          고치기
        </button>
        <button type="button" className="ta-btn ta-btn-quiet ta-btn-sm" onClick={() => onPin(row)} aria-label={`${row.alias} PIN 관리`}>
          <KeyRound size={16} aria-hidden="true" />
          PIN
        </button>
        {row.archived ? (
          <button type="button" className="ta-btn ta-btn-secondary ta-btn-sm" onClick={() => onRestore(row)} aria-disabled={busy} aria-label={`${row.alias} 복원`}>
            <ArchiveRestore size={16} aria-hidden="true" />
            복원
          </button>
        ) : (
          <button type="button" className="ta-btn ta-btn-quiet ta-btn-sm" onClick={() => onArchive(row)} aria-disabled={busy} aria-label={`${row.alias} 보관`}>
            <Archive size={16} aria-hidden="true" />
            보관
          </button>
        )}
      </div>
    </li>
  );
}

export default function StudentsView({ classroom }) {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('active');
  const [drawer, setDrawer] = useState(null); // { mode, student? }
  const [busyId, setBusyId] = useState(null);
  const addButtonRef = useRef(null);
  const classroomId = classroom?.id ?? null;

  const load = useCallback(async () => {
    if (classroomId == null) return;
    setError(null);
    try {
      const [records, all] = await Promise.all([api.studentRecords(classroomId), api.listStudentsAll(classroomId)]);
      setRows(mergeRoster(records, all));
    } catch (e) {
      if (e.kind !== 'auth') setError(e.message);
    }
  }, [classroomId]);

  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  const counts = rosterCounts(rows);
  const shown = filterRoster(rows, filter);

  const closeDrawer = () => setDrawer(null);

  const onDone = (saved, message) => {
    toast.show({ tone: 'success', title: message });
    setDrawer(null);
    if (drawer?.mode === 'add') load();
    else if (saved?.id != null) setRows((list) => patchRosterRow(list, saved));
  };

  const setActive = async (row, body, message, undo) => {
    if (busyId != null) return;
    setBusyId(row.id);
    try {
      await api.updateStudent(row.id, body);
      toast.show({
        tone: 'success',
        title: message,
        action: undo ? { label: '되돌리기', onClick: undo } : undefined,
      });
      await load();
    } catch (e) {
      if (e.kind !== 'auth') {
        const info = describeUpdateError(e);
        toast.show({ tone: 'caution', title: info.text });
      }
    } finally {
      setBusyId(null);
    }
  };

  const restore = (row) => setActive(row, { ...RESTORE_BODY }, rosterMessages.restored(row.alias));
  const archive = (row) =>
    setActive(row, { ...ARCHIVE_BODY }, rosterMessages.archived(row.alias), () =>
      api
        .updateStudent(row.id, { ...RESTORE_BODY })
        .then(() => load())
        .catch(() => {}),
    );

  return (
    <section className="ta-page ta-stu-list-page" aria-labelledby="ta-stu-title">
      <header className="ta-page-head">
        <div>
          <h1 id="ta-stu-title" className="ta-page-title">
            학생
          </h1>
          <p className="ta-page-sub">학생을 누르면 활동별 기록 격자를 볼 수 있습니다.</p>
        </div>
        {classroom && (
          <button
            ref={addButtonRef}
            type="button"
            className="ta-btn ta-btn-primary"
            onClick={() => setDrawer({ mode: 'add' })}
          >
            <UserPlus size={18} aria-hidden="true" />
            학생 추가
          </button>
        )}
      </header>

      {!classroom ? (
        <EmptyPanel illustration="classroom">
          학급이 없습니다. 위쪽에서 학급을 만들면 학생을 추가할 수 있습니다.
        </EmptyPanel>
      ) : error ? (
        <div className="ta-error-box" role="alert">
          <div>
            <p>{error}</p>
            <button type="button" className="ta-btn ta-btn-secondary" onClick={load}>
              다시 시도
            </button>
          </div>
        </div>
      ) : rows == null ? (
        <>
          <p className="ta-stu-loading" role="status">
            <span className="ta-spinner" aria-hidden="true" />
            학생 목록을 불러오는 중입니다.
          </p>
          <SkeletonRows count={5} />
        </>
      ) : (
        <>
          <div className="ta-stu-toolbar">
            <SegmentedTabs
              idPrefix="ta-stu-filter"
              ariaLabel="학생 목록 나누기"
              value={filter}
              onChange={setFilter}
              tabs={ROSTER_FILTERS.map((f) => ({ id: f.id, label: `${f.label} ${counts[f.id]}` }))}
            />
            {counts.active > 0 && (
              <a className="ta-btn ta-btn-quiet" href={printHref({ tab: 'cards' })}>
                <Printer size={18} aria-hidden="true" />
                로그인 카드 인쇄
              </a>
            )}
          </div>

          <div id={`ta-stu-filter-panel-${filter}`} role="tabpanel" aria-labelledby={`ta-stu-filter-tab-${filter}`}>
            {shown.length === 0 ? (
              filter === 'archived' ? (
                <EmptyPanel illustration="students" testId="students-archive-empty">
                  보관한 학생이 없습니다. 보관한 학생은 학생 앱 목록에서 사라지고 기록은 남습니다.
                </EmptyPanel>
              ) : (
                <EmptyPanel
                  illustration="students"
                  testId="students-empty"
                  action={
                    <button type="button" className="ta-btn ta-btn-primary" onClick={() => setDrawer({ mode: 'add' })}>
                      <UserPlus size={18} aria-hidden="true" />
                      학생 추가
                    </button>
                  }
                >
                  아직 학생이 없습니다. 학생을 추가하면 입장 카드를 인쇄할 수 있습니다.
                </EmptyPanel>
              )
            ) : (
              <>
                {filter === 'archived' && <p className="ta-stu-note">{ARCHIVE_CONFIRM_NOTE}</p>}
                <ul className="ta-stu-cards" aria-label={filter === 'archived' ? '보관한 학생' : '학생 목록'}>
                  {shown.map((r) => (
                    <StudentCard
                      key={r.id}
                      row={r}
                      busy={busyId === r.id}
                      onEdit={(s) => setDrawer({ mode: 'edit', student: s })}
                      onPin={(s) => setDrawer({ mode: 'pin', student: s })}
                      onArchive={archive}
                      onRestore={restore}
                    />
                  ))}
                </ul>
              </>
            )}
          </div>
        </>
      )}

      {drawer && (
        <StudentDrawer
          key={`${drawer.mode}-${drawer.student?.id ?? 'new'}`}
          mode={drawer.mode}
          student={drawer.student}
          classroomId={classroomId}
          onDone={onDone}
          onClose={closeDrawer}
        />
      )}
    </section>
  );
}
