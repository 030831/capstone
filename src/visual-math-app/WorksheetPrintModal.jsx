import React, { useState } from 'react';
import { Check, ClipboardList, Printer, X } from 'lucide-react';
import {
  GENERATIVE_STANDARDS,
  LEVEL_LABELS,
  koreanCountPhrase,
  objectKo,
  objectSrc,
} from './studioData.js';

const STAMP_OPTIONS = [
  { key: '혼', label: '혼자 통과', firstTryOk: true, promptStage: 0, tone: 'border-leaf bg-leaf-soft text-ink' },
  { key: '말', label: '단서 도움', firstTryOk: false, promptStage: 2, tone: 'border-water bg-water-soft text-ink' },
  { key: '시', label: '시범 도움', firstTryOk: false, promptStage: 3, tone: 'border-plum bg-plum-soft text-ink' },
];

export default function WorksheetPrintModal({
  open,
  onClose,
  student,
  request,
  theme,
  compiled,
  onSavePaperSession,
}) {
  const [tab, setTab] = useState('print');
  const [paperStamps, setPaperStamps] = useState(() =>
    Array.from({ length: 8 }, (_, idx) => student.history?.[idx]?.supportStamp || '혼'),
  );
  const [paperMissed, setPaperMissed] = useState(() =>
    Array.from({ length: 8 }, (_, idx) => Boolean(student.history?.[idx]?.errorCode)),
  );
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const stdMeta =
    GENERATIVE_STANDARDS.find((s) => s.code === request.standard) || GENERATIVE_STANDARDS[0];
  const problems = compiled.dsl.problems;

  const handleStampChange = (idx, stampKey) => {
    setPaperStamps((prev) => prev.map((v, i) => (i === idx ? stampKey : v)));
    if (stampKey === '혼') {
      setPaperMissed((prev) => prev.map((v, i) => (i === idx ? false : v)));
    }
  };

  const handleToggleMissed = (idx) => {
    setPaperMissed((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  const handleSubmitPaper = async () => {
    setSaving(true);
    try {
      const records = problems.map((prob, idx) => {
        const stamp = paperStamps[idx] || '혼';
        const missed = paperMissed[idx] || stamp === '시';
        const defaultErr =
          prob.form === 'compare'
            ? 'COMPARE_OTHER_GROUP'
            : prob.form === 'same'
              ? 'OBJECT_SAME_CATEGORY'
              : prob.form === 'exist'
                ? 'QUANTITY_KIND_MIXED'
                : 'COUNT_OFF_BY_ONE';
        const mainGroup = prob.scene?.groups?.[0];
        return {
          problemIndex: idx,
          form: prob.form,
          ask: prob.ask ?? null,
          errorCode: missed ? defaultErr : null,
          promptStage: stamp === '혼' ? 0 : stamp === '시' ? 3 : 2,
          sceneLayout: prob.scene?.layout ?? prob.options[0]?.layout ?? 'single',
          supportStamp: stamp,
          n: mainGroup?.n ?? 5,
          countTaps: null,
        };
      });
      await onSavePaperSession(records);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="A4 시각 활동지 인쇄 및 종이 풀이 기록"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-3xl border border-line bg-surface shadow-float overflow-hidden my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5 bg-elevated">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-extrabold text-ink">
              {student.alias} 맞춤 A4 활동지 · 종이 수업 기록
            </h2>
            <div className="inline-flex rounded-xl border border-line bg-sunken p-0.5 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setTab('print')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                  tab === 'print' ? 'bg-surface text-ink shadow-2xs' : 'text-muted hover:text-ink'
                }`}
              >
                <Printer size={13} />
                <span>A4 활동지 미리보기</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('paper')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                  tab === 'paper' ? 'bg-surface text-ink shadow-2xs' : 'text-muted hover:text-ink'
                }`}
              >
                <ClipboardList size={13} />
                <span>종이 풀이 결과 입력</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {tab === 'print' && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-leaf px-4 py-2 text-xs font-extrabold text-on-accent shadow-sm hover:brightness-105"
              >
                <Printer size={14} />
                <span>A4 인쇄하기</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="모달 닫기"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink hover:bg-sunken"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {tab === 'print' ? (
          <div className="max-h-[76vh] overflow-y-auto p-5 bg-sunken/60">
            <div
              id="vm-print-sheet"
              className="mx-auto max-w-[760px] rounded-2xl border border-line bg-surface p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between border-b-2 border-line pb-3">
                <div>
                  <span className="text-xs font-bold text-muted">
                    늘봄 맞춤형 시각 수학 활동지 · {theme.label}
                  </span>
                  <h3 className="text-lg font-extrabold text-ink mt-0.5">
                    {student.alias} ({student.gradeLabel}) · {stdMeta.easy} ({LEVEL_LABELS[request.level].short})
                  </h3>
                </div>
                <div className="text-right text-xs font-bold text-muted space-y-0.5">
                  <div>날짜: ____월 ____일</div>
                  <div>도움 표시: [ ] 혼자 [ ] 단서 [ ] 시범</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {problems.map((prob, idx) => {
                  const g = prob.scene?.groups?.[0];
                  const count = Math.min(10, g?.n ?? 4);
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-line bg-elevated p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink">
                          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-leaf text-[11px] text-on-accent">
                            {idx + 1}
                          </span>
                          <span>{prob.text}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-1.5 min-h-14 rounded-xl border border-line-subtle bg-sunken/55 p-2">
                        {Array.from({ length: count }, (_, sIdx) => (
                          <img
                            key={sIdx}
                            src={objectSrc(prob.mainObj, sIdx)}
                            alt={objectKo(prob.mainObj)}
                            className="h-9 w-9 object-contain"
                          />
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                        {prob.options.map((opt, oIdx) => {
                          const label =
                            opt.n != null
                              ? `${opt.n} (${koreanCountPhrase(opt.n, opt.obj || prob.mainObj)})`
                              : objectKo(opt.obj || prob.mainObj);
                          return (
                            <div
                              key={oIdx}
                              className="rounded-xl border border-line bg-surface px-2 py-1.5 text-center text-xs font-extrabold text-ink"
                            >
                              ○ {label}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-h-[76vh] overflow-y-auto p-5 space-y-4">
            <p className="text-xs font-semibold text-muted">
              인쇄한 종이 활동지로 수업한 뒤 문항별 도움 수준(혼자·단서·시범)과 첫 시도 오답 여부를 기록하면 처방 엔진과 서버 DB에 즉시 반영됩니다.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {problems.map((prob, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-2 rounded-2xl border border-line bg-elevated p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sunken border border-line text-xs font-extrabold text-ink">
                        {idx + 1}
                      </span>
                      <img
                        src={objectSrc(prob.mainObj, idx)}
                        alt={objectKo(prob.mainObj)}
                        className="h-7 w-7 object-contain shrink-0"
                      />
                      <span className="text-xs font-extrabold text-ink truncate">{prob.text}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleMissed(idx)}
                      className={`shrink-0 rounded-lg border px-2 py-1 text-xs font-bold transition-colors ${
                        paperMissed[idx]
                          ? 'border-action bg-action-soft text-ink'
                          : 'border-line bg-surface text-muted hover:text-ink'
                      }`}
                    >
                      {paperMissed[idx] ? '오답 교정함' : '첫 시도 정답'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {STAMP_OPTIONS.map((opt) => {
                      const active = paperStamps[idx] === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleStampChange(idx, opt.key)}
                          className={`rounded-xl border px-2 py-1.5 text-xs font-extrabold transition-all ${
                            active ? `${opt.tone} border-2` : 'border-line bg-surface text-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-bold text-ink hover:bg-sunken"
              >
                취소
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSubmitPaper}
                className="inline-flex items-center gap-1.5 rounded-xl bg-leaf px-5 py-2.5 text-xs font-extrabold text-on-accent shadow-sm hover:brightness-105 disabled:opacity-50"
              >
                <Check size={14} />
                <span>{saving ? '기록 저장 중...' : '종이 회차 기록 확정 및 처방 갱신'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
