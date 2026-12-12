// 학급 설정 대화상자: 학급 이름 바꾸기, 입장 코드 다시 만들기(확인 단계 포함).
// 시연반처럼 서버가 보호하는 학급이면 409 안내 문장을 차분하게 보여 주고 두 버튼을 잠근다.
import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, Lock, X } from 'lucide-react';
import * as api from '../api.js';
import { useToast } from '../../ui/primitives/index.js';
import { PROTECTED_CODE, canRename, protectedMessage } from './boardLogic.js';
import './live.css';

export default function ClassroomSettingsDialog({ open, classroom, onClose, onUpdated }) {
  const ref = useRef(null);
  const toast = useToast();
  const [name, setName] = useState('');
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [rotateBusy, setRotateBusy] = useState(false);
  const [rotateError, setRotateError] = useState('');
  const [locked, setLocked] = useState('');
  const [renameOk, setRenameOk] = useState('');
  const [rotateOk, setRotateOk] = useState('');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (open) {
      setName(classroom?.name ?? '');
      setNameError('');
      setRotateError('');
      setConfirming(false);
      setLocked('');
      setRenameOk('');
      setRotateOk('');
    }
    // 열 때마다 처음 상태로. 학급 정보가 바뀌어도(이름을 저장한 뒤) 입력칸을 되돌리지 않도록 id 만 본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, classroom?.id]);

  const fail = (err, setError) => {
    if (err.kind === 'auth') return;
    if (err.code === PROTECTED_CODE) {
      setLocked(protectedMessage(err.message));
      setConfirming(false);
    } else {
      setError(err.message);
    }
  };

  const rename = async (e) => {
    e.preventDefault();
    if (!canRename(name, classroom?.name) || nameBusy || locked) return;
    setNameBusy(true);
    setNameError('');
    setRenameOk('');
    try {
      const updated = await api.renameClassroom(classroom.id, name.trim());
      onUpdated?.(updated);
      setName(updated.name);
      setRenameOk('학급 이름을 바꿨습니다.');
      toast.show({ tone: 'success', title: '학급 이름을 바꿨습니다', description: updated.name });
    } catch (err) {
      fail(err, setNameError);
    } finally {
      setNameBusy(false);
    }
  };

  const rotate = async () => {
    if (rotateBusy || locked) return;
    setRotateBusy(true);
    setRotateError('');
    setRotateOk('');
    try {
      const updated = await api.rotateJoinCode(classroom.id);
      onUpdated?.(updated);
      setConfirming(false);
      setRotateOk('새 코드로 바꿨습니다. 이전 코드로는 더 이상 들어올 수 없습니다.');
      toast.show({
        tone: 'success',
        title: '입장 코드를 새로 만들었습니다',
        description: `새 코드 ${updated.joinCode}. 이전 코드로는 더 이상 들어올 수 없습니다.`,
      });
    } catch (err) {
      fail(err, setRotateError);
    } finally {
      setRotateBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="ta-dialog tl-settings"
      aria-labelledby="tl-settings-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && classroom && (
        <div>
          <div className="ta-dialog-head">
            <h2 id="tl-settings-title" className="ta-dialog-title">
              학급 설정
            </h2>
            <button type="button" className="ta-icon-btn" onClick={onClose} aria-label="닫기">
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          {locked && (
            <div className="tl-lock-note" role="status" data-testid="settings-protected">
              <Lock size={18} aria-hidden="true" />
              <p>{locked}</p>
            </div>
          )}

          <form className="tl-set-section" onSubmit={rename}>
            <label className="ta-field-label" htmlFor="tl-set-name">
              학급 이름
            </label>
            <div className="tl-set-row">
              <input
                id="tl-set-name"
                className="ta-input"
                value={name}
                maxLength={50}
                onChange={(e) => setName(e.target.value)}
                disabled={Boolean(locked)}
                autoComplete="off"
              />
              <button
                type="submit"
                className="ta-btn ta-btn-primary"
                disabled={!canRename(name, classroom.name) || nameBusy || Boolean(locked)}
                data-testid="settings-rename"
              >
                이름 저장
              </button>
            </div>
            <p className="ta-form-error" role="alert">
              {nameError}
            </p>
            <p className="tl-ok" role="status" data-testid="settings-rename-ok">
              {renameOk}
            </p>
          </form>

          <div className="tl-set-section tl-set-code">
            <p className="ta-field-label">입장 코드</p>
            <div className="tl-set-row">
              <span className="tl-code-now ta-num" data-testid="settings-code">
                {classroom.joinCode}
              </span>
              {!confirming && (
                <button
                  type="button"
                  className="ta-btn ta-btn-secondary"
                  onClick={() => setConfirming(true)}
                  disabled={Boolean(locked)}
                  data-testid="settings-rotate"
                >
                  <KeyRound size={16} aria-hidden="true" />
                  입장 코드 다시 만들기
                </button>
              )}
            </div>
            {confirming && (
              <div className="tl-confirm" role="group" aria-labelledby="tl-confirm-h" data-testid="settings-confirm">
                <p id="tl-confirm-h" className="tl-confirm-title">
                  정말 새 코드로 바꿀까요?
                </p>
                <p className="tl-confirm-text">
                  이전 코드로는 더 이상 들어올 수 없습니다. 이미 인쇄한 입장 카드와 QR 코드도 새 코드로 다시 뽑아야 합니다.
                </p>
                <div className="ta-dialog-actions">
                  <button type="button" className="ta-btn ta-btn-quiet" onClick={() => setConfirming(false)} disabled={rotateBusy}>
                    그대로 두기
                  </button>
                  <button type="button" className="ta-btn ta-btn-ink" onClick={rotate} disabled={rotateBusy} data-testid="settings-rotate-confirm">
                    새 코드 만들기
                  </button>
                </div>
              </div>
            )}
            <p className="ta-form-error" role="alert">
              {rotateError}
            </p>
            <p className="tl-ok" role="status" data-testid="settings-rotate-ok">
              {rotateOk}
            </p>
          </div>

          <div className="ta-dialog-actions">
            <button type="button" className="ta-btn ta-btn-secondary" onClick={onClose}>
              닫기
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
