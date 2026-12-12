// 학급 목록: 내 학급 카드와 학급 만들기.
import React, { useState } from 'react';
import { ArrowUpRight, Plus, School } from 'lucide-react';
import { createClassroom, listClassrooms } from './api';
import { teacherHref } from './labels';
import { Crumbs, LoadState, useLoad } from './common';

export default function ClassListView() {
  const [state, reload] = useLoad(() => listClassrooms(), []);

  return (
    <>
      <Crumbs items={[{ label: '내 학급' }]} />
      <header className="tc-heading">
        <h1>내 학급</h1>
        <p className="muted">학급을 고르면 학급 코드, 학생, 활동 주기를 볼 수 있습니다.</p>
      </header>
      <LoadState state={state} onRetry={reload} />
      {state.data && <ClassCards classrooms={state.data} />}
      <CreateClassroomForm onCreated={reload} />
    </>
  );
}

function ClassCards({ classrooms }) {
  if (classrooms.length === 0) {
    return <p className="tc-empty">아직 만든 학급이 없습니다. 아래에서 학급을 만들어 주세요.</p>;
  }
  return (
    <ul className="tc-card-grid">
      {classrooms.map((c) => (
        <li key={c.id}>
          <a className="tc-card tc-link-card" href={teacherHref('classroom', c.id)}>
            <School size={20} aria-hidden="true" />
            <strong>{c.name}</strong>
            <span className="tc-meta">학급 코드 {c.joinCode}</span>
            <ArrowUpRight size={18} aria-hidden="true" className="tc-card-arrow" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function CreateClassroomForm({ onCreated }) {
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    // 보내는 중에는 다시 보내지 않습니다. 버튼을 disabled 로 바꾸면 키보드 포커스가 사라져서 aria-disabled 만 씁니다.
    if (busy) return;
    if (!name.trim()) {
      setMessage('학급 이름을 적어 주세요.');
      return;
    }
    setBusy(true);
    try {
      const created = await createClassroom(name.trim());
      setMessage(`"${created.name}" 학급을 만들었습니다.`);
      setName('');
      onCreated();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tc-section dp-panel" aria-labelledby="tc-new-class">
      <h2 id="tc-new-class">학급 만들기</h2>
      <form className="tc-inline-form" onSubmit={submit} noValidate>
        <div className="tc-field">
          <label className="dp-text-label" htmlFor="tc-class-name">
            학급 이름
          </label>
          <input
            id="tc-class-name"
            className="dp-text"
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" aria-disabled={busy}>
          <Plus size={18} aria-hidden="true" />
          학급 만들기
        </button>
      </form>
      <p className="tc-live" aria-live="polite">
        {message}
      </p>
    </section>
  );
}
