// A4 종이 한 장씩: 기초 수학 학습지 · 생활·안전 그림 활동지 · 관찰·IEP 기초 기록 · 학생 로그인 카드.
// 화면에서는 폭에 맞게 줄여 보이고(PageFrame), 인쇄할 때는 print.css 가 줄이기를 풀어 실제 A4 에 놓입니다.
// 안쪽 크기는 mm 로 정합니다(여백 12mm 는 화면에서 padding, 인쇄에서 @page).
import React from 'react';
import ItemPicture from '../../ui/picture/ItemPicture.jsx';
import SafetyPicture from '../../ui/picture/SafetyPicture.jsx';
import StudentAvatar from '../../student/avatars.jsx';
import { itemSetName } from '../labels.js';
import FitFrame from './FitFrame.jsx';
import { equationTokens, blankChoices } from '../activities/itemShape.js';
import {
  CARD_PIN_BADGE,
  CARD_PIN_NOTE,
  CARD_SCAN_SENTENCE,
  MEDIUM_LABEL,
  SAFETY_SHEET_GUIDE,
  SUMMARY_COLUMNS,
  SUMMARY_FOOT,
  SUMMARY_TITLE,
  rangeText,
  sessionStampText,
  totalsText,
} from './printLogic.js';

// 96dpi 에서 A4 = 794 × 1123 px.
const A4_W = 794;
const A4_H = 1123;

/** 종이 한 장 틀: 화면에서는 줄여서, 인쇄에서는 그대로. */
export function PageFrame({ children, label }) {
  return (
    <div className="ta-print-page">
      <FitFrame width={A4_W} height={A4_H} className="ta-print-fit" innerClassName="ta-print-fit-inner">
        <div className="ta-print-sheet" data-testid="print-sheet" role="group" aria-label={label}>
          {children}
        </div>
      </FitFrame>
    </div>
  );
}

function SheetHead({ title, sub, pageNo, pageCount, first = true, withDate = true }) {
  return (
    <header className={`ta-print-ws-head${first ? '' : ' is-small'}`}>
      <div className="ta-print-ws-titles">
        <h2 className="ta-print-ws-title">{title}</h2>
        {first && sub && <p className="ta-print-ws-sub">{sub}</p>}
      </div>
      <div className="ta-print-ws-fields">
        <span className="ta-print-field">
          이름 <i className="ta-print-line is-wide" />
        </span>
        {first && withDate && (
          <span className="ta-print-field">
            날짜 <i className="ta-print-line" />월 <i className="ta-print-line" />일
          </span>
        )}
        {pageCount > 1 && (
          <span className="ta-print-pageno ta-num">
            {pageNo} / {pageCount}쪽
          </span>
        )}
      </div>
    </header>
  );
}

// ---------- ① 기초 수학 학습지 ----------

function MathPicture({ item }) {
  const pic = item.picture || {};
  // 묶음이 하나도 잘리지 않게 그림의 자연 폭(최대 약 440px)보다 넓은 틀에 그린 뒤 줄입니다.
  const compact = (pic.pic === 'row' || pic.pic === 'week') && pic.groupCount >= 4;
  return (
    <FitFrame width={460} maxHeight={168}>
      <div className="ta-print-pic-frame">
        <ItemPicture
          pic={pic.pic}
          obj={pic.obj}
          perGroup={pic.perGroup}
          groupCount={pic.groupCount}
          handle={pic.handle}
          size={compact ? 'sm' : 'md'}
        />
      </div>
    </FitFrame>
  );
}

function Question({ item }) {
  const tokens = equationTokens(item);
  return (
    <section className="ta-print-q" data-testid="print-question" data-item-label={item.label}>
      <header className="ta-print-q-head">
        <span className="ta-print-q-no">{item.label}</span>
        <p className="ta-print-q-text">{item.text}</p>
      </header>
      <div className="ta-print-q-body">
        <div className="ta-print-q-pic">
          <MathPicture item={item} />
        </div>
        <div className="ta-print-q-side">
          <p className={`ta-print-eq ta-num${tokens.length > 8 ? ' is-compact' : ''}`}>
            {tokens.map((t, i) =>
              t.type === 'blank' ? (
                <span key={i} className="ta-print-box" />
              ) : (
                <span key={i} className={`ta-print-eq-${t.type}`}>
                  {t.value}
                </span>
              ),
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

export function WorksheetSheet({ set, unitTitle, items, pageNo, pageCount }) {
  return (
    <>
      <SheetHead
        title={itemSetName(set)}
        sub={unitTitle}
        pageNo={pageNo}
        pageCount={pageCount}
        first={pageNo === 1}
      />
      <div className="ta-print-q-grid">
        {items.map((it) => (
          <Question key={it.itemId} item={it} />
        ))}
      </div>
    </>
  );
}

// ---------- ② 생활·안전 그림 활동지 ----------

function SafetyQuestion({ item }) {
  const pic = item.picture || {};
  const options = blankChoices(item)[0]?.options || [];
  return (
    <section className="ta-print-sq" data-testid="print-question" data-item-label={item.label}>
      <header className="ta-print-q-head">
        <span className="ta-print-q-no">{item.label}</span>
        <p className="ta-print-q-text is-large">{item.text}</p>
      </header>
      <div className="ta-print-sq-body">
        <div className="ta-print-q-pic ta-print-sq-pic">
          <FitFrame width={560} height={260}>
            <div className="ta-print-pic-frame is-safety">
              <SafetyPicture imageTag={pic.obj} factId={item.factId} role={item.role} />
            </div>
          </FitFrame>
        </div>
        <ol className="ta-print-sq-opts">
          {options.map((o) => (
            <li key={o.value}>
              <span className="ta-print-circle" aria-hidden="true" />
              <span className="ta-print-opt-mark">{o.mark}</span>
              <span>{o.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function SafetySheet({ set, title, items, pageNo, pageCount }) {
  return (
    <>
      <SheetHead title={title || itemSetName(set)} sub={SAFETY_SHEET_GUIDE} pageNo={pageNo} pageCount={pageCount} first={pageNo === 1} />
      <div className="ta-print-sq-grid">
        {items.map((it) => (
          <SafetyQuestion key={it.itemId} item={it} />
        ))}
      </div>
    </>
  );
}

// ---------- ③ 관찰·IEP 기초 기록 ----------

export function SummarySheet({ student, classroomName, range, today, page, pageNo, pageCount }) {
  return (
    <div className="ta-print-sum">
      <header className={`ta-print-sum-head${page.first ? '' : ' is-small'}`}>
        {page.first && student?.avatar && (
          <span className="ta-print-sum-avatar">
            <StudentAvatar id={student.avatar} size={60} />
          </span>
        )}
        <div className="ta-print-sum-titles">
          <h2 className="ta-print-sum-title">{SUMMARY_TITLE}</h2>
          <dl className="ta-print-sum-facts">
            <div>
              <dt>학생</dt>
              <dd>{student?.alias}</dd>
            </div>
            <div>
              <dt>기간</dt>
              <dd className="ta-num">{rangeText(range)}</dd>
            </div>
            {page.first && (
              <>
                <div>
                  <dt>학급</dt>
                  <dd>{classroomName}</dd>
                </div>
                <div>
                  <dt>만든 날</dt>
                  <dd className="ta-num">{today}</dd>
                </div>
              </>
            )}
          </dl>
        </div>
        {pageCount > 1 && (
          <span className="ta-print-pageno ta-num">
            {pageNo} / {pageCount}쪽
          </span>
        )}
      </header>

      {page.rows.length > 0 && (
        <table className="ta-print-sum-table" data-testid="summary-activities">
          <thead>
            <tr>
              {SUMMARY_COLUMNS.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {page.rows.map((r) => (
              <tr key={r.assignmentId}>
                <th scope="row">{r.name}</th>
                <td className="ta-num">
                  <strong>{r.sessionCount}회</strong>
                  {r.sessionCount > 0 && (
                    <span className="ta-print-sum-sub">
                      {MEDIUM_LABEL.WEB} {r.webCount} · {MEDIUM_LABEL.PAPER} {r.paperCount}
                    </span>
                  )}
                </td>
                <td>
                  {r.points.length === 0 ? (
                    <span className="ta-print-sum-none">이 기간에 마친 회차가 없습니다</span>
                  ) : (
                    <>
                      <ul className="ta-print-sum-points">
                        {r.points.map((p) => (
                          <li key={p.sessionId} className="ta-num">
                            {sessionStampText(p)}
                          </li>
                        ))}
                      </ul>
                      <p className="ta-print-sum-total ta-num">
                        합계 {totalsText(r.totals)}
                        {r.change && <span> · {r.change}</span>}
                      </p>
                    </>
                  )}
                </td>
                <td>
                  {r.criterionText ? (
                    <>
                      <span className="ta-print-sum-sub is-first">{r.criterionText}</span>
                      <span>{r.statusText}</span>
                    </>
                  ) : (
                    <span className="ta-print-sum-none">기준을 정하지 않았습니다</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {page.notes.length > 0 && (
        <section className="ta-print-sum-notes" data-testid="summary-notes">
          <h3 className="ta-print-sum-h">관찰 메모</h3>
          <table className="ta-print-sum-table is-notes">
            <thead>
              <tr>
                <th scope="col">날짜</th>
                <th scope="col">문항</th>
                <th scope="col">메모</th>
              </tr>
            </thead>
            <tbody>
              {page.notes.map((n) => (
                <tr key={n.id}>
                  <td className="ta-num">{n.dayLabel}</td>
                  <td>{n.itemLabel || '-'}</td>
                  <td>{n.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {pageNo === pageCount && (
        <footer className="ta-print-sum-foot">
          <p>{SUMMARY_FOOT}</p>
          <p className="ta-print-sum-sign">
            확인한 선생님 <i className="ta-print-line is-wide" /> (서명)
          </p>
        </footer>
      )}
    </div>
  );
}

// ---------- ④ 학생 로그인 카드(명찰 85×54mm) ----------

function LoginCard({ student, classroom, qr }) {
  return (
    <article className="ta-print-card" data-testid="print-card" data-student-id={student.id}>
      <div className="ta-print-card-who">
        <span className="ta-print-card-avatar">
          <StudentAvatar id={student.avatar} size={66} />
        </span>
        <div className="ta-print-card-names">
          <strong className="ta-print-card-alias">{student.alias}</strong>
          <span className="ta-print-card-classname">{classroom.name}</span>
          <span className="ta-print-card-code">
            학급 코드 <strong className="ta-num">{classroom.joinCode}</strong>
          </span>
        </div>
      </div>
      <div className="ta-print-card-qr">
        <img src={qr} alt={`${student.alias} 로그인 QR 코드`} />
      </div>
      <div className="ta-print-card-pin" data-testid="card-pin">
        <span className="ta-print-card-pinbadge">{CARD_PIN_BADGE[student.hasPin === true]}</span>
        {student.hasPin === true ? (
          <>
            <span className="ta-print-pinboxes" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <span className="ta-print-card-pinnote">{CARD_PIN_NOTE}</span>
          </>
        ) : (
          <span className="ta-print-card-pinnote">그림만 누르면 들어갑니다</span>
        )}
      </div>
      <p className="ta-print-card-say">{CARD_SCAN_SENTENCE}</p>
    </article>
  );
}

export function CardSheet({ students, classroom, qr }) {
  return (
    <div className="ta-print-card-grid">
      {students.map((s) => (
        <LoginCard key={s.id} student={s} classroom={classroom} qr={qr} />
      ))}
    </div>
  );
}
