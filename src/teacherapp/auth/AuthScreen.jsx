// 교사 로그인·가입 화면(스플릿). 오른쪽(DOM 에서는 먼저) 카드 = 로그인 / 무료 교사 가입 탭 + 시연 계정 체험, 왼쪽 = 늘봄 2단계 AI 안전 검증 도식과 아동 보호 원칙.
// 기존 E2E 호환: 로그인 탭에 제목 "교사 로그인", getByLabel('이메일')·getByLabel('비밀번호')가 각각 한 요소, 버튼 이름 "로그인",
// 로그인 실패 시 서버 detail 을 그대로 보여 줍니다. 보이지 않는 탭의 폼은 그리지 않습니다.
import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CircleAlert,
  EyeOff,
  ListChecks,
  LoaderCircle,
  RefreshCw,
  Scale,
  Smile,
  Sparkles,
  Sprout,
  TimerOff,
  UserCheck,
} from 'lucide-react';
import * as api from '../api.js';
import { PasswordField, PasswordMeter, TextField } from './AuthFields.jsx';
import { passwordError } from './passwordPolicy.js';
import { fieldErrorMap, signupFieldErrors } from './accountLabels.js';
import './auth.css';

const TABS = [
  { id: 'login', label: '로그인' },
  { id: 'signup', label: '무료 교사 가입' },
];

const PIPELINE = [
  { icon: BookOpen, title: '공식 근거 50건 안에서만 생성', text: '기관 출처를 적은 생활·안전 문장 40건과 수학 성취기준 10건 안에서만 만듭니다.' },
  { icon: ListChecks, title: '1차 코드 규칙 7종', text: '형식, 근거 번호, 허용한 그림, 보기 중복 등을 코드로 검사합니다.' },
  { icon: Scale, title: '2차 다른 모델 심판', text: '만든 모델과 다른 모델이 근거와 맞는지, 정답이 하나인지 다시 봅니다.' },
  { icon: RefreshCw, title: '자동 재생성 또는 폐기', text: '떨어지면 이유를 알려 주고 2번까지 다시 만들며, 그래도 안 되면 버립니다.' },
  { icon: UserCheck, title: '교사 승인 후 학생 출제', text: '선생님이 읽고 승인한 문항만 학생 태블릿에 나갑니다.' },
];

const PRINCIPLES = [
  { icon: TimerOff, text: '시간 제한과 순위표가 없습니다' },
  { icon: EyeOff, text: '학생 화면에 정답을 미리 보내지 않습니다' },
  { icon: Smile, text: '실명 대신 가명과 아바타를 씁니다' },
];

function BrandPanel() {
  return (
    <section className="au-brand" aria-labelledby="au-brand-title">
      <div className="au-brand-inner">
        <div className="au-brand-logo">
          <span className="au-brand-mark" aria-hidden="true">
            <Sprout size={22} strokeWidth={2.4} />
          </span>
          <span className="au-brand-name">늘봄</span>
          <span className="au-brand-tag">특수학급 수업 도구</span>
        </div>
        <h2 id="au-brand-title" className="au-brand-title">
          AI가 만든 문항은 두 번 검사하고, 선생님이 승인한 것만 학생에게 갑니다
        </h2>
        <ol className="au-flow">
          {PIPELINE.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="au-flow-step">
              <span className="au-flow-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={2.2} />
              </span>
              <div className="au-flow-text">
                <span className="au-flow-title">
                  <span className="ta-visually-hidden">{i + 1}단계 </span>
                  {title}
                </span>
                <span className="au-flow-desc">{text}</span>
              </div>
            </li>
          ))}
        </ol>
        <div className="au-principles">
          <h3 className="au-principles-title">특수학급 아이를 지키는 원칙</h3>
          <ul className="au-principles-list">
            {PRINCIPLES.map(({ icon: Icon, text }) => (
              <li key={text}>
                <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="au-brand-note">검사를 거쳐도 고칠 곳이 남을 수 있어, 학생에게 낼지는 선생님이 마지막으로 정합니다.</p>
      </div>
    </section>
  );
}

function FormAlert({ id, message }) {
  return (
    <div id={id} className={`au-alert${message ? ' is-shown' : ''}`} role="alert" aria-live="assertive">
      {message && (
        <>
          <CircleAlert size={18} aria-hidden="true" />
          <span>{message}</span>
        </>
      )}
    </div>
  );
}

function LoginForm({ onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      setError('이메일과 비밀번호를 적어 주세요.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await api.login(email.trim(), password);
      onSignedIn(data, { isNew: false });
    } catch (err) {
      // 서버 detail(예: "이메일 또는 비밀번호가 올바르지 않습니다.")을 그대로 보여 줍니다.
      setError(err.message || '이메일 또는 비밀번호가 올바르지 않습니다.');
      setBusy(false);
    }
  };

  return (
    <form className="au-form" onSubmit={submit} aria-labelledby="au-login-title" noValidate>
      <h1 id="au-login-title" className="au-title">
        교사 로그인
      </h1>
      <p className="au-sub">학급과 학생 기록은 로그인한 선생님에게만 보입니다.</p>
      <TextField
        id="au-login-email"
        label="이메일"
        type="email"
        inputMode="email"
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        aria-describedby={error ? 'au-login-alert' : undefined}
      />
      <PasswordField
        id="au-login-password"
        label="비밀번호"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        describedExtra={error ? 'au-login-alert' : undefined}
      />
      <FormAlert id="au-login-alert" message={error} />
      <button className="au-submit" type="submit" disabled={busy}>
        {busy && <LoaderCircle size={18} className="au-spin" aria-hidden="true" />}
        {busy ? '로그인하는 중입니다' : '로그인'}
      </button>
    </form>
  );
}

const EMPTY_SIGNUP = { name: '', schoolName: '', email: '', password: '', initialClassroomName: '' };

function SignupForm({ onSignedIn }) {
  const [v, setV] = useState(EMPTY_SIGNUP);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState(false);
  const refs = {
    name: useRef(null),
    schoolName: useRef(null),
    email: useRef(null),
    password: useRef(null),
    initialClassroomName: useRef(null),
  };

  const set = (key) => (e) => {
    const value = e.target.value;
    setV((cur) => ({ ...cur, [key]: value }));
    if (errors[key]) setErrors((cur) => ({ ...cur, [key]: undefined }));
  };

  const focusFirst = (errs) => {
    const first = ['name', 'schoolName', 'email', 'password', 'initialClassroomName'].find((k) => errs[k]);
    if (first) refs[first].current?.focus();
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const errs = signupFieldErrors(v);
    const pwErr = passwordError(v.password, v.email.trim());
    if (pwErr) errs.password = pwErr;
    setErrors(errs);
    setAlert(null);
    if (Object.keys(errs).length) {
      focusFirst(errs);
      return;
    }
    setBusy(true);
    try {
      const body = { name: v.name.trim(), email: v.email.trim().toLowerCase(), password: v.password };
      if (v.schoolName.trim()) body.schoolName = v.schoolName.trim();
      if (v.initialClassroomName.trim()) body.initialClassroomName = v.initialClassroomName.trim();
      const data = await api.signup(body);
      onSignedIn(data, { isNew: true });
    } catch (err) {
      const server = fieldErrorMap(err.fieldErrors);
      if (err.code === 'EMAIL_ALREADY_EXISTS') server.email = err.message;
      if (err.code === 'WEAK_PASSWORD') server.password = err.message;
      if (Object.keys(server).length) {
        setErrors(server);
        focusFirst(server);
      } else {
        setAlert(err.message);
      }
      setBusy(false);
    }
  };

  return (
    <form className="au-form" onSubmit={submit} aria-labelledby="au-signup-title" noValidate>
      <h1 id="au-signup-title" className="au-title">
        무료 교사 가입
      </h1>
      <p className="au-sub">가입하면 바로 첫 학급을 만들 수 있습니다.</p>
      <div className="au-grid-2">
        <TextField
          id="au-su-name"
          label="이름"
          autoComplete="name"
          value={v.name}
          onChange={set('name')}
          error={errors.name}
          inputRef={refs.name}
          maxLength={30}
        />
        <TextField
          id="au-su-school"
          label="학교·기관명"
          optional
          autoComplete="organization"
          value={v.schoolName}
          onChange={set('schoolName')}
          error={errors.schoolName}
          inputRef={refs.schoolName}
          maxLength={80}
        />
      </div>
      <TextField
        id="au-su-email"
        label="이메일"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={v.email}
        onChange={set('email')}
        error={errors.email}
        inputRef={refs.email}
      />
      <PasswordField
        id="au-su-password"
        label="비밀번호"
        autoComplete="new-password"
        value={v.password}
        onChange={set('password')}
        error={errors.password}
        inputRef={refs.password}
        describedExtra="au-su-meter"
        maxLength={72}
      >
        <PasswordMeter id="au-su-meter" password={v.password} email={v.email.trim()} />
      </PasswordField>
      <TextField
        id="au-su-class"
        label="첫 학급 이름"
        optional
        placeholder="예: 햇살반"
        value={v.initialClassroomName}
        onChange={set('initialClassroomName')}
        error={errors.initialClassroomName}
        inputRef={refs.initialClassroomName}
        maxLength={50}
        hint="적어 두면 가입과 함께 학급이 만들어집니다."
      />
      <FormAlert id="au-signup-alert" message={alert} />
      <button className="au-submit" type="submit" disabled={busy}>
        {busy && <LoaderCircle size={18} className="au-spin" aria-hidden="true" />}
        {busy ? '가입하는 중입니다' : '무료로 가입하기'}
      </button>
    </form>
  );
}

function DemoEntry({ onSignedIn }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api.demoLogin();
      onSignedIn(data, { isNew: false });
    } catch (err) {
      setError(err.status === 404 ? '지금은 시연 계정 체험이 꺼져 있습니다. 이메일로 들어오세요.' : err.message);
      setBusy(false);
    }
  };
  return (
    <div className="au-demo">
      <div className="au-divider" aria-hidden="true">
        <span>또는</span>
      </div>
      <button type="button" className="au-demo-btn" onClick={start} disabled={busy} data-testid="demo-login">
        {busy ? <LoaderCircle size={18} className="au-spin" aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}
        {busy ? '시연 계정으로 들어가는 중입니다' : '시연 교사 계정으로 1초 체험하기'}
      </button>
      <p className="au-demo-note">가입하지 않고 시연용 교사 계정으로 바로 들어갑니다.</p>
      {error && <FormAlert id="au-demo-alert" message={error} />}
    </div>
  );
}

// 포털(index.html)에서 넘어온 진입 옵션: ?entry=demo(시연 로그인 1회 자동 실행) · ?entry=signup(가입 탭으로 열기).
// 실행 뒤에는 주소에서 entry 를 지워 새로 고침해도 다시 실행되지 않게 합니다.
const ENTRY = new URLSearchParams(window.location.search).get('entry');
let entryDone = false;
function clearEntryParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('entry')) return;
  url.searchParams.delete('entry');
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

export default function AuthScreen({ onSignedIn }) {
  const [tab, setTab] = useState(ENTRY === 'signup' ? 'signup' : 'login');
  const [demoEnabled, setDemoEnabled] = useState(false);
  const tabRefs = useRef({});

  useEffect(() => {
    let live = true;
    api
      .authConfig()
      .then(async (cfg) => {
        const enabled = cfg?.demoLoginEnabled === true;
        if (live) setDemoEnabled(enabled);
        if (ENTRY && !entryDone) {
          entryDone = true;
          clearEntryParam();
          if (ENTRY === 'demo' && enabled) {
            try {
              onSignedIn(await api.demoLogin(), { isNew: false });
            } catch {
              // 시연 로그인에 실패하면 로그인 탭을 그대로 둡니다.
            }
          }
        }
      })
      .catch(() => {
        if (live) setDemoEnabled(false);
        if (ENTRY && !entryDone) {
          entryDone = true;
          clearEntryParam();
        }
      });
    return () => {
      live = false;
    };
  }, []);

  const choose = (id, focus) => {
    setTab(id);
    if (focus) tabRefs.current[id]?.focus();
  };

  const onTabKey = (e) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = TABS[(i + 1) % TABS.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = TABS[(i - 1 + TABS.length) % TABS.length];
    else if (e.key === 'Home') next = TABS[0];
    else if (e.key === 'End') next = TABS[TABS.length - 1];
    if (next) {
      e.preventDefault();
      choose(next.id, true);
    }
  };

  const index = TABS.findIndex((t) => t.id === tab);

  return (
    <div className="au-screen">
      <main className="au-main">
        <div className="au-card">
          <div className="au-card-logo">
            <span className="au-brand-mark" aria-hidden="true">
              <Sprout size={20} strokeWidth={2.4} />
            </span>
            <span className="au-card-logo-name">늘봄</span>
          </div>
          <div className="au-tabs" role="tablist" aria-label="들어가는 방법" onKeyDown={onTabKey} style={{ '--au-tab-index': index }}>
            <span className="au-tab-pill" aria-hidden="true" />
            {TABS.map((t) => (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[t.id] = el;
                }}
                type="button"
                role="tab"
                id={`au-tab-${t.id}`}
                className={`au-tab${tab === t.id ? ' is-active' : ''}`}
                aria-selected={tab === t.id}
                aria-controls={`au-panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => choose(t.id, false)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`au-panel-${tab}`} aria-labelledby={`au-tab-${tab}`} className="au-panel" key={tab}>
            {tab === 'login' ? <LoginForm onSignedIn={onSignedIn} /> : <SignupForm onSignedIn={onSignedIn} />}
          </div>
          {demoEnabled && <DemoEntry onSignedIn={onSignedIn} />}
        </div>
      </main>
      <BrandPanel />
    </div>
  );
}

/** 처음 열 때 쿠키로 로그인 상태를 확인하는 동안의 차분한 화면(로그인 화면이 깜빡이지 않게). */
export function AuthChecking() {
  return (
    <div className="au-checking" aria-busy="true">
      <div className="au-checking-inner">
        <span className="au-brand-mark au-checking-mark" aria-hidden="true">
          <Sprout size={24} strokeWidth={2.4} />
        </span>
        <p role="status" className="au-checking-text">
          로그인 상태를 확인하고 있습니다
        </p>
      </div>
    </div>
  );
}
