import React, { useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, Moon, Sprout, Sun, Tablet } from 'lucide-react';
import EvidenceDrawer from '../ui/visual-math/EvidenceDrawer.jsx';
import TeacherStudioView from './TeacherStudioView.jsx';
import StudentStageView from './StudentStageView.jsx';
import WorksheetPrintModal from './WorksheetPrintModal.jsx';
import { createStudioSyncClient, resolveStudioApiBase } from './studioApi.js';
import {
  INITIAL_STUDENTS,
  SCENE_THEMES,
  prescribe,
  routeByRule,
  safeCompile,
  sealSet,
} from './studioData.js';

export default function VisualMathStudioApp() {
  const [themeMode, setThemeMode] = useState(() =>
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
  );
  const [viewMode, setViewMode] = useState('teacher');
  const [syncMode, setSyncMode] = useState('local');
  const [students, setStudents] = useState(() =>
    INITIAL_STUDENTS.map((s) => ({
      ...s,
      historyBaseRequest: s.currentRequest,
      cachedPrescription: prescribe(s.history, s.currentRequest),
    })),
  );
  const [activeStudentId, setActiveStudentId] = useState(INITIAL_STUDENTS[0].id);
  const activeStudent = useMemo(
    () => students.find((s) => s.id === activeStudentId) || students[0],
    [students, activeStudentId],
  );

  const [request, setRequest] = useState(INITIAL_STUDENTS[0].currentRequest);
  const [themeId, setThemeId] = useState(INITIAL_STUDENTS[0].themeId);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [routeInfo, setRouteInfo] = useState(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [worksheetOpen, setWorksheetOpen] = useState(false);
  const [dslHash, setDslHash] = useState('');

  const syncClient = useMemo(() => {
    const apiBase =
      typeof window !== 'undefined'
        ? resolveStudioApiBase({
            search: window.location.search,
            hostname: window.location.hostname,
            protocol: window.location.protocol,
          })
        : null;
    return createStudioSyncClient({ apiBase });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
  }, [themeMode]);

  // 초기 진입 시 MySQL 영속 API(또는 오프라인 로컬 스냅샷)에서 학생별 처방·회차 추이 복원
  useEffect(() => {
    let alive = true;
    syncClient
      .hydrateStudents(INITIAL_STUDENTS)
      .then(({ students: loaded, syncMode: mode }) => {
        if (!alive) return;
        const enriched = loaded.map((s) => ({
          ...s,
          cachedPrescription: prescribe(s.history, s.historyBaseRequest || s.currentRequest),
        }));
        setStudents(enriched);
        setSyncMode(mode);
        const current = enriched.find((s) => s.id === activeStudentId) || enriched[0];
        if (current) {
          setRequest(current.currentRequest);
          setThemeId(current.themeId);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [syncClient]);

  const activeTheme = useMemo(
    () => SCENE_THEMES.find((t) => t.id === themeId) || SCENE_THEMES[0],
    [themeId],
  );

  const { compiled, compileMs, favoritesRelaxed } = useMemo(
    () => safeCompile(request),
    [request],
  );

  const prescription = useMemo(
    () => prescribe(activeStudent.history, activeStudent.historyBaseRequest || activeStudent.currentRequest),
    [activeStudent],
  );

  useEffect(() => {
    let alive = true;
    sealSet(compiled)
      .then((sealed) => {
        if (alive) setDslHash(sealed.provenance.dslSha256 || '');
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [compiled]);

  const persistCurrentPrescription = (nextReq, nextThemeId = themeId) => {
    syncClient
      .persistPrescription(activeStudent, nextReq, nextThemeId)
      .then((res) => {
        if (res?.syncMode) setSyncMode(res.syncMode);
      })
      .catch(() => {});
  };

  const handleSelectStudent = (studentId) => {
    const found = students.find((s) => s.id === studentId);
    if (!found) return;
    setActiveStudentId(found.id);
    setThemeId(found.themeId);
    setRequest(found.currentRequest);
    setPreviewIndex(0);
    setRouteInfo(null);
  };

  const handleChangeStandard = (standard) => {
    const nextReq = { ...request, standard, seed: request.seed + 1, constraints: {}, plan: null };
    setRequest(nextReq);
    setPreviewIndex(0);
    persistCurrentPrescription(nextReq);
  };

  const handleChangeLevel = (level) => {
    const nextReq = { ...request, level, plan: null };
    setRequest(nextReq);
    persistCurrentPrescription(nextReq);
  };

  const handleChangeTheme = (th) => {
    const nextReq = { ...request, favorites: th.favorites, seed: request.seed + 1, plan: null };
    setThemeId(th.id);
    setRequest(nextReq);
    persistCurrentPrescription(nextReq, th.id);
  };

  const handleBumpSeed = () => {
    const nextReq = { ...request, seed: request.seed + 1, plan: null };
    setRequest(nextReq);
    persistCurrentPrescription(nextReq);
  };

  const handleApplyNaturalRoute = (text) => {
    const routed = routeByRule({ text, seed: request.seed + 1 });
    setRouteInfo(routed.route);
    const nextReq = {
      standard: routed.standard,
      level: routed.level,
      seed: routed.seed,
      favorites: routed.favorites.length ? routed.favorites : activeTheme.favorites,
      constraints: routed.constraints,
    };
    setRequest(nextReq);
    setPreviewIndex(0);
    persistCurrentPrescription(nextReq);
  };

  const handleResetToBaseline = () => {
    const initial = INITIAL_STUDENTS.find((s) => s.id === activeStudent.id);
    const baseReq = initial ? initial.currentRequest : activeStudent.currentRequest;
    setRequest(baseReq);
    setPreviewIndex(0);
    persistCurrentPrescription(baseReq);
  };

  const handleApplyPrescription = () => {
    const nextReq = {
      ...prescription.next,
      favorites: activeTheme.favorites,
    };
    setRequest(nextReq);
    setPreviewIndex(0);
    persistCurrentPrescription(nextReq);
  };

  const recordCompletedSession = async (newRecords, medium = 'WEB') => {
    if (!Array.isArray(newRecords) || newRecords.length !== 8) {
      setViewMode('teacher');
      return;
    }
    const updatedReq = { ...request };
    const nextRx = prescribe(newRecords, updatedReq);

    const syncResult = await syncClient.persistCompletedSession({
      student: activeStudent,
      medium,
      themeId,
      request: updatedReq,
      dslSha256: dslHash,
      attempts: newRecords,
      prescription: nextRx,
    });
    if (syncResult?.syncMode) {
      setSyncMode(syncResult.syncMode);
    }

    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== activeStudent.id) return s;
        return {
          ...s,
          themeId,
          currentRequest: updatedReq,
          historyBaseRequest: updatedReq,
          history: newRecords,
          sessionCount: syncResult?.sessionCount ?? (s.sessionCount ?? 4) + 1,
          recentSessions: syncResult?.recentSessions ?? s.recentSessions,
          cachedPrescription: nextRx,
        };
      }),
    );
    setViewMode('teacher');
  };

  const toggleTheme = () => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <div className="min-h-screen bg-canvas text-ink transition-colors duration-200">
      {viewMode === 'teacher' && (
        <header className="sticky top-0 z-30 border-b border-line bg-surface/94 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1420px] items-center justify-between gap-3 px-4 sm:px-6 h-14">
            <div className="flex items-center gap-2.5">
              <a
                href="./index.html"
                title="늘봄 통합 포털로 이동"
                className="flex items-center gap-2 text-ink no-underline"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-leaf text-on-accent shadow-2xs">
                  <Sprout size={18} />
                </span>
                <span className="text-[17px] font-extrabold tracking-tight text-ink">늘봄</span>
              </a>
              <span className="inline-flex h-7 items-center rounded-lg border border-line-subtle bg-sunken px-2.5 text-xs font-bold text-muted">
                맞춤형 시각 수학 스튜디오
              </span>
            </div>

            <nav aria-label="화면 모드 전환" className="flex items-center rounded-2xl border border-line bg-sunken p-1">
              <button
                type="button"
                onClick={() => setViewMode('teacher')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface px-3.5 py-1.5 text-[13px] font-extrabold text-ink shadow-2xs"
              >
                <BookOpenCheck size={14} className="text-leaf" />
                <span>교사 맞춤 출제</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEvidenceOpen(false);
                  setWorksheetOpen(false);
                  setViewMode('student');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-extrabold text-muted hover:text-ink transition-all"
              >
                <Tablet size={14} />
                <span>태블릿 미리보기</span>
              </button>
            </nav>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="테마 전환 (라이트/다크 모드)"
                title="라이트/다크 테마 전환"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-elevated text-ink hover:bg-sunken transition-colors"
              >
                {themeMode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          </div>
        </header>
      )}

      {viewMode === 'teacher' ? (
        <TeacherStudioView
          students={students}
          activeStudent={activeStudent}
          onSelectStudent={handleSelectStudent}
          request={request}
          onChangeStandard={handleChangeStandard}
          onChangeLevel={handleChangeLevel}
          onChangeTheme={handleChangeTheme}
          onBumpSeed={handleBumpSeed}
          onApplyNaturalRoute={handleApplyNaturalRoute}
          onResetToBaseline={handleResetToBaseline}
          activeTheme={activeTheme}
          themeMode={themeMode}
          compiled={compiled}
          previewIndex={previewIndex}
          onChangePreviewIndex={setPreviewIndex}
          prescription={prescription}
          onApplyPrescription={handleApplyPrescription}
          onStartStudentPlay={() => setViewMode('student')}
          onOpenEvidence={() => setEvidenceOpen(true)}
          onOpenWorksheetModal={() => setWorksheetOpen(true)}
        />
      ) : (
        <StudentStageView
          student={activeStudent}
          compiled={compiled}
          theme={activeTheme}
          themeMode={themeMode}
          onToggleTheme={toggleTheme}
          onCompleteSessionToTeacher={(records) => recordCompletedSession(records, 'WEB')}
          onBackToTeacher={() => setViewMode('teacher')}
        />
      )}

      <WorksheetPrintModal
        open={worksheetOpen}
        onClose={() => setWorksheetOpen(false)}
        student={activeStudent}
        request={request}
        theme={activeTheme}
        compiled={compiled}
        onSavePaperSession={(records) => recordCompletedSession(records, 'PAPER')}
      />

      <EvidenceDrawer
        open={evidenceOpen}
        onClose={() => setEvidenceOpen(false)}
        compiled={compiled}
        dslHash={dslHash}
        compileMs={compileMs}
        routeInfo={routeInfo}
        favoritesRelaxed={favoritesRelaxed}
      />
    </div>
  );
}
