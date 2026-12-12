// 학급 화면의 학생 부분: 학생 목록(누르면 학생 화면)과 학생 추가.
import React, { useState } from 'react';
import { ChevronRight, UserPlus } from 'lucide-react';
import { addStudent } from './api';
import { AVATARS, findItemSet, isValidPin, itemSetVariantLabel, teacherHref } from './labels';
import { Avatar, AVATAR_ICONS } from './common';

/** 학생 카드 목록. 카드마다 받은 활동과 회차 수를 보여 줍니다. */
export function StudentList({ students, assignments, itemSets }) {
  if (students.length === 0) {
    return <p className="tc-empty">아직 학생이 없습니다. 아래에서 학생을 추가해 주세요.</p>;
  }
  return (
    <ul className="tc-student-list">
      {students.map((s) => {
        const mine = assignments.filter((a) => a.studentId === s.id);
        const sessionCount = mine.reduce((n, a) => n + a.sessions.length, 0);
        return (
          <li key={s.id}>
            <a className="tc-card tc-student-card" href={teacherHref('student', s.id)}>
              <Avatar avatar={s.avatar} size={26} />
              <span className="tc-student-main">
                <strong>{s.alias}</strong>
                <span className="tc-meta">
                  {mine.length === 0
                    ? '받은 활동 없음'
                    : `받은 활동: ${mine.map((a) => shortSetName(itemSets, a.itemSetCode)).join(', ')}`}
                </span>
                <span className="tc-meta">
                  회차 {sessionCount}개{s.hasPin ? ' · PIN 있음' : ''}
                </span>
              </span>
              <ChevronRight size={20} aria-hidden="true" className="tc-card-arrow" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** "묶음 가(기본)", "묶음 다(3단)" */
function shortSetName(itemSets, code) {
  const set = findItemSet(itemSets, code);
  if (!set?.unit) return code;
  return `묶음 ${set.unit.label}(${itemSetVariantLabel(set)})`;
}

/** 학생 추가: 가명, 아바타, PIN(선택). */
export function AddStudentForm({ classroomId, onAdded }) {
  const [alias, setAlias] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0].id);
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    // 보내는 중에는 다시 보내지 않습니다. 버튼을 disabled 로 바꾸면 키보드 포커스가 사라져서 aria-disabled 만 씁니다.
    if (busy) return;
    if (!alias.trim()) {
      setMessage('가명을 적어 주세요.');
      return;
    }
    if (!isValidPin(pin)) {
      setMessage('PIN 은 비워 두거나 숫자 4자리로 적어 주세요.');
      return;
    }
    setBusy(true);
    try {
      const body = { alias: alias.trim(), avatar };
      if (pin) body.pin = pin;
      const created = await addStudent(classroomId, body);
      setMessage(`${created.alias} 학생을 추가했습니다.`);
      setAlias('');
      setPin('');
      await onAdded();
    } catch (err) {
      // 같은 가명이 있으면 서버가 "이 학급에 같은 가명의 학생이 있습니다."를 줍니다.
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="tc-add-student" onSubmit={submit} noValidate aria-labelledby="tc-add-title">
      <h3 id="tc-add-title">학생 추가</h3>
      <p className="tc-privacy">실명은 쓰지 말고 가명으로 적어 주세요.</p>
      <div className="tc-form-row">
        <div className="tc-field">
          <label className="dp-text-label" htmlFor="tc-alias">
            가명
          </label>
          <input
            id="tc-alias"
            className="dp-text"
            maxLength={30}
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
          />
        </div>
        <div className="tc-field tc-field-pin">
          <label className="dp-text-label" htmlFor="tc-pin">
            PIN 4자리 (선택)
          </label>
          <input
            id="tc-pin"
            className="dp-text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          />
        </div>
      </div>
      <fieldset className="dp-field">
        <legend>아바타</legend>
        <div className="dp-pills">
          {AVATARS.map((a) => {
            const Icon = AVATAR_ICONS[a.id];
            return (
              <label
                key={a.id}
                className={`dp-pill tc-avatar-pill ${avatar === a.id ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name="tc-avatar"
                  value={a.id}
                  checked={avatar === a.id}
                  onChange={() => setAvatar(a.id)}
                />
                <span>
                  <Icon size={18} aria-hidden="true" />
                  {a.name}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <button type="submit" className="btn btn-primary" aria-disabled={busy}>
        <UserPlus size={18} aria-hidden="true" />
        학생 추가
      </button>
      <p className="tc-live" aria-live="polite">
        {message}
      </p>
    </form>
  );
}
