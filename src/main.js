import { chapters } from './content/index.js';
import { h, append, stripHtml, escapeHtml, fill } from './lib/dom.js';
import { renderBlocks, choiceQuestion, codeBlock } from './lib/render.js';
import { progress, chapterStats, QUIZ_PASS } from './lib/progress.js';
import { icon } from './lib/icons.js';
import { toast, confirmDialog } from './lib/feedback.js';
import { WIDGET_REGISTRY, mountWidget } from './widgets/index.js';

const app = document.getElementById('app');
const nav = document.getElementById('chapter-nav');
const main = document.getElementById('main');
const bySlug = new Map(chapters.map((c) => [c.slug, c]));

const UNITS = [
  ['Foundations', 'Hardware basics, the OS\'s role, and the C and Linux tools used throughout the course.'],
  ['Process management', 'Processes, threads and how the CPU is shared among them.'],
  ['Concurrency', 'Making cooperating threads correct, and what happens when they wait on each other forever.'],
  ['Memory', 'Address translation, paging and virtual memory.'],
  ['Storage & I/O', 'Disks, file systems, device I/O and protection.'],
  ['Projects', 'Putting the system calls together by building a shell.'],
  ['Systems in practice', 'Virtualization, the cloud, and how Linux and Windows apply these ideas.'],
  ['Review', 'Formulas, algorithm summaries and a mixed practice set.'],
];
const pct = (x) => `${Math.round(x * 100)}%`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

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
  closeNav(false);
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
  } else if (a === 'lab') [view, title] = [labView(slug), slug && WIDGET_REGISTRY[slug] ? `${WIDGET_REGISTRY[slug].title} simulator` : 'Simulator lab'];
  else if (a === 'glossary') [view, title] = [glossaryView(query.get('q') || ''), 'Glossary'];
  else if (a === 'search') [view, title] = [searchView(query.get('q') || ''), 'Search'];
  else if (a === 'progress') [view, title] = [progressView(), 'Progress'];
  else [view, title] = [notFound(), 'Not found'];

  view.classList.add('view');
  fill(main, view);
  document.title = `${title} · COS Study`;
  if (parts.length) progress.setLast(location.hash);
  if (a !== 'search') document.getElementById('search-input').value = '';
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
  const topLink = (href, ic, label, active) =>
    h('li', {}, h('a', { href, class: `nav-link${active ? ' is-active' : ''}`, 'aria-current': active ? 'page' : null }, icon(ic), h('span', {}, label)));
  const groups = UNITS.map(([unit]) => {
    const list = chapters.filter((ch) => ch.unit === unit);
    if (!list.length) return null;
    return h(
      'li',
      { class: 'nav-unit' },
      h('span', { class: 'nav-unit-label', id: `unit-${unit.replace(/\W+/g, '-')}` }, unit),
      h(
        'ul',
        { 'aria-labelledby': `unit-${unit.replace(/\W+/g, '-')}` },
        list.map((ch) => {
          const st = chapterStats(ch);
          const active = a === 'c' && slug === ch.slug;
          return h(
            'li',
            {},
            h(
              'a',
              { href: link('c', ch.slug), class: `nav-chapter${active ? ' is-active' : ''}`, 'aria-current': active && !b ? 'page' : null, 'aria-expanded': active ? 'true' : 'false' },
              h('span', { class: 'nav-num', 'aria-hidden': 'true' }, ch.number),
              h('span', { class: 'nav-title' }, h('span', { class: 'visually-hidden' }, `Chapter ${ch.number}: `), ch.title),
              ring(st.pct, st.complete, st.complete ? 'Complete' : `${pct(st.pct)} complete`),
            ),
            active ? chapterSubnav(ch, st, b, c) : null,
          );
        }),
      ),
    );
  });
  fill(
    nav,
    h(
      'ul',
      { class: 'nav-top' },
      topLink('#/', 'home', 'Dashboard', !a),
      topLink('#/lab', 'lab', 'Simulator lab', a === 'lab'),
      topLink('#/glossary', 'book', 'Glossary', a === 'glossary'),
      topLink('#/progress', 'chart', 'My progress', a === 'progress'),
    ),
    h('ul', { class: 'nav-chapters' }, groups),
  );
}

function chapterSubnav(ch, st, b, c) {
  const item = (href, label, done, active, extra, cls) =>
    h('li', { class: cls || null }, h('a', { href, class: active ? 'is-active' : '', 'aria-current': active ? 'page' : null }, statusDot(done), h('span', {}, label), extra));
  return h(
    'ul',
    { class: 'nav-sections', 'aria-label': `${ch.title} contents` },
    ch.sections.map((s) => item(link('c', ch.slug, 's', s.id), `${s.number} ${s.title}`, progress.isSectionDone(s.id), c === s.id)),
    item(link('c', ch.slug, 'recall'), 'Check yourself', null, b === 'recall', null, 'nav-sep-before'),
    item(link('c', ch.slug, 'quiz'), 'Quiz', st.quizPassed, b === 'quiz', st.quiz ? h('span', { class: 'nav-score' }, `${st.quiz.best}/${st.quiz.total}`) : null),
    item(link('c', ch.slug, 'practice'), 'Practice problems', st.practiceTotal > 0 && st.practiceDone === st.practiceTotal, b === 'practice', h('span', { class: 'nav-score' }, `${st.practiceDone}/${st.practiceTotal}`)),
  );
}

function statusDot(done) {
  if (done === null) return h('span', { class: 'dot ghost', 'aria-hidden': 'true' });
  return h('span', { class: `dot${done ? ' done' : ''}`, role: 'img', 'aria-label': done ? 'completed' : 'not completed' }, done ? icon('check', { size: 10 }) : null);
}

function ring(value, complete, label) {
  const r = 8;
  const circ = 2 * Math.PI * r;
  const span = h('span', { class: `ring${complete ? ' complete' : ''}`, role: 'img', 'aria-label': label, title: label });
  span.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="${r}" class="ring-bg"/><circle cx="10" cy="10" r="${r}" class="ring-fg" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - value)}" transform="rotate(-90 10 10)"/>${complete ? '<path d="m6.5 10.2 2.3 2.3 4.7-4.8" class="ring-check"/>' : ''}</svg>`;
  return span;
}

function progressBar(value, label, { size = '' } = {}) {
  return h('div', { class: `progress ${size}`, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(value * 100), 'aria-label': label }, h('div', { class: 'progress-fill', style: { width: `${value * 100}%` } }));
}

const navToggle = document.getElementById('nav-toggle');
const narrow = matchMedia('(max-width: 900px)');
function setNav(open) {
  app.classList.toggle('nav-open', open);
  navToggle.setAttribute('aria-expanded', String(open));
  navToggle.setAttribute('aria-label', open ? 'Close chapter menu' : 'Open chapter menu');
  // While the drawer covers the page on small screens, keep focus and screen readers inside it.
  main.inert = open && narrow.matches;
}
function closeNav(returnFocus = true) {
  const wasOpen = app.classList.contains('nav-open');
  setNav(false);
  if (wasOpen && returnFocus) navToggle.focus();
}
navToggle.addEventListener('click', () => {
  const open = !app.classList.contains('nav-open');
  setNav(open);
  if (open) (nav.querySelector('.is-active') || nav.querySelector('a'))?.focus();
});
narrow.addEventListener('change', () => setNav(false));
document.getElementById('scrim').addEventListener('click', () => closeNav());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && app.classList.contains('nav-open')) closeNav();
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) {
    e.preventDefault();
    document.getElementById('search-input').focus();
  }
});

/* ------------------------------------------------------------------ theme + search */

const themeBtn = document.getElementById('theme-toggle');
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme(t) {
  if (t) document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  const dark = t ? t === 'dark' : prefersDark.matches;
  themeBtn.setAttribute('aria-pressed', String(dark));
  themeBtn.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
}
const storedTheme = () => {
  try {
    return localStorage.getItem('cos-study:theme');
  } catch {
    return null;
  }
};
applyTheme(storedTheme());
prefersDark.addEventListener('change', () => applyTheme(storedTheme()));
themeBtn.addEventListener('click', () => {
  const next = themeBtn.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark';
  try {
    localStorage.setItem('cos-study:theme', next);
  } catch {
    /* theme just won't persist */
  }
  applyTheme(next);
});

document.getElementById('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('search-input');
  const q = input.value.trim();
  if (q) location.hash = `#/search?q=${encodeURIComponent(q)}`;
  else input.focus();
});

/* ------------------------------------------------------------------ shared view parts */

function pageHeader({ eyebrow, title, lead, crumbs: trail, aside }) {
  return h(
    'header',
    { class: 'page-head' },
    trail || null,
    h('div', { class: 'page-head-row' }, h('div', { class: 'page-head-text' }, eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null, h('h1', {}, title)), aside || null),
    lead ? h('p', { class: 'lead', html: lead }) : null,
  );
}

function crumbs(...items) {
  const list = [['Dashboard', '#/'], ...items];
  return h(
    'nav',
    { class: 'crumbs', 'aria-label': 'Breadcrumb' },
    h('ol', {}, list.map(([label, href], i) => h('li', {}, href && i < list.length - 1 ? h('a', { href }, label) : h('span', { 'aria-current': 'page' }, label)))),
  );
}
const chapterCrumb = (ch) => [`Ch ${ch.number} · ${ch.title}`, link('c', ch.slug)];

function emptyState(ic, title, text, action) {
  return h('div', { class: 'empty' }, h('span', { class: 'empty-icon' }, icon(ic, { size: 28 })), h('p', { class: 'empty-title' }, title), text ? h('p', { class: 'empty-text', html: text }) : null, action || null);
}

function statusBadge(st) {
  if (st.complete) return h('span', { class: 'badge good' }, icon('check', { size: 12 }), 'Complete');
  if (st.sectionsDone || st.quiz || st.practiceDone) return h('span', { class: 'badge info' }, 'In progress');
  return null;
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
    chaptersComplete: all.filter(([, st]) => st.complete).length,
    pct: all.reduce((s, [, st]) => s + st.pct, 0) / all.length,
  };
}

function nextStep(ch) {
  const st = chapterStats(ch);
  const s = ch.sections.find((x) => !progress.isSectionDone(x.id));
  if (s) return { href: link('c', ch.slug, 's', s.id), label: `${s.number} ${s.title}`, kind: 'Lesson' };
  if (!st.quizPassed) return { href: link('c', ch.slug, 'quiz'), label: `${ch.title} quiz`, kind: 'Quiz' };
  if (st.practiceDone < st.practiceTotal) return { href: link('c', ch.slug, 'practice'), label: `${ch.title} practice`, kind: 'Practice' };
  return null;
}

function chapterTabs(ch, active) {
  const st = chapterStats(ch);
  const tabs = [
    ['lesson', 'Lessons', link('c', ch.slug), `${st.sectionsDone}/${st.sectionsTotal}`],
    ['recall', 'Check yourself', link('c', ch.slug, 'recall'), String(ch.checkYourself.length)],
    ['quiz', 'Quiz', link('c', ch.slug, 'quiz'), st.quiz ? `${st.quiz.best}/${st.quiz.total}` : String(ch.quiz.length)],
    ['practice', 'Practice', link('c', ch.slug, 'practice'), `${st.practiceDone}/${st.practiceTotal}`],
  ];
  return h('nav', { class: 'tabs', 'aria-label': `${ch.title} activities` }, tabs.map(([k, label, href, count]) => h('a', { href, class: k === active ? 'is-active' : '', 'aria-current': k === active ? 'page' : null }, label, h('span', { class: 'tab-count' }, count))));
}

/* ------------------------------------------------------------------ dashboard */

function dashboard() {
  const t = totals();
  const last = progress.get().last;
  const upcoming = chapters.map((ch) => [ch, nextStep(ch)]).filter(([, n]) => n);
  const started = t.sectionsDone > 0 || t.quizzesPassed > 0 || t.practiceDone > 0;
  const resume = started ? (last && last !== '#/' ? last : upcoming[0]?.[1].href) : link('c', chapters[0].slug, 's', chapters[0].sections[0].id);
  return h(
    'div',
    { class: 'dashboard' },
    h(
      'section',
      { class: 'hero', 'aria-labelledby': 'hero-title' },
      h('div', { class: 'hero-main' },
        h('p', { class: 'eyebrow' }, 'COP 4610 · Computer Operating Systems'),
        h('h1', { id: 'hero-title' }, started ? 'Welcome back' : 'Learn how an operating system really works'),
        h('p', { class: 'lead' }, started
          ? `You have completed ${plural(t.sectionsDone, 'lesson')} and passed ${t.quizzesPassed} ${t.quizzesPassed === 1 ? 'quiz' : 'quizzes'}. Pick up where you left off, or choose any chapter below.`
          : 'Fifteen chapters of step-by-step lessons, from what the CPU does on every cycle to cloud virtualization. Work through examples one step at a time, run the algorithms in live simulators, and check your understanding as you go.'),
        h('div', { class: 'btn-row' },
          resume ? h('a', { class: 'btn btn-lg', href: resume }, started ? 'Continue learning' : 'Start the first lesson', icon('arrowRight')) : null,
          h('a', { class: 'btn btn-lg btn-secondary', href: '#/lab' }, icon('lab'), 'Simulator lab'),
        ),
      ),
      h('div', { class: 'hero-stats', 'aria-label': 'Overall progress' },
        h('div', { class: 'big-ring' }, ring(t.pct, t.pct >= 1, `Overall ${pct(t.pct)} complete`), h('span', { class: 'big-ring-num', 'aria-hidden': 'true' }, pct(t.pct)), h('span', { class: 'big-ring-label', 'aria-hidden': 'true' }, 'overall')),
        h('dl', { class: 'mini-stats' },
          h('div', {}, h('dt', {}, 'Lessons'), h('dd', {}, `${t.sectionsDone}/${t.sectionsTotal}`)),
          h('div', {}, h('dt', {}, 'Quizzes passed'), h('dd', {}, `${t.quizzesPassed}/${chapters.length}`)),
          h('div', {}, h('dt', {}, 'Practice solved'), h('dd', {}, `${t.practiceDone}/${t.practiceTotal}`)),
        ),
      ),
    ),
    started && upcoming.length
      ? h('section', { class: 'panel', 'aria-labelledby': 'next-title' },
          h('div', { class: 'panel-head' }, h('h2', { id: 'next-title' }, 'Up next'), h('a', { href: '#/progress', class: 'link-quiet' }, 'All progress', icon('right', { size: 14 }))),
          h('ul', { class: 'next-list' }, upcoming.slice(0, 3).map(([ch, n]) => h('li', {}, h('a', { href: n.href }, h('span', { class: 'next-kind' }, n.kind), h('span', { class: 'next-label' }, n.label), h('span', { class: 'next-ch' }, `Chapter ${ch.number}`), icon('right'))))))
      : !started
        ? h('section', { class: 'how', 'aria-label': 'How the study tool works' },
            howStep('book', 'Learn', 'Each chapter is split into short lessons with worked examples you can step through.'),
            howStep('lab', 'Experiment', 'Simulators let you run scheduling, paging, Banker\'s and disk algorithms on your own inputs.'),
            howStep('question', 'Check', 'Knowledge checks, a quiz and practice problems explain every answer.'),
            howStep('chart', 'Track', 'Mark lessons complete; your progress is saved in this browser.'))
        : null,
    ...UNITS.map(([unit, blurb]) => {
      const list = t.all.filter(([ch]) => ch.unit === unit);
      if (!list.length) return null;
      const id = `u-${unit.replace(/\W+/g, '-')}`;
      return h('section', { class: 'unit', 'aria-labelledby': id }, h('div', { class: 'unit-head' }, h('h2', { id }, unit), h('p', { class: 'muted' }, blurb)), h('div', { class: 'card-grid' }, list.map(([ch, st]) => chapterCard(ch, st))));
    }),
    syllabusMap(),
  );
}

const howStep = (ic, title, text) => h('div', { class: 'how-step' }, h('span', { class: 'how-icon' }, icon(ic, { size: 22 })), h('h2', {}, title), h('p', {}, text));

function chapterCard(ch, st) {
  return h(
    'article',
    { class: `card${st.complete ? ' is-complete' : ''}` },
    h('div', { class: 'card-top' }, h('span', { class: 'card-num' }, `Chapter ${ch.number}`), statusBadge(st)),
    h('h3', { class: 'card-title' }, h('a', { href: link('c', ch.slug), class: 'stretched' }, ch.title)),
    h('p', { class: 'card-summary' }, ch.summary),
    h('div', { class: 'card-foot' },
      progressBar(st.pct, `${ch.title}: ${pct(st.pct)} complete`, { size: 'progress-sm' }),
      h('p', { class: 'card-meta' }, `${st.sectionsDone}/${st.sectionsTotal} lessons · ${st.quiz ? `quiz ${st.quiz.best}/${st.quiz.total}` : `${ch.quiz.length}-question quiz`} · ${st.practiceDone}/${st.practiceTotal} practice`),
    ),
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
    'details',
    { class: 'panel disclosure' },
    h('summary', {}, h('span', { class: 'disclosure-title' }, 'Syllabus map'), h('span', { class: 'muted small' }, 'Where each COP 4610 syllabus topic is taught'), icon('chevron', { className: 'disclosure-chevron' })),
    h('p', { class: 'muted small' }, 'Your instructor\'s syllabus is final on topics, notation and conventions.'),
    h('div', { class: 'table-wrap' }, h('table', { class: 'compact' }, h('caption', { class: 'visually-hidden' }, 'Syllabus topics and the chapters that teach them'), h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '#'), h('th', { scope: 'col' }, 'Syllabus topic'), h('th', { scope: 'col' }, 'Chapters'))),
      h('tbody', {}, rows.map(([topic, slugs], i) => h('tr', {}, h('td', {}, i + 1), h('th', { scope: 'row' }, topic), h('td', {}, slugs.filter((s) => bySlug.has(s)).map((s, j) => [j ? ', ' : '', h('a', { href: link('c', s) }, `${bySlug.get(s).number} ${bySlug.get(s).title}`)]))))))),
  );
}

/* ------------------------------------------------------------------ chapter pages */

function chapterHome(ch) {
  const st = chapterStats(ch);
  const n = nextStep(ch);
  const cta = n
    ? h('a', { class: 'btn btn-lg', href: n.href }, st.sectionsDone || st.quiz ? `Continue: ${n.label}` : 'Start the first lesson', icon('arrowRight'))
    : h('p', { class: 'verdict good' }, icon('check'), 'Chapter complete. Revisit any lesson or retake the quiz at any time.');
  return h(
    'article',
    { class: 'chapter' },
    pageHeader({ crumbs: crumbs([`Ch ${ch.number} · ${ch.title}`]), eyebrow: `Chapter ${ch.number} · ${ch.unit}`, title: ch.title, lead: ch.summary, aside: statusBadge(st) }),
    h('div', { class: 'chapter-cta' },
      cta,
      h('dl', { class: 'inline-stats' },
        h('div', {}, h('dt', {}, 'Lessons'), h('dd', {}, `${st.sectionsDone}/${st.sectionsTotal}`)),
        h('div', {}, h('dt', {}, 'Quiz'), h('dd', {}, st.quiz ? `${st.quiz.best}/${st.quiz.total}${st.quizPassed ? ' ✓' : ''}` : 'not taken')),
        h('div', {}, h('dt', {}, 'Practice'), h('dd', {}, `${st.practiceDone}/${st.practiceTotal}`)),
      ),
    ),
    chapterTabs(ch, 'lesson'),
    h('div', { class: 'chapter-grid' },
      h('div', {},
        h('aside', { class: 'callout callout-key big-idea', 'aria-label': 'The big idea' }, h('p', { class: 'callout-title' }, icon('bulb'), 'The big idea'), h('div', { html: ch.bigIdea })),
        h(
          'section',
          { class: 'panel', 'aria-labelledby': 'lessons-title' },
          h('div', { class: 'panel-head' }, h('h2', { id: 'lessons-title' }, 'Lessons'), h('span', { class: 'muted small' }, `${st.sectionsDone} of ${st.sectionsTotal} complete`)),
          progressBar(st.sectionsDone / st.sectionsTotal, 'Lessons completed', { size: 'progress-sm' }),
          h('ol', { class: 'section-list' }, ch.sections.map((s) => {
            const done = progress.isSectionDone(s.id);
            const widgets = s.blocks.filter((b) => b.type === 'widget').length;
            const checks = s.blocks.filter((b) => b.type === 'check').length;
            const isNext = n && n.href === link('c', ch.slug, 's', s.id);
            return h('li', { class: `${done ? 'is-done' : ''}${isNext ? ' is-next' : ''}` }, h('a', { href: link('c', ch.slug, 's', s.id) },
              statusDot(done),
              h('span', { class: 'sec-num' }, s.number),
              h('span', { class: 'sec-title' }, s.title, isNext ? h('span', { class: 'badge info' }, 'Next') : null),
              h('span', { class: 'sec-meta' }, widgets ? h('span', { title: 'Interactive simulators' }, icon('lab', { size: 14 }), widgets) : null, checks ? h('span', { title: 'Knowledge checks' }, icon('question', { size: 14 }), checks) : null)));
          })),
        ),
      ),
      h('aside', { class: 'chapter-side' },
        h('section', { class: 'panel', 'aria-labelledby': 'obj-title' }, h('h2', { id: 'obj-title', class: 'h-sm' }, 'You will be able to'), h('ul', { class: 'objectives' }, ch.objectives.map((o) => h('li', {}, icon('target', { size: 16 }), h('span', { html: o }))))),
        h('section', { class: 'panel', 'aria-labelledby': 'act-title' }, h('h2', { id: 'act-title', class: 'h-sm' }, 'After the lessons'),
          h('ul', { class: 'activity-list' },
            activity('Check yourself', `${ch.checkYourself.length} short recall questions`, link('c', ch.slug, 'recall'), 'eye'),
            activity('Quiz', st.quiz ? `Best ${st.quiz.best}/${st.quiz.total} · pass mark ${pct(QUIZ_PASS)}` : `${ch.quiz.length} questions, every answer explained`, link('c', ch.slug, 'quiz'), 'question', st.quizPassed),
            activity('Practice problems', `${st.practiceDone}/${st.practiceTotal} solved · worked answers`, link('c', ch.slug, 'practice'), 'pencil', st.practiceTotal > 0 && st.practiceDone === st.practiceTotal),
          )),
      ),
    ),
  );
}

const activity = (title, text, href, ic, done) =>
  h('li', {}, h('a', { class: 'activity', href }, h('span', { class: 'activity-icon' }, icon(ic)), h('span', { class: 'activity-text' }, h('b', {}, title, done ? h('span', { class: 'visually-hidden' }, ' (done)') : null), h('small', {}, text)), done ? icon('check', { className: 'activity-done' }) : icon('right', { size: 16 })));

function sectionView(ch, idx) {
  const s = ch.sections[idx];
  const prev = idx > 0 ? ch.sections[idx - 1] : null;
  const next = idx < ch.sections.length - 1 ? ch.sections[idx + 1] : null;
  const nextHref = next ? link('c', ch.slug, 's', next.id) : link('c', ch.slug, 'recall');
  const nextLabel = next ? `${next.number} ${next.title}` : 'Check yourself';

  const statusChip = h('span', { class: 'badge' });
  const toggle = h('button', { type: 'button', class: 'btn btn-secondary' });
  const primary = h('a', { class: 'btn', href: nextHref });
  const sync = () => {
    const done = progress.isSectionDone(s.id);
    fill(statusChip, done ? [icon('check', { size: 12 }), 'Completed'] : 'Not completed');
    statusChip.className = `badge ${done ? 'good' : ''}`;
    fill(toggle, done ? [icon('refresh', { size: 16 }), 'Mark as not done'] : [icon('check', { size: 16 }), 'Mark complete']);
    toggle.setAttribute('aria-pressed', String(done));
    fill(primary, done ? 'Next: ' : 'Complete & continue: ', h('span', { class: 'btn-label-trunc' }, nextLabel), icon('arrowRight'));
  };
  toggle.addEventListener('click', () => {
    const done = !progress.isSectionDone(s.id);
    progress.setSectionDone(s.id, done);
    sync();
    renderNav();
    toast(done ? `Lesson ${s.number} marked complete` : `Lesson ${s.number} marked as not done`, done ? 'success' : 'info');
  });
  primary.addEventListener('click', () => {
    if (!progress.isSectionDone(s.id)) {
      progress.setSectionDone(s.id, true);
      toast(`Lesson ${s.number} marked complete`);
    }
  });
  sync();
  return h(
    'article',
    { class: 'lesson' },
    pageHeader({
      crumbs: crumbs(chapterCrumb(ch), [`Lesson ${s.number}`]),
      eyebrow: `Lesson ${idx + 1} of ${ch.sections.length}`,
      title: `${s.number} ${s.title}`,
      aside: statusChip,
    }),
    progressBar((idx + 1) / ch.sections.length, `Lesson ${idx + 1} of ${ch.sections.length}`, { size: 'progress-sm' }),
    h('div', { class: 'prose' }, renderBlocks(s.blocks, { key: s.id })),
    h('footer', { class: 'lesson-footer' },
      h('div', { class: 'lesson-footer-main' },
        h('p', { class: 'lesson-footer-hint' }, next ? 'Finished reading? Mark this lesson complete and move on.' : 'Last lesson of the chapter. Next: recall questions, then the quiz.'),
        h('div', { class: 'btn-row' }, toggle, primary),
      ),
      h('nav', { class: 'pager', 'aria-label': 'Lesson navigation' },
        prev ? h('a', { href: link('c', ch.slug, 's', prev.id), rel: 'prev' }, icon('left', { size: 16 }), h('span', {}, h('small', {}, 'Previous lesson'), `${prev.number} ${prev.title}`)) : h('a', { href: link('c', ch.slug), rel: 'prev' }, icon('left', { size: 16 }), h('span', {}, h('small', {}, 'Back to'), 'Chapter overview')),
        h('a', { href: link('c', ch.slug), class: 'pager-mid' }, icon('list', { size: 16 }), h('span', {}, 'All lessons')),
      ),
    ),
  );
}

function recallView(ch) {
  const items = ch.checkYourself.map((c, i) => {
    const id = `${ch.id}-recall-${i}`;
    const d = h('details', { class: 'reveal', open: Boolean(progress.get().recall[id]) }, h('summary', {}, h('span', { class: 'reveal-label' }, `Question ${i + 1}`), h('span', { class: 'reveal-prompt', html: c.q }), h('span', { class: 'reveal-toggle', 'aria-hidden': 'true' })), h('div', { class: 'reveal-body', html: c.a }));
    d.addEventListener('toggle', () => d.open && progress.setRecall(id));
    return d;
  });
  return h(
    'article',
    {},
    pageHeader({ crumbs: crumbs(chapterCrumb(ch), ['Check yourself']), eyebrow: `Chapter ${ch.number}`, title: 'Check yourself', lead: 'Answer each question in your own words, then open it to compare with the model answer.' }),
    chapterTabs(ch, 'recall'),
    items.length ? h('div', { class: 'stack' }, items) : emptyState('eye', 'No recall questions in this chapter', 'Go straight to the quiz instead.'),
    h('div', { class: 'next-action' }, h('p', {}, 'Ready to test yourself?'), h('a', { class: 'btn', href: link('c', ch.slug, 'quiz') }, 'Take the quiz', icon('arrowRight'))),
  );
}

function quizView(ch) {
  const answers = new Array(ch.quiz.length).fill(null);
  const scoreEl = h('div', { class: 'quiz-score', 'aria-live': 'polite' });
  const prev = progress.quiz(ch.id);
  const list = h('ol', { class: 'quiz-list' });
  const footer = h('div', { class: 'quiz-footer' }, scoreEl);
  const update = () => {
    const answered = answers.filter((a) => a !== null).length;
    const correct = answers.filter((a) => a === true).length;
    if (answered < ch.quiz.length) {
      fill(scoreEl, h('div', { class: 'quiz-progress-row' }, h('span', {}, h('b', {}, `${answered} of ${ch.quiz.length}`), ' answered'), h('span', { class: 'muted' }, `${correct} correct`)), progressBar(answered / ch.quiz.length, 'Questions answered', { size: 'progress-sm' }));
    } else {
      progress.recordQuiz(ch.id, correct, ch.quiz.length, answers);
      renderNav();
      const pass = correct / ch.quiz.length >= QUIZ_PASS;
      footer.classList.add('is-done');
      fill(
        scoreEl,
        h('p', { class: `verdict ${pass ? 'good' : 'bad'}` }, icon(pass ? 'check' : 'alert'), h('span', {}, h('b', {}, `${correct} / ${ch.quiz.length} (${pct(correct / ch.quiz.length)}). `), pass ? 'Passed — this chapter\'s quiz is complete.' : `The pass mark is ${pct(QUIZ_PASS)}. Read the explanations above, revisit the lessons, then try again.`)),
        h('div', { class: 'btn-row' }, h('button', { type: 'button', class: pass ? 'btn btn-secondary' : 'btn', onclick: () => route() }, icon('refresh', { size: 16 }), 'Retake quiz'), h('a', { class: pass ? 'btn' : 'btn btn-secondary', href: link('c', ch.slug, 'practice') }, 'Practice problems', icon('arrowRight'))),
      );
      toast(pass ? `Quiz passed: ${correct}/${ch.quiz.length}` : `Quiz score: ${correct}/${ch.quiz.length}`, pass ? 'success' : 'info');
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
    pageHeader({
      crumbs: crumbs(chapterCrumb(ch), ['Quiz']),
      eyebrow: `Chapter ${ch.number}`,
      title: `Quiz: ${ch.title}`,
      lead: `${ch.quiz.length} questions. Choose one answer for each; you'll see straight away whether it is right and why. Pass mark ${pct(QUIZ_PASS)}.`,
      aside: prev ? h('span', { class: `badge ${prev.best / prev.total >= QUIZ_PASS ? 'good' : 'info'}` }, `Best ${prev.best}/${prev.total}`) : null,
    }),
    chapterTabs(ch, 'quiz'),
    list,
    footer,
  );
}

function practiceView(ch, levelFilter) {
  const levels = ['Easy', 'Medium', 'Exam'];
  const items = ch.practice.filter((p) => !levelFilter || p.level === levelFilter);
  const filter = h('nav', { class: 'filter-row', 'aria-label': 'Filter by difficulty' },
    h('a', { href: link('c', ch.slug, 'practice'), class: `chip${!levelFilter ? ' is-active' : ''}`, 'aria-current': !levelFilter ? 'page' : null }, `All (${ch.practice.length})`),
    levels.map((l) => {
      const count = ch.practice.filter((p) => p.level === l).length;
      return count ? h('a', { href: `${link('c', ch.slug, 'practice')}?level=${l}`, class: `chip${levelFilter === l ? ' is-active' : ''}`, 'aria-current': levelFilter === l ? 'page' : null }, `${l} (${count})`) : null;
    }),
  );
  const cards = items.map((p) => {
    const n = ch.practice.indexOf(p) + 1;
    const card = h('li', { class: 'practice-card', id: p.id });
    const badgeSlot = h('span');
    const status = h('div', { class: 'self-grade', role: 'group', 'aria-label': `Problem ${n}: how did it go?` });
    const drawStatus = () => {
      const cur = progress.practiceStatus(p.id);
      card.classList.toggle('is-done', cur === 'got');
      card.classList.toggle('is-review', cur === 'review');
      fill(badgeSlot, cur ? h('span', { class: `badge ${cur === 'got' ? 'good' : 'warn'}` }, cur === 'got' ? [icon('check', { size: 12 }), 'Solved'] : 'Needs review') : null);
      const set = (val, msg) => () => {
        const next = cur === val ? null : val;
        progress.setPractice(p.id, next);
        drawStatus();
        renderNav();
        toast(next ? msg : `Problem ${n} status cleared`, next ? 'success' : 'info');
      };
      fill(
        status,
        h('span', { class: 'self-grade-label' }, 'How did it go?'),
        h('button', { type: 'button', class: `btn btn-sm ${cur === 'got' ? 'btn-success' : 'btn-secondary'}`, 'aria-pressed': String(cur === 'got'), onclick: set('got', `Problem ${n} marked solved`) }, icon('check', { size: 14 }), 'I solved it'),
        h('button', { type: 'button', class: `btn btn-sm ${cur === 'review' ? 'btn-warn' : 'btn-secondary'}`, 'aria-pressed': String(cur === 'review'), onclick: set('review', `Problem ${n} saved for review`) }, icon('refresh', { size: 14 }), 'Needs review'),
      );
    };
    drawStatus();
    const answer = h('details', { class: 'answer' }, h('summary', {}, icon('eye', { size: 16 }), h('span', { class: 'answer-closed' }, 'Show the worked answer'), h('span', { class: 'answer-open' }, 'Hide the worked answer')), h('div', { class: 'answer-body' }, h('div', { html: p.answer }), p.answerCode ? codeBlock({ language: 'c', code: p.answerCode }) : null));
    append(card, [
      h('div', { class: 'practice-head' }, h('h2', { class: 'practice-num' }, `Problem ${n}`), h('span', { class: `badge level-${p.level.toLowerCase()}` }, p.level), badgeSlot),
      h('div', { class: 'practice-prompt', html: p.prompt }),
      p.code ? codeBlock({ language: 'c', code: p.code }) : null,
      answer,
      status,
    ]);
    return card;
  });
  return h(
    'article',
    {},
    pageHeader({ crumbs: crumbs(chapterCrumb(ch), ['Practice']), eyebrow: `Chapter ${ch.number}`, title: `Practice: ${ch.title}`, lead: 'Solve each problem on paper first, then open the worked answer and grade yourself. Problems marked <b>Needs review</b> are listed on your progress page.' }),
    chapterTabs(ch, 'practice'),
    filter,
    cards.length ? h('ol', { class: 'practice-list' }, cards) : emptyState('pencil', `No ${levelFilter || ''} problems in this chapter`, null, h('a', { class: 'btn btn-secondary', href: link('c', ch.slug, 'practice') }, 'Show all problems')),
  );
}

/* ------------------------------------------------------------------ lab, glossary, search, progress */

function labView(active) {
  const names = Object.keys(WIDGET_REGISTRY);
  if (!active || !WIDGET_REGISTRY[active]) {
    return h(
      'article',
      { class: 'lab' },
      pageHeader({ eyebrow: 'Simulator lab', title: 'Run the algorithms yourself', lead: 'Each simulator starts with the study guide\'s own example. Change the inputs to check answers you worked out by hand, or to see what happens in other cases.' }),
      h('ul', { class: 'sim-grid' }, names.map((n) => {
        const w = WIDGET_REGISTRY[n];
        const ch = bySlug.get(w.chapter);
        return h('li', { class: 'sim-card' }, h('span', { class: 'sim-icon' }, icon(w.icon || 'lab', { size: 20 })), h('h2', {}, h('a', { href: link('lab', n), class: 'stretched' }, w.title)), h('p', {}, w.description), ch ? h('span', { class: 'sim-ch' }, `Chapter ${ch.number} · ${ch.title}`) : null);
      })),
    );
  }
  const w = WIDGET_REGISTRY[active];
  const ch = bySlug.get(w.chapter);
  const picker = h('label', { class: 'field sim-picker' }, h('span', {}, 'Switch simulator'), h('select', { onchange: (e) => (location.hash = link('lab', e.target.value)) }, names.map((n) => h('option', { value: n, selected: n === active }, WIDGET_REGISTRY[n].title))));
  return h(
    'article',
    { class: 'lab' },
    pageHeader({ crumbs: crumbs(['Simulator lab', '#/lab'], [w.title]), eyebrow: 'Simulator lab', title: w.title, lead: w.description, aside: picker }),
    h('div', { class: 'widget-frame' }, mountWidget(active, {})),
    ch ? h('p', { class: 'related' }, icon('book', { size: 16 }), 'Learn the theory in ', h('a', { href: link('c', w.chapter) }, `Chapter ${ch.number}: ${ch.title}`)) : null,
  );
}

function glossaryEntries() {
  const out = [];
  for (const ch of chapters) for (const s of ch.sections) for (const b of s.blocks) if (b.type === 'definitions') for (const it of b.items) out.push({ term: it.term, html: it.html, ch, s });
  return out.sort((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }));
}

function glossaryView(initial) {
  const entries = glossaryEntries();
  const listEl = h('div', { class: 'glossary-list' });
  const count = h('p', { class: 'muted small', 'aria-live': 'polite' });
  const letterOf = (t) => (/[a-z]/i.test(t[0]) ? t[0].toUpperCase() : '#');
  const draw = (q) => {
    const needle = q.trim().toLowerCase();
    const hits = entries.filter((e) => !needle || e.term.toLowerCase().includes(needle) || stripHtml(e.html).toLowerCase().includes(needle));
    count.textContent = needle ? `${plural(hits.length, 'term')} match “${q.trim()}”` : `${plural(hits.length, 'term')}`;
    if (!hits.length) {
      fill(listEl, emptyState('search', 'No matching terms', 'Try a shorter word, or search the full lessons instead.', h('a', { class: 'btn btn-secondary', href: `#/search?q=${encodeURIComponent(q)}` }, icon('search', { size: 16 }), `Search lessons for “${q}”`)));
      return;
    }
    const groups = new Map();
    for (const e of hits) groups.set(letterOf(e.term), [...(groups.get(letterOf(e.term)) || []), e]);
    fill(listEl, [...groups].map(([letter, list]) => h('section', { class: 'glossary-group', 'aria-label': letter }, h('h2', { class: 'glossary-letter' }, letter), h('dl', { class: 'glossary' }, list.flatMap((e) => [h('dt', {}, e.term), h('dd', {}, h('div', { html: e.html }), h('a', { class: 'glossary-src', href: link('c', e.ch.slug, 's', e.s.id) }, `Lesson ${e.s.number} ${e.s.title}`))])))));
  };
  const input = h('input', { type: 'search', value: initial, placeholder: 'Filter terms, e.g. “page fault”', 'aria-label': 'Filter glossary', oninput: (e) => draw(e.target.value) });
  draw(initial);
  return h('article', {}, pageHeader({ eyebrow: 'Reference', title: 'Glossary', lead: 'Every term defined in the lessons, with a link back to the lesson that explains it.' }), h('div', { class: 'filter-bar' }, h('span', { class: 'filter-icon' }, icon('search', { size: 18 })), input), count, listEl);
}

function searchIndex() {
  if (searchIndex.cache) return searchIndex.cache;
  const docs = [];
  for (const ch of chapters) {
    for (const s of ch.sections) docs.push({ ch, kind: 'Lesson', title: `${s.number} ${s.title}`, text: s.blocks.map(blockText).join(' '), href: link('c', ch.slug, 's', s.id) });
    docs.push({ ch, kind: 'Quiz', title: `Quiz: ${ch.title}`, text: ch.quiz.map((q) => stripHtml(q.question)).join(' '), href: link('c', ch.slug, 'quiz') });
    docs.push({ ch, kind: 'Practice', title: `Practice: ${ch.title}`, text: ch.practice.map((p) => stripHtml(p.prompt)).join(' '), href: link('c', ch.slug, 'practice') });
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
          return { ...d, score, snippet: d.text.slice(at, at + 200) };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .slice(0, 40)
    : [];
  const mark = (text) => {
    let html = escapeHtml(text);
    for (const t of terms) html = html.replace(new RegExp(`(${escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>');
    return html;
  };
  const suggestions = ['deadlock', 'page fault', 'semaphore', 'round robin', 'TLB', 'fork', 'inode', 'thrashing'];
  const suggest = h('p', { class: 'suggest' }, 'Try: ', suggestions.map((s, i) => [i ? ' ' : '', h('a', { class: 'chip chip-sm', href: `#/search?q=${encodeURIComponent(s)}` }, s)]));
  let body;
  if (!terms.length) body = emptyState('search', 'Search all lessons, quizzes and practice problems', 'Type in the search box at the top of the page (press <kbd>/</kbd> to jump there).', suggest);
  else if (!results.length) body = emptyState('search', `No results for “${q}”`, 'Check the spelling, use fewer words, or browse the glossary.', h('div', { class: 'btn-row center' }, h('a', { class: 'btn btn-secondary', href: `#/glossary?q=${encodeURIComponent(q)}` }, icon('book', { size: 16 }), 'Look it up in the glossary'), suggest));
  else
    body = h('ol', { class: 'search-results' }, results.map((r) => h('li', {}, h('a', { href: r.href, class: 'result-link' }, h('span', { class: 'result-kind' }, r.kind), h('span', { class: 'result-title' }, r.title)), h('span', { class: 'result-ch' }, `Chapter ${r.ch.number} · ${r.ch.title}`), h('p', { html: `…${mark(r.snippet)}…` }))));
  return h('article', {}, pageHeader({ eyebrow: 'Search', title: q ? `Results for “${q}”` : 'Search' }), terms.length ? h('p', { class: 'muted small', role: 'status' }, results.length ? `${plural(results.length, 'result')}${results.length === 40 ? ' (showing the best 40)' : ''}` : '') : null, body);
}

function progressView() {
  const t = totals();
  const review = [];
  for (const ch of chapters) for (const p of ch.practice) if (progress.practiceStatus(p.id) === 'review') review.push([ch, p]);
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', class: 'visually-hidden', id: 'import-file', tabindex: -1, 'aria-label': 'Choose a progress file to import' });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    if (!f) return;
    try {
      progress.importJson(await f.text());
      route();
      toast('Progress imported');
    } catch (err) {
      toast(`Import failed: ${err.message === 'Not a progress file' ? 'that file is not a COS Study progress file' : 'the file could not be read'}`, 'error', { timeout: 5000 });
    }
    fileInput.value = '';
  });
  const stat = (label, value, sub) => h('div', { class: 'stat-card' }, h('span', { class: 'stat-card-value' }, value), h('span', { class: 'stat-card-label' }, label), sub ? h('span', { class: 'stat-card-sub' }, sub) : null);
  return h(
    'article',
    {},
    pageHeader({ eyebrow: 'My progress', title: 'Completed and outstanding material', lead: `A chapter counts as complete when every lesson is marked done and its quiz is passed (${pct(QUIZ_PASS)} or more). Progress is saved in this browser only — export it to move it to another device.` }),
    h('div', { class: 'stat-cards' },
      stat('Overall', pct(t.pct)),
      stat('Chapters complete', `${t.chaptersComplete}/${chapters.length}`),
      stat('Lessons', `${t.sectionsDone}/${t.sectionsTotal}`),
      stat('Quizzes passed', `${t.quizzesPassed}/${chapters.length}`),
      stat('Practice solved', `${t.practiceDone}/${t.practiceTotal}`),
    ),
    h('section', { class: 'panel', 'aria-labelledby': 'by-ch' },
      h('h2', { id: 'by-ch' }, 'By chapter'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'progress-table' },
        h('caption', { class: 'visually-hidden' }, 'Progress by chapter'),
        h('thead', {}, h('tr', {}, ['Chapter', 'Progress', 'Lessons', 'Quiz (best)', 'Practice', 'Next step'].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, t.all.map(([ch, st]) => {
          const n = nextStep(ch);
          return h('tr', {},
            h('th', { scope: 'row' }, h('a', { href: link('c', ch.slug) }, h('span', { class: 'muted' }, `${ch.number}. `), ch.title)),
            h('td', { class: 'cell-progress' }, progressBar(st.pct, `${ch.title} ${pct(st.pct)}`, { size: 'progress-sm' }), h('span', { class: 'small muted' }, pct(st.pct))),
            h('td', {}, `${st.sectionsDone}/${st.sectionsTotal}`),
            h('td', {}, st.quiz ? h('span', { class: st.quizPassed ? 'text-good' : '' }, `${st.quiz.best}/${st.quiz.total}`, st.quizPassed ? h('span', {}, ' ✓', h('span', { class: 'visually-hidden' }, ' passed')) : null) : h('span', { class: 'muted' }, 'not taken')),
            h('td', {}, `${st.practiceDone}/${st.practiceTotal}`),
            h('td', {}, n ? h('a', { href: n.href, class: 'link-quiet' }, h('span', { class: 'next-kind' }, n.kind), ' ', n.label) : h('span', { class: 'badge good' }, icon('check', { size: 12 }), 'Complete')));
        })),
      )),
    ),
    h('section', { class: 'panel', 'aria-labelledby': 'review-title' },
      h('h2', { id: 'review-title' }, 'Problems to review'),
      review.length
        ? h('ul', { class: 'review-list' }, review.map(([ch, p]) => h('li', {}, h('a', { href: link('c', ch.slug, 'practice') }, `Ch ${ch.number} · Problem ${ch.practice.indexOf(p) + 1}`), h('span', { class: 'muted small' }, ` ${stripHtml(p.prompt).slice(0, 110)}${stripHtml(p.prompt).length > 110 ? '…' : ''}`))))
        : h('p', { class: 'muted' }, 'Nothing flagged. When a practice answer doesn\'t go well, mark it “Needs review” and it will be listed here.'),
    ),
    h('section', { class: 'panel', 'aria-labelledby': 'manage-title' }, h('h2', { id: 'manage-title' }, 'Back up or reset'),
      h('p', { class: 'muted small' }, 'Export saves a small file with your progress; import restores it on this or another browser.'),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => {
          const blob = new Blob([progress.exportJson()], { type: 'application/json' });
          const a = h('a', { href: URL.createObjectURL(blob), download: 'cos-study-progress.json' });
          document.body.append(a);
          a.click();
          a.remove();
          toast('Progress exported as cos-study-progress.json');
        } }, icon('download', { size: 16 }), 'Export progress'),
        h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => fileInput.click() }, icon('upload', { size: 16 }), 'Import progress'), fileInput,
        h('button', { type: 'button', class: 'btn btn-danger', onclick: async () => {
          const ok = await confirmDialog({ title: 'Reset all progress?', message: 'This clears every completed lesson, quiz score and practice status in this browser. It cannot be undone — export first if you might want it back.', confirmLabel: 'Reset progress', danger: true });
          if (ok) {
            progress.reset();
            route();
            toast('All progress has been reset', 'info');
          }
        } }, icon('trash', { size: 16 }), 'Reset all progress'),
      ),
    ),
  );
}

function notFound() {
  return h('article', {}, h('div', { class: 'state-panel' }, h('span', { class: 'empty-icon' }, icon('alert', { size: 28 })), h('h1', {}, 'Page not found'), h('p', { class: 'muted' }, 'This link doesn\'t match any lesson. It may have been mistyped.'), h('div', { class: 'btn-row center' }, h('a', { class: 'btn', href: '#/' }, icon('home', { size: 16 }), 'Go to the dashboard'), h('a', { class: 'btn btn-secondary', href: '#/search' }, icon('search', { size: 16 }), 'Search lessons'))));
}

window.addEventListener('hashchange', route);
route();
