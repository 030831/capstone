import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Compass,
  Printer,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import VisualMathBoard from '../ui/visual-math/VisualMathBoard.jsx';
import {
  CAUSE_LABELS,
  GENERATIVE_STANDARDS,
  LEVEL_LABELS,
  SCENE_THEMES,
  koreanCountPhrase,
  objectKo,
  objectSrc,
  problemSummaryBadge,
} from './studioData.js';

const WIDTH_PCT_CLASSES = [
  'w-0',
  'w-1/8',
  'w-2/8',
  'w-3/8',
  'w-4/8',
  'w-5/8',
  'w-6/8',
  'w-7/8',
  'w-full',
];

const TICK_LEFT_CLASSES = [
  'left-0',
  'left-[12.5%]',
  'left-[25%]',
  'left-[37.5%]',
  'left-[50%]',
  'left-[62.5%]',
  'left-[75%]',
  'left-[87.5%]',
  'left-[calc(100%-2px)]',
];

const CHART_BAR_HEIGHTS = [
  'h-[6px]',
  'h-[11px]',
  'h-[18px]',
  'h-[26px]',
  'h-[34px]',
  'h-[42px]',
  'h-[51px]',
  'h-[59px]',
  'h-[68px]',
];

const GOAL_LINE_BOTTOMS = {
  5: 'bottom-[42px]',
  6: 'bottom-[51px]',
  7: 'bottom-[59px]',
  8: 'bottom-[68px]',
};

const SHORT_ERROR_LABELS = {
  COUNT_OFF_BY_ONE: '1개 오차',
  COUNT_OFF_BY_TWO: '2개 오차',
  COMPARE_OTHER_GROUP: '반대 모음 혼동',
  OBJECT_OTHER_CATEGORY: '분류 혼동',
  OBJECT_SAME_CATEGORY: '유사 모양 혼동',
  SAME_NOT_DIFFERENT: '비교 기준 혼동',
  QUANTITY_KIND_MIXED: '수량 경계 혼동',
};

/**
 * 학생 카드 진행 막대 + 목표 눈금(tick) 통합:
 * 중복 패널 없이 카드 하나에서 현재 자립 성취와 오늘 목표 눈금을 동시에 읽는다.
 */
function MasteryBarWithGoal({ correctCount = 0, targetCount = 6 }) {
  const safe = Math.min(8, Math.max(0, correctCount));
  const goal = Math.min(8, Math.max(1, targetCount));
  return (
    <div className="mt-2.5 space-y-1">
      <div className="relative h-2 w-full rounded-full bg-sunken" aria-hidden="true">
        <div className={`h-full rounded-full bg-leaf transition-all ${WIDTH_PCT_CLASSES[safe]}`} />
        <span
          title={`오늘 목표 ${goal}/8`}
          className={`absolute -top-1 h-4 w-0.5 rounded-full bg-ink/70 ${TICK_LEFT_CLASSES[goal]}`}
        />
      </div>
      <div className="flex items-center justify-between text-[11px] font-semibold text-muted tabular-nums">
        <span>직전 {safe}/8</span>
        <span>목표 {goal}/8</span>
      </div>
    </div>
  );
}

/**
 * 현재 미리보기 문항의 실제 오답 선택지 예상 착각 경로 한 줄 요약 (무대와 8문항 목록 사이 데이터 밀도 연결)
 */
function DistractorPathStrip({ problem }) {
  if (!problem) return null;
  const distractors = problem.options
    .map((opt, idx) => {
      if (idx === problem.answer) return null;
      const code = problem.errorCodes?.[idx] || 'COUNT_OFF_BY_ONE';
      const label =
        opt.n != null
          ? `${opt.n} (${koreanCountPhrase(opt.n, opt.obj || problem.mainObj)})`
          : objectKo(opt.obj || problem.mainObj);
      return `${label} → ${SHORT_ERROR_LABELS[code] || '재검토 단서'}`;
    })
    .filter(Boolean);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-subtle bg-sunken/45 px-3.5 py-2 text-xs">
      <span className="inline-flex items-center gap-1.5 font-extrabold text-ink">
        <Compass size={13} className="text-leaf" />
        <span>이 문항 오답 예상 경로</span>
      </span>
      <span className="font-semibold text-muted">
        {distractors.join('  ·  ')} 선택 시 5칸 정렬·번호 단서 자동 점등
      </span>
    </div>
  );
}

function ProblemPreviewCard({ prob, historyRec, isPrescriptionApplied, idx, active, onSelect }) {
  const mainGroup = prob.scene?.groups?.[0] ?? null;
  const stamp = historyRec?.supportStamp ?? '혼';
  const supportShort = stamp === '혼' ? '혼자' : stamp === '시' ? '시범' : '단서';

  const needsFrame = mainGroup?.layout === 'scatter' && stamp !== '혼';
  const layoutText =
    isPrescriptionApplied && mainGroup?.layout === 'frame10'
      ? '10칸 틀 전환'
      : mainGroup?.layout === 'frame10'
        ? '10칸 틀'
        : mainGroup?.layout === 'frame5'
          ? '5칸 틀'
          : needsFrame
            ? '틀 권장'
            : '자유 배치';

  const indicatorColor =
    isPrescriptionApplied && mainGroup?.layout === 'frame10'
      ? 'bg-leaf'
      : needsFrame
        ? 'bg-warn-bar'
        : 'bg-leaf/65';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all ${
        active
          ? 'border-leaf bg-elevated shadow-sm ring-2 ring-leaf/20'
          : 'border-line bg-surface hover:border-line-strong hover:bg-elevated'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span aria-hidden="true" className={`h-7 w-1 shrink-0 rounded-full ${indicatorColor}`} />

        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[13px] font-extrabold tabular-nums ${
            active ? 'bg-leaf text-on-accent' : 'bg-sunken text-ink'
          }`}
        >
          {idx + 1}
        </span>

        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sunken/70 p-1">
          <img
            src={objectSrc(prob.mainObj, idx)}
            alt={objectKo(prob.mainObj)}
            className="h-7.5 w-7.5 object-contain select-none"
            draggable={false}
          />
        </div>

        <span className="text-[13.5px] font-extrabold text-ink truncate">
          {objectKo(prob.mainObj)} {problemSummaryBadge(prob)}
        </span>
      </div>

      <span
        className={`shrink-0 whitespace-nowrap text-xs font-bold ${
          isPrescriptionApplied && mainGroup?.layout === 'frame10'
            ? 'text-leaf-ink'
            : needsFrame
              ? 'text-warn-ink'
              : 'text-muted'
        }`}
      >
        {layoutText} · {supportShort}
      </span>
    </button>
  );
}

/**
 * 8칸 기준선 · 목표 점선 · 둥근 막대 · 통일된 회차 라벨(1회·2회·3회·4회·다음) · 반투명 점선 예측 막대 차트
 */
function SessionTrajectoryBlock({ student, targetCorrect }) {
  const recent = Array.isArray(student.recentSessions) ? student.recentSessions.slice(-4) : [];
  const safeTarget = Math.min(8, Math.max(5, targetCorrect));
  const goalBottomClass = GOAL_LINE_BOTTOMS[safeTarget] || 'bottom-[51px]';

  return (
    <div className="rounded-2xl border border-line-subtle bg-sunken/45 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-ink">
          <BarChart3 size={14} className="text-leaf" />
          <span>{student.alias} 최근 추이</span>
        </span>
        <div className="flex items-center gap-1.5 text-xs tabular-nums">
          <span className="rounded-md bg-leaf-soft px-1.5 py-0.5 font-extrabold text-leaf-ink">
            목표 {safeTarget}/8
          </span>
          <span className="font-bold text-muted">
            누적 {student.sessionCount ?? recent.length}회
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-line-subtle bg-surface px-3 pt-3 pb-2 space-y-1.5">
        <div className="relative h-[74px] flex items-end justify-around pl-4 pr-1">
          {/* 8/8 상단 기준선 & 4/8 중간 기준선 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[68px] border-t border-line-subtle flex items-center"
          >
            <span className="-mt-2 text-[10px] font-bold text-muted/80 tabular-nums">8</span>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[34px] border-t border-line-subtle/70 flex items-center"
          >
            <span className="-mt-2 text-[10px] font-bold text-muted/80 tabular-nums">4</span>
          </div>

          {/* 목표 점선 (숫자 라벨은 위 헤더 배지로 분리해 막대 숫자와 겹침 0건) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-4 right-1 ${goalBottomClass} border-t border-dashed border-leaf/75 z-10`}
          />

          {recent.map((sess, idx) => {
            const score = Math.min(8, Math.max(0, sess.firstTryCorrect ?? 4));
            const hClass = CHART_BAR_HEIGHTS[score];
            const barTone = score >= safeTarget ? 'bg-leaf' : 'bg-warn-bar';
            return (
              <div
                key={`${sess.sessionId || idx}-${idx}`}
                className="relative z-20 flex flex-col items-center gap-1 w-10"
              >
                <span className="text-[11px] font-extrabold text-ink tabular-nums leading-none">
                  {score}/8
                </span>
                <span className={`w-6 rounded-t-lg ${hClass} ${barTone} transition-all`} />
              </div>
            );
          })}

          {/* 다음 회차 반투명 점선 예측 막대 */}
          <div className="relative z-20 flex flex-col items-center gap-1 w-10">
            <span className="text-[11px] font-extrabold text-leaf-ink tabular-nums leading-none">
              {safeTarget}/8
            </span>
            <span
              className={`w-6 rounded-t-lg border-2 border-dashed border-leaf bg-leaf-soft/55 ${CHART_BAR_HEIGHTS[safeTarget]}`}
            />
          </div>
        </div>

        {/* 통일된 X축 라벨: 1회 · 2회 · 3회 · 4회 · 다음 */}
        <div className="flex items-center justify-around pl-4 pr-1 border-t border-line-subtle pt-1.5 text-[11px] font-bold text-muted tabular-nums">
          {recent.map((_, idx) => (
            <span key={idx} className="w-10 text-center">
              {idx + 1}회
            </span>
          ))}
          <span className="w-10 text-center font-extrabold text-leaf-ink">다음</span>
        </div>
      </div>
    </div>
  );
}

/**
 * 좌측 하단 '반 전체 오늘 수업 준비율' 요약 카드 (원형 링 진행률 + 중복 없는 반 전체 집계, 빈 공간 0)
 */
function ClassroomOverviewCard({ students }) {
  const totalStudents = students.length;
  const totalCorrect = students.reduce(
    (acc, st) => acc + (st.cachedPrescription?.recordFacts?.firstTryCorrect ?? 0),
    0,
  );
  const totalTarget = students.reduce((acc, st) => {
    const c = st.cachedPrescription?.recordFacts?.firstTryCorrect ?? 0;
    return acc + Math.min(8, Math.max(6, c + 2));
  }, 0);
  const avgCurrent = (totalCorrect / Math.max(1, totalStudents)).toFixed(1);
  const avgTarget = (totalTarget / Math.max(1, totalStudents)).toFixed(1);
  const restructureCount = students.filter(
    (st) => st.cachedPrescription?.recordFacts?.primaryCause !== 'NONE',
  ).length;
  const readyCount = totalStudents - restructureCount;

  return (
    <section className="flex-1 rounded-3xl border border-line bg-surface p-3.5 shadow-sm flex flex-col justify-between gap-2.5">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-extrabold text-ink">반 전체 오늘 수업 요약</h3>
          <span className="text-xs font-semibold text-muted">3교시 맞춤 세트</span>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-line-subtle bg-sunken/40 p-2.5">
          <div
            aria-hidden="true"
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[conic-gradient(var(--accent-primary)_0deg_270deg,var(--border-default)_270deg_360deg)] p-1.5"
          >
            <div className="flex h-full w-full items-center justify-center rounded-full bg-surface text-xs font-extrabold text-ink tabular-nums">
              {totalStudents}명
            </div>
          </div>

          <div className="min-w-0 space-y-0.5">
            <div className="text-[13px] font-extrabold text-ink whitespace-nowrap">
              전원 맞춤 세트 준비 완료
            </div>
            <div className="text-[11.5px] font-semibold text-muted tabular-nums whitespace-nowrap">
              평균 {avgCurrent}/8 → 목표 {avgTarget}/8
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-line-subtle bg-sunken/35 px-2.5 py-1.5">
            <span className="block font-semibold text-muted">비계 조정 권장</span>
            <strong className="mt-0.5 block text-sm font-extrabold text-warn-ink tabular-nums">
              {restructureCount}명
            </strong>
          </div>
          <div className="rounded-xl border border-line-subtle bg-sunken/35 px-2.5 py-1.5">
            <span className="block font-semibold text-muted">다음 단계 확장</span>
            <strong className="mt-0.5 block text-sm font-extrabold text-leaf-ink tabular-nums">
              {readyCount}명
            </strong>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-line-subtle pt-2 text-xs font-semibold text-muted">
        <span>수업 매체 구성</span>
        <span className="font-bold text-ink">태블릿 · A4 인쇄 겸용</span>
      </div>
    </section>
  );
}

export default function TeacherStudioView({
  students,
  activeStudent,
  onSelectStudent,
  request,
  onChangeStandard,
  onChangeLevel,
  onChangeTheme,
  onBumpSeed,
  onApplyNaturalRoute,
  onResetToBaseline,
  activeTheme,
  themeMode,
  compiled,
  previewIndex,
  onChangePreviewIndex,
  prescription,
  onApplyPrescription,
  onStartStudentPlay,
  onOpenEvidence,
  onOpenWorksheetModal,
}) {
  const [configOpen, setConfigOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [nlText, setNlText] = useState('');
  const [recordCopied, setRecordCopied] = useState(false);

  const currentProblem = compiled.dsl.problems[previewIndex] || compiled.dsl.problems[0];
  const currentLayout = compiled.layout[previewIndex] || compiled.layout[0];
  const primaryCauseKey = prescription.recordFacts.primaryCause || 'NONE';
  const causeMeta = CAUSE_LABELS[primaryCauseKey] || CAUSE_LABELS.NONE;
  const currentStdMeta =
    GENERATIVE_STANDARDS.find((s) => s.code === request.standard) || GENERATIVE_STANDARDS[0];
  const nextStdMeta =
    GENERATIVE_STANDARDS.find((s) => s.code === prescription.next.standard) || currentStdMeta;

  const isPrescriptionApplied =
    request.standard === prescription.next.standard &&
    request.level === prescription.next.level &&
    (request.constraints?.nMax ?? null) === (prescription.next.constraints?.nMax ?? null);

  const handleCopyRecord = () => {
    const joined = prescription.sentences.join(' ');
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(joined).catch(() => {});
    }
    setRecordCopied(true);
    setTimeout(() => setRecordCopied(false), 1800);
  };

  const handleNlSubmit = (e) => {
    e.preventDefault();
    if (!nlText.trim()) return;
    onApplyNaturalRoute(nlText.trim());
  };

  const frameAttempts = activeStudent.history.filter(
    (r) => r.sceneLayout === 'frame10' || r.sceneLayout === 'frame5',
  );
  const scatterAttempts = activeStudent.history.filter((r) => r.sceneLayout === 'scatter');
  const frameCorrect = frameAttempts.filter((r) => !r.errorCode).length;
  const scatterCorrect = scatterAttempts.filter((r) => !r.errorCode).length;
  const recentMissed = activeStudent.history.filter((r) => Boolean(r.errorCode)).slice(0, 2);
  const displayMissed =
    recentMissed.length >= 2
      ? recentMissed
      : [
          ...recentMissed,
          ...activeStudent.history.filter((r) => !recentMissed.includes(r)),
        ].slice(0, 2);

  const targetCorrect = Math.min(8, Math.max(6, prescription.recordFacts.firstTryCorrect + 2));

  return (
    <div className="mx-auto max-w-[1420px] px-4 sm:px-6 py-2.5">
      <div className="grid grid-cols-1 md:grid-cols-[264px_minmax(0,1fr)] xl:grid-cols-[272px_minmax(0,1fr)_336px] gap-3.5 items-stretch">
        {/* 좌측 열: 목표 눈금이 통합된 학생 카드 + 원형 진행률 반 전체 요약 카드 */}
        <aside className="flex flex-col gap-3">
          <div className="rounded-3xl border border-line bg-surface p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">우리 반 학생</h2>
              <span className="inline-flex h-6 items-center rounded-full bg-sunken px-2.5 text-xs font-bold text-muted">
                {students.length}명
              </span>
            </div>

            <div className="space-y-2">
              {students.map((st) => {
                const isSelected = st.id === activeStudent.id;
                const stRx = st.cachedPrescription;
                const stCause = CAUSE_LABELS[stRx.recordFacts.primaryCause] || CAUSE_LABELS.NONE;
                const isReady = stCause.tone === 'ready';
                const correctCount = stRx.recordFacts.firstTryCorrect;
                const stTarget = Math.min(8, Math.max(6, correctCount + 2));

                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSelectStudent(st.id)}
                    className={`w-full text-left rounded-2xl border p-2.5 transition-all ${
                      isSelected
                        ? 'border-2 border-leaf bg-elevated shadow-sm'
                        : 'border-line-subtle bg-sunken/30 hover:bg-elevated hover:border-line'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-line-subtle bg-sunken overflow-hidden shrink-0 p-0.5">
                          <img src={st.avatarSrc} alt={st.alias} className="h-full w-full object-contain" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[14px] font-extrabold text-ink">{st.alias}</span>
                            <span className="text-xs font-semibold text-muted">{st.gradeLabel}</span>
                          </div>
                          <span
                            className={`mt-1 inline-flex h-5 items-center rounded-md px-1.5 text-[11px] font-bold ${
                              isReady
                                ? 'bg-sunken text-muted'
                                : 'bg-warn-soft text-warn-ink border border-warn-line'
                            }`}
                          >
                            {stCause.tag}
                          </span>
                        </div>
                      </div>
                      <span className="shrink-0 text-[13px] font-extrabold text-ink tabular-nums">
                        {correctCount}/{stRx.recordFacts.total}
                      </span>
                    </div>

                    <MasteryBarWithGoal correctCount={correctCount} targetCount={stTarget} />
                  </button>
                );
              })}
            </div>
          </div>

          <ClassroomOverviewCard students={students} />
        </aside>

        {/* 중앙 열: justify-between 빈 구멍 제거 → 무대 + 오답 예상 경로 + 세트 8문항이 끊김 없이 연속 배치 */}
        <main className="rounded-3xl border border-line bg-surface p-4 shadow-md flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3 border-b border-line-subtle pb-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-muted">
                <span>{currentStdMeta.band}</span>
                <span>·</span>
                <span>{LEVEL_LABELS[request.level].short}</span>
                {isPrescriptionApplied && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-leaf-ink font-extrabold">
                      <CheckCircle2 size={13} className="text-leaf" />
                      맞춤 처방 세트 적용됨
                    </span>
                  </>
                )}
              </div>
              <h1 className="mt-0.5 text-[22px] font-extrabold tracking-[-0.025em] text-ink leading-tight truncate">
                {activeStudent.alias} 맞춤 세트 · {currentStdMeta.easy}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setConfigOpen((v) => !v)}
                aria-label="세트 구성"
                title="세트 조건 및 학습 목표 편집"
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                  configOpen
                    ? 'border-ink bg-ink text-canvas'
                    : 'border-line bg-sunken/70 text-ink hover:bg-elevated'
                }`}
              >
                <SlidersHorizontal size={15} />
              </button>

              <button
                type="button"
                onClick={onOpenWorksheetModal}
                aria-label="활동지·종이"
                title="A4 활동지 인쇄 및 종이 풀이 결과 입력"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-sunken/70 text-ink hover:bg-elevated transition-colors"
              >
                <Printer size={15} />
              </button>

              <button
                type="button"
                onClick={onStartStudentPlay}
                className="inline-flex h-10 items-center gap-2 rounded-2xl bg-leaf px-4.5 text-[13px] font-extrabold text-on-accent whitespace-nowrap shadow-sm hover:brightness-105 active:scale-[0.99] transition-all"
              >
                <span>태블릿 풀이 시작하기</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>

          {configOpen && (
            <div className="rounded-2xl border border-line bg-sunken/55 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-extrabold text-ink">출제 목표 · 단계 · 관심 테마 조정</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onBumpSeed}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-extrabold text-ink hover:bg-elevated"
                  >
                    <RefreshCw size={12} />
                    <span>새 숫자 조합</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenEvidence}
                    className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-xs font-extrabold text-ink hover:bg-elevated"
                  >
                    품질 점검 내역
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-muted">학습 성취기준</span>
                  <select
                    aria-label="학습 목표 선택"
                    value={request.standard}
                    onChange={(e) => onChangeStandard(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-[13px] font-bold text-ink focus:outline-none focus:border-ink"
                  >
                    {GENERATIVE_STANDARDS.map((std) => (
                      <option key={std.code} value={std.code}>
                        {std.easy} ({std.band} · {std.code})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="block text-xs font-bold text-muted">3단계 시각 비계</span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1 border border-line">
                    {[1, 2, 3].map((lv) => {
                      const active = request.level === lv;
                      return (
                        <button
                          key={lv}
                          type="button"
                          onClick={() => onChangeLevel(lv)}
                          className={`rounded-lg px-2 py-1.5 text-[13px] font-extrabold transition-all ${
                            active
                              ? 'bg-ink text-canvas shadow-2xs'
                              : 'text-muted hover:text-ink hover:bg-sunken/60'
                          }`}
                        >
                          {LEVEL_LABELS[lv].badge}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SCENE_THEMES.map((th) => {
                  const active = th.id === activeTheme.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => onChangeTheme(th)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                        active
                          ? 'border-leaf bg-surface ring-2 ring-leaf/20'
                          : 'border-line-subtle bg-surface/80 hover:bg-surface'
                      }`}
                    >
                      <img
                        src={th.iconSrc}
                        alt={th.label}
                        className="h-7 w-7 object-contain shrink-0 select-none"
                        draggable={false}
                      />
                      <span className="text-[13px] font-extrabold text-ink truncate">{th.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleNlSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={nlText}
                  onChange={(e) => setNlText(e.target.value)}
                  aria-label="수업 상황 문장 입력"
                  className="flex-1 rounded-xl border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-ink focus:outline-none focus:border-ink"
                />
                <button
                  type="submit"
                  className="rounded-xl border border-line bg-elevated px-4 py-2 text-[13px] font-extrabold text-ink hover:bg-sunken"
                >
                  상황 문장 적용
                </button>
              </form>
            </div>
          )}

          <VisualMathBoard
            problem={currentProblem}
            problemLayout={currentLayout}
            standardCode={request.standard}
            level={request.level}
            theme={activeTheme}
            themeMode={themeMode}
            interactive={false}
            compact
          />

          <DistractorPathStrip problem={currentProblem} />

          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className="font-extrabold text-ink">
                세트 8문항 · 현재 {previewIndex + 1}번 미리보기 중
              </span>
              <span className="text-xs font-semibold text-muted">
                {isPrescriptionApplied ? '10칸 틀 전환 완료' : '문항 클릭 시 무대 전환'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-label="세트 8문항 구성">
              {compiled.dsl.problems.map((prob, idx) => (
                <ProblemPreviewCard
                  key={idx}
                  prob={prob}
                  historyRec={activeStudent.history[idx]}
                  isPrescriptionApplied={isPrescriptionApplied}
                  idx={idx}
                  active={idx === previewIndex}
                  onSelect={() => onChangePreviewIndex(idx)}
                />
              ))}
            </div>
          </div>
        </main>

        {/* 우측 열: 다크모드 고대비 코랄 주황 경고 카드 + 기준선·목표 점선 추이 그래프 + 접이식 수업일지 */}
        <aside className="md:col-span-2 xl:col-span-1 flex flex-col gap-3">
          <section className="rounded-3xl border border-line bg-surface p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">오답 원인 · 맞춤 처방</h2>
              <span className="text-xs font-semibold text-muted">직전 8문항</span>
            </div>

            <div className="rounded-2xl border border-warn-line bg-warn-soft p-3 space-y-1">
              <h3 className="text-[14px] font-extrabold text-warn-ink leading-snug">{causeMeta.title}</h3>
              <p className="text-xs text-ink/85 leading-relaxed">{causeMeta.summary}</p>
            </div>

            {frameAttempts.length > 0 && scatterAttempts.length > 0 ? (
              <div className="rounded-2xl border border-line-subtle bg-sunken/45 p-3 space-y-2 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center justify-between font-extrabold text-ink">
                    <span>10칸 틀 배치</span>
                    <span className="tabular-nums">{frameCorrect} / {frameAttempts.length} 정답</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {frameAttempts.map((_, i) => (
                      <span
                        key={i}
                        className={`h-1.5 rounded-full ${i < frameCorrect ? 'bg-leaf' : 'bg-line'}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between font-extrabold text-ink">
                    <span>자유 배치</span>
                    <span className="tabular-nums">{scatterCorrect} / {scatterAttempts.length} 정답</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {scatterAttempts.map((_, i) => (
                      <span
                        key={i}
                        className={`h-1.5 rounded-full ${i < scatterCorrect ? 'bg-leaf' : 'bg-warn-bar'}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-line-subtle bg-sunken/45 p-3 flex items-center justify-between text-xs">
                <span className="font-bold text-muted">첫 시도 자립 해결</span>
                <span className="font-extrabold text-ink tabular-nums">
                  {prescription.recordFacts.firstTryCorrect} / 8 문항
                </span>
              </div>
            )}

            <div className="rounded-2xl bg-sunken/50 p-3 space-y-2">
              <div className="space-y-0.5">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-leaf-ink">
                  <Sparkles size={13} className="text-leaf" />
                  다음 제안 · {nextStdMeta.easy}
                </span>
                <p className="text-[13px] font-extrabold text-ink">{causeMeta.proposal}</p>
              </div>

              {isPrescriptionApplied ? (
                <button
                  type="button"
                  onClick={onResetToBaseline}
                  className="w-full inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-surface px-3 text-xs font-extrabold text-ink hover:bg-elevated transition-colors"
                >
                  <RotateCcw size={13} />
                  <span>이전 배치 조건과 다시 비교</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onApplyPrescription}
                  className="w-full inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-leaf-soft px-3 text-[13px] font-extrabold text-leaf-ink hover:brightness-97 transition-all"
                >
                  <Check size={14} strokeWidth={2.75} />
                  <span>이 제안 적용 ({LEVEL_LABELS[prescription.next.level]?.actionLabel})</span>
                </button>
              )}
            </div>
          </section>

          <section className="flex-1 rounded-3xl border border-line bg-surface p-3.5 shadow-sm flex flex-col justify-between gap-2.5">
            <div className="space-y-2.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-extrabold text-ink">최근 막혔던 문항</h3>
                  <span className="text-xs font-semibold text-muted">클릭 시 무대 표시</span>
                </div>

                <div className="grid grid-cols-1 gap-1.5">
                  {displayMissed.map((rec, i) => {
                    const probIdx = rec.problemIndex ?? i;
                    const prob = compiled.dsl.problems[probIdx] || compiled.dsl.problems[i];
                    const isFocused = previewIndex === probIdx;
                    const objId = prob?.mainObj || 'donut';
                    const correctN = rec.n || 6;
                    const wrongN =
                      rec.errorCode === 'COUNT_OFF_BY_TWO'
                        ? Math.max(1, correctN - 2)
                        : Math.max(1, correctN - 1);
                    const contrastBadge =
                      rec.errorCode === 'COMPARE_OTHER_GROUP'
                        ? '반대쪽 선택'
                        : rec.errorCode
                          ? `정답 ${correctN} · 오답 ${wrongN}`
                          : `정답 ${correctN} 완료`;

                    return (
                      <button
                        key={`${probIdx}-${i}`}
                        type="button"
                        onClick={() => onChangePreviewIndex(probIdx)}
                        className={`flex items-center gap-2.5 rounded-2xl border p-2 text-left transition-all ${
                          isFocused
                            ? 'border-leaf bg-elevated shadow-xs'
                            : 'border-line-subtle bg-sunken/35 hover:border-line hover:bg-elevated'
                        }`}
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-subtle bg-surface p-1">
                          <img
                            src={objectSrc(objId, probIdx)}
                            alt={objectKo(objId)}
                            className="h-9.5 w-9.5 object-contain drop-shadow-2xs"
                            draggable={false}
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[13px] font-extrabold text-ink truncate">
                              {probIdx + 1}번 · {objectKo(objId)} {rec.form === 'compare' ? '수량 비교' : '세기'}
                            </span>
                            <span className="shrink-0 rounded-md border border-warn-line bg-warn-soft px-1.5 py-0.5 text-[11px] font-extrabold text-warn-ink tabular-nums">
                              {contrastBadge}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-muted truncate">
                            {rec.errorCode === 'COMPARE_OTHER_GROUP'
                              ? '일대일 짝짓기 비교 단서 권장'
                              : rec.errorCode
                                ? `오늘 세트 ${probIdx + 1}번과 연결 · 10칸 틀 권장`
                                : '단서 확인 후 스스로 정답 완료'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <SessionTrajectoryBlock
                student={activeStudent}
                targetCorrect={targetCorrect}
              />
            </div>

            <div className="border-t border-line-subtle pt-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setRecordOpen((v) => !v)}
                  aria-expanded={recordOpen}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink hover:text-leaf-ink transition-colors"
                >
                  {recordOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  <span>수업일지 초안 {recordOpen ? '접기' : '펼치기'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyRecord}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-sunken px-2.5 text-xs font-bold text-ink hover:bg-elevated transition-colors"
                >
                  {recordCopied ? <Check size={12} className="text-leaf" /> : <ClipboardCheck size={12} />}
                  <span>{recordCopied ? '복사됨' : '일지 복사'}</span>
                </button>
              </div>

              {recordOpen && (
                <div className="rounded-xl border border-line-subtle bg-sunken/50 p-2.5 space-y-1 text-xs font-medium text-ink/85 leading-relaxed">
                  {prescription.sentences.map((sentence, idx) => (
                    <p key={idx}>{sentence}</p>
                  ))}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
