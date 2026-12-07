// Learner progress, persisted in localStorage.
const KEY = 'cos-study:progress:v1';
const listeners = new Set();

const empty = () => ({ sections: {}, quizzes: {}, practice: {}, checks: {}, recall: {}, last: null });

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

let state = load();

function load() {
  try {
    const raw = storage()?.getItem(KEY);
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    return empty();
  }
}

function save() {
  try {
    storage()?.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or disabled: progress stays in memory for this visit */
  }
  listeners.forEach((fn) => fn(state));
}

export const progress = {
  get: () => state,
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  isSectionDone: (id) => Boolean(state.sections[id]),
  setSectionDone(id, done = true) {
    if (done) state.sections[id] = Date.now();
    else delete state.sections[id];
    save();
  },
  recordQuiz(chapterId, score, total, answers) {
    const prev = state.quizzes[chapterId];
    state.quizzes[chapterId] = {
      best: Math.max(prev?.best ?? 0, score),
      last: score,
      total,
      attempts: (prev?.attempts ?? 0) + 1,
      answers,
      at: Date.now(),
    };
    save();
  },
  quiz: (chapterId) => state.quizzes[chapterId] ?? null,
  setPractice(id, status) {
    if (status) state.practice[id] = status;
    else delete state.practice[id];
    save();
  },
  practiceStatus: (id) => state.practice[id] ?? null,
  setCheck(id, correct) {
    state.checks[id] = correct;
    save();
  },
  setRecall(id, seen = true) {
    state.recall[id] = seen;
    save();
  },
  setLast(route) {
    state.last = route;
    try {
      storage()?.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  },
  reset() {
    state = empty();
    save();
  },
  exportJson: () => JSON.stringify(state, null, 2),
  importJson(text) {
    const data = JSON.parse(text);
    if (typeof data !== 'object' || !data.sections) throw new Error('Not a progress file');
    state = { ...empty(), ...data };
    save();
  },
};

export const QUIZ_PASS = 0.7;

/** Completion summary for one chapter. */
export function chapterStats(ch) {
  const sectionIds = ch.sections.map((s) => s.id);
  const sectionsDone = sectionIds.filter((id) => state.sections[id]).length;
  const q = state.quizzes[ch.id];
  const quizPassed = Boolean(q && q.best / q.total >= QUIZ_PASS);
  const practiceDone = ch.practice.filter((p) => state.practice[p.id] === 'got').length;
  // Weighted: lesson sections 60%, quiz 25%, practice 15%.
  const pct =
    (sectionIds.length ? (sectionsDone / sectionIds.length) * 0.6 : 0.6) +
    (quizPassed ? 0.25 : q ? 0.25 * Math.min(1, q.best / q.total / QUIZ_PASS) * 0.5 : 0) +
    (ch.practice.length ? (practiceDone / ch.practice.length) * 0.15 : 0.15);
  const complete = sectionsDone === sectionIds.length && quizPassed;
  return { sectionsDone, sectionsTotal: sectionIds.length, quiz: q, quizPassed, practiceDone, practiceTotal: ch.practice.length, pct: Math.min(1, pct), complete };
}
