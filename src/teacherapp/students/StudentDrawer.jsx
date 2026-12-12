// 학생 추가 · 편집(별칭·그림) · PIN 설정·변경·해제를 한 서랍에서 처리합니다.
//  mode: 'add' | 'edit' | 'pin'. 성공하면 onDone(학생, 안내 문장)을 부르고, 닫는 일은 부르는 쪽이 합니다.
import React, { useRef, useState } from 'react';
import { KeyRound, Plus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import * as api from '../api.js';
import { SlideDrawer, StatusBadge } from '../../ui/primitives/index.js';
import StudentAvatar from '../../student/avatars.jsx';
import AvatarPicker from './AvatarPicker.jsx';
import PinField from './PinField.jsx';
import { ALIAS_MAX, validateNewStudent } from './gridLogic.js';
import {
  CLEAR_PIN_BODY,
  PIN_CLEAR_CONFIRM,
  PIN_HELP,
  buildEditPatch,
  buildPinPatch,
  describeUpdateError,
  rosterMessages,
} from './rosterLogic.js';

const FORM_ID = 'ta-stu-drawer-form';

function Notice({ info }) {
  if (!info) return <div className="ta-stu-msg" role="alert" />;
  return (
    <div className={`ta-stu-msg is-${info.tone}`} role="alert">
      {info.tone === 'caution' && <ShieldAlert size={18} aria-hidden="true" />}
      <span>{info.text}</span>
    </div>
  );
}

export default function StudentDrawer({ mode, student, classroomId, onDone, onClose }) {
  const [alias, setAlias] = useState(student?.alias || '');
  const [avatar, setAvatar] = useState(student?.avatar || '');
  const [pin, setPin] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const aliasRef = useRef(null);

  const run = async (task, message) => {
    if (busy) return;
    setBusy(true);
    setInfo(null);
    try {
      const saved = await task();
      onDone(saved, message(saved));
    } catch (err) {
      if (err.kind === 'auth') return;
      setInfo(describeUpdateError(err));
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (mode === 'add') {
      const checked = validateNewStudent({ alias, avatar, pin });
      if (checked.error) return setInfo({ tone: 'error', text: checked.error });
      return run(
        () => api.addStudent(classroomId, checked.value),
        (s) => rosterMessages.added(s.alias || checked.value.alias),
      );
    }
    if (mode === 'edit') {
      const patch = buildEditPatch(student, { alias, avatar });
      if (patch.error) return setInfo({ tone: 'error', text: patch.error });
      if (patch.unchanged) return setInfo({ tone: 'error', text: '바뀐 내용이 없습니다.' });
      return run(
        () => api.updateStudent(student.id, patch.body),
        (s) => rosterMessages.edited(s.alias || alias),
      );
    }
    const patch = buildPinPatch(pin);
    if (patch.error) return setInfo({ tone: 'error', text: patch.error });
    return run(
      () => api.updateStudent(student.id, patch.body),
      (s) => rosterMessages.pinSet(s.alias || student.alias),
    );
  };

  const clearPin = () =>
    run(
      () => api.updateStudent(student.id, { ...CLEAR_PIN_BODY }),
      (s) => rosterMessages.pinCleared(s.alias || student.alias),
    );

  const title = mode === 'add' ? '학생 추가' : mode === 'edit' ? '학생 정보 고치기' : 'PIN 관리';
  const description =
    mode === 'add'
      ? '가명과 그림을 고르면 학급에 학생이 생깁니다.'
      : mode === 'edit'
        ? '가명과 그림을 바꿉니다. 기록과 받은 활동은 그대로입니다.'
        : `${student.alias} 학생이 들어갈 때 누르는 숫자 4자리입니다.`;

  const footer = confirmClear ? null : (
    <div className="ta-stu-drawer-actions">
      <button type="submit" form={FORM_ID} className="ta-btn ta-btn-primary" aria-disabled={busy}>
        {mode === 'add' ? <Plus size={18} aria-hidden="true" /> : mode === 'pin' ? <KeyRound size={18} aria-hidden="true" /> : <Save size={18} aria-hidden="true" />}
        {busy ? '저장하는 중' : mode === 'add' ? '추가하기' : mode === 'pin' ? (student.hasPin ? 'PIN 바꾸기' : 'PIN 정하기') : '저장하기'}
      </button>
      <button type="button" className="ta-btn ta-btn-secondary" onClick={onClose}>
        닫기
      </button>
    </div>
  );

  return (
    <SlideDrawer
      open
      onClose={onClose}
      title={title}
      description={description}
      footer={footer}
      testId={`student-drawer-${mode}`}
      initialFocusRef={mode === 'pin' ? undefined : aliasRef}
      className="ta-stu-drawer"
    >
      <form id={FORM_ID} className="ta-stu-drawer-form" onSubmit={submit} noValidate aria-label={title}>
        {mode !== 'pin' && (
          <div className="ta-field">
            <label className="ta-field-label" htmlFor="ta-stu-alias">
              가명({ALIAS_MAX}자까지)
            </label>
            <input
              id="ta-stu-alias"
              ref={aliasRef}
              className="ta-input"
              value={alias}
              maxLength={ALIAS_MAX}
              autoComplete="off"
              onChange={(e) => setAlias(e.target.value)}
            />
          </div>
        )}

        {mode !== 'pin' && <AvatarPicker value={avatar} onChange={setAvatar} name="ta-stu-avatar" />}

        {mode === 'add' && (
          <div className="ta-field">
            <span className="ta-field-label" id="ta-stu-pin-label">
              PIN(숫자 4자리, 비워 두어도 됩니다)
            </span>
            <PinField value={pin} onChange={setPin} label="PIN" idPrefix="ta-stu-add-pin" />
          </div>
        )}

        {mode === 'pin' && (
          <>
            <div className="ta-stu-pin-who">
              <StudentAvatar id={student.avatar} size={56} />
              <div>
                <strong>{student.alias}</strong>
                <StatusBadge tone={student.hasPin ? 'leaf' : 'neutral'} size="sm">
                  {student.hasPin ? 'PIN 있음' : 'PIN 없음'}
                </StatusBadge>
              </div>
            </div>
            <div className="ta-field">
              <span className="ta-field-label">{student.hasPin ? '새 PIN' : 'PIN'}</span>
              <PinField value={pin} onChange={setPin} label="새 PIN" idPrefix="ta-stu-pin-set" autoFocus />
              <p className="ta-stu-hint">{PIN_HELP}</p>
            </div>
            {student.hasPin && (
              <div className="ta-stu-clear">
                {!confirmClear ? (
                  <button
                    type="button"
                    className="ta-btn ta-btn-secondary"
                    onClick={() => {
                      setInfo(null);
                      setConfirmClear(true);
                    }}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                    PIN 해제
                  </button>
                ) : (
                  <div className="ta-stu-confirm" role="group" aria-label="PIN 해제 확인">
                    <p>{PIN_CLEAR_CONFIRM}</p>
                    <div className="ta-stu-form-actions">
                      <button type="button" className="ta-btn ta-btn-ink" onClick={clearPin} aria-disabled={busy}>
                        해제하기
                      </button>
                      <button type="button" className="ta-btn ta-btn-secondary" onClick={() => setConfirmClear(false)}>
                        취소
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <Notice info={info} />
      </form>
    </SlideDrawer>
  );
}
