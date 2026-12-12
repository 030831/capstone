// 교사 앱 틀(DESIGN.md 6절): 위 줄 56px(학급 고르기·입장 코드·학급 설정·칠판 입장 보드·학생 화면 열기·교사 프로필 칩) + 왼쪽 메뉴 200px(1024px 이하 64px 아이콘).
// 로그아웃은 프로필 칩 → 내 계정과 보안 드로어(auth/AccountSecurityDrawer.jsx) 안에 있습니다.
import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  Copy,
  ExternalLink,
  LayoutGrid,
  Plus,
  Presentation,
  Printer,
  Settings2,
  ShieldCheck,
  Sprout,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { studentEntryUrl } from './labels.js';
import ClassroomJoinBoardModal from './live/ClassroomJoinBoardModal.jsx';
import ClassroomSettingsDialog from './live/ClassroomSettingsDialog.jsx';
import AccountSecurityDrawer from './auth/AccountSecurityDrawer.jsx';
import { initialOf } from './auth/accountLabels.js';
import { PopoverSelect, useToast } from '../ui/primitives/index.js';

const NAV = [
  { view: 'today', label: '오늘', icon: CalendarClock },
  { view: 'students', label: '학생', icon: Users },
  { view: 'activities', label: '활동', icon: LayoutGrid },
  { view: 'pipeline', label: '검증·출제', icon: ShieldCheck },
  { view: 'print', label: '인쇄', icon: Printer },
];

function entryUrl(classroom) {
  if (!classroom?.joinCode) return null;
  return studentEntryUrl(classroom.joinCode, window.location.href);
}

function Dialog({ open, onClose, labelledBy, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="ta-dialog"
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && children}
    </dialog>
  );
}

function NewClassroomDialog({ open, onClose, onCreate }) {
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setName('');
      setError(null);
    }
  }, [open]);
  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onCreate(name.trim());
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} labelledBy="ta-newclass-title">
      <form onSubmit={submit}>
        <div className="ta-dialog-head">
          <h2 id="ta-newclass-title" className="ta-dialog-title">
            새 학급 만들기
          </h2>
          <button type="button" className="ta-icon-btn" onClick={onClose} aria-label="닫기">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <label className="ta-field">
          <span className="ta-field-label">학급 이름</span>
          <input
            className="ta-input"
            value={name}
            maxLength={50}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 시연반"
            autoFocus
          />
        </label>
        <p className="ta-form-error" role="alert">
          {error || ''}
        </p>
        <div className="ta-dialog-actions">
          <button type="button" className="ta-btn ta-btn-quiet" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="ta-btn ta-btn-primary" disabled={busy || !name.trim()}>
            학급 만들기
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Shell({
  view,
  classrooms,
  classroom,
  classroomError,
  onRetryClassrooms,
  onChooseClassroom,
  onAddClassroom,
  onClassroomUpdated,
  onLogout,
  onSignedOutAll,
  teacher,
  onTeacherUpdated,
  onboarding = false,
  children,
}) {
  const [boardOpen, setBoardOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const toast = useToast();
  const url = entryUrl(classroom);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(classroom.joinCode);
      toast.show({ tone: 'success', title: '입장 코드를 복사했습니다', description: `${classroom.name} 입장 코드 ${classroom.joinCode}` });
    } catch {
      toast.show({
        tone: 'caution',
        title: '입장 코드를 복사하지 못했습니다',
        description: `브라우저가 복사를 막았습니다. 화면의 코드 ${classroom.joinCode}를 직접 적어 주세요.`,
      });
    }
  };

  return (
    <div className="ta-shell">
      <a
        className="ta-skip"
        href="#ta-main"
        onClick={(e) => {
          // 주소(해시)를 바꾸면 화면이 바뀌므로, 주소는 그대로 두고 포커스만 내용으로 옮깁니다.
          e.preventDefault();
          document.getElementById('ta-main')?.focus();
        }}
      >
        내용으로 건너뛰기
      </a>
      <nav className="ta-nav" aria-label="교사 메뉴">
        <div className="ta-brand">
          <span className="ta-brand-mark" aria-hidden="true">
            <Sprout size={20} strokeWidth={2.4} />
          </span>
          <span className="ta-brand-name">늘봄</span>
        </div>
        <ul className="ta-nav-list">
          {NAV.map(({ view: v, label, icon: Icon }) => {
            // 학생 한 명 화면(#/students/12)과 회차 화면(#/sessions/34)은 '학생' 메뉴 아래에 있다.
            const active =
              view === v || (v === 'students' && (view === 'student' || view === 'session'));
            return (
              <li key={v}>
                <a
                  className={`ta-nav-item ${active ? 'is-active' : ''}`}
                  href={`#/${v}`}
                  aria-current={active ? 'page' : undefined}
                  title={label}
                >
                  <Icon size={20} strokeWidth={2.2} aria-hidden="true" />
                  <span className="ta-nav-label">{label}</span>
                </a>
              </li>
            );
          })}
          <li>
            <a
              className="ta-nav-item"
              href="./visual-math.html"
              title="시각 수학 처방 스튜디오"
            >
              <ExternalLink size={20} strokeWidth={2.2} aria-hidden="true" />
              <span className="ta-nav-label">시각 수학</span>
            </a>
          </li>
        </ul>
      </nav>

      <header className="ta-top">
        <div className="ta-top-left">
          <label className="ta-visually-hidden" htmlFor="ta-classroom">
            학급
          </label>
          {classrooms == null && !classroomError ? (
            <span className="ta-muted">학급을 불러오는 중입니다</span>
          ) : classroomError ? (
            <span className="ta-top-error">
              {classroomError}{' '}
              <button type="button" className="ta-link-btn" onClick={onRetryClassrooms}>
                다시 불러오기
              </button>
            </span>
          ) : classrooms.length === 0 ? (
            onboarding ? null : (
            <button
              type="button"
              className="ta-btn ta-btn-secondary"
              onClick={() => setNewOpen(true)}
            >
              <Plus size={18} aria-hidden="true" />첫 학급 만들기
            </button>
            )
          ) : (
            <PopoverSelect
              id="ta-classroom"
              className="ta-classroom-select"
              value={classroom?.id ?? ''}
              options={classrooms.map((c) => ({ value: c.id, label: c.name }))}
              placeholder="학급 고르기"
              onChange={(v) => onChooseClassroom(Number(v))}
              footerAction={{ label: '새 학급 만들기…', icon: <Plus size={16} aria-hidden="true" />, onSelect: () => setNewOpen(true) }}
            />
          )}
          {classroom && (
            <span className="ta-joincode">
              <span className="ta-joincode-label">입장 코드</span>
              <span className="ta-code">{classroom.joinCode}</span>
              <button
                type="button"
                className="ta-icon-btn ta-icon-btn-sm ta-copy-btn"
                onClick={copyCode}
                aria-label="입장 코드 복사"
                title="입장 코드 복사"
              >
                <Copy size={16} aria-hidden="true" />
              </button>
            </span>
          )}
          {classroom && (
            <button
              type="button"
              className="ta-icon-btn ta-icon-btn-sm ta-settings-btn"
              onClick={() => setSettingsOpen(true)}
              aria-haspopup="dialog"
              aria-label="학급 설정 열기"
              title="학급 설정"
              data-testid="open-classroom-settings"
            >
              <Settings2 size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="ta-top-right">
          {classroom && url && (
            <>
            <a
              className="ta-btn ta-btn-ink"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="open-student"
            >
              <ExternalLink size={18} aria-hidden="true" />
              <span className="ta-hide-narrow">학생 화면 열기</span>
              <span className="ta-visually-hidden">(새 탭)</span>
            </a>
            <button
              type="button"
              className="ta-btn ta-btn-secondary"
              onClick={() => setBoardOpen(true)}
              aria-haspopup="dialog"
              data-testid="open-join-board"
            >
              <Presentation size={18} aria-hidden="true" />
              <span className="ta-hide-narrow">칠판 입장 보드</span>
            </button>
            </>
          )}
          <button
            type="button"
            className="ta-profile-chip"
            aria-haspopup="dialog"
            aria-expanded={accountOpen}
            onClick={() => setAccountOpen(true)}
            data-testid="profile-chip"
          >
            <span className="ta-profile-avatar" aria-hidden="true">
              {initialOf(teacher?.name) || <UserRound size={18} />}
            </span>
            <span className="ta-profile-text">
              <span className="ta-profile-name">{teacher?.name || '내 계정'}</span>
              <span className="ta-profile-school">{teacher?.schoolName || (teacher?.demoAccount ? '시연 계정' : '계정과 보안')}</span>
            </span>
            <span className="ta-visually-hidden">, 내 계정과 보안 열기</span>
          </button>
        </div>
      </header>

      <main id="ta-main" className="ta-main" tabIndex={-1}>
        {children}
      </main>

      <ClassroomJoinBoardModal open={boardOpen} classroom={classroom} onClose={() => setBoardOpen(false)} />
      <ClassroomSettingsDialog
        open={settingsOpen}
        classroom={classroom}
        onClose={() => setSettingsOpen(false)}
        onUpdated={onClassroomUpdated}
      />
      <NewClassroomDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreate={onAddClassroom}
      />
      <AccountSecurityDrawer
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        teacher={teacher}
        onTeacherUpdated={onTeacherUpdated}
        onLogout={onLogout}
        onSignedOutAll={onSignedOutAll}
      />
    </div>
  );
}
