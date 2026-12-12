// 칠판 입장 보드: 교실 TV·프로젝터에 크게 띄우는 전체 화면. 학급 코드(아주 크게), QR, 입장 안내, 학급 학생 그림 카드.
// 타이머·카운트다운·순위는 없다. Esc 로 닫고, Tab 은 보드 안에서만 돈다. 브라우저 전체 화면 전환은 지원하는 브라우저에서만 보인다.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Maximize2, Minimize2, Sprout, X } from 'lucide-react';
import * as api from '../api.js';
import { studentEntryUrl } from '../labels.js';
import StudentAvatar from '../../student/avatars.jsx';
import { codeChars } from './boardLogic.js';
import './live.css';

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useQr(url, open) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let live = true;
    if (open && url) {
      QRCode.toDataURL(url, { margin: 1, width: 800, errorCorrectionLevel: 'M', color: { dark: '#1d2b24', light: '#ffffff' } })
        .then((data) => live && setSrc(data))
        .catch(() => live && setSrc(null));
    } else {
      setSrc(null);
    }
    return () => {
      live = false;
    };
  }, [open, url]);
  return src;
}

export default function ClassroomJoinBoardModal({ open, classroom, onClose }) {
  const rootRef = useRef(null);
  const closeRef = useRef(null);
  const returnRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [students, setStudents] = useState({ status: 'loading', list: [], message: '' });
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);

  const url = classroom?.joinCode ? studentEntryUrl(classroom.joinCode, window.location.href) : null;
  const qr = useQr(url, open);
  const chars = codeChars(classroom?.joinCode);

  // 열릴 때 학급 학생(활성만) 읽기
  useEffect(() => {
    if (!open || !classroom?.id) return undefined;
    let live = true;
    setStudents({ status: 'loading', list: [], message: '' });
    api
      .listStudents(classroom.id)
      .then((list) => live && setStudents({ status: 'ok', list: (list || []).filter((s) => s.active !== false), message: '' }))
      .catch((e) => live && setStudents({ status: 'error', list: [], message: e.message }));
    return () => {
      live = false;
    };
  }, [open, classroom?.id]);

  // 포커스·스크롤 잠금·키 처리
  useEffect(() => {
    if (!open) return undefined;
    returnRef.current = document.activeElement;
    setCanFullscreen(Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const raf = requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab') return;
      const root = rootRef.current;
      if (!root) return;
      const list = Array.from(root.querySelectorAll(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (!root.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      document.body.style.overflow = prevOverflow;
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      const back = returnRef.current;
      if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
    };
  }, [open]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen();
    } catch {
      // 브라우저가 거절하면 지금 화면 그대로 둔다.
    }
  };

  if (!open || !classroom) return null;

  return createPortal(
    <div ref={rootRef} className="tb-root" role="dialog" aria-modal="true" aria-labelledby="tb-title" data-testid="join-board">
      <header className="tb-top">
        <div className="tb-brand">
          <span className="tb-brand-mark" aria-hidden="true">
            <Sprout size={22} strokeWidth={2.4} />
          </span>
          <h2 id="tb-title" className="tb-title">
            {classroom.name}
            <span className="tb-title-sub"> 학생 입장</span>
          </h2>
        </div>
        <div className="tb-actions">
          {canFullscreen && (
            <button type="button" className="tb-btn" onClick={toggleFullscreen} data-testid="board-fullscreen">
              {fullscreen ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}
              <span>{fullscreen ? '전체 화면 끝내기' : '전체 화면으로 보기'}</span>
            </button>
          )}
          <button type="button" ref={closeRef} className="tb-btn tb-btn-close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
            <span>닫기</span>
          </button>
        </div>
      </header>

      <div className="tb-body">
        <section className="tb-hero" aria-label="입장 방법">
          <div className="tb-code-col">
            <p className="tb-lead">학급 코드</p>
            <div className="tb-code ta-num" role="img" aria-label={`학급 코드 ${chars.join(' ')}`} data-testid="board-code">
              {chars.map((c, i) => (
                <span key={i} className="tb-char" aria-hidden="true">
                  {c}
                </span>
              ))}
            </div>
            <ol className="tb-steps">
              <li>
                <span className="tb-step-no ta-num" aria-hidden="true">
                  1
                </span>
                태블릿에서 늘봄 학생 앱을 엽니다
              </li>
              <li>
                <span className="tb-step-no ta-num" aria-hidden="true">
                  2
                </span>
                코드를 입력하거나 QR을 찍습니다
              </li>
              <li>
                <span className="tb-step-no ta-num" aria-hidden="true">
                  3
                </span>
                내 그림을 누릅니다
              </li>
            </ol>
          </div>
          <div className="tb-qr-col">
            <div className="tb-qr">
              {qr ? (
                <img src={qr} alt="학생 입장 QR 코드" data-testid="board-qr" />
              ) : (
                <span className="tb-qr-wait">QR 코드를 만드는 중입니다</span>
              )}
            </div>
            <p className="tb-qr-note">태블릿 카메라로 찍으면 코드를 치지 않고 바로 들어옵니다</p>
          </div>
        </section>

        <section className="tb-roster" aria-labelledby="tb-roster-h">
          <h3 id="tb-roster-h" className="tb-roster-h">
            우리 반 친구들
          </h3>
          {students.status === 'loading' && <p className="tb-roster-msg">친구들을 불러오는 중입니다</p>}
          {students.status === 'error' && <p className="tb-roster-msg">학생 목록을 불러오지 못했습니다. {students.message}</p>}
          {students.status === 'ok' && students.list.length === 0 && (
            <p className="tb-roster-msg">아직 학생이 없습니다. 학생 탭에서 추가하면 여기에 나타납니다.</p>
          )}
          {students.list.length > 0 && (
            <ul className="tb-cards">
              {students.list.map((s) => (
                <li key={s.id} className="tb-card" data-testid="board-student">
                  <StudentAvatar id={s.avatar} size={72} />
                  <span className="tb-card-name">{s.alias}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>,
    document.body,
  );
}
