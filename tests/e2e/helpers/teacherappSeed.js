// 교사 앱 E2E(teacherapp.spec.js)용 시연 기록 만들기. 실제 서버 API만 써서 학생이 푼 것과 같은 기록을 남긴다.
//  - 별님: mult-가 태블릿 회차 2번(1회차 "말로 안내함" 중심 → 2회차 "혼자 풂" 중심, 격자에서 말 → 혼 세로 변화)
//          + mult-가 종이 회차 1번(다른 답 하나 = 빗금)
//          + mult-나 진행 중 회차(지금 푸는 문항에서 2번 틀려 화면 도움말이 열림 → 오늘 화면 "살펴볼 것")
//  - 하늘: 승인된 생활·안전 문항을 처음에 틀린 보기를 고른 뒤 맞힘(회차 상세·요약에 보기 문장)
//  - 바다: mult-가 진행 중(첫 문항 하나 맞힘), 구름: 받은 활동 없음(PIN 1234)
import { expect } from '@playwright/test';

export const TEACHER = { email: 'teacher@neulbom.kr', password: 'neulbom1234' };

export async function json(res) {
  expect(res.ok(), `${res.url()} → ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

let reqSeq = 0;
const rid = () => `e2e-${Date.now().toString(36)}-${(reqSeq += 1)}`;

export async function teacherContext(playwright, api) {
  const anon = await playwright.request.newContext({ baseURL: api });
  const { accessToken } = await json(await anon.post('/api/auth/teacher/login', { data: TEACHER }));
  await anon.dispose();
  return playwright.request.newContext({ baseURL: api, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } });
}

async function studentContext(playwright, api, joinCode, studentId, pin) {
  const anon = await playwright.request.newContext({ baseURL: api });
  const body = { joinCode, studentId, ...(pin ? { pin } : {}) };
  const { accessToken } = await json(await anon.post('/api/auth/student/login', { data: body }));
  await anon.dispose();
  return playwright.request.newContext({ baseURL: api, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } });
}

/** 교사용 문항 목록에서 문항별 정답(빈칸 순서)을 꺼낸다. */
async function answersOf(teacher, itemSetId) {
  const items = await json(await teacher.get(`/api/teacher/item-sets/${itemSetId}/items`));
  return new Map(items.map((it) => [it.itemId, [...it.blanks].sort((a, b) => a.seq - b.seq).map((b) => b.answer)]));
}

/**
 * 학생 한 명이 한 활동의 회차를 푼다.
 * plan: 문항 순서대로 { wrong: 틀린 값을 낼 횟수(첫 빈칸에서), stop: true 면 여기서 멈춤(진행 중으로 남김), tap: 그림 누른 수 }
 */
async function solveSession(student, teacher, assignmentId, itemSetId, plan, selfReport) {
  const answers = await answersOf(teacher, itemSetId);
  const session = await json(await student.post(`/api/student/assignments/${assignmentId}/sessions`));
  for (let i = 0; i < session.items.length; i += 1) {
    const item = session.items[i];
    const step = plan[i] || {};
    const correct = answers.get(item.itemId);
    const blanks = [...item.blanks].sort((a, b) => a.seq - b.seq);
    for (let b = 0; b < blanks.length; b += 1) {
      const blank = blanks[b];
      const wrongValues = blank.options.filter((v) => v !== correct[b]);
      const wrongTimes = b === 0 ? step.wrong || 0 : 0;
      for (let w = 0; w < wrongTimes; w += 1) {
        await json(
          await student.post(`/api/student/sessions/${session.sessionId}/items/${item.itemId}/submissions`, {
            data: { blankSeq: blank.seq, value: wrongValues[w % wrongValues.length], tapCount: step.tap || 0, clientRequestId: rid() },
          }),
        );
      }
      if (step.stop) return { sessionId: session.sessionId, items: session.items };
      await json(
        await student.post(`/api/student/sessions/${session.sessionId}/items/${item.itemId}/submissions`, {
          data: { blankSeq: blank.seq, value: correct[b], tapCount: step.tap || 0, clientRequestId: rid() },
        }),
      );
    }
  }
  if (selfReport !== undefined) {
    await json(await student.post(`/api/student/sessions/${session.sessionId}/complete`, { data: { selfReport } }));
  }
  return { sessionId: session.sessionId, items: session.items };
}

async function recordSupport(teacher, sessionId, items, levels) {
  for (let i = 0; i < items.length; i += 1) {
    const level = levels[i];
    if (!level) continue;
    await json(
      await teacher.put(`/api/teacher/sessions/${sessionId}/items/${items[i].itemId}/support-level`, { data: { supportLevel: level } }),
    );
  }
}

export async function seedTeacherapp(playwright, api) {
  const teacher = await teacherContext(playwright, api);
  const stamp = Date.now().toString(36).slice(-4);
  const classroom = await json(await teacher.post('/api/teacher/classrooms', { data: { name: `시연반-${stamp}` } }));
  const students = {};
  for (const [key, alias, avatar, pin] of [
    ['byeol', '별님', 'rabbit'],
    ['haneul', '하늘', 'bear'],
    ['bada', '바다', 'cat'],
    ['gureum', '구름', 'turtle', '1234'],
  ]) {
    students[key] = await json(
      await teacher.post(`/api/teacher/classrooms/${classroom.id}/students`, { data: { alias, avatar, ...(pin ? { pin } : {}) } }),
    );
  }

  const sets = await json(await teacher.get('/api/teacher/item-sets'));
  const ga = sets.find((s) => s.code === 'mult-가');
  const na = sets.find((s) => s.code === 'mult-나');
  const assign = async (setId, ids) =>
    (await json(await teacher.post('/api/teacher/assignments', { data: { itemSetId: setId, studentIds: ids } }))).created;
  const gaAssign = await assign(ga.id, [students.byeol.id, students.haneul.id, students.bada.id]);
  const naAssign = await assign(na.id, [students.byeol.id]);
  const aid = (list, sid) => list.find((a) => a.studentId === sid).id;

  // 별님: 1회차(말 중심) → 2회차(혼 중심) → 종이 회차 → mult-나 진행 중(도움말 열림)
  const byeol = await studentContext(playwright, api, classroom.joinCode, students.byeol.id);
  const s1 = await solveSession(byeol, teacher, aid(gaAssign, students.byeol.id), ga.id, [{}, { wrong: 1 }, { wrong: 2, tap: 3 }, { wrong: 1 }, {}, { wrong: 1 }, {}], 'HELPED');
  await recordSupport(teacher, s1.sessionId, s1.items, ['INDEPENDENT', 'VERBAL', 'MODELED', 'VERBAL', 'VERBAL', 'VERBAL', null]);
  const s2 = await solveSession(byeol, teacher, aid(gaAssign, students.byeol.id), ga.id, [{}, {}, { wrong: 1 }, {}, {}, {}, {}], 'ALONE');
  await recordSupport(teacher, s2.sessionId, s2.items, ['INDEPENDENT', 'INDEPENDENT', 'VERBAL', 'INDEPENDENT', 'INDEPENDENT', 'INDEPENDENT', 'INDEPENDENT']);

  // 종이 회차: 가1~가6을 적고 가3은 다른 값, 가7은 적지 않음
  const paper = await json(await teacher.post(`/api/teacher/assignments/${aid(gaAssign, students.byeol.id)}/paper-sessions`));
  const gaAnswers = await answersOf(teacher, ga.id);
  for (const [idx, row] of paper.items.entries()) {
    if (idx === 6) break;
    const correct = gaAnswers.get(row.itemId);
    const values = correct.map((v, b) => (idx === 2 && b === correct.length - 1 ? v + 1 : v));
    await json(await teacher.put(`/api/teacher/sessions/${paper.sessionId}/items/${row.itemId}/paper-answer`, { data: { values } }));
  }
  await json(await teacher.post(`/api/teacher/sessions/${paper.sessionId}/complete`, { data: { selfReport: null } }));

  const live = await solveSession(byeol, teacher, aid(naAssign, students.byeol.id), na.id, [{}, { wrong: 1 }, { wrong: 2, stop: true }]);
  await recordSupport(teacher, live.sessionId, live.items, ['INDEPENDENT', 'VERBAL']);
  await byeol.dispose();

  // 하늘: 생활·안전 문항(결정론 생성 → 승인·학급 출제) → 틀린 보기 하나 고른 뒤 맞힘
  const run = await json(
    await teacher.post('/api/teacher/pipeline/generate', { data: { factId: 'SAFE-QUAKE-01', maxRetries: 2 } }),
  );
  const approved = await json(await teacher.post(`/api/teacher/pipeline/runs/${run.runId ?? run.id}/approve`, { data: { classroomId: classroom.id } }));
  const haneul = await studentContext(playwright, api, classroom.joinCode, students.haneul.id);
  const haneulAssignments = await json(await haneul.get('/api/student/assignments'));
  const safetyAssign = haneulAssignments.find((a) => a.itemSetId === approved.itemSetId);
  const safety = await solveSession(haneul, teacher, safetyAssign.assignmentId, approved.itemSetId, [{ wrong: 1 }], 'ALONE');
  await recordSupport(teacher, safety.sessionId, safety.items, ['VERBAL']);
  // 하늘의 mult-가 한 회차(혼자 중심)
  const h1 = await solveSession(haneul, teacher, aid(gaAssign, students.haneul.id), ga.id, [{}, {}, {}, { wrong: 1 }, {}, {}, {}], 'ALONE');
  await recordSupport(teacher, h1.sessionId, h1.items, ['INDEPENDENT', 'INDEPENDENT', 'INDEPENDENT', 'VERBAL', 'INDEPENDENT', 'INDEPENDENT', 'INDEPENDENT']);
  await haneul.dispose();

  // 바다: mult-가 진행 중(가1 맞힘, 가2 푸는 중)
  const bada = await studentContext(playwright, api, classroom.joinCode, students.bada.id);
  await solveSession(bada, teacher, aid(gaAssign, students.bada.id), ga.id, [{}, { stop: true }]);
  await bada.dispose();

  return {
    teacher,
    classroom,
    students,
    sets: { ga, na, safetyItemSetId: approved.itemSetId },
    sessions: { byeol1: s1.sessionId, byeol2: s2.sessionId, byeolPaper: paper.sessionId, byeolLive: live.sessionId, haneulSafety: safety.sessionId },
    gaAssignByeol: aid(gaAssign, students.byeol.id),
  };
}
