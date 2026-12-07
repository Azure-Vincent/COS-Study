import { h } from '../lib/dom.js';

export function shell(title, subtitle, ...children) {
  return h(
    'div',
    { class: 'widget' },
    h('div', { class: 'widget-head' }, h('span', { class: 'widget-badge', 'aria-hidden': 'true' }, 'Interactive'), h('h4', { class: 'widget-title' }, title), subtitle ? h('p', { class: 'widget-sub' }, subtitle) : null),
    ...children,
  );
}

const PALETTE = 8;
export const colorClass = (i) => (i === null || i === undefined || i < 0 ? 'c-idle' : `c-${i % PALETTE}`);

/**
 * Step controller: Prev / Next / Play / Show all, with a range slider.
 * onChange(step) is called with 0..max.
 */
export function stepper(max, onChange, { label = 'Step', start = max } = {}) {
  let step = start;
  let timer = null;
  const range = h('input', { type: 'range', min: 0, max, value: step, 'aria-label': `${label} slider` });
  const out = h('output', { class: 'stepper-out', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', 'aria-label': `Previous ${label.toLowerCase()}` }, '◀');
  const next = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', 'aria-label': `Next ${label.toLowerCase()}` }, '▶');
  const play = h('button', { type: 'button', class: 'btn btn-sm' }, 'Play');
  const all = h('button', { type: 'button', class: 'btn btn-sm btn-ghost' }, 'End');
  const set = (s) => {
    step = Math.max(0, Math.min(max, s));
    range.value = step;
    out.textContent = `${label} ${step} / ${max}`;
    prev.disabled = step === 0;
    next.disabled = step === max;
    onChange(step);
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    play.textContent = 'Play';
  };
  prev.addEventListener('click', () => (stop(), set(step - 1)));
  next.addEventListener('click', () => (stop(), set(step + 1)));
  all.addEventListener('click', () => (stop(), set(max)));
  range.addEventListener('input', () => (stop(), set(Number(range.value))));
  play.addEventListener('click', () => {
    if (timer) return stop();
    if (step >= max) set(0);
    play.textContent = 'Pause';
    const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    timer = setInterval(() => {
      if (!range.isConnected || step >= max) return stop();
      set(step + 1);
    }, reduce ? 1200 : 700);
  });
  const el = h('div', { class: 'stepper' }, prev, play, next, all, range, out);
  queueMicrotask(() => set(step));
  return { el, set, get: () => step };
}

/** "Predict first" gate: hides results until the learner chooses to reveal them. */
export function answerGate(content, hiddenInitially) {
  const wrap = h('div', { class: 'gate' });
  const btn = h('button', { type: 'button', class: 'btn' }, 'Reveal the solution');
  const msg = h('div', { class: 'gate-cover' }, h('p', {}, 'Work it out on paper first, then reveal the simulator\'s answer.'), btn);
  btn.addEventListener('click', () => {
    msg.remove();
    content.hidden = false;
  });
  content.hidden = Boolean(hiddenInitially);
  wrap.append(hiddenInitially ? msg : '', content);
  return wrap;
}

export function parseNumberList(text) {
  return String(text)
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((x) => (/^0x/i.test(x) ? parseInt(x, 16) : Number(x)))
    .filter((x) => Number.isFinite(x));
}

export function errorBox(message) {
  return h('p', { class: 'widget-error', role: 'alert' }, message);
}
