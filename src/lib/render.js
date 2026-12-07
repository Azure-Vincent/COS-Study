// Renders lesson blocks (docs/CONTENT_SCHEMA.md) into DOM nodes.
import { h, uniqueId, fill } from './dom.js';
import { highlight } from './highlight.js';
import { icon } from './icons.js';
import { progress } from './progress.js';
import { mountWidget } from '../widgets/index.js';

export function renderBlocks(blocks, ctx) {
  return blocks.map((b, i) => renderBlock(b, { ...ctx, key: `${ctx.key}:${i}` }));
}

export function renderBlock(b, ctx = { key: 'x' }) {
  switch (b.type) {
    case 'p':
      return h('p', { html: b.html });
    case 'heading':
      return h('h2', { class: 'block-heading' }, b.text);
    case 'keyIdea':
      return callout('key', b.title || 'Key idea', h('div', { html: b.html }));
    case 'note':
      return callout('note', b.title || 'Going deeper', h('div', { html: b.html }));
    case 'definitions':
      return callout(
        'key',
        b.title || 'Definitions',
        h('dl', { class: 'defs' }, b.items.map((it) => [h('dt', {}, it.term), h('dd', { html: it.html })])),
      );
    case 'mistakes':
      return callout('warn', b.title || 'Common mistakes', h('ul', {}, b.items.map((it) => h('li', { html: it }))));
    case 'list':
      return h(b.ordered ? 'ol' : 'ul', { class: 'prose-list' }, b.items.map((it) => h('li', { html: it })));
    case 'table':
      return table(b);
    case 'code':
      return codeBlock(b);
    case 'figure':
      return h('figure', { class: 'figure' }, h('div', { class: 'figure-body', html: b.html }), h('figcaption', { html: b.caption }));
    case 'example':
      return example(b);
    case 'check':
      return check(b, ctx.key);
    case 'reveal':
      return h(
        'details',
        { class: 'reveal' },
        h('summary', {}, h('span', { class: 'reveal-label' }, 'Think first, then reveal'), h('span', { class: 'reveal-prompt', html: b.prompt }), h('span', { class: 'reveal-toggle', 'aria-hidden': 'true' })),
        h('div', { class: 'reveal-body', html: b.answer }),
      );
    case 'widget':
      return h(
        'figure',
        { class: 'widget-frame' },
        mountWidget(b.name, b.props || {}),
        b.caption ? h('figcaption', { class: 'try-it' }, icon('bulb', { size: 16 }), h('span', { html: `<b>Try it:</b> ${b.caption}` })) : null,
      );
    default:
      return h('p', { class: 'muted' }, `[unknown block ${b.type}]`);
  }
}

function callout(kind, title, body) {
  const icons = { key: 'info', note: 'pencil', warn: 'alert', example: 'play' };
  return h(
    'aside',
    { class: `callout callout-${kind}`, 'aria-label': title },
    h('p', { class: 'callout-title' }, h('span', { class: 'callout-icon' }, icon(icons[kind] || 'info', { size: 14 })), title),
    body,
  );
}

function table(b) {
  const capId = uniqueId('cap');
  const label = b.caption ? null : `Table: ${b.headers.map((x) => String(x).replace(/<[^>]*>/g, '')).join(', ')}`;
  return h(
    'div',
    { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-labelledby': b.caption ? capId : null, 'aria-label': label },
    h(
      'table',
      {},
      b.caption ? h('caption', { id: capId, html: b.caption }) : null,
      h('thead', {}, h('tr', {}, b.headers.map((x) => h('th', { scope: 'col', html: String(x) })))),
      h('tbody', {}, b.rows.map((r) => h('tr', {}, r.map((c, i) => (i === 0 ? h('th', { scope: 'row', html: String(c) }) : h('td', { html: String(c) })))))),
    ),
  );
}

export function codeBlock(b) {
  const label = h('span', {}, 'Copy');
  const copy = h('button', { class: 'copy-btn', type: 'button', title: 'Copy code to clipboard' }, icon('copy', { size: 14 }), label);
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(b.code);
      label.textContent = 'Copied';
    } catch {
      label.textContent = 'Press Ctrl+C';
      const range = document.createRange();
      range.selectNodeContents(copy.closest('.code').querySelector('pre code'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
    setTimeout(() => (label.textContent = 'Copy'), 1800);
  });
  return h(
    'figure',
    { class: 'code' },
    h('div', { class: 'code-head' }, h('span', { class: 'code-lang' }, b.language === 'make' ? 'Makefile' : b.language), copy),
    h('pre', { tabindex: '0', 'aria-label': `${b.language === 'make' ? 'Makefile' : b.language} code` }, h('code', { html: highlight(b.code, b.language) })),
    b.output ? h('div', { class: 'code-output' }, h('span', { class: 'code-lang' }, 'Output'), h('pre', { tabindex: '0', 'aria-label': 'Program output' }, h('code', {}, b.output))) : null,
    b.caption ? h('figcaption', { html: b.caption }) : null,
  );
}

function example(b) {
  const list = h('ol', { class: 'steps' });
  const items = b.steps.map((s, i) => h('li', { html: s, hidden: i > 0 }));
  list.append(...items);
  const conclusion = b.conclusion ? h('div', { class: 'example-conclusion', html: b.conclusion, hidden: b.steps.length > 1 }) : null;
  const status = h('span', { class: 'step-status', 'aria-live': 'polite' });
  let shown = 1;
  const next = h('button', { class: 'btn btn-sm', type: 'button' }, 'Next step', icon('right', { size: 14 }));
  const all = h('button', { class: 'btn btn-secondary btn-sm', type: 'button' }, 'Show all steps');
  const restart = h('button', { class: 'btn btn-secondary btn-sm', type: 'button' }, icon('refresh', { size: 14 }), 'Restart');
  const update = () => {
    items.forEach((li, i) => (li.hidden = i >= shown));
    if (conclusion) conclusion.hidden = shown < items.length;
    const done = shown >= items.length;
    next.disabled = done;
    all.hidden = done;
    restart.hidden = shown <= 1;
    status.textContent = `Step ${Math.min(shown, items.length)} of ${items.length}`;
  };
  next.addEventListener('click', () => {
    shown += 1;
    update();
    items[shown - 1]?.focus?.();
  });
  all.addEventListener('click', () => {
    shown = items.length;
    update();
  });
  restart.addEventListener('click', () => {
    shown = 1;
    update();
  });
  update();
  const controls = b.steps.length > 1 ? h('div', { class: 'step-controls' }, next, all, restart, status) : null;
  return h(
    'section',
    { class: 'callout callout-example', 'aria-label': b.title },
    h('p', { class: 'callout-title' }, h('span', { class: 'callout-icon' }, icon('play', { size: 12 })), b.title),
    b.intro ? h('div', { class: 'example-intro', html: b.intro }) : null,
    list,
    conclusion,
    controls,
  );
}

/** Multiple-choice question with per-choice explanations. Used inline and by quizzes. */
export function choiceQuestion(item, { onAnswer, name, number, initial } = {}) {
  const qid = uniqueId('q');
  const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const buttons = item.choices.map((c, i) =>
    h('button', { class: 'choice', type: 'button', 'data-index': i }, h('span', { class: 'choice-letter', 'aria-hidden': 'true' }, String.fromCharCode(65 + i)), h('span', { class: 'choice-text', html: c.text }), h('span', { class: 'choice-mark' })),
  );
  const answer = (i, silent = false) => {
    buttons.forEach((btn, j) => {
      btn.disabled = true;
      btn.classList.toggle('is-correct', item.choices[j].correct);
      btn.classList.toggle('is-wrong', j === i && !item.choices[j].correct);
      btn.setAttribute('aria-pressed', String(j === i));
      const mark = btn.querySelector('.choice-mark');
      fill(mark, item.choices[j].correct ? [icon('check', { size: 16 }), h('span', { class: 'visually-hidden' }, ' (correct answer)')] : j === i ? [icon('x', { size: 16 }), h('span', { class: 'visually-hidden' }, ' (your answer, incorrect)')] : null);
    });
    const chosen = item.choices[i];
    const correct = item.choices.find((c) => c.correct);
    feedback.className = `feedback ${chosen.correct ? 'is-good' : 'is-bad'}`;
    fill(feedback, 
      h('p', { class: chosen.correct ? 'fb-good' : 'fb-bad' }, icon(chosen.correct ? 'check' : 'x', { size: 16 }), chosen.correct ? 'Correct.' : 'Not quite.'),
      h('p', { html: chosen.why }),
      chosen.correct ? null : h('p', { class: 'fb-correct' }, h('b', {}, 'Correct answer: '), h('span', { html: correct.text }), ' — ', h('span', { html: correct.why })),
    );
    if (!silent) onAnswer?.(i, chosen.correct);
  };
  buttons.forEach((btn, i) => btn.addEventListener('click', () => answer(i)));
  const reset = () => {
    buttons.forEach((btn) => {
      btn.disabled = false;
      btn.classList.remove('is-correct', 'is-wrong');
      btn.removeAttribute('aria-pressed');
      fill(btn.querySelector('.choice-mark'));
    });
    feedback.className = 'feedback';
    fill(feedback);
  };
  const el = h(
    'div',
    { class: 'question', role: 'group', 'aria-labelledby': qid },
    h('p', { class: 'question-text', id: qid }, number ? h('span', { class: 'q-num' }, `${number}. `) : null, h('span', { html: item.question })),
    h('div', { class: 'choices' }, buttons),
    feedback,
  );
  if (initial !== undefined && initial !== null) answer(initial, true);
  return { el, reset, answer };
}

function check(b, key) {
  const retry = h('button', { class: 'btn btn-secondary btn-sm', type: 'button', hidden: true }, icon('refresh', { size: 14 }), 'Try again');
  const q = choiceQuestion(b, {
    name: key,
    onAnswer: (_, correct) => {
      progress.setCheck(key, correct);
      retry.hidden = false;
    },
  });
  retry.addEventListener('click', () => {
    q.reset();
    retry.hidden = true;
  });
  return h('section', { class: 'callout callout-check', 'aria-label': 'Knowledge check' }, h('p', { class: 'callout-title' }, h('span', { class: 'callout-icon' }, icon('question', { size: 14 })), 'Knowledge check'), q.el, retry);
}
