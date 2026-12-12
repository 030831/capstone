// 첫 학급 마법사: 학급이 0개이거나 방금 가입한 교사에게 "오늘" 빈 화면 대신 3단계를 보여 줍니다.
//  ① 우리 학급 이름 짓기(가입 때 만들었으면 이름 확인) → ② 샘플 학생(별님·하늘) 또는 직접 학생 등록(가명 + 그림)
//  → ③ 기초 수학 묶음 하나를 학생들에게 주기 → 마치면 "오늘" 화면.
// 기존 API(createClassroom, addStudent, listStudents, listItemSets, assignItemSet)만 씁니다. 시간 표시·타이머 없음. 어느 단계든 건너뛸 수 있습니다.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, LoaderCircle, Plus, School, UsersRound, UserRound } from 'lucide-react';
import * as api from '../api.js';
import { AVATARS } from '../labels.js';
import StudentAvatar from '../../student/avatars.jsx';
import { artUrl } from '../../ui/picture/ItemPicture.jsx';
import { buildShelves, countText } from '../activities/activityLogic.js';
import { validateNewStudent } from '../students/gridLogic.js';
import './auth.css';
import { FieldError } from './AuthFields.jsx';

const STEPS = ['우리 학급 이름 짓기', '학생 맞이하기', '첫 학습 활동 주기'];

// 학생 앱·교사 앱 E2E 시연 데이터와 같은 샘플 학생(가명 + 그림).
export const SAMPLE_STUDENTS = [
  { alias: '별님', avatar: 'rabbit' },
  { alias: '하늘', avatar: 'bear' },
];

function Stepper({ step }) {
  return (
    <ol className="ob-stepper" aria-label="첫 학급 준비 단계">
      {STEPS.map((label, i) => {
        const state = i < step ? 'done' : i === step ? 'current' : 'todo';
        return (
          <li key={label} className={`ob-step is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="ob-step-dot" aria-hidden="true">
              {state === 'done' ? <Check size={15} strokeWidth={3} /> : i + 1}
            </span>
            <span className="ob-step-label">
              {label}
              <span className="ta-visually-hidden">{state === 'done' ? ' (마침)' : state === 'current' ? ' (지금 단계)' : ''}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function StepClassroom({ classroom, onAddClassroom, onNext }) {
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!classroom) inputRef.current?.focus();
  }, [classroom]);

  if (classroom) {
    return (
      <div className="ob-body">
        <h2 className="ob-title" tabIndex={-1} data-ob-heading>
          가입하면서 만든 학급을 확인하세요
        </h2>
        <p className="ob-text">학생은 이 학급의 입장 코드나 QR로 들어옵니다. 학급은 위 줄에서 언제든 더 만들 수 있습니다.</p>
        <div className="ob-class-card">
          <span className="ob-class-icon" aria-hidden="true">
            <School size={22} />
          </span>
          <div>
            <p className="ob-class-name">{classroom.name}</p>
            {classroom.joinCode && (
              <p className="ob-class-code">
                입장 코드 <span className="ta-code">{classroom.joinCode}</span>
              </p>
            )}
          </div>
        </div>
        <div className="ob-actions">
          <button type="button" className="ob-primary" onClick={onNext}>
            이 이름으로 다음
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('학급 이름을 적어 주세요. 예: 햇살반');
      inputRef.current?.focus();
      return;
    }
    if (trimmed.length > 50) {
      setError('학급 이름은 50자까지 적을 수 있습니다.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onAddClassroom(trimmed);
      onNext();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form className="ob-body" onSubmit={submit} noValidate>
      <h2 className="ob-title" tabIndex={-1} data-ob-heading>
        우리 학급 이름을 지어 주세요
      </h2>
      <p className="ob-text">학생 태블릿과 인쇄물에 이 이름이 보입니다.</p>
      <div className="au-field">
        <label className="au-label" htmlFor="ob-class-name">
          학급 이름
        </label>
        <input
          id="ob-class-name"
          ref={inputRef}
          className="au-input"
          value={name}
          maxLength={50}
          placeholder="예: 햇살반"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'ob-class-error' : undefined}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
        />
        <FieldError id="ob-class-error" error={error} />
      </div>
      <div className="ob-actions">
        <button type="submit" className="ob-primary" disabled={busy}>
          {busy ? <LoaderCircle size={18} className="au-spin" aria-hidden="true" /> : null}
          {busy ? '학급을 만드는 중입니다' : '학급 만들고 다음'}
          {!busy && <ArrowRight size={18} aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
}

function StepStudents({ classroom, students, setStudents, onNext, onSkip }) {
  const [mode, setMode] = useState(null); // null | 'own'
  const [alias, setAlias] = useState('');
  const [avatar, setAvatar] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const aliasRef = useRef(null);

  const sampleAdded = SAMPLE_STUDENTS.every((s) => students.some((st) => st.alias === s.alias));

  useEffect(() => {
    if (mode === 'own') aliasRef.current?.focus();
  }, [mode]);

  const addSamples = async () => {
    setBusy(true);
    setError(null);
    try {
      const added = [];
      for (const s of SAMPLE_STUDENTS) {
        if (students.some((st) => st.alias === s.alias)) continue;
        added.push(await api.addStudent(classroom.id, s));
      }
      setStudents((cur) => [...cur, ...added]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const addOwn = async (e) => {
    e.preventDefault();
    const checked = validateNewStudent({ alias, avatar, pin: '' });
    if (checked.error) {
      setError(checked.error);
      if (!alias.trim()) aliasRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api.addStudent(classroom.id, checked.value);
      setStudents((cur) => [...cur, created]);
      setAlias('');
      setAvatar('');
      aliasRef.current?.focus();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ob-body">
      <h2 className="ob-title" tabIndex={-1} data-ob-heading>
        학생을 맞이해 볼까요
      </h2>
      <p className="ob-text">학생은 실명 대신 가명과 그림으로 들어옵니다. 샘플 학생으로 먼저 둘러보고 나중에 지워도 됩니다.</p>

      <div className="ob-choices">
        <div className={`ob-choice${sampleAdded ? ' is-done' : ''}`}>
          <div className="ob-choice-head">
            <UsersRound size={20} aria-hidden="true" />
            <h3 className="ob-choice-title">샘플 학생으로 둘러보기</h3>
          </div>
          <div className="ob-sample-row">
            {SAMPLE_STUDENTS.map((s) => (
              <span key={s.alias} className="ob-sample">
                <StudentAvatar id={s.avatar} size={36} />
                {s.alias}
              </span>
            ))}
          </div>
          <button type="button" className="ob-secondary" onClick={addSamples} disabled={busy || sampleAdded}>
            {sampleAdded ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
            {sampleAdded ? '샘플 학생을 추가했습니다' : '별님·하늘 추가하기'}
          </button>
        </div>
        <div className={`ob-choice${mode === 'own' ? ' is-open' : ''}`}>
          <div className="ob-choice-head">
            <UserRound size={20} aria-hidden="true" />
            <h3 className="ob-choice-title">직접 학생 등록</h3>
          </div>
          {mode === 'own' ? (
            <form onSubmit={addOwn} noValidate className="ob-own">
              <div className="au-field">
                <label className="au-label" htmlFor="ob-alias">
                  가명
                </label>
                <input
                  id="ob-alias"
                  ref={aliasRef}
                  className="au-input"
                  value={alias}
                  maxLength={30}
                  autoComplete="off"
                  placeholder="예: 바다"
                  onChange={(e) => setAlias(e.target.value)}
                />
              </div>
              <fieldset className="ob-avatars">
                <legend className="au-label">그림</legend>
                <div className="ob-avatar-list">
                  {AVATARS.map((a) => (
                    <label key={a.id} className={`ob-avatar${avatar === a.id ? ' is-chosen' : ''}`}>
                      <input
                        type="radio"
                        name="ob-avatar"
                        value={a.id}
                        checked={avatar === a.id}
                        onChange={() => setAvatar(a.id)}
                        className="ob-avatar-input"
                      />
                      <StudentAvatar id={a.id} size={36} />
                      <span>{a.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <button type="submit" className="ob-secondary" disabled={busy}>
                <Plus size={18} aria-hidden="true" />
                학생 추가하기
              </button>
            </form>
          ) : (
            <>
              <p className="ob-choice-text">가명과 그림을 골라 우리 반 학생을 한 명씩 등록합니다.</p>
              <button type="button" className="ob-secondary" onClick={() => setMode('own')}>
                <Plus size={18} aria-hidden="true" />
                직접 등록하기
              </button>
            </>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {error && <FieldError id="ob-stu-error" error={error} />}
        {students.length > 0 && (
          <div className="ob-roster">
            <p className="ob-roster-title">우리 학급 학생 {students.length}명</p>
            <ul className="ob-roster-list">
              {students.map((s) => (
                <li key={s.id} className="ob-roster-item">
                  <StudentAvatar id={s.avatar} size={28} />
                  {s.alias}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="ob-actions">
        <button type="button" className="ob-skip" onClick={onSkip}>
          이 단계 건너뛰기
        </button>
        <button type="button" className="ob-primary" onClick={onNext} disabled={students.length === 0}>
          다음
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function StepActivity({ classroom, students, onFinish }) {
  const [cards, setCards] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    api
      .listItemSets(classroom.id)
      .then((sets) => {
        if (!live) return;
        const math = buildShelves(sets, classroom.id).math;
        setCards(math);
        setChosen(math[0]?.sets[0]?.id ?? null);
      })
      .catch((err) => live && setLoadError(err.message));
    return () => {
      live = false;
    };
  }, [classroom.id]);

  const assign = async () => {
    if (!chosen || students.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await api.assignItemSet(
        chosen,
        students.map((s) => s.id),
      );
      onFinish();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="ob-body">
      <h2 className="ob-title" tabIndex={-1} data-ob-heading>
        첫 학습 활동을 골라 주세요
      </h2>
      {students.length === 0 ? (
        <p className="ob-text">
          아직 학생이 없어 활동을 줄 수 없습니다. 학생 메뉴에서 학생을 추가한 뒤 활동 메뉴에서 활동을 줄 수 있습니다.
        </p>
      ) : (
        <p className="ob-text">
          고른 기초 수학 묶음을 학생 {students.length}명 모두에게 줍니다. 학생은 태블릿에서 한 번에 한 문제씩 풉니다.
        </p>
      )}

      {students.length > 0 && (
        <>
          {loadError && <FieldError id="ob-act-load" error={loadError} />}
          {!cards && !loadError && (
            <p className="ob-loading" role="status">
              <LoaderCircle size={18} className="au-spin" aria-hidden="true" />
              활동 묶음을 불러오는 중입니다
            </p>
          )}
          {cards && cards.length === 0 && <p className="ob-text">줄 수 있는 기초 수학 묶음이 없습니다.</p>}
          {cards && cards.length > 0 && (
            <fieldset className="ob-sets">
              <legend className="ta-visually-hidden">기초 수학 묶음</legend>
              <div className="ob-set-list">
                {cards.map((card) => {
                  const base = card.sets[0];
                  const scene = card.art.startsWith('scene_');
                  return (
                    <label key={card.key} className={`ob-set${chosen === base.id ? ' is-chosen' : ''}`} data-code={base.code}>
                      <input
                        type="radio"
                        name="ob-set"
                        value={base.id}
                        checked={chosen === base.id}
                        onChange={() => setChosen(base.id)}
                        className="ob-set-input"
                      />
                      <span className={`ob-set-art${scene ? '' : ' is-mascot'}`}>
                        <img src={artUrl(card.art)} alt="" draggable={false} />
                      </span>
                      <span className="ob-set-title">{card.title}</span>
                      <span className="ob-set-count ta-num">{countText(base.itemCount)}</span>
                      <span className="ob-set-check" aria-hidden="true">
                        <Check size={14} strokeWidth={3} />
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          <FieldError id="ob-act-error" error={error} />
        </>
      )}

      <div className="ob-actions">
        {students.length > 0 ? (
          <>
            <button type="button" className="ob-skip" onClick={onFinish}>
              이 단계 건너뛰기
            </button>
            <button type="button" className="ob-primary" onClick={assign} disabled={busy || !chosen}>
              {busy ? <LoaderCircle size={18} className="au-spin" aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
              {busy ? '활동을 주는 중입니다' : '활동 주고 시작하기'}
            </button>
          </>
        ) : (
          <button type="button" className="ob-primary" onClick={onFinish}>
            마치고 오늘 화면으로
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * @param {object|null} classroom  지금 학급(가입 때 만들었으면 그 학급)
 * @param {(name: string) => Promise<object>} onAddClassroom  학급을 만들고 현재 학급으로 고름
 * @param {() => void} onDone   마치거나 닫았을 때
 */
export default function OnboardingWizard({ classroom, onAddClassroom, onDone }) {
  const [step, setStep] = useState(0);
  const [students, setStudents] = useState([]);
  const rootRef = useRef(null);
  const firstRender = useRef(true);
  const classroomId = classroom?.id ?? null;

  // 학급이 있으면 이미 있는 학생도 목록에 넣습니다(다시 들어온 경우).
  useEffect(() => {
    if (classroomId == null) return undefined;
    let live = true;
    api
      .listStudents(classroomId)
      .then((list) => live && Array.isArray(list) && setStudents(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [classroomId]);

  // 단계가 바뀌면 그 단계 제목으로 포커스를 옮겨 화면 낭독기가 새 단계를 읽게 합니다.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    rootRef.current?.querySelector('[data-ob-heading]')?.focus();
  }, [step]);

  return (
    <div className="ta-page ob-page" ref={rootRef} data-testid="onboarding">
      <div className="ob-shell">
        <div className="ob-head">
          <div>
            <h1 className="ta-page-title">첫 학급 준비</h1>
            <p className="ta-page-sub">세 단계만 마치면 오늘 화면에서 학생이 푸는 모습을 볼 수 있습니다.</p>
          </div>
          <button type="button" className="ob-skip ob-later" onClick={onDone}>
            나중에 하기
          </button>
        </div>
        <Stepper step={step} />
        <div className="ob-card">
          {step === 0 && (
            <StepClassroom classroom={classroom} onAddClassroom={onAddClassroom} onNext={() => setStep(1)} />
          )}
          {step === 1 && classroom && (
            <StepStudents
              classroom={classroom}
              students={students}
              setStudents={setStudents}
              onNext={() => setStep(2)}
              onSkip={() => setStep(2)}
            />
          )}
          {step === 2 && classroom && <StepActivity classroom={classroom} students={students} onFinish={onDone} />}
        </div>
      </div>
    </div>
  );
}
