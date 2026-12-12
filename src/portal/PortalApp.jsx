// 늘봄 브랜드 제품 포털. 설계 기준: docs/design/DESIGN.md. 값 결정은 portalLogic.js·codeSlotsLogic.js·sandboxView.js 가 맡습니다.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  GraduationCap,
  Info,
  Layers,
  Lock,
  Menu,
  ShieldCheck,
  Sparkles,
  Tablet,
  X,
} from 'lucide-react';
import StudentAvatar from '../student/avatars.jsx';
import HelpStamp from '../teacherapp/HelpStamp.jsx';
import { EmptyState, LiveDot, Skeleton, ToastProvider, useToast } from '../ui/primitives/index.js';
import {
  PROBE_TIMEOUT_MS,
  describeServerStatus,
  parseDemoSession,
  probeServer,
  resolveApiBase,
  resolveCode,
  normalizeCode,
  studentEntryHref,
  teacherEntryHref,
  appApiParam,
  isStaticPublicHost,
} from './portalLogic.js';
import { applyBackspace, applyDelete, applyInput, applyPaste, firstEmptyIndex, incompleteHint, isComplete, moveFocus, slotsFromCode, slotsToCode } from './codeSlotsLogic.js';
import Sandbox from './Sandbox.jsx';
import Classroom from './Classroom.jsx';
import ResearchBrief from './ResearchBrief.jsx';

const NAV = [
  { id: 'values', label: '핵심 가치' },
  { id: 'sandbox', label: '2단계 안전 검증 체험' },
  { id: 'classroom', label: '교실·태블릿 화면' },
  { id: 'report', label: '실측 리포트' },
];

async function loadDemoSession() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch('./demo-session.json', { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;
    return parseDemoSession(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function usePortalState() {
  const query = useMemo(() => new URLSearchParams(window.location.search), []);
  const [session, setSession] = useState(undefined); // undefined: 불러오는 중, null: 파일 없음
  const [probe, setProbe] = useState(null);

  useEffect(() => {
    let active = true;
    loadDemoSession().then((s) => active && setSession(s));
    return () => {
      active = false;
    };
  }, []);

  const queryApi = query.get('api');
  const apiBase = resolveApiBase({
    queryApi,
    sessionApiBase: session?.apiBase,
    protocol: window.location.protocol,
    hostname: window.location.hostname,
  });
  const staticHost = session === null && !queryApi && isStaticPublicHost(window.location.hostname);

  // 학급 코드를 넣기 전에도 서버가 켜져 있는지 한 번 확인합니다.
  useEffect(() => {
    if (session === undefined) return undefined;
    if (staticHost) {
      setProbe({ kind: 'static', status: 0, students: [] });
      return undefined;
    }
    let active = true;
    setProbe(null);
    probeServer({ fetchImpl: window.fetch.bind(window), apiBase, code: '' }).then((r) => active && setProbe(r));
    return () => {
      active = false;
    };
  }, [session, apiBase, staticHost]);

  return { session, probe, apiBase, queryApi, staticHost, queryCode: normalizeCode(query.get('code')), loading: session === undefined };
}

/* ───────── 위 줄(GNB) ───────── */

function useScrollSpy(ids) {
  const [active, setActive] = useState('');
  useEffect(() => {
    const update = () => {
      let current = '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) current = id;
      }
      const doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) current = ids[ids.length - 1];
      setActive(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [ids]);
  return active;
}

function SiteHeader({ teacherHref, signupHref, onEnterCode }) {
  const [open, setOpen] = useState(false);
  const active = useScrollSpy(useMemo(() => NAV.map((n) => n.id), []));
  const buttonRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onResize = () => window.innerWidth > 980 && setOpen(false);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  return (
    <header className="pt-gnb">
      <div className="pt-wrap pt-gnb-row">
        <a className="pt-brand" href="#top" aria-label="늘봄 처음으로">
          <img src="./sprout.svg" alt="" width="30" height="30" />
          <span className="pt-brand-name">늘봄</span>
        </a>
        <button
          ref={buttonRef}
          type="button"
          className="pt-menu-btn"
          aria-expanded={open}
          aria-controls="pt-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          <span>{open ? '메뉴 닫기' : '메뉴 열기'}</span>
        </button>
        <div id="pt-menu" className={`pt-gnb-menu${open ? ' is-open' : ''}`}>
          <nav aria-label="주요 메뉴" className="pt-nav">
            <ul>
              {NAV.map((n) => (
                <li key={n.id}>
                  <a href={`#${n.id}`} aria-current={active === n.id ? 'location' : undefined} onClick={close}>
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="pt-gnb-actions">
            <button
              type="button"
              className="pt-gnb-btn"
              onClick={() => {
                close();
                onEnterCode();
              }}
            >
              학급 코드 입장
            </button>
            <a className="pt-gnb-btn" href={teacherHref} onClick={close}>
              교사 로그인
            </a>
            <a className="pt-gnb-btn is-primary" href={signupHref} onClick={close}>
              교사 가입하기
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}

/* ───────── 학생 태블릿 바로 입장 카드 ───────── */

function EntryCard({ entryRef, state, studentApi, initialCode }) {
  const { session, probe, apiBase, staticHost, loading } = state;
  const toast = useToast();
  const [slots, setSlots] = useState(() => slotsFromCode(initialCode));
  const [lookup, setLookup] = useState(null); // { code, probe }
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputs = useRef([]);
  const enterBtn = useRef(null);
  const complete = isComplete(slots);
  const code = slotsToCode(slots);

  const focusSlot = (i) => {
    const el = inputs.current[i];
    if (el) {
      el.focus();
      el.select?.();
    }
  };
  useEffect(() => {
    if (entryRef) entryRef.current = { focusFirst: () => focusSlot(Math.max(0, firstEmptyIndex(slots))) };
  });

  const runProbe = useCallback(
    (c) => (staticHost ? Promise.resolve({ kind: 'static', status: 0, students: [] }) : probeServer({ fetchImpl: window.fetch.bind(window), apiBase, code: c })),
    [apiBase, staticHost],
  );

  // 6자가 채워지면 그 학급이 서버에 있는지 바로 확인합니다(학생 그림 미리보기와 상태 표시에 씀).
  useEffect(() => {
    if (!complete || loading) return undefined;
    let active = true;
    setLookup({ code, probe: null });
    runProbe(code).then((p) => active && setLookup({ code, probe: p }));
    return () => {
      active = false;
    };
  }, [complete, code, loading, runProbe]);

  const current = complete && lookup?.code === code ? lookup : null;
  const checking = complete && (loading || !current?.probe);
  const notFound = current?.probe?.kind === 'responded' && current.probe.status === 404;
  const status = describeServerStatus(complete ? (checking ? null : current.probe) : probe, { code: complete ? code : '' });
  const students = current?.probe?.kind === 'connected' ? current.probe.students : [];

  const commit = (r) => {
    setSlots(r.slots);
    setTried(false);
    focusSlot(r.focus);
  };

  const onKeyDown = (e, i) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Backspace') {
      e.preventDefault();
      commit(applyBackspace(slots, i));
    } else if (e.key === 'Delete') {
      e.preventDefault();
      commit(applyDelete(slots, i));
    } else {
      const to = moveFocus(i, e.key);
      if (to !== null) {
        e.preventDefault();
        focusSlot(to);
      }
    }
  };

  const fillDemo = () => {
    const demoCode = resolveCode({ queryCode: null, session });
    setSlots(slotsFromCode(demoCode));
    setTried(false);
    toast.show({ tone: 'success', title: `${session.classroomName} 코드를 채웠습니다`, description: '입장하기를 누르면 학생 화면으로 이동합니다.' });
    enterBtn.current?.focus();
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!complete) {
      setTried(true);
      focusSlot(Math.max(0, firstEmptyIndex(slots)));
      return;
    }
    setBusy(true);
    const result = (current?.probe) || (await runProbe(code));
    setBusy(false);
    if (result.kind === 'connected') {
      window.location.assign(studentEntryHref(code, studentApi));
      return;
    }
    if (result.kind === 'responded' && result.status === 404) {
      toast.show({ tone: 'info', title: '이 코드의 학급을 찾지 못했습니다', description: '코드를 다시 확인하거나 선생님께 물어보세요.' });
      return;
    }
    const s = describeServerStatus(result, { code });
    toast.show({ tone: 'caution', title: s.title, description: s.hint });
  };

  const hint = tried && !complete ? incompleteHint(slots) : '선생님께 받은 6자리 코드를 입력하세요. 소문자도 괜찮습니다.';

  return (
    <section className="pt-entry" aria-labelledby="pt-entry-title">
      <div className="pt-entry-head">
        <span className="pt-entry-icon" aria-hidden="true">
          <Tablet size={22} strokeWidth={2.2} />
        </span>
        <div>
          <h2 id="pt-entry-title" className="pt-entry-title">
            학생 태블릿 바로 입장
          </h2>
          <p className="pt-entry-sub">그림으로 이름을 골라 학생 화면에 들어갑니다.</p>
        </div>
      </div>

      <form onSubmit={submit} noValidate>
        <div role="group" aria-label="학급 코드 6자리" className="pt-keys">
          {slots.map((ch, i) => (
            <input
              key={i}
              ref={(el) => {
                inputs.current[i] = el;
              }}
              className={`pt-key${ch ? ' is-filled' : ''}`}
              value={ch}
              aria-label={`학급 코드 ${i + 1}번째 글자`}
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              data-slot={i}
              onChange={(e) => commit(applyInput(slots, i, e.target.value))}
              onKeyDown={(e) => onKeyDown(e, i)}
              onPaste={(e) => {
                e.preventDefault();
                commit(applyPaste(slots, i, e.clipboardData.getData('text')));
              }}
              onFocus={(e) => e.target.select()}
            />
          ))}
        </div>
        <p className="pt-entry-hint" aria-live="polite" data-testid="code-hint">
          {notFound ? (
            <span className="pt-entry-notfound">
              <Info size={16} aria-hidden="true" />
              이 코드의 학급을 찾지 못했습니다. 코드를 다시 확인해 주세요.
            </span>
          ) : (
            hint
          )}
        </p>
        <button ref={enterBtn} type="submit" className="pt-enter" aria-busy={busy}>
          {busy ? '확인하는 중입니다' : '입장하기'}
          <ArrowRight size={22} aria-hidden="true" />
        </button>
      </form>

      <div className="pt-entry-demo">
        {loading ? (
          <Skeleton width={250} height={44} radius={999} />
        ) : session ? (
          <button type="button" className="pt-chip" onClick={fillDemo} data-testid="demo-chip">
            <Sparkles size={16} aria-hidden="true" />
            {session.classroomName}({session.joinCode}) 코드 자동 채우기
          </button>
        ) : (
          <EmptyState
            compact
            illustration="classroom"
            title="시연 데이터가 아직 없습니다."
            description="시연 학급이 준비되면 코드 자동 채우기 버튼이 이곳에 나타납니다. 코드를 이미 알면 위 칸에 직접 입력하세요."
          />
        )}
      </div>

      <div className="pt-preview" aria-label="학급 학생 미리보기" aria-busy={checking}>
        {complete && checking ? (
          <ul className="pt-preview-list" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <li key={i}>
                <Skeleton circle size={48} />
                <Skeleton width={36} height={14} />
              </li>
            ))}
          </ul>
        ) : students.length > 0 ? (
          <ul className="pt-preview-list" aria-label={`이 학급의 학생 ${students.length}명`}>
            {students.slice(0, 8).map((s) => (
              <li key={s.alias}>
                <StudentAvatar id={s.avatar} size={48} />
                <span className="pt-preview-name">{s.alias}</span>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <ul className="pt-preview-list" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <li key={i}>
                  <span className="pt-ghost-avatar" />
                  <span className="pt-ghost-name" />
                </li>
              ))}
            </ul>
            <p className="pt-preview-empty">6자를 모두 입력하면 이 학급 학생들의 그림이 여기에 보입니다.</p>
          </>
        )}
      </div>

      <div className="pt-status" role="status" aria-live="polite" data-testid="server-status">
        <LiveDot state={status.live} label={status.title} />
        <p className="pt-status-hint">{status.hint}</p>
        {status.operatorCommand && (
          <details className="pt-operator">
            <summary>운영자 안내</summary>
            <p>
              시연 서버를 켜려면 저장소에서 <code>{status.operatorCommand}</code> 를 실행합니다.
            </p>
          </details>
        )}
      </div>
    </section>
  );
}

/* ───────── 아래 구역 ───────── */

const VALUES = [
  {
    icon: BookOpenCheck,
    title: '공식 근거 문장 50건 안에서만',
    text: '수학 성취기준 10건과 기관 출처를 적은 생활·안전 문장 40건. 모델은 이 닫힌 목록 밖의 내용으로 문항을 만들 수 없습니다.',
  },
  {
    icon: ShieldCheck,
    title: '두 단계 안전 검증',
    text: '1차 코드 규칙 7종, 2차 다른 AI 교차 검증. 떨어지면 이유를 붙여 다시 만들고, 끝내 실패한 문항은 폐기됩니다.',
  },
  {
    icon: Layers,
    title: '도움 도장',
    text: '“맞았는가”보다 “누구의 어떤 도움으로 풀었는가”를 혼·말·시 도장 하나로 기록합니다.',
    stamps: true,
  },
  {
    icon: Tablet,
    title: '스크롤 없는 태블릿 학습',
    text: '한 화면에 한 문제와 큰 보기. 시간 제한이 없고 학생끼리 견주는 표도 없으며, 정답은 학생 화면에 미리 보내지 않습니다.',
  },
  {
    icon: Lock,
    title: '교사 계정 보안',
    text: '교사별로 학급과 기록을 나누어 보여 주고, 로그인 세션을 관리하며 비밀번호는 해시로만 저장합니다. 학생은 가명과 아바타로만 들어옵니다.',
  },
];

function Values() {
  return (
    <ul className="pt-values">
      {VALUES.map(({ icon: Icon, title, text, stamps }) => (
        <li key={title} className="pt-value">
          <span className="pt-value-icon" aria-hidden="true">
            <Icon size={22} strokeWidth={2.2} />
          </span>
          <h3 className="pt-h3">{title}</h3>
          <p>{text}</p>
          {stamps && (
            <span className="pt-value-stamps">
              <HelpStamp stamp={{ supportLevel: 'INDEPENDENT', status: 'CORRECT' }} size="md" name="혼자 풂" />
              <HelpStamp stamp={{ supportLevel: 'VERBAL', status: 'CORRECT' }} size="md" name="말로 안내함" />
              <HelpStamp stamp={{ supportLevel: 'MODELED', status: 'CORRECT' }} size="md" name="시범을 보임" />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Section({ id, title, lead, children, tone }) {
  return (
    <section id={id} className={`pt-section${tone ? ` is-${tone}` : ''}`} aria-labelledby={`${id}-title`}>
      <div className="pt-wrap">
        <header className="pt-section-head">
          <h2 id={`${id}-title`} className="pt-h2">
            {title}
          </h2>
          {lead && <p className="pt-section-lead">{lead}</p>}
        </header>
        {children}
      </div>
    </section>
  );
}

function Portal() {
  const state = usePortalState();
  const { apiBase, queryCode } = state;
  const passApi = appApiParam({ apiBase, protocol: window.location.protocol, hostname: window.location.hostname });
  const teacherHref = teacherEntryHref(passApi);
  const demoHref = teacherEntryHref(passApi, 'demo');
  const signupHref = teacherEntryHref(passApi, 'signup');
  const entryRef = useRef(null);

  const goEnterCode = () => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    entryRef.current?.focusFirst();
  };

  return (
    <>
      <a className="pt-skip" href="#pt-main">
        본문으로 건너뛰기
      </a>
      <SiteHeader teacherHref={teacherHref} signupHref={signupHref} onEnterCode={goEnterCode} />

      <main id="pt-main">
        <div id="top" className="pt-hero">
          <div className="pt-wrap pt-hero-grid">
            <div className="pt-hero-main">
              <p className="pt-eyebrow">울산대학교 ICT융합학부 캡스톤디자인 4조 늘봄</p>
              <h1 className="pt-h1">공식 근거로 만들고 두 번 검증한 문항만, 아이들의 태블릿으로</h1>
              <p className="pt-lead">
                늘봄은 특수학급 교사가 승인한 생활·안전 문항만 학생 태블릿에 내보내는 수업 도구입니다. 문항은 공식 근거에서 만들어지고, 코드 규칙과 다른 AI의 검증을 거칩니다.
              </p>
              <div className="pt-cta">
                <a className="pt-btn pt-btn-primary" href={teacherHref}>
                  <GraduationCap size={20} aria-hidden="true" />
                  교사 콘솔 시작하기
                </a>
                <a className="pt-btn pt-btn-secondary" href="./visual-math.html">
                  <Tablet size={20} aria-hidden="true" />
                  시각 수학 처방 스튜디오
                </a>
                <a className="pt-btn pt-btn-secondary" href={demoHref}>
                  <Sparkles size={20} aria-hidden="true" />
                  1초 시연 체험
                </a>
              </div>
              <dl className="pt-metrics">
                <div>
                  <dt>공식 근거 문장 50건 안에서만 생성</dt>
                  <dd>
                    <strong>50건</strong>
                    <span>
                      <span className="pt-nowrap">수학 10,</span> <span className="pt-nowrap">생활·안전 40</span>
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>1차 코드 규칙 7종과 2차 이종 AI 교차 검증</dt>
                  <dd>
                    <strong>2단계</strong>
                    <span>
                      <span className="pt-nowrap">실패하면</span> <span className="pt-nowrap">재생성 또는 폐기</span>
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>스크롤 없는 태블릿 학습 화면</dt>
                  <dd>
                    <strong>한 화면</strong>
                    <span>한 번에 한 문제</span>
                  </dd>
                </div>
              </dl>
            </div>
            <EntryCard entryRef={entryRef} state={state} studentApi={passApi} initialCode={queryCode} />
          </div>
        </div>

        <Section id="values" title="늘봄이 지키는 다섯 가지" lead="AI가 만든 문항을 특수학급에 그대로 내보내지 않기 위해, 만드는 방법부터 화면까지 이 다섯 가지를 지킵니다.">
          <Values />
          <p className="pt-fineprint">생활·안전 근거 40건의 원문 대조는 일부만 일치하는 것이 있어 아래 실측 리포트에 그대로 적었습니다.</p>
        </Section>

        <Section
          id="sandbox"
          tone="sunk"
          title="2단계 안전 검증, 실제 기록으로 따라가 보기"
          lead="아래 세 사례는 평가용 주제 120요청 중에서 실제로 기록된 원본 로그입니다. 단계를 하나씩 펼쳐서 어디서 무엇이 막혔는지 확인하세요."
        >
          <Sandbox />
        </Section>

        <Section id="classroom" title="교실에서는 이렇게 쓰입니다" lead="교사 콘솔과 학생 태블릿의 핵심 흐름입니다. 실제 화면 부품으로 그린 미리보기이며, 학생과 기록은 예시입니다.">
          <Classroom />
        </Section>

        <Section
          id="report"
          tone="sunk"
          title="연구·실측 검증 브리프(심사위원용)"
          lead="자랑할 수 있는 수치와 함께 아직 모르는 것, 한계를 그대로 적었습니다."
        >
          <ResearchBrief />
        </Section>
      </main>

      <footer className="pt-footer">
        <div className="pt-wrap pt-footer-row">
          <div className="pt-footer-brand">
            <img src="./sprout.svg" alt="" width="26" height="26" />
            <div>
              <p className="pt-footer-name">늘봄</p>
              <p className="pt-footer-sub">울산대학교 ICT융합학부 캡스톤디자인 4조</p>
            </div>
          </div>
          <ul className="pt-footer-links">
            <li>
              <a href={teacherHref}>교사 로그인</a>
            </li>
            <li>
              <a href={signupHref}>교사 가입하기</a>
            </li>
            <li>
              <a href={studentEntryHref('', passApi)}>학생 앱에서 학급 코드 입력</a>
            </li>
          </ul>
          <p className="pt-footer-note">특수학급 학생을 위한 도구라서 시간 제한, 학생끼리 견주는 표, 요란한 효과를 쓰지 않습니다.</p>
        </div>
      </footer>
    </>
  );
}

export default function PortalApp() {
  return (
    <ToastProvider>
      <Portal />
    </ToastProvider>
  );
}
