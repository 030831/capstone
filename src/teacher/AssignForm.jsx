// 활동 주기: 문항 묶음 하나를 고르고, 학생을 여럿 골라 줍니다. 이미 받은 학생은 서버가 건너뜁니다.
import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { assign } from './api';
import { assignResultMessage, groupItemSets, itemSetFullName, itemSetVariantLabel } from './labels';

export default function AssignForm({ itemSets, students, onAssigned }) {
  const [setId, setSetId] = useState(null);
  const [picked, setPicked] = useState([]); // 고른 학생 id
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = (id) =>
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const submit = async (e) => {
    e.preventDefault();
    // 보내는 중에는 다시 보내지 않습니다. 버튼을 disabled 로 바꾸면 키보드 포커스가 사라져서 aria-disabled 만 씁니다.
    if (busy) return;
    if (setId == null) {
      setMessage('줄 문항 묶음을 하나 골라 주세요.');
      return;
    }
    if (picked.length === 0) {
      setMessage('받을 학생을 한 명 이상 골라 주세요.');
      return;
    }
    setBusy(true);
    try {
      const result = await assign(setId, picked);
      const names = Object.fromEntries(students.map((s) => [s.id, s.alias]));
      setMessage(assignResultMessage(result, names));
      setPicked([]);
      await onAssigned();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tc-section dp-panel" aria-labelledby="tc-assign-title">
      <h2 id="tc-assign-title">활동 주기</h2>
      <p className="muted">
        문항 묶음 하나를 고르고 받을 학생을 고릅니다. 같은 묶음을 이미 받은 학생은 건너뜁니다.
      </p>
      <form onSubmit={submit} noValidate>
        <div className="tc-set-groups">
          {groupItemSets(itemSets).map((group) => (
            <fieldset key={group.label} className="dp-field tc-set-group">
              <legend>
                {group.unit
                  ? `묶음 ${group.unit.label} · ${group.unit.place} · ${group.unit.title}`
                  : group.label}
              </legend>
              <div className="dp-pills">
                {group.sets.map((s) => (
                  <label key={s.id} className={`dp-pill ${setId === s.id ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="tc-item-set"
                      value={s.id}
                      aria-label={itemSetFullName(s)}
                      checked={setId === s.id}
                      onChange={() => setSetId(s.id)}
                    />
                    {itemSetVariantLabel(s)}
                    <small>문항 {s.itemCount}개</small>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <fieldset className="dp-field tc-pick-students">
          <legend>받을 학생</legend>
          {students.length === 0 ? (
            <p className="tc-empty">먼저 학생을 추가해 주세요.</p>
          ) : (
            <div className="dp-pills">
              {students.map((s) => (
                <label key={s.id} className={`dp-pill ${picked.includes(s.id) ? 'selected' : ''}`}>
                  <input
                    type="checkbox"
                    value={s.id}
                    checked={picked.includes(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  {s.alias}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <button type="submit" className="btn btn-primary" aria-disabled={busy}>
          <Send size={17} aria-hidden="true" />
          활동 주기
        </button>
        <p className="tc-live" aria-live="polite">
          {message}
        </p>
      </form>
    </section>
  );
}
