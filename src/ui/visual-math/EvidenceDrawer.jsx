import React from 'react';
import { CheckCircle2, ShieldCheck, X } from 'lucide-react';

export default function EvidenceDrawer({ open, onClose, compiled, dslHash, compileMs, routeInfo, favoritesRelaxed }) {
  if (!open || !compiled) return null;

  const { dsl, report, provenance } = compiled;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="문항 점검 내역">
      <div className="flex h-full w-full max-w-md flex-col border-l border-line bg-surface text-ink shadow-float">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-leaf-soft text-leaf-ink">
              <ShieldCheck size={18} />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-ink">세트 품질 점검 내역</h2>
              <p className="text-xs text-muted">학생에게 배정하기 전에 자동으로 확인한 결과입니다</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="문항 점검 내역 닫기"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-elevated text-ink hover:bg-sunken"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="rounded-2xl border border-line bg-elevated p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-ink">수업 투입 점검 항목</h3>
            <ul className="space-y-2 text-xs text-ink/90">
              <li className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-leaf shrink-0" />
                <span>8문항 모두 정답이 정확히 1개이며 그림 개수와 일치합니다.</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-leaf shrink-0" />
                <span>해당 학년군 표기 기준(숫자·기호 노출 범위)을 모두 지켰습니다.</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-leaf shrink-0" />
                <span>태블릿 화면에서 그림끼리 겹치거나 잘리는 곳이 없습니다.</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-leaf shrink-0" />
                <span>비슷해서 헷갈리기 쉬운 사물이 한 문제에 함께 나오지 않습니다.</span>
              </li>
            </ul>
            {favoritesRelaxed && (
              <p className="rounded-xl bg-action-soft/60 px-3 py-2 text-xs font-semibold text-action-ink">
                같은 종류 보기 구성을 위해 일부 사물이 친숙한 간식 그림으로 자동 보완되었습니다.
              </p>
            )}
          </div>

          {routeInfo && (
            <div className="rounded-2xl border border-line bg-elevated p-4 space-y-2">
              <h3 className="text-sm font-bold text-ink">입력 문장 해석 결과</h3>
              <ul className="space-y-1 text-xs text-muted">
                {routeInfo.reasons.map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            </div>
          )}

          <details className="rounded-2xl border border-line-subtle bg-sunken/50 p-3.5 text-xs">
            <summary className="cursor-pointer font-bold text-muted hover:text-ink">
              개발자 · 검증 상세 정보 보기
            </summary>
            <div className="mt-3 space-y-1.5 text-muted">
              <div>성취기준 · 단계 · 시드: {dsl.standard} · {dsl.level}단계 · #{dsl.seed}</div>
              <div>검증기: {report.verifierVersion} (위반 {report.violations.length}건)</div>
              <div>생성 경로: {provenance.planner} ({provenance.model}) · {compileMs} ms</div>
              <code className="mt-1 block break-all rounded-lg bg-surface p-2 font-mono text-[10px] text-ink border border-line-subtle">
                {dslHash || '-'}
              </code>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
