import { h } from '../lib/dom.js';
import { icon } from '../lib/icons.js';

export function shell(title, subtitle, ...children) {
  return h(
    'div',
    { class: 'widget' },
    h('div', { class: 'widget-head' }, h('span', { class: 'widget-badge' }, icon('lab', { size: 13 }), 'Simulator'), h('h2', { class: 'widget-title' }, title), subtitle ? h('p', { class: 'widget-sub' }, subtitle) : null),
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
  const prev = h('button', { type: 'button', class: 'btn btn-sm btn-secondary btn-icon', 'aria-label': `Previous ${label.toLowerCase()}`, title: `Previous ${label.toLowerCase()}` }, icon('left', { size: 16 }));
  const next = h('button', { type: 'button', class: 'btn btn-sm btn-secondary btn-icon', 'aria-label': `Next ${label.toLowerCase()}`, title: `Next ${label.toLowerCase()}` }, icon('right', { size: 16 }));
  const playLabel = h('span', {}, 'Play');
  const playIcon = h('span', { class: 'play-icon' }, icon('play', { size: 14 }));
  const play = h('button', { type: 'button', class: 'btn btn-sm', title: 'Animate step by step' }, playIcon, playLabel);
  const all = h('button', { type: 'button', class: 'btn btn-sm btn-secondary', title: 'Jump to the final state' }, icon('skip', { size: 14 }), 'End');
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
    playLabel.textContent = 'Play';
    playIcon.replaceChildren(icon('play', { size: 14 }));
  };
  prev.addEventListener('click', () => (stop(), set(step - 1)));
  next.addEventListener('click', () => (stop(), set(step + 1)));
  all.addEventListener('click', () => (stop(), set(max)));
  range.addEventListener('input', () => (stop(), set(Number(range.value))));
  play.addEventListener('click', () => {
    if (timer) return stop();
    if (step >= max) set(0);
    playLabel.textContent = 'Pause';
    playIcon.replaceChildren(icon('pause', { size: 14 }));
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
  const btn = h('button', { type: 'button', class: 'btn' }, icon('eye', { size: 16 }), 'Reveal the solution');
  const msg = h('div', { class: 'gate-cover' }, h('p', {}, 'Answer hidden. Work it out on paper first, then reveal the simulator\'s solution.'), btn);
  btn.addEventListener('click', () => {
    msg.remove();
    content.hidden = false;
    content.querySelector('button, input, [tabindex]')?.focus();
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
