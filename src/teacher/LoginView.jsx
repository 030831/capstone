// 교사 로그인. 시연 계정은 server/README.md 에 있고, 화면에는 적지 않습니다.
import React, { useState } from 'react';
import { LogIn } from 'lucide-react';
import { login } from './api';

export default function LoginView({ notice, onLoggedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    // 보내는 중에는 다시 보내지 않습니다. 버튼을 disabled 로 바꾸면 키보드 포커스가 사라져서 aria-disabled 만 씁니다.
    if (busy) return;
    if (!email.trim() || !password) {
      setMessage('이메일과 비밀번호를 모두 적어 주세요.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await login(email.trim(), password);
      onLoggedIn();
    } catch (err) {
      // 비밀번호가 틀리면 서버가 401 과 "이메일 또는 비밀번호가 올바르지 않습니다."를 줍니다.
      setMessage(err.message);
      setBusy(false);
    }
  };

  return (
    <section className="tc-login dp-panel" aria-labelledby="tc-login-title">
      <span className="eyebrow">FOR TEACHERS</span>
      <h1 id="tc-login-title">교사 로그인</h1>
      <p className="muted">학생이 태블릿이나 종이로 푼 기록을 학생별로 봅니다.</p>
      {notice && (
        <p className="tc-info" role="status">
          {notice}
        </p>
      )}
      <form onSubmit={submit} noValidate>
        <label className="dp-text-label" htmlFor="tc-email">
          이메일
        </label>
        <input
          id="tc-email"
          className="dp-text"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <label className="dp-text-label" htmlFor="tc-password">
          비밀번호
        </label>
        <input
          id="tc-password"
          className="dp-text"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="tc-live" aria-live="polite">
          {message}
        </p>
        <button type="submit" className="btn btn-primary full-width" aria-disabled={busy}>
          <LogIn size={18} aria-hidden="true" />
          {busy ? '로그인하는 중…' : '로그인'}
        </button>
      </form>
    </section>
  );
}
