// Renders lesson blocks (docs/CONTENT_SCHEMA.md) into DOM nodes.
import { h, uniqueId, fill } from './dom.js';
import { highlight } from './highlight.js';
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
      return h('h3', { class: 'block-heading' }, b.text);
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
        h('summary', {}, h('span', { class: 'reveal-label' }, 'Think first, then reveal'), h('span', { html: b.prompt })),
        h('div', { class: 'reveal-body', html: b.answer }),
      );
    case 'widget':
      return h(
        'figure',
        { class: 'widget-frame' },
        mountWidget(b.name, b.props || {}),
        b.caption ? h('figcaption', { html: `<b>Try it:</b> ${b.caption}` }) : null,
      );
    default:
      return h('p', { class: 'muted' }, `[unknown block ${b.type}]`);
  }
}

function callout(kind, title, body) {
  const icons = { key: 'ⓘ', note: '✎', warn: '⚠', example: '▶' };
  return h(
    'aside',
    { class: `callout callout-${kind}`, role: kind === 'warn' ? 'note' : null },
    h('p', { class: 'callout-title' }, h('span', { 'aria-hidden': 'true', class: 'callout-icon' }, icons[kind] || ''), title),
    body,
  );
}

function table(b) {
  return h(
    'div',
    { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': b.caption ? undefined : 'Table' },
    h(
      'table',
      {},
      b.caption ? h('caption', { html: b.caption }) : null,
      h('thead', {}, h('tr', {}, b.headers.map((x) => h('th', { scope: 'col', html: String(x) })))),
      h('tbody', {}, b.rows.map((r) => h('tr', {}, r.map((c, i) => (i === 0 ? h('th', { scope: 'row', html: String(c) }) : h('td', { html: String(c) })))))),
    ),
  );
}

export function codeBlock(b) {
  const copy = h('button', { class: 'btn btn-ghost btn-sm copy-btn', type: 'button', 'aria-label': 'Copy code' }, 'Copy');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(b.code);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Select & copy';
    }
    setTimeout(() => (copy.textContent = 'Copy'), 1500);
  });
  return h(
    'figure',
    { class: 'code' },
    h('div', { class: 'code-head' }, h('span', { class: 'code-lang' }, b.language === 'make' ? 'Makefile' : b.language), copy),
    h('pre', { tabindex: '0' }, h('code', { html: highlight(b.code, b.language) })),
    b.output ? h('div', { class: 'code-output' }, h('span', { class: 'code-lang' }, 'Output'), h('pre', { tabindex: '0' }, h('code', {}, b.output))) : null,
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
  const next = h('button', { class: 'btn btn-sm', type: 'button' }, 'Next step');
  const all = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Show all steps');
  const restart = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Restart');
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
    h('p', { class: 'callout-title' }, h('span', { 'aria-hidden': 'true', class: 'callout-icon' }, '▶'), b.title),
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
    h('button', { class: 'choice', type: 'button', 'data-index': i }, h('span', { class: 'choice-letter', 'aria-hidden': 'true' }, String.fromCharCode(65 + i)), h('span', { html: c.text })),
  );
  const answer = (i, silent = false) => {
    buttons.forEach((btn, j) => {
      btn.disabled = true;
      btn.classList.toggle('is-correct', item.choices[j].correct);
      btn.classList.toggle('is-wrong', j === i && !item.choices[j].correct);
      btn.setAttribute('aria-pressed', String(j === i));
    });
    const chosen = item.choices[i];
    const correct = item.choices.find((c) => c.correct);
    fill(feedback, 
      h('p', { class: chosen.correct ? 'fb-good' : 'fb-bad' }, chosen.correct ? '✓ Correct.' : '✗ Not quite.'),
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
    });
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
  const retry = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', hidden: true }, 'Try again');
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
  return h('section', { class: 'callout callout-check', 'aria-label': 'Knowledge check' }, h('p', { class: 'callout-title' }, h('span', { 'aria-hidden': 'true', class: 'callout-icon' }, '?'), 'Knowledge check'), q.el, retry);
}
