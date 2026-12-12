import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Hand, Lightbulb, Lock, Moon, RotateCcw, Sun } from 'lucide-react';
import HelpStamp from '../teacherapp/HelpStamp.jsx';
import VisualMathBoard from '../ui/visual-math/VisualMathBoard.jsx';
import {
  LEVEL_LABELS,
  describeWrongChoiceFeedback,
  objectKo,
  objectUnit,
  speakKorean,
  stampFromAttempt,
} from './studioData.js';

function praiseSentence(problem) {
  const ko = objectKo(problem.mainObj);
  const unit = objectUnit(problem.mainObj);
  const ansOpt = problem.options[problem.answer];
  if (ansOpt?.n != null) {
    return `${ko} ${ansOpt.n}${unit} 정답을 스스로 찾았어요!`;
  }
  return `${ko} 문제의 알맞은 그림을 정확히 골랐어요!`;
}

export default function StudentStageView({
  student,
  compiled,
  theme,
  themeMode,
  onToggleTheme,
  onCompleteSessionToTeacher,
  onBackToTeacher,
}) {
  const problems = compiled.dsl.problems;
  const [index, setIndex] = useState(0);
  const [promptStage, setPromptStage] = useState(0);
  const [disabledOptions, setDisabledOptions] = useState([]);
  const [selectedOption, setSelectedOption] = useState(null);
  const [firstErrorCode, setFirstErrorCode] = useState(null);
  const [wrongFeedback, setWrongFeedback] = useState(null);
  const [solved, setSolved] = useState(false);
  const [praise, setPraise] = useState('');
  const [teacherPinModal, setTeacherPinModal] = useState(false);
  const [tappedOrders, setTappedOrders] = useState(
    () => new Map([['main-0', 1], ['main-1', 2]]),
  );
  const [sessionRecords, setSessionRecords] = useState([]);
  const [finished, setFinished] = useState(false);

  const problem = problems[index];
  const problemLayout = compiled.layout[index];

  const handleToggleTap = (slotKey) => {
    setTappedOrders((prev) => {
      const next = new Map(prev);
      if (next.has(slotKey)) {
        next.delete(slotKey);
        let order = 1;
        const reindexed = new Map();
        for (const k of next.keys()) {
          reindexed.set(k, order++);
        }
        return reindexed;
      }
      next.set(slotKey, next.size + 1);
      return next;
    });
  };

  const expectedTapCount = () => {
    const g = problem.scene?.groups?.[0];
    return g?.n ?? 0;
  };

  const handleSelectOption = (optIdx) => {
    if (solved || disabledOptions.includes(optIdx)) return;
    setSelectedOption(optIdx);

    if (optIdx === problem.answer) {
      const msg = praiseSentence(problem);
      setSolved(true);
      setWrongFeedback(null);
      setPraise(msg);
      speakKorean(msg);

      const expected = expectedTapCount();
      const record = {
        problemIndex: index,
        form: problem.form,
        ask: problem.ask,
        errorCode: firstErrorCode,
        promptStage,
        sceneLayout: problem.scene?.layout ?? problem.options[0]?.layout ?? 'single',
        supportStamp: promptStage === 0 ? '혼' : promptStage >= 3 ? '시' : '말',
        n: expected,
        countTaps: tappedOrders.size > 0 && expected > 0 ? { taps: tappedOrders.size, expected } : null,
      };
      setSessionRecords((prev) => [...prev.filter((r) => r.problemIndex !== index), record]);
      return;
    }

    const code = problem.errorCodes?.[optIdx] || 'COUNT_OFF_BY_ONE';
    if (!firstErrorCode) {
      setFirstErrorCode(code);
    }
    const chosenOpt = problem.options?.[optIdx] || null;
    const guide = describeWrongChoiceFeedback(code, problem, chosenOpt);
    setWrongFeedback(guide);

    const nextStage = Math.min(3, Math.max(promptStage + 1, code === 'COUNT_OFF_BY_TWO' ? 2 : 1));
    setPromptStage(nextStage);
    setDisabledOptions((prev) => [...prev, optIdx]);
    setSelectedOption(null);
  };

  const handleRequestHelp = () => {
    if (solved) return;
    setWrongFeedback(null);
    setPromptStage((prev) => Math.min(3, prev + 1));
  };

  const moveNext = () => {
    if (index + 1 >= problems.length) {
      setFinished(true);
      return;
    }
    setIndex((i) => i + 1);
    setPromptStage(0);
    setDisabledOptions([]);
    setSelectedOption(null);
    setFirstErrorCode(null);
    setWrongFeedback(null);
    setSolved(false);
    setPraise('');
    setTappedOrders(new Map());
  };

  if (finished) {
    return (
      <div className="min-h-dvh flex items-center justify-center px-4 py-6 bg-student-canvas font-student">
        <div className="w-full max-w-3xl rounded-3xl border border-line bg-student-surface p-7 shadow-lg text-center space-y-5">
          <img
            src={student.avatarSrc || './art/vm-studio/avatar_minho.webp'}
            alt="늘봄이 칭찬"
            className="mx-auto h-28 w-28 object-contain"
          />
          <div>
            <span className="inline-flex h-7 items-center rounded-full bg-leaf-soft px-3.5 text-xs font-extrabold text-ink">
              8문항 완주 완료 · {LEVEL_LABELS[compiled.dsl.level]?.short}
            </span>
            <h2 className="mt-2 text-2xl font-extrabold text-ink">
              {student.alias} 학생이 끝까지 스스로 문제를 완성했어요!
            </h2>
            <p className="mt-1 text-sm font-semibold text-muted">
              선생님께 완료를 보내면 오늘 풀이 도장과 다음 맞춤 처방이 자동으로 저장됩니다.
            </p>
          </div>

          <div className="flex items-center justify-center gap-2 py-2">
            {sessionRecords.map((rec) => (
              <HelpStamp key={rec.problemIndex} stamp={stampFromAttempt(rec)} size="lg" />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onCompleteSessionToTeacher(sessionRecords)}
              className="inline-flex items-center gap-2 rounded-2xl bg-leaf px-6 py-3.5 text-sm font-extrabold text-on-accent shadow-md hover:brightness-105"
            >
              <CheckCircle2 size={17} />
              <span>선생님께 완료 보내기 (기록 저장)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFinished(false);
                setIndex(0);
                setSessionRecords([]);
                setSolved(false);
                setPromptStage(0);
                setWrongFeedback(null);
                setDisabledOptions([]);
                setTappedOrders(new Map());
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-line bg-elevated px-4 py-3.5 text-sm font-bold text-ink hover:bg-sunken"
            >
              <RotateCcw size={15} />
              <span>한 번 더 해 보기</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const targetCount = expectedTapCount();
  const tappedCount = tappedOrders.size;
  const unit = objectUnit(problem.mainObj);
  const ko = objectKo(problem.mainObj);

  return (
    <div className="h-dvh overflow-hidden w-full bg-student-canvas font-student flex flex-col transition-colors duration-200">
      <div className="mx-auto w-full max-w-[1260px] flex-1 min-h-0 flex flex-col gap-3 px-4 sm:px-6 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5 rounded-2xl border border-line bg-student-surface px-3.5 py-1.5 shadow-2xs">
            <img
              src={student.avatarSrc || './art/vm-studio/avatar_minho.webp'}
              alt={student.alias}
              className="h-7 w-7 object-contain"
            />
            <span className="text-[13px] font-extrabold text-ink">{student.alias}의 그림 수학</span>
            <span className="inline-flex h-6 items-center rounded-lg bg-student-tray px-2 text-xs font-extrabold text-muted">
              {LEVEL_LABELS[compiled.dsl.level]?.badge}
            </span>
          </div>

          <div className="flex items-center gap-2" aria-label="문항 진행 표시">
            {problems.map((_, idx) => {
              const done = sessionRecords.some((r) => r.problemIndex === idx);
              const current = idx === index;
              return (
                <span
                  key={idx}
                  className={`block rounded-full transition-all ${
                    current
                      ? 'h-3.5 w-9 bg-leaf'
                      : done
                        ? 'h-3 w-3 bg-leaf/65'
                        : 'h-3 w-3 bg-line-strong/45'
                  }`}
                />
              );
            })}
            <span className="ml-2 text-[13px] font-extrabold text-ink tabular-nums">
              {index + 1} / {problems.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTeacherPinModal((v) => !v)}
              aria-label="교사 전용 잠금 해제"
              title="교사 전용 출구"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-student-surface px-3 text-xs font-extrabold text-muted hover:text-ink transition-colors"
            >
              <Lock size={13} />
              <span>교사용</span>
            </button>
          </div>
        </div>

        {teacherPinModal && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-student-surface px-4 py-2.5 text-[13px] shadow-sm">
            <span className="font-extrabold text-ink">교사 확인: 학생 풀이를 마치고 맞춤 처방 화면으로 돌아갈까요?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTeacherPinModal(false)}
                className="rounded-xl border border-line px-3 py-1.5 font-bold text-muted hover:text-ink"
              >
                계속 풀기
              </button>
              <button
                type="button"
                onClick={onBackToTeacher}
                className="rounded-xl bg-ink px-3.5 py-1.5 font-extrabold text-canvas"
              >
                교사 출제 화면 이동
              </button>
            </div>
          </div>
        )}

        <VisualMathBoard
          problem={problem}
          problemLayout={problemLayout}
          standardCode={compiled.dsl.standard}
          level={compiled.dsl.level}
          theme={theme}
          themeMode={themeMode}
          promptStage={promptStage}
          wrongFeedback={wrongFeedback}
          disabledOptions={disabledOptions}
          selectedOption={selectedOption}
          solved={solved}
          interactive
          tappedOrders={tappedOrders}
          onToggleTap={handleToggleTap}
          onSelectOption={handleSelectOption}
          onSpeak={speakKorean}
          compact={false}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-student-surface px-4 py-2.5 shadow-sm">
          <div aria-live="polite" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-leaf-soft/75 border border-leaf/35 p-1 shrink-0">
              <img
                src={student.avatarSrc || './art/vm-studio/avatar_minho.webp'}
                alt={student.alias}
                className="h-full w-full object-contain"
              />
            </span>

            {solved ? (
              <div>
                <span className="block text-xs font-extrabold text-leaf">스스로 정답 완성</span>
                <span className="text-base font-extrabold text-ink">{praise}</span>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[13px] font-extrabold text-ink">
                    <Hand size={14} className="text-leaf" />
                    손가락 터치 세기
                  </span>
                  <span className="inline-flex h-6 items-center rounded-lg border border-line bg-student-tray px-2.5 text-xs font-extrabold text-ink tabular-nums">
                    {tappedCount > 0
                      ? `지금까지 ${tappedCount}${unit} 세었어요`
                      : '그림을 눌러 하나씩 세어 보세요'}
                  </span>
                </div>
                <p className="mt-0.5 text-[13px] font-semibold text-ink/80">
                  식탁 위 {ko}을 차례대로 눌러 세어 본 뒤 아래 그림 숫자 카드를 골라 보세요
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="테마 전환 (라이트/다크 모드)"
                className="flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-elevated text-ink hover:bg-student-tray transition-colors"
              >
                {themeMode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            )}
            {solved ? (
              <button
                type="button"
                onClick={moveNext}
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-leaf px-6 py-2.5 text-sm font-extrabold text-on-accent shadow-md hover:brightness-105"
              >
                <span>{index + 1 >= problems.length ? '완료 확인하기' : '다음 문제'}</span>
                <ArrowRight size={17} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestHelp}
                disabled={promptStage >= 3}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-line-strong bg-elevated px-4 py-2.5 text-[13px] font-extrabold text-ink hover:bg-student-tray disabled:opacity-45"
              >
                <Lightbulb size={15} className="text-plum" />
                <span>{promptStage === 0 ? '시각 단서 켜기' : `다음 도움 보기 (${promptStage}/3)`}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
