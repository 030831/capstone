// 내 계정·보안 드로어(상단 바 프로필 칩에서 엶): 프로필 편집, 비밀번호 변경, 로그인된 기기·원격 로그아웃, 모든 기기 로그아웃, 최근 보안 활동.
// 시연 계정(demoAccount)은 여러 사람이 함께 쓰므로 비밀번호 변경을 잠급니다.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  History,
  KeyRound,
  Laptop,
  LoaderCircle,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  UserRound,
} from 'lucide-react';
import * as api from '../api.js';
import SlideDrawer from '../../ui/primitives/SlideDrawer.jsx';
import { FieldError, PasswordField, PasswordMeter, TextField } from './AuthFields.jsx';
import { passwordError } from './passwordPolicy.js';
import './auth.css';
import { auditEvent, deviceKind, fieldErrorMap, initialOf, passwordChangedMessage, relativeTime } from './accountLabels.js';

function Section({ icon: Icon, title, id, children, aside }) {
  return (
    <section className="ac-section" aria-labelledby={id}>
      <div className="ac-section-head">
        <h3 id={id} className="ac-section-title">
          <Icon size={18} aria-hidden="true" />
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Notice({ message }) {
  return (
    <p className="ac-notice" aria-live="polite">
      {message && (
        <>
          <Check size={16} strokeWidth={3} aria-hidden="true" />
          <span>{message}</span>
        </>
      )}
    </p>
  );
}

function ProfileForm({ teacher, onSaved }) {
  const [v, setV] = useState({ name: '', schoolName: '', roleTitle: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setV({ name: teacher?.name || '', schoolName: teacher?.schoolName || '', roleTitle: teacher?.roleTitle || '' });
  }, [teacher]);

  const set = (key) => (e) => {
    const value = e.target.value;
    setV((cur) => ({ ...cur, [key]: value }));
    setNotice('');
    if (errors[key]) setErrors((cur) => ({ ...cur, [key]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const name = v.name.trim();
    const errs = {};
    if (name.length < 2 || name.length > 30) errs.name = '이름은 2자 이상 30자 이하로 적어 주세요.';
    if (v.schoolName.trim().length > 80) errs.schoolName = '학교·기관명은 80자까지 적을 수 있습니다.';
    if (v.roleTitle.trim().length > 60) errs.roleTitle = '직책은 60자까지 적을 수 있습니다.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const saved = await api.updateProfile({
        name,
        schoolName: v.schoolName.trim() || null,
        roleTitle: v.roleTitle.trim() || null,
      });
      onSaved(saved);
      setNotice('프로필을 저장했습니다.');
    } catch (err) {
      const server = fieldErrorMap(err.fieldErrors);
      setErrors(Object.keys(server).length ? server : { form: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="ac-form">
      <TextField id="ac-name" label="이름" value={v.name} onChange={set('name')} error={errors.name} maxLength={30} autoComplete="name" />
      <div className="au-grid-2">
        <TextField
          id="ac-school"
          label="학교·기관명"
          optional
          value={v.schoolName}
          onChange={set('schoolName')}
          error={errors.schoolName}
          maxLength={80}
          autoComplete="organization"
        />
        <TextField
          id="ac-role"
          label="직책"
          optional
          placeholder="예: 특수교사"
          value={v.roleTitle}
          onChange={set('roleTitle')}
          error={errors.roleTitle}
          maxLength={60}
        />
      </div>
      <FieldError id="ac-profile-error" error={errors.form} />
      <div className="ac-form-foot">
        <Notice message={notice} />
        <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
          {busy && <LoaderCircle size={16} className="au-spin" aria-hidden="true" />}
          프로필 저장
        </button>
      </div>
    </form>
  );
}

function PasswordForm({ teacher, onChanged }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!current) errs.current = '지금 쓰는 비밀번호를 적어 주세요.';
    const pwErr = passwordError(next, teacher?.email || '');
    if (pwErr) errs.next = pwErr;
    else if (next === current) errs.next = '지금과 다른 비밀번호를 정해 주세요.';
    setErrors(errs);
    setNotice('');
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const res = await api.changePassword({ currentPassword: current, newPassword: next });
      setCurrent('');
      setNext('');
      setNotice(passwordChangedMessage(res?.revokedSessions));
      onChanged();
    } catch (err) {
      if (err.code === 'CURRENT_PASSWORD_MISMATCH') setErrors({ current: err.message });
      else if (err.code === 'WEAK_PASSWORD') setErrors({ next: err.message });
      else setErrors({ form: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="ac-form">
      <PasswordField
        id="ac-pw-current"
        label="지금 비밀번호"
        autoComplete="current-password"
        value={current}
        onChange={(e) => {
          setCurrent(e.target.value);
          setErrors((c) => ({ ...c, current: undefined }));
        }}
        error={errors.current}
      />
      <PasswordField
        id="ac-pw-next"
        label="새 비밀번호"
        autoComplete="new-password"
        value={next}
        maxLength={72}
        onChange={(e) => {
          setNext(e.target.value);
          setErrors((c) => ({ ...c, next: undefined }));
        }}
        error={errors.next}
        describedExtra="ac-pw-meter"
      >
        <PasswordMeter id="ac-pw-meter" password={next} email={teacher?.email || ''} />
      </PasswordField>
      <FieldError id="ac-pw-error" error={errors.form} />
      <div className="ac-form-foot">
        <Notice message={notice} />
        <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
          {busy && <LoaderCircle size={16} className="au-spin" aria-hidden="true" />}
          비밀번호 바꾸기
        </button>
      </div>
    </form>
  );
}

const DEVICE_ICON = { phone: Smartphone, tablet: Tablet, desktop: Laptop };

function DeviceRow({ device, onRevoked }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const Icon = DEVICE_ICON[deviceKind(device.deviceLabel)];
  const label = device.deviceLabel || '알 수 없는 기기';

  const revoke = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.revokeSession(device.id);
      onRevoked(device.id, label);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <li className={`ac-device${device.current ? ' is-current' : ''}`} data-testid="session-row" data-current={device.current === true}>
      <span className="ac-device-icon" aria-hidden="true">
        <Icon size={20} />
      </span>
      <div className="ac-device-main">
        <p className="ac-device-name">
          {label}
          {device.current && <span className="ac-badge">이 기기</span>}
        </p>
        <p className="ac-device-meta">
          {[device.ipMasked, device.lastUsedAt ? `최근 사용 ${relativeTime(device.lastUsedAt)}` : null].filter(Boolean).join(', ')}
        </p>
        {error && <FieldError id={`ac-dev-err-${device.id}`} error={error} />}
      </div>
      {!device.current && (
        <div className="ac-device-actions">
          {confirming ? (
            <div className="ac-confirm" role="group" aria-label={`${label} 로그아웃 확인`}>
              <button type="button" className="ac-btn ac-btn-quiet" onClick={() => setConfirming(false)} disabled={busy}>
                취소
              </button>
              <button type="button" className="ac-btn ac-btn-ink" onClick={revoke} disabled={busy} autoFocus>
                {busy && <LoaderCircle size={16} className="au-spin" aria-hidden="true" />}
                로그아웃하기
              </button>
            </div>
          ) : (
            <button type="button" className="ac-btn ac-btn-secondary" onClick={() => setConfirming(true)}>
              로그아웃
              <span className="ta-visually-hidden"> {label}</span>
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** 이 기기를 맨 위에, 나머지는 서버가 준 순서(최근 사용 순) 그대로. */
export function orderedDevices(list) {
  return [...list.filter((d) => d.current), ...list.filter((d) => !d.current)];
}

// 처음에는 이 기기 + 최근에 쓴 다른 기기 몇 곳만 보이고, 나머지는 펼쳐서 봅니다(시연 계정처럼 여러 사람이 쓰면 목록이 길어짐).
const DEVICES_COLLAPSED = 4;

function Devices({ sessions, error, onRevoked, onLogoutAll }) {
  const [expanded, setExpanded] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [allError, setAllError] = useState(null);

  const logoutAll = async () => {
    setBusy(true);
    setAllError(null);
    try {
      await onLogoutAll();
    } catch (err) {
      setAllError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      {error && <FieldError id="ac-sessions-error" error={error} />}
      {!sessions && !error && <p className="ac-muted">기기 목록을 불러오는 중입니다.</p>}
      {sessions && sessions.length === 0 && <p className="ac-muted">로그인된 기기가 없습니다.</p>}
      {sessions && sessions.length > 0 && (
        <ul className="ac-devices">
          {orderedDevices(sessions)
            .slice(0, expanded ? undefined : DEVICES_COLLAPSED)
            .map((d) => (
              <DeviceRow key={d.id} device={d} onRevoked={onRevoked} />
            ))}
        </ul>
      )}
      {sessions && sessions.length > DEVICES_COLLAPSED && (
        <button
          type="button"
          className="ac-btn ac-btn-quiet ac-devices-more"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? '목록 접기' : `다른 기기 ${sessions.length - DEVICES_COLLAPSED}곳 더 보기`}
        </button>
      )}
      <div className="ac-all">
        {confirmAll ? (
          <div className="ac-all-confirm" role="group" aria-label="모든 기기에서 로그아웃 확인">
            <p className="ac-all-text">이 기기를 포함한 모든 기기에서 로그아웃합니다. 다시 들어오려면 로그인해야 합니다.</p>
            <div className="ac-confirm">
              <button type="button" className="ac-btn ac-btn-quiet" onClick={() => setConfirmAll(false)} disabled={busy}>
                취소
              </button>
              <button type="button" className="ac-btn ac-btn-ink" onClick={logoutAll} disabled={busy} autoFocus>
                {busy && <LoaderCircle size={16} className="au-spin" aria-hidden="true" />}
                모두 로그아웃하기
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="ac-btn ac-btn-secondary ac-btn-block" onClick={() => setConfirmAll(true)}>
            <LogOut size={16} aria-hidden="true" />
            모든 기기에서 로그아웃
          </button>
        )}
        {allError && <FieldError id="ac-all-error" error={allError} />}
      </div>
    </>
  );
}

function Activity({ logs, error }) {
  if (error) return <FieldError id="ac-logs-error" error={error} />;
  if (!logs) return <p className="ac-muted">보안 활동을 불러오는 중입니다.</p>;
  if (logs.length === 0) return <p className="ac-muted">아직 기록된 보안 활동이 없습니다.</p>;
  return (
    <ol className="ac-logs">
      {logs.map((log) => {
        const ev = auditEvent(log.eventType);
        const caution = ev.tone === 'caution';
        return (
          <li key={log.id} className={`ac-log${caution ? ' is-caution' : ''}`} data-event={log.eventType}>
            <span className="ac-log-icon" aria-hidden="true">
              {caution ? <ShieldAlert size={16} /> : <span className="ac-log-dot" />}
            </span>
            <div className="ac-log-main">
              <p className="ac-log-title">
                {ev.label}
                {caution && <span className="ta-visually-hidden"> (주의)</span>}
              </p>
              {caution && (
                <p className="ac-log-detail">이미 바뀐 로그인 정보가 다시 쓰여, 그 로그인으로 이어진 기기를 모두 로그아웃시켰습니다.</p>
              )}
              <p className="ac-log-meta">
                <time dateTime={log.createdAt}>{relativeTime(log.createdAt)}</time>
                {log.ipMasked ? `, ${log.ipMasked}` : ''}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * @param {boolean} open
 * @param {() => void} onClose
 * @param {object|null} teacher        TeacherAccount
 * @param {(t: object) => void} onTeacherUpdated
 * @param {() => Promise<void>} onLogout     이 기기에서 로그아웃
 * @param {() => void} onSignedOutAll        모든 기기 로그아웃을 마친 뒤
 */
export default function AccountSecurityDrawer({ open, onClose, teacher, onTeacherUpdated, onLogout, onSignedOutAll }) {
  const [sessions, setSessions] = useState(null);
  const [sessionsError, setSessionsError] = useState(null);
  const [logs, setLogs] = useState(null);
  const [logsError, setLogsError] = useState(null);
  const [deviceNotice, setDeviceNotice] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  const loadSessions = useCallback(async () => {
    setSessionsError(null);
    try {
      setSessions(await api.listSessions());
    } catch (err) {
      if (err.kind !== 'auth') setSessionsError(err.message);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLogsError(null);
    try {
      setLogs(await api.listAuditLogs(20));
    } catch (err) {
      if (err.kind !== 'auth') setLogsError(err.message);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setDeviceNotice('');
    loadSessions();
    loadLogs();
    api
      .getAccount()
      .then((t) => t && onTeacherUpdated(t))
      .catch(() => {});
  }, [open, loadSessions, loadLogs, onTeacherUpdated]);

  const demo = teacher?.demoAccount === true;

  return (
    <SlideDrawer
      open={open}
      onClose={onClose}
      title="내 계정과 보안"
      description={teacher?.email || undefined}
      testId="account-drawer"
      footer={
        <button
          type="button"
          className="ac-btn ac-btn-secondary ac-btn-block"
          disabled={loggingOut}
          onClick={async () => {
            setLoggingOut(true);
            await onLogout();
          }}
        >
          <LogOut size={16} aria-hidden="true" />
          {loggingOut ? '로그아웃하는 중입니다' : '이 기기에서 로그아웃'}
        </button>
      }
    >
      <div className="ac-hero">
        <span className="ac-avatar" aria-hidden="true">
          {initialOf(teacher?.name) || <UserRound size={22} />}
        </span>
        <div className="ac-hero-text">
          <p className="ac-hero-name">
            {teacher?.name || '선생님'}
            {demo && <span className="ac-badge ac-badge-demo">시연 계정</span>}
          </p>
          <p className="ac-hero-sub">{[teacher?.roleTitle, teacher?.schoolName].filter(Boolean).join(', ') || '학교·기관명을 적지 않았습니다'}</p>
        </div>
      </div>

      <Section icon={UserRound} title="프로필" id="ac-sec-profile">
        <ProfileForm teacher={teacher} onSaved={onTeacherUpdated} />
      </Section>

      <Section icon={KeyRound} title="비밀번호 변경" id="ac-sec-password">
        {demo ? (
          <p className="ac-locked" data-testid="password-locked">
            <Lock size={16} aria-hidden="true" />
            <span>시연 계정은 여러 사람이 함께 쓰므로 비밀번호를 바꿀 수 없습니다.</span>
          </p>
        ) : (
          <PasswordForm teacher={teacher} onChanged={() => Promise.all([loadSessions(), loadLogs()])} />
        )}
      </Section>

      <Section icon={ShieldCheck} title="로그인된 기기" id="ac-sec-devices">
        <Notice message={deviceNotice} />
        <Devices
          sessions={sessions}
          error={sessionsError}
          onRevoked={(id, label) => {
            setSessions((list) => (list || []).filter((d) => d.id !== id));
            setDeviceNotice(`${label}에서 로그아웃시켰습니다.`);
            loadLogs();
          }}
          onLogoutAll={async () => {
            await api.logoutAll();
            onSignedOutAll();
          }}
        />
      </Section>

      <Section icon={History} title="최근 보안 활동" id="ac-sec-activity">
        <Activity logs={logs} error={logsError} />
      </Section>
    </SlideDrawer>
  );
}
