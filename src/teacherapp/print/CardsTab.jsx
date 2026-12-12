// ④ 학생 로그인 카드: 학생마다 명찰 크기(85×54mm) 카드, A4 한 장에 10장. 코팅해 쓸 수 있도록 카드마다 안쪽 여백과 절취선이 있습니다.
// QR 은 학급 입장 주소(학급 코드가 들어 있음) 하나를 모든 카드에 씁니다(학생 앱에는 학생 한 명으로 바로 가는 주소가 없습니다).
// PIN 숫자는 서버에 해시만 있어 인쇄하지 않고, "PIN 있음"과 칸만 둡니다.
import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { studentEntryUrl } from '../labels.js';
import { CardSheet, PageFrame } from './Sheets.jsx';
import { EmptyBox, ErrorBox, Loading } from './common.jsx';
import { CARD_LAMINATE_HINT, cardCountText, cardPages } from './printLogic.js';

export default function CardsTab({ classroom, students, onPrintable }) {
  const [qr, setQr] = useState({ status: 'loading' });
  const pages = useMemo(() => cardPages(students), [students]);
  const count = pages.reduce((n, p) => n + p.length, 0);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setQr({ status: 'loading' });
    const url = studentEntryUrl(classroom.joinCode, window.location.href);
    QRCode.toDataURL(url, {
      margin: 1,
      width: 360,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((src) => alive && setQr({ status: 'ok', src, url }))
      .catch(() => alive && setQr({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, [classroom.joinCode, attempt]);

  const ready = count > 0 && qr.status === 'ok';
  useEffect(() => {
    onPrintable(ready);
    return () => onPrintable(false);
  }, [ready, onPrintable]);

  if (count === 0) {
    return (
      <EmptyBox illustration="students" linkHref="#/students" linkText="학생 추가하러 가기">
        아직 학생이 없습니다. 학생을 추가하면 로그인 카드를 인쇄할 수 있습니다.
      </EmptyBox>
    );
  }

  return (
    <>
      <div className="ta-print-controls">
        <p className="ta-print-count ta-num">{cardCountText(count)}</p>
        <p className="ta-print-hint">
          QR 코드에는 {classroom.name} 학급의 입장 주소가 들어 있어 비추면 학생 고르기 화면이 열립니다. {CARD_LAMINATE_HINT}
        </p>
      </div>
      {qr.status === 'loading' && <Loading text="QR 코드를 만드는 중입니다." />}
      {qr.status === 'error' && (
        <ErrorBox
          message="QR 코드를 만들지 못했습니다. 입장 주소가 너무 길거나 브라우저가 지원하지 않는 경우입니다. 다시 시도해 보세요."
          onRetry={() => setAttempt((n) => n + 1)}
        />
      )}
      {qr.status === 'ok' && (
        <div className="ta-print-stage">
          {pages.map((group, i) => (
            <PageFrame key={i} label={`학생 로그인 카드 ${i + 1}쪽`}>
              <CardSheet students={group} classroom={classroom} qr={qr.src} />
            </PageFrame>
          ))}
        </div>
      )}
    </>
  );
}
