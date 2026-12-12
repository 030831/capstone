// 들어가기 화면: 학급 코드 입력 → 그림 카드 학생 선택("누가 공부하나요?") → (PIN 있으면) 4자리 큰 숫자판.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Delete, Lock, Volume2 } from 'lucide-react';
import {
  getSavedJoinCode,
  listPublicStudents,
  loginStudent,
  saveJoinCode,
} from './api.js';
import StudentAvatar from './avatars.jsx';
import { avatarName } from './logic.js';
import { speakKorean } from './tts.js';
import { artUrl } from '../ui/picture/ItemPicture.jsx';

const PIN_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export default function EntryScreen({ initialJoinCode, notice, onLoggedIn }) {
  const [step, setStep] = useState(initialJoinCode ? 'loading-code' : 'code');
  const [code, setCode] = useState((initialJoinCode || getSavedJoinCode() || '').toUpperCase());
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState(notice || '');
  const [busy, setBusy] = useState(false);

  // 주소에 학급 코드(#/c/CODE)가 들어 있으면 코드 입력을 건너뛰고 바로 학생 그림 카드를 불러옵니다.
  useEffect(() => {
    if (!initialJoinCode) return;
    let active = true;
    (async () => {
      setBusy(true);
      setMessage('');
      try {
        const list = await listPublicStudents(initialJoinCode);
        if (!active) return;
        saveJoinCode(initialJoinCode);
        setCode(initialJoinCode);
        setStudents(list);
        setStep('pick');
      } catch (err) {
        if (!active) return;
        setStep('code');
        setMessage(
          err.status === 404
            ? '학급 코드를 찾지 못했습니다. 코드를 다시 확인해 주세요.'
            : err.message,
        );
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialJoinCode]);

  const handleCodeSubmit = async (e) => {
    e?.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (cleaned.length !== 6) {
      setMessage('학급 코드 6자리를 모두 넣어 봅시다.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const list = await listPublicStudents(cleaned);
      saveJoinCode(cleaned);
      setCode(cleaned);
      setStudents(list);
      setStep('pick');
    } catch (err) {
      setMessage(
        err.status === 404
          ? '맞는 학급이 없습니다. 선생님이 알려 준 6자리를 확인해 주세요.'
          : err.message,
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePickStudent = async (student) => {
    if (busy) return;
    setMessage('');
    if (student.hasPin) {
      setSelectedStudent(student);
      setPin('');
      setStep('pin');
      return;
    }
    setBusy(true);
    try {
      await loginStudent({ joinCode: code, studentId: student.id, student });
      onLoggedIn(student);
    } catch (err) {
      setMessage(err.message || '들어가지 못했습니다. 다시 눌러 봅시다.');
    } finally {
      setBusy(false);
    }
  };

  const submitPin = async (pinValue) => {
    if (!selectedStudent || busy) return;
    if (!/^\d{4}$/.test(pinValue)) {
      setMessage('번호 4자리를 모두 눌러 봅시다.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await loginStudent({
        joinCode: code,
        studentId: selectedStudent.id,
        pin: pinValue,
        student: selectedStudent,
      });
      onLoggedIn(selectedStudent);
    } catch (err) {
      setPin('');
      setMessage(
        err.status === 401
          ? '번호가 맞지 않습니다. 다시 넣어 봅시다.'
          : err.message || '들어가지 못했습니다. 다시 해 봅시다.',
      );
    } finally {
      setBusy(false);
    }
  };

  const pressPinDigit = (digit) => {
    if (busy || pin.length >= 4) return;
    setMessage('');
    const next = pin + digit;
    setPin(next);
  };

  const pressPinBackspace = () => {
    if (busy) return;
    setPin((prev) => prev.slice(0, -1));
  };

  const handleListen = () => {
    if (step === 'code') {
      speakKorean('선생님이 알려 준 학급 코드 여섯 자리를 넣어 봅시다.');
    } else if (step === 'pick') {
      speakKorean('누가 공부하나요? 내 그림과 이름을 눌러 봅시다.');
    } else if (step === 'pin' && selectedStudent) {
      speakKorean(`${selectedStudent.alias}, 비밀번호 네 자리를 눌러 봅시다.`);
    }
  };

  return (
    <div className="st-shell st-entry-shell">
      <header className="st-topbar">
        <div className="st-topbar-left">
          {step === 'pick' && (
            <button
              type="button"
              className="st-nav-btn"
              onClick={() => {
                setMessage('');
                setStep('code');
              }}
              aria-label="학급 코드 다시 넣기"
            >
              <ArrowLeft size={26} aria-hidden="true" />
              <span>학급 코드</span>
            </button>
          )}
          {step === 'pin' && (
            <button
              type="button"
              className="st-nav-btn"
              onClick={() => {
                setMessage('');
                setPin('');
                setStep('pick');
              }}
              aria-label="다른 이름 고르기"
            >
              <ArrowLeft size={26} aria-hidden="true" />
              <span>다른 이름</span>
            </button>
          )}
          {step === 'code' && (
            <div className="st-brand-pill" aria-label="늘봄 학생 앱">
              <img src={artUrl('mascot_wave')} alt="" className="st-brand-mascot" />
              <span>늘봄</span>
            </div>
          )}
        </div>

        <div className="st-topbar-center">
          {step !== 'code' && code && (
            <span className="st-code-badge" aria-label={`학급 코드 ${code}`}>
              학급 코드 {code}
            </span>
          )}
        </div>

        <div className="st-topbar-right">
          <button
            type="button"
            className="st-listen-btn"
            onClick={handleListen}
            aria-label="안내 읽어 주기"
          >
            <Volume2 size={26} aria-hidden="true" />
            <span>듣기</span>
          </button>
        </div>
      </header>

      <main className="st-entry-main">
        {step === 'loading-code' && (
          <section className="st-entry-card" aria-busy="true">
            <h1 className="st-entry-title">학급을 찾고 있습니다</h1>
            <p className="st-entry-sub">잠시만 기다려 주세요.</p>
          </section>
        )}

        {step === 'code' && (
          <section className="st-entry-card st-code-card">
            <div className="st-entry-hero">
              <img src={artUrl('mascot_wave')} alt="" className="st-entry-mascot" />
              <div>
                <h1 className="st-entry-title">학급 코드를 넣어 봅시다</h1>
                <p className="st-entry-sub">선생님이 알려 준 6자리 코드입니다.</p>
              </div>
            </div>

            <form className="st-code-form" onSubmit={handleCodeSubmit} noValidate>
              <label htmlFor="student-join-code" className="sr-only">
                학급 코드 6자리
              </label>
              <input
                id="student-join-code"
                className="st-code-input"
                type="text"
                maxLength={6}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="예: A1B2C3"
                value={code}
                onChange={(e) => {
                  setMessage('');
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
                }}
              />
              <button
                type="submit"
                className="st-primary-btn st-confirm-tangerine"
                disabled={busy}
              >
                {busy ? '찾는 중...' : '다음'}
              </button>
            </form>

            <p className="st-status-msg" role="status" aria-live="polite">
              {message}
            </p>
          </section>
        )}

        {step === 'pick' && (
          <section className="st-pick-section">
            <h1 className="st-entry-title">누가 공부하나요?</h1>
            {students.length === 0 ? (
              <p className="st-entry-sub">
                이 학급에는 아직 학생이 없습니다. 선생님께 알려 주세요.
              </p>
            ) : (
              <ul className="st-avatar-grid" aria-label="학생 목록">
                {students.map((st) => (
                  <li key={st.id}>
                    <button
                      type="button"
                      className="st-avatar-card"
                      disabled={busy}
                      onClick={() => handlePickStudent(st)}
                      data-testid={`student-card-${st.alias}`}
                    >
                      <StudentAvatar id={st.avatar} size={84} />
                      <span className="st-avatar-alias">{st.alias}</span>
                      <span className="sr-only">{avatarName(st.avatar)} 그림</span>
                      {st.hasPin && (
                        <span className="st-pin-tag" aria-label="비밀번호 필요">
                          <Lock size={16} aria-hidden="true" />
                          <span>번호</span>
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="st-status-msg" role="status" aria-live="polite">
              {message}
            </p>
          </section>
        )}

        {step === 'pin' && selectedStudent && (
          <section className="st-pin-section">
            <div className="st-pin-header">
              <StudentAvatar id={selectedStudent.avatar} size={76} />
              <div>
                <h1 className="st-entry-title">{selectedStudent.alias}, 번호 4자리를 눌러 봅시다</h1>
                <p className="st-entry-sub">숫자판을 누르거나 키보드로 입력합니다.</p>
              </div>
            </div>

            <form
              className="st-pin-layout"
              onSubmit={(e) => {
                e.preventDefault();
                submitPin(pin);
              }}
              noValidate
            >
              <div className="st-pin-left">
                <label htmlFor="student-pin-input" className="sr-only">
                  비밀번호 4자리
                </label>
                <div className="st-pin-dots" aria-hidden="true">
                  {[0, 1, 2, 3].map((idx) => (
                    <span key={idx} className={`st-pin-dot ${idx < pin.length ? 'is-filled' : ''}`} />
                  ))}
                </div>
                <input
                  id="student-pin-input"
                  className="st-pin-input"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  autoComplete="off"
                  value={pin}
                  onChange={(e) => {
                    setMessage('');
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                />
                <button
                  type="submit"
                  className="st-primary-btn st-confirm-tangerine st-pin-submit"
                  disabled={busy || pin.length !== 4}
                >
                  {busy ? '확인 중...' : '들어가기'}
                </button>
                <p className="st-status-msg" role="status" aria-live="polite">
                  {message}
                </p>
              </div>

              <div className="st-numpad" role="group" aria-label="비밀번호 숫자판">
                {PIN_KEYS.map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    className="st-numpad-key"
                    disabled={busy}
                    onClick={() => pressPinDigit(digit)}
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  className="st-numpad-key st-numpad-util"
                  disabled={busy || pin.length === 0}
                  onClick={() => setPin('')}
                >
                  지움
                </button>
                <button
                  type="button"
                  className="st-numpad-key"
                  disabled={busy}
                  onClick={() => pressPinDigit('0')}
                >
                  0
                </button>
                <button
                  type="button"
                  className="st-numpad-key st-numpad-util"
                  disabled={busy || pin.length === 0}
                  onClick={pressPinBackspace}
                  aria-label="한 글자 지우기"
                >
                  <Delete size={26} aria-hidden="true" />
                </button>
              </div>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
