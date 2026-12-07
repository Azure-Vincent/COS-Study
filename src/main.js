import { chapters } from './content/index.js';
import { h, stripHtml, escapeHtml, fill } from './lib/dom.js';
import { renderBlocks, choiceQuestion, codeBlock } from './lib/render.js';
import { progress, chapterStats, QUIZ_PASS } from './lib/progress.js';
import { WIDGET_REGISTRY, mountWidget } from './widgets/index.js';

const app = document.getElementById('app');
const nav = document.getElementById('chapter-nav');
const main = document.getElementById('main');
const bySlug = new Map(chapters.map((c) => [c.slug, c]));

const UNITS = ['Foundations', 'Process management', 'Concurrency', 'Memory', 'Storage & I/O', 'Projects', 'Systems in practice', 'Review'];

/* ------------------------------------------------------------------ routing */

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { parts, query: new URLSearchParams(query) };
}

const link = (...parts) => `#/${parts.map(encodeURIComponent).join('/')}`;

function route() {
  const { parts, query } = parseRoute();
  closeNav();
  let view;
  let title = 'COS Study';
  const [a, slug, b, c] = parts;
  if (!a) [view, title] = [dashboard(), 'Dashboard'];
  else if (a === 'c' && bySlug.has(slug)) {
    const ch = bySlug.get(slug);
    if (!b) [view, title] = [chapterHome(ch), ch.title];
    else if (b === 's') {
      const idx = ch.sections.findIndex((s) => s.id === c);
      [view, title] = idx === -1 ? [notFound(), 'Not found'] : [sectionView(ch, idx), `${ch.sections[idx].number} ${ch.sections[idx].title}`];
    } else if (b === 'quiz') [view, title] = [quizView(ch), `Quiz — ${ch.title}`];
    else if (b === 'practice') [view, title] = [practiceView(ch, query.get('level')), `Practice — ${ch.title}`];
    else if (b === 'recall') [view, title] = [recallView(ch), `Check yourself — ${ch.title}`];
    else [view, title] = [notFound(), 'Not found'];
  } else if (a === 'lab') [view, title] = [labView(slug), 'Simulator lab'];
  else if (a === 'glossary') [view, title] = [glossaryView(query.get('q') || ''), 'Glossary'];
  else if (a === 'search') [view, title] = [searchView(query.get('q') || ''), 'Search'];
  else if (a === 'progress') [view, title] = [progressView(), 'Progress'];
  else [view, title] = [notFound(), 'Not found'];

  fill(main, view);
  document.title = `${title} · COS Study`;
  if (parts.length) progress.setLast(location.hash);
  renderNav(parts);
  window.scrollTo({ top: 0 });
  const heading = main.querySelector('h1');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
}

/* ------------------------------------------------------------------ navigation */

function renderNav(parts = parseRoute().parts) {
  const [a, slug, b, c] = parts;
  const groups = UNITS.map((unit) => {
    const list = chapters.filter((ch) => ch.unit === unit);
    if (!list.length) return null;
    return h(
      'li',
      { class: 'nav-unit' },
      h('span', { class: 'nav-unit-label' }, unit),
      h(
        'ul',
        {},
        list.map((ch) => {
          const st = chapterStats(ch);
          const active = a === 'c' && slug === ch.slug;
          return h(
            'li',
            {},
            h(
              'a',
              { href: link('c', ch.slug), class: `nav-chapter${active ? ' is-active' : ''}`, 'aria-current': active && !b ? 'page' : null },
              h('span', { class: 'nav-num' }, ch.number),
              h('span', { class: 'nav-title' }, ch.title),
              ring(st.pct, st.complete, `${Math.round(st.pct * 100)}% complete`),
            ),
            active
              ? h(
                  'ul',
                  { class: 'nav-sections' },
                  ch.sections.map((s) =>
                    h('li', {}, h('a', { href: link('c', ch.slug, 's', s.id), class: c === s.id ? 'is-active' : '', 'aria-current': c === s.id ? 'page' : null }, h('span', { class: `dot${progress.isSectionDone(s.id) ? ' done' : ''}`, 'aria-label': progress.isSectionDone(s.id) ? 'completed' : 'not completed' }), `${s.number} ${s.title}`)),
                  ),
                  h('li', {}, h('a', { href: link('c', ch.slug, 'recall'), class: b === 'recall' ? 'is-active' : '' }, h('span', { class: 'dot ghost', 'aria-hidden': 'true' }), 'Check yourself')),
                  h('li', {}, h('a', { href: link('c', ch.slug, 'quiz'), class: b === 'quiz' ? 'is-active' : '' }, h('span', { class: `dot${st.quizPassed ? ' done' : ''}`, 'aria-hidden': 'true' }), 'Quiz')),
                  h('li', {}, h('a', { href: link('c', ch.slug, 'practice'), class: b === 'practice' ? 'is-active' : '' }, h('span', { class: `dot${st.practiceDone === st.practiceTotal && st.practiceTotal ? ' done' : ''}`, 'aria-hidden': 'true' }), 'Practice problems')),
                )
              : null,
          );
        }),
      ),
    );
  });
  fill(nav, 
    h(
      'ul',
      { class: 'nav-top' },
      h('li', {}, h('a', { href: '#/', class: `nav-link${!a ? ' is-active' : ''}` }, '⌂ Dashboard')),
      h('li', {}, h('a', { href: '#/lab', class: `nav-link${a === 'lab' ? ' is-active' : ''}` }, '⚙ Simulator lab')),
      h('li', {}, h('a', { href: '#/glossary', class: `nav-link${a === 'glossary' ? ' is-active' : ''}` }, '≡ Glossary')),
      h('li', {}, h('a', { href: '#/progress', class: `nav-link${a === 'progress' ? ' is-active' : ''}` }, '✓ Progress')),
    ),
    h('ul', { class: 'nav-chapters' }, groups),
  );
}

function ring(pct, complete, label) {
  const r = 8;
  const circ = 2 * Math.PI * r;
  const span = h('span', { class: `ring${complete ? ' complete' : ''}`, role: 'img', 'aria-label': label, title: label });
  span.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="${r}" class="ring-bg"/><circle cx="10" cy="10" r="${r}" class="ring-fg" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - pct)}" transform="rotate(-90 10 10)"/></svg>`;
  return span;
}

function progressBar(pct, label) {
  return h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pct * 100), 'aria-label': label }, h('div', { class: 'progress-fill', style: { width: `${pct * 100}%` } }));
}

const navToggle = document.getElementById('nav-toggle');
function closeNav() {
  app.classList.remove('nav-open');
  navToggle.setAttribute('aria-expanded', 'false');
}
navToggle.addEventListener('click', () => {
  const open = !app.classList.contains('nav-open');
  app.classList.toggle('nav-open', open);
  navToggle.setAttribute('aria-expanded', String(open));
  if (open) nav.querySelector('a')?.focus();
});
document.getElementById('scrim').addEventListener('click', closeNav);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && app.classList.contains('nav-open')) {
    closeNav();
    navToggle.focus();
  }
  if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) {
    e.preventDefault();
    document.getElementById('search-input').focus();
  }
});

/* ------------------------------------------------------------------ theme + search */

const themeBtn = document.getElementById('theme-toggle');
function applyTheme(t) {
  if (t) document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  const dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  themeBtn.setAttribute('aria-pressed', String(dark));
  themeBtn.querySelector('span').textContent = dark ? '☾' : '☀';
}
applyTheme(localStorage.getItem('cos-study:theme'));
themeBtn.addEventListener('click', () => {
  const dark = themeBtn.getAttribute('aria-pressed') === 'true';
  const next = dark ? 'light' : 'dark';
  localStorage.setItem('cos-study:theme', next);
  applyTheme(next);
});

document.getElementById('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = document.getElementById('search-input').value.trim();
  if (q) location.hash = `#/search?q=${encodeURIComponent(q)}`;
});

/* ------------------------------------------------------------------ views */

function pageHeader(eyebrow, title, lead) {
  return h('header', { class: 'page-head' }, eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null, h('h1', {}, title), lead ? h('div', { class: 'lead', html: lead }) : null);
}

function totals() {
  const all = chapters.map((ch) => [ch, chapterStats(ch)]);
  const sum = (k) => all.reduce((s, [, st]) => s + st[k], 0);
  return {
    all,
    sectionsDone: sum('sectionsDone'),
    sectionsTotal: sum('sectionsTotal'),
    quizzesPassed: all.filter(([, st]) => st.quizPassed).length,
    practiceDone: sum('practiceDone'),
    practiceTotal: sum('practiceTotal'),
    pct: all.reduce((s, [, st]) => s + st.pct, 0) / all.length,
  };
}

function nextStep(ch) {
  const st = chapterStats(ch);
  const s = ch.sections.find((x) => !progress.isSectionDone(x.id));
  if (s) return { href: link('c', ch.slug, 's', s.id), label: `${s.number} ${s.title}` };
  if (!st.quizPassed) return { href: link('c', ch.slug, 'quiz'), label: `Quiz: ${ch.title}` };
  if (st.practiceDone < st.practiceTotal) return { href: link('c', ch.slug, 'practice'), label: `Practice: ${ch.title}` };
  return null;
}

function dashboard() {
  const t = totals();
  const last = progress.get().last;
  const firstOpen = chapters.map((ch) => [ch, nextStep(ch)]).find(([, n]) => n);
  const outstanding = chapters.map((ch) => [ch, nextStep(ch)]).filter(([, n]) => n);
  const started = t.sectionsDone > 0 || t.quizzesPassed > 0;
  return h(
    'div',
    { class: 'dashboard' },
    h(
      'section',
      { class: 'hero' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'COP 4610 · Computer Operating Systems'),
        h('h1', {}, 'Learn how an operating system really works'),
        h('p', { class: 'lead' }, 'Fifteen interactive lessons, from what a CPU does on every cycle to cloud virtualization. Step through worked examples, run the algorithms yourself in live simulators, and check your understanding as you go.'),
        h('div', { class: 'btn-row' },
          started && last ? h('a', { class: 'btn btn-lg', href: last }, 'Continue where you left off') : h('a', { class: 'btn btn-lg', href: firstOpen ? firstOpen[1].href : link('c', chapters[0].slug) }, started ? 'Continue' : 'Start with Chapter 2'),
          h('a', { class: 'btn btn-lg btn-ghost', href: '#/lab' }, 'Open the simulator lab'),
        ),
      ),
      h('div', { class: 'hero-stats' },
        h('div', { class: 'big-ring' }, ring(t.pct, t.pct >= 1, `Overall ${Math.round(t.pct * 100)}% complete`), h('span', { class: 'big-ring-num' }, `${Math.round(t.pct * 100)}%`), h('span', { class: 'big-ring-label' }, 'overall')),
        h('dl', { class: 'mini-stats' },
          h('div', {}, h('dt', {}, 'Lesson sections'), h('dd', {}, `${t.sectionsDone} / ${t.sectionsTotal}`)),
          h('div', {}, h('dt', {}, 'Quizzes passed'), h('dd', {}, `${t.quizzesPassed} / ${chapters.length}`)),
          h('div', {}, h('dt', {}, 'Practice solved'), h('dd', {}, `${t.practiceDone} / ${t.practiceTotal}`)),
        ),
      ),
    ),
    outstanding.length && started
      ? h('section', { class: 'panel' }, h('h2', {}, 'Up next'), h('ul', { class: 'next-list' }, outstanding.slice(0, 4).map(([ch, n]) => h('li', {}, h('a', { href: n.href }, h('span', { class: 'muted' }, `Ch ${ch.number} · `), n.label)))))
      : null,
    ...UNITS.map((unit) => {
      const list = t.all.filter(([ch]) => ch.unit === unit);
      if (!list.length) return null;
      return h('section', { class: 'unit' }, h('h2', {}, unit), h('div', { class: 'card-grid' }, list.map(([ch, st]) => chapterCard(ch, st))));
    }),
    syllabusMap(),
  );
}

function chapterCard(ch, st) {
  const status = st.complete ? 'Complete' : st.sectionsDone || st.quiz ? 'In progress' : 'Not started';
  return h(
    'article',
    { class: `card${st.complete ? ' is-complete' : ''}` },
    h('p', { class: 'card-eyebrow' }, `Chapter ${ch.number}`, h('span', { class: `badge ${st.complete ? 'good' : st.sectionsDone ? 'warn' : ''}` }, status)),
    h('h3', {}, h('a', { href: link('c', ch.slug), class: 'stretched' }, ch.title)),
    h('p', { class: 'card-summary' }, ch.summary),
    progressBar(st.pct, `${ch.title} progress`),
    h('p', { class: 'card-meta' }, `${st.sectionsDone}/${st.sectionsTotal} sections · quiz ${st.quiz ? `${st.quiz.best}/${st.quiz.total}` : '—'} · practice ${st.practiceDone}/${st.practiceTotal}`),
  );
}

function syllabusMap() {
  const rows = [
    ['Functions and characteristics of operating systems', ['foundations']],
    ['Process management: processes and threads', ['processes', 'threads']],
    ['Resource allocation and scheduling', ['cpu-scheduling', 'main-memory']],
    ['Programming project', ['c-and-linux', 'projects-shell']],
    ['Process collaboration and synchronization', ['processes', 'synchronization']],
    ['Deadlocks and their prevention', ['deadlock']],
    ['Virtual memory organization', ['main-memory']],
    ['Virtual memory management', ['virtual-memory']],
    ['Input/output management and disk scheduling', ['storage-file-systems', 'io-protection-security']],
    ['Introduction to cloud computing', ['cloud-computing']],
    ['Case studies: research projects', ['case-studies']],
  ];
  return h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Syllabus map'),
    h('p', { class: 'muted' }, 'Where each COP 4610 syllabus topic is taught in this tool. Your instructor\'s syllabus is final on topics, notation and conventions.'),
    h('div', { class: 'table-wrap' }, h('table', { class: 'compact' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '#'), h('th', { scope: 'col' }, 'Syllabus topic'), h('th', { scope: 'col' }, 'Chapters'))),
      h('tbody', {}, rows.map(([topic, slugs], i) => h('tr', {}, h('td', {}, i + 1), h('th', { scope: 'row' }, topic), h('td', {}, slugs.filter((s) => bySlug.has(s)).map((s, j) => [j ? ', ' : '', h('a', { href: link('c', s) }, `${bySlug.get(s).number} ${bySlug.get(s).title}`)]))))))),
  );
}

function chapterTabs(ch, active) {
  const tabs = [['lesson', 'Lesson', link('c', ch.slug)], ['recall', 'Check yourself', link('c', ch.slug, 'recall')], ['quiz', 'Quiz', link('c', ch.slug, 'quiz')], ['practice', 'Practice', link('c', ch.slug, 'practice')]];
  return h('nav', { class: 'tabs', 'aria-label': `${ch.title} activities` }, tabs.map(([k, label, href]) => h('a', { href, class: k === active ? 'is-active' : '', 'aria-current': k === active ? 'page' : null }, label)));
}

function crumbs(ch, extra) {
  return h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/' }, 'Dashboard'), ' / ', h('a', { href: link('c', ch.slug) }, `Ch ${ch.number} ${ch.title}`), extra ? [' / ', h('span', {}, extra)] : null);
}

function chapterHome(ch) {
  const st = chapterStats(ch);
  const n = nextStep(ch);
  return h(
    'article',
    { class: 'chapter' },
    crumbs(ch),
    pageHeader(`Chapter ${ch.number} · ${ch.unit}`, ch.title, null),
    chapterTabs(ch, 'lesson'),
    h('aside', { class: 'callout callout-key big-idea' }, h('p', { class: 'callout-title' }, 'The big idea'), h('div', { html: ch.bigIdea })),
    h('section', { class: 'panel' }, h('h2', {}, 'By the end of this chapter you can'), h('ul', { class: 'objectives' }, ch.objectives.map((o) => h('li', { html: o })))),
    h(
      'section',
      { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h2', {}, 'Lessons'), h('span', { class: 'muted' }, `${st.sectionsDone} of ${st.sectionsTotal} complete`)),
      progressBar(st.sectionsDone / st.sectionsTotal, 'Lesson progress'),
      h('ol', { class: 'section-list' }, ch.sections.map((s) => {
        const done = progress.isSectionDone(s.id);
        const widgets = s.blocks.filter((b) => b.type === 'widget').length;
        const checks = s.blocks.filter((b) => b.type === 'check').length;
        return h('li', { class: done ? 'is-done' : '' }, h('a', { href: link('c', ch.slug, 's', s.id) }, h('span', { class: `dot${done ? ' done' : ''}`, 'aria-hidden': 'true' }), h('span', { class: 'sec-num' }, s.number), h('span', { class: 'sec-title' }, s.title), h('span', { class: 'sec-meta' }, [widgets ? `${widgets} simulator${widgets > 1 ? 's' : ''}` : '', checks ? `${checks} check${checks > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')), h('span', { class: 'visually-hidden' }, done ? ' (completed)' : '')));
      })),
      n ? h('a', { class: 'btn', href: n.href }, st.sectionsDone ? `Continue: ${n.label}` : 'Start the first lesson') : h('p', { class: 'verdict good' }, 'Chapter complete. Revisit any lesson or retake the quiz any time.'),
    ),
    h('section', { class: 'panel activity-grid' },
      activityCard('Check yourself', `${ch.checkYourself.length} quick recall questions with answers.`, link('c', ch.slug, 'recall')),
      activityCard('Quiz', st.quiz ? `Best score ${st.quiz.best}/${st.quiz.total} (${st.quizPassed ? 'passed' : `pass mark ${Math.round(QUIZ_PASS * 100)}%`}).` : `${ch.quiz.length} questions with explanations for every choice.`, link('c', ch.slug, 'quiz')),
      activityCard('Practice problems', `${st.practiceDone}/${st.practiceTotal} solved. Full worked answers included.`, link('c', ch.slug, 'practice')),
    ),
  );
}

const activityCard = (title, text, href) => h('a', { class: 'activity', href }, h('h3', {}, title), h('p', {}, text));

function sectionView(ch, idx) {
  const s = ch.sections[idx];
  const prev = idx > 0 ? ch.sections[idx - 1] : null;
  const next = idx < ch.sections.length - 1 ? ch.sections[idx + 1] : null;
  const doneBtn = h('button', { type: 'button', class: 'btn' });
  const sync = () => {
    const done = progress.isSectionDone(s.id);
    doneBtn.textContent = done ? '✓ Completed — mark as not done' : 'Mark this lesson complete';
    doneBtn.classList.toggle('btn-ghost', done);
    doneBtn.setAttribute('aria-pressed', String(done));
  };
  doneBtn.addEventListener('click', () => {
    progress.setSectionDone(s.id, !progress.isSectionDone(s.id));
    sync();
    renderNav();
  });
  sync();
  const nextHref = next ? link('c', ch.slug, 's', next.id) : link('c', ch.slug, 'recall');
  const continueBtn = h('a', { class: 'btn btn-ghost', href: nextHref, onclick: () => {
    if (!progress.isSectionDone(s.id)) progress.setSectionDone(s.id, true);
  } }, next ? `Complete & continue → ${next.number}` : 'Complete & check yourself →');
  return h(
    'article',
    { class: 'lesson' },
    crumbs(ch, `${s.number}`),
    pageHeader(`Chapter ${ch.number} · Lesson ${idx + 1} of ${ch.sections.length}`, `${s.number} ${s.title}`, null),
    progressBar((idx + 1) / ch.sections.length, 'Position in chapter'),
    h('div', { class: 'prose' }, renderBlocks(s.blocks, { key: s.id })),
    h('div', { class: 'lesson-actions' }, doneBtn, continueBtn),
    h('nav', { class: 'pager', 'aria-label': 'Lesson navigation' },
      prev ? h('a', { href: link('c', ch.slug, 's', prev.id), rel: 'prev' }, h('small', {}, 'Previous'), `${prev.number} ${prev.title}`) : h('a', { href: link('c', ch.slug), rel: 'prev' }, h('small', {}, 'Back to'), 'Chapter overview'),
      next ? h('a', { href: link('c', ch.slug, 's', next.id), rel: 'next' }, h('small', {}, 'Next'), `${next.number} ${next.title}`) : h('a', { href: link('c', ch.slug, 'quiz'), rel: 'next' }, h('small', {}, 'Next'), 'Chapter quiz'),
    ),
  );
}

function recallView(ch) {
  const items = ch.checkYourself.map((c, i) => {
    const id = `${ch.id}-recall-${i}`;
    const d = h('details', { class: 'reveal', open: Boolean(progress.get().recall[id]) }, h('summary', {}, h('span', { class: 'reveal-label' }, `Question ${i + 1}`), h('span', { html: c.q })), h('div', { class: 'reveal-body', html: c.a }));
    d.addEventListener('toggle', () => d.open && progress.setRecall(id));
    return d;
  });
  return h('article', {}, crumbs(ch, 'Check yourself'), pageHeader(`Chapter ${ch.number}`, 'Check yourself', 'Answer each question in your own words before opening it. These cover the core ideas of the chapter.'), chapterTabs(ch, 'recall'), h('div', { class: 'stack' }, items), h('div', { class: 'lesson-actions' }, h('a', { class: 'btn', href: link('c', ch.slug, 'quiz') }, 'Take the quiz →')));
}

function quizView(ch) {
  const answers = new Array(ch.quiz.length).fill(null);
  const scoreEl = h('div', { class: 'quiz-score', 'aria-live': 'polite' });
  const prev = progress.quiz(ch.id);
  const list = h('ol', { class: 'quiz-list' });
  const update = () => {
    const answered = answers.filter((a) => a !== null).length;
    const correct = answers.filter((a) => a === true).length;
    if (answered < ch.quiz.length) {
      fill(scoreEl, h('p', {}, `${answered} of ${ch.quiz.length} answered · ${correct} correct so far`), progressBar(answered / ch.quiz.length, 'Quiz progress'));
    } else {
      progress.recordQuiz(ch.id, correct, ch.quiz.length, answers);
      renderNav();
      const pass = correct / ch.quiz.length >= QUIZ_PASS;
      fill(scoreEl, 
        h('p', { class: `verdict ${pass ? 'good' : 'bad'}` }, `Score: ${correct} / ${ch.quiz.length} (${Math.round((correct / ch.quiz.length) * 100)}%). ${pass ? 'Passed — chapter quiz complete.' : `Pass mark is ${Math.round(QUIZ_PASS * 100)}%. Review the explanations above, revisit the lessons, and try again.`}`),
        h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', onclick: () => route() }, 'Retake quiz'), h('a', { class: 'btn btn-ghost', href: link('c', ch.slug, 'practice') }, 'Go to practice problems →')),
      );
    }
  };
  ch.quiz.forEach((q, i) => {
    const cq = choiceQuestion(q, { number: i + 1, onAnswer: (_, correct) => ((answers[i] = correct), update()) });
    list.append(h('li', { class: 'quiz-item' }, cq.el));
  });
  update();
  return h(
    'article',
    {},
    crumbs(ch, 'Quiz'),
    pageHeader(`Chapter ${ch.number}`, `Quiz: ${ch.title}`, `Choose one answer per question. Every choice comes with an explanation — read the ones you got wrong. ${prev ? `Your best so far: ${prev.best}/${prev.total} (${prev.attempts} attempt${prev.attempts > 1 ? 's' : ''}).` : ''}`),
    chapterTabs(ch, 'quiz'),
    list,
    h('div', { class: 'quiz-footer' }, scoreEl),
  );
}

function practiceView(ch, levelFilter) {
  const levels = ['Easy', 'Medium', 'Exam'];
  const items = ch.practice.filter((p) => !levelFilter || p.level === levelFilter);
  const filter = h('div', { class: 'filter-row', role: 'group', 'aria-label': 'Filter by difficulty' },
    h('a', { href: link('c', ch.slug, 'practice'), class: `chip${!levelFilter ? ' is-active' : ''}`, 'aria-current': !levelFilter ? 'true' : null }, `All (${ch.practice.length})`),
    levels.map((l) => {
      const count = ch.practice.filter((p) => p.level === l).length;
      return count ? h('a', { href: `${link('c', ch.slug, 'practice')}?level=${l}`, class: `chip${levelFilter === l ? ' is-active' : ''}`, 'aria-current': levelFilter === l ? 'true' : null }, `${l} (${count})`) : null;
    }),
  );
  const cards = items.map((p) => {
    const n = ch.practice.indexOf(p) + 1;
    const status = h('div', { class: 'self-grade', role: 'group', 'aria-label': 'How did it go?' });
    const drawStatus = () => {
      const cur = progress.practiceStatus(p.id);
      fill(status, 
        h('span', { class: 'muted small' }, 'How did it go?'),
        h('button', { type: 'button', class: `btn btn-sm ${cur === 'got' ? '' : 'btn-ghost'}`, 'aria-pressed': String(cur === 'got'), onclick: () => (progress.setPractice(p.id, cur === 'got' ? null : 'got'), drawStatus(), renderNav()) }, '✓ I solved it'),
        h('button', { type: 'button', class: `btn btn-sm ${cur === 'review' ? 'btn-warn' : 'btn-ghost'}`, 'aria-pressed': String(cur === 'review'), onclick: () => (progress.setPractice(p.id, cur === 'review' ? null : 'review'), drawStatus(), renderNav()) }, '↻ Needs review'),
      );
    };
    drawStatus();
    const answer = h('details', { class: 'answer' }, h('summary', {}, 'Show the worked answer'), h('div', { class: 'answer-body' }, h('div', { html: p.answer }), p.answerCode ? codeBlock({ language: 'c', code: p.answerCode }) : null));
    const st = progress.practiceStatus(p.id);
    return h('li', { class: `practice-card${st === 'got' ? ' is-done' : ''}`, id: p.id },
      h('div', { class: 'practice-head' }, h('span', { class: 'practice-num' }, `Problem ${n}`), h('span', { class: `badge level-${p.level.toLowerCase()}` }, p.level), st ? h('span', { class: `badge ${st === 'got' ? 'good' : 'warn'}` }, st === 'got' ? 'Solved' : 'Review') : null),
      h('div', { class: 'practice-prompt', html: p.prompt }),
      p.code ? codeBlock({ language: 'c', code: p.code }) : null,
      answer,
      status,
    );
  });
  return h('article', {}, crumbs(ch, 'Practice'), pageHeader(`Chapter ${ch.number}`, `Practice: ${ch.title}`, 'Solve each problem on paper first, then open the worked answer and grade yourself. Problems marked “Needs review” stay outstanding on your progress page.'), chapterTabs(ch, 'practice'), filter, h('ol', { class: 'practice-list' }, cards));
}

function labView(active) {
  const names = Object.keys(WIDGET_REGISTRY);
  const current = names.includes(active) ? active : names[0];
  const w = WIDGET_REGISTRY[current];
  return h(
    'article',
    { class: 'lab' },
    pageHeader('Simulator lab', 'Run the algorithms yourself', 'Every simulator starts with the guide\'s own example and accepts your own inputs, so you can check hand-worked answers or explore “what if?” questions.'),
    h('nav', { class: 'filter-row', 'aria-label': 'Simulators' }, names.map((n) => h('a', { href: link('lab', n), class: `chip${n === current ? ' is-active' : ''}`, 'aria-current': n === current ? 'page' : null }, WIDGET_REGISTRY[n].title))),
    h('div', { class: 'widget-frame' }, mountWidget(current, {})),
    bySlug.has(w.chapter) ? h('p', { class: 'muted' }, 'Learn the theory: ', h('a', { href: link('c', w.chapter) }, `Chapter ${bySlug.get(w.chapter).number} — ${bySlug.get(w.chapter).title}`)) : null,
  );
}

function glossaryEntries() {
  const out = [];
  for (const ch of chapters) {
    for (const s of ch.sections) {
      for (const b of s.blocks) {
        if (b.type === 'definitions') for (const it of b.items) out.push({ term: it.term, html: it.html, ch, s });
      }
    }
  }
  return out.sort((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }));
}

function glossaryView(initial) {
  const entries = glossaryEntries();
  const listEl = h('dl', { class: 'glossary' });
  const count = h('p', { class: 'muted', 'aria-live': 'polite' });
  const draw = (q) => {
    const needle = q.toLowerCase();
    const hits = entries.filter((e) => !needle || e.term.toLowerCase().includes(needle) || stripHtml(e.html).toLowerCase().includes(needle));
    count.textContent = `${hits.length} term${hits.length === 1 ? '' : 's'}`;
    fill(listEl, ...hits.flatMap((e) => [h('dt', {}, e.term), h('dd', {}, h('div', { html: e.html }), h('a', { class: 'small', href: link('c', e.ch.slug, 's', e.s.id) }, `${e.s.number} ${e.s.title}`))]));
  };
  const input = h('input', { type: 'search', value: initial, placeholder: 'Filter terms…', 'aria-label': 'Filter glossary', oninput: (e) => draw(e.target.value) });
  draw(initial);
  return h('article', {}, pageHeader('Reference', 'Glossary', 'Every term defined in the lessons, with a link back to where it is explained.'), h('div', { class: 'field field-wide' }, input), count, listEl);
}

function searchIndex() {
  if (searchIndex.cache) return searchIndex.cache;
  const docs = [];
  for (const ch of chapters) {
    for (const s of ch.sections) {
      const text = s.blocks.map((b) => blockText(b)).join(' ');
      docs.push({ ch, s, title: `${s.number} ${s.title}`, text, href: link('c', ch.slug, 's', s.id) });
    }
    docs.push({ ch, title: `Quiz — ${ch.title}`, text: ch.quiz.map((q) => stripHtml(q.question)).join(' '), href: link('c', ch.slug, 'quiz') });
    docs.push({ ch, title: `Practice — ${ch.title}`, text: ch.practice.map((p) => stripHtml(p.prompt)).join(' '), href: link('c', ch.slug, 'practice') });
  }
  searchIndex.cache = docs;
  return docs;
}

function blockText(b) {
  const parts = [b.html, b.title, b.text, b.intro, b.conclusion, b.caption, b.code, b.question, b.prompt, b.answer];
  if (b.items) parts.push(...b.items.map((x) => (typeof x === 'string' ? x : `${x.term} ${x.html}`)));
  if (b.steps) parts.push(...b.steps);
  if (b.rows) parts.push(...b.rows.flat().map(String));
  if (b.headers) parts.push(...b.headers);
  return stripHtml(parts.filter(Boolean).join(' '));
}

function searchView(q) {
  document.getElementById('search-input').value = q;
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const results = terms.length
    ? searchIndex()
        .map((d) => {
          const lower = d.text.toLowerCase();
          const titleLower = d.title.toLowerCase();
          if (!terms.every((t) => lower.includes(t) || titleLower.includes(t))) return null;
          const score = terms.reduce((s, t) => s + (titleLower.includes(t) ? 10 : 0) + lower.split(t).length - 1, 0);
          const at = Math.max(0, lower.indexOf(terms[0]) - 60);
          const snippet = d.text.slice(at, at + 200);
          return { ...d, score, snippet };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .slice(0, 40)
    : [];
  const mark = (text) => {
    let html = escapeHtml(text);
    for (const t of terms) html = html.replace(new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>');
    return html;
  };
  return h(
    'article',
    {},
    pageHeader('Search', q ? `Results for “${q}”` : 'Search the lessons', null),
    h('p', { class: 'muted', role: 'status' }, terms.length ? `${results.length} result${results.length === 1 ? '' : 's'}` : 'Type a term in the search box above (press / to jump there).'),
    h('ol', { class: 'search-results' }, results.map((r) => h('li', {}, h('a', { href: r.href }, r.title), h('span', { class: 'muted small' }, ` · Chapter ${r.ch.number} ${r.ch.title}`), h('p', { html: `…${mark(r.snippet)}…` })))),
  );
}

function progressView() {
  const t = totals();
  const review = [];
  for (const ch of chapters) for (const p of ch.practice) if (progress.practiceStatus(p.id) === 'review') review.push([ch, p]);
  const fileInput = h('input', { type: 'file', accept: 'application/json', class: 'visually-hidden', id: 'import-file' });
  const msg = h('p', { role: 'status', class: 'muted' });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    if (!f) return;
    try {
      progress.importJson(await f.text());
      route();
    } catch (err) {
      msg.textContent = `Import failed: ${err.message}`;
    }
  });
  return h(
    'article',
    {},
    pageHeader('Your progress', 'Completed and outstanding material', `Overall ${Math.round(t.pct * 100)}% complete. A chapter is complete when every lesson is marked done and its quiz is passed (≥ ${Math.round(QUIZ_PASS * 100)}%). Progress is saved in this browser.`),
    h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Chapter', 'Lessons', 'Quiz (best)', 'Practice', 'Next step'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, t.all.map(([ch, st]) => {
        const n = nextStep(ch);
        return h('tr', {}, h('th', { scope: 'row' }, h('a', { href: link('c', ch.slug) }, `${ch.number}. ${ch.title}`)), h('td', {}, `${st.sectionsDone}/${st.sectionsTotal}`), h('td', { class: st.quizPassed ? 'is-good' : '' }, st.quiz ? `${st.quiz.best}/${st.quiz.total}${st.quizPassed ? ' ✓' : ''}` : '—'), h('td', {}, `${st.practiceDone}/${st.practiceTotal}`), h('td', {}, n ? h('a', { href: n.href }, n.label) : h('span', { class: 'badge good' }, 'Complete')));
      })))),
    review.length
      ? h('section', { class: 'panel' }, h('h2', {}, 'Problems marked “Needs review”'), h('ul', {}, review.map(([ch, p]) => h('li', {}, h('a', { href: `${link('c', ch.slug, 'practice')}` }, `Ch ${ch.number} · Problem ${ch.practice.indexOf(p) + 1}`), ' — ', stripHtml(p.prompt).slice(0, 110), '…'))))
      : null,
    h('section', { class: 'panel' }, h('h2', {}, 'Manage progress'),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => {
          const blob = new Blob([progress.exportJson()], { type: 'application/json' });
          const a = h('a', { href: URL.createObjectURL(blob), download: 'cos-study-progress.json' });
          document.body.append(a);
          a.click();
          a.remove();
        } }, 'Export progress'),
        h('label', { class: 'btn btn-ghost', for: 'import-file' }, 'Import progress'), fileInput,
        h('button', { type: 'button', class: 'btn btn-danger', onclick: () => {
          if (confirm('Reset all progress? This cannot be undone.')) {
            progress.reset();
            route();
          }
        } }, 'Reset all progress'),
      ),
      msg,
    ),
  );
}

function notFound() {
  return h('article', {}, pageHeader(null, 'Page not found', 'That lesson does not exist.'), h('a', { class: 'btn', href: '#/' }, 'Back to the dashboard'));
}

window.addEventListener('hashchange', route);
route();
