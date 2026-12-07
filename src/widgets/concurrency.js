import { h, fill } from '../lib/dom.js';
import { shell } from './common.js';

/* ---------------- Race condition: two threads doing x++ ---------------- */
const OPS = ['LOAD R, [x]', 'ADD R, R, 1', 'STORE [x], R'];

export function mountRaceCondition(props = {}) {
  const initial = props.initial ?? 0;
  let mutex = false;
  let st;
  const reset = () => {
    st = { x: initial, threads: [{ pc: 0, reg: null }, { pc: 0, reg: null }], owner: null, log: [] };
  };
  reset();
  const body = h('div', { class: 'race' });
  const logEl = h('ol', { class: 'events race-log', 'aria-live': 'polite' });
  const verdict = h('p', { class: 'verdict', role: 'status' });

  function step(t) {
    const th = st.threads[t];
    const name = t === 0 ? 'A' : 'B';
    if (th.pc >= OPS.length) return;
    if (mutex && th.pc === 0) {
      if (st.owner !== null && st.owner !== t) return;
      if (st.owner === null) {
        st.owner = t;
        st.log.push(`Thread ${name}: lock(m) acquired`);
      }
    }
    if (th.pc === 0) {
      th.reg = st.x;
      st.log.push(`Thread ${name}: LOAD → R${name} = x = ${th.reg}`);
    } else if (th.pc === 1) {
      th.reg += 1;
      st.log.push(`Thread ${name}: ADD → R${name} = ${th.reg}`);
    } else {
      st.x = th.reg;
      st.log.push(`Thread ${name}: STORE → x = ${st.x}`);
      if (mutex && st.owner === t) {
        st.owner = null;
        st.log.push(`Thread ${name}: unlock(m)`);
      }
    }
    th.pc += 1;
    draw();
  }

  function runSequence(seq) {
    reset();
    for (const t of seq) step(t);
    draw();
  }

  function draw() {
    const col = (t) => {
      const th = st.threads[t];
      const name = t === 0 ? 'A' : 'B';
      const blocked = mutex && th.pc === 0 && st.owner !== null && st.owner !== t;
      return h(
        'div',
        { class: 'race-thread' },
        h('h3', {}, `Thread ${name}`),
        h('ol', { class: 'race-ops' }, OPS.map((op, i) => h('li', { class: i < th.pc ? 'is-done' : i === th.pc ? 'is-current' : '' }, h('code', {}, op.replace('R', `R${name}`).replace('R,', `R${name},`))))),
        h('p', { class: 'race-reg' }, `Register R${name} = ${th.reg ?? '?'}`),
        h('button', { type: 'button', class: 'btn btn-sm', disabled: th.pc >= OPS.length || blocked, onclick: () => step(t) }, th.pc >= OPS.length ? 'Done' : blocked ? 'Blocked on lock' : `Run next instruction of ${name}`),
      );
    };
    fill(body, 
      col(0),
      h('div', { class: 'race-shared' }, h('span', { class: 'stat-label' }, 'shared x'), h('span', { class: 'stat-value' }, String(st.x)), mutex ? h('span', { class: 'muted small' }, st.owner === null ? 'lock m: free' : `lock m: held by ${st.owner === 0 ? 'A' : 'B'}`) : null),
      col(1),
    );
    fill(logEl, ...st.log.map((l) => h('li', {}, l)));
    const done = st.threads.every((t) => t.pc >= OPS.length);
    if (!done) {
      verdict.className = 'verdict';
      verdict.textContent = `Expected after both increments: ${initial + 2}.`;
    } else if (st.x === initial + 2) {
      verdict.className = 'verdict good';
      verdict.textContent = `x = ${st.x}: correct. The two read-modify-write sequences did not overlap${mutex ? ' (the mutex made them mutually exclusive)' : ' (this time — luck, not correctness)'}.`;
    } else {
      verdict.className = 'verdict bad';
      verdict.textContent = `x = ${st.x}, not ${initial + 2}: lost update! Both threads loaded the same old value before either stored, so one increment overwrote the other.`;
    }
  }

  const controls = h(
    'div',
    { class: 'widget-controls' },
    h('button', { type: 'button', class: 'btn btn-sm', onclick: () => runSequence([0, 1, 0, 1, 0, 1]) }, 'Play the bad interleaving'),
    h('button', { type: 'button', class: 'btn btn-sm btn-secondary', onclick: () => runSequence([0, 0, 0, 1, 1, 1]) }, 'Play a serial order'),
    h('button', { type: 'button', class: 'btn btn-sm btn-secondary', onclick: () => (reset(), draw()) }, 'Reset'),
    h('label', { class: 'check-label' }, h('input', { type: 'checkbox', onchange: (e) => ((mutex = e.target.checked), reset(), draw()) }), 'Protect x++ with a mutex'),
  );
  if (props.preset === 'lost-update') queueMicrotask(() => draw());
  draw();
  return shell('Race condition: two threads run x++', 'x++ is three machine instructions. You are the scheduler: choose which thread runs next.', controls, body, verdict, h('details', { class: 'events-wrap', open: true }, h('summary', {}, 'Execution log'), logEl));
}

/* ---------------- Five-state process model ---------------- */
const STATES = ['New', 'Ready', 'Running', 'Waiting', 'Terminated'];
const EVENTS = [
  { id: 'admit', label: 'admitted', from: 'New', to: 'Ready', why: 'The OS finished creating the process (PCB, memory) and puts it in the ready queue.' },
  { id: 'dispatch', label: 'scheduler dispatch', from: 'Ready', to: 'Running', why: 'The CPU scheduler picked it; the dispatcher loads its saved registers from the PCB.' },
  { id: 'interrupt', label: 'interrupt (preempted)', from: 'Running', to: 'Ready', why: 'A timer interrupt (or a higher-priority arrival) takes the CPU away; it can still run, so it goes back to Ready.' },
  { id: 'wait', label: 'I/O or event wait', from: 'Running', to: 'Waiting', why: 'It asked for I/O, a lock or a child, and cannot continue until that event happens.' },
  { id: 'done', label: 'I/O or event done', from: 'Waiting', to: 'Ready', why: 'The event happened, so it can run again — but it must wait for a CPU like everyone else.' },
  { id: 'exit', label: 'exit', from: 'Running', to: 'Terminated', why: 'It called exit() (or was killed). The PCB lingers until the parent collects the exit status.' },
];
const ILLEGAL = {
  'Ready-wait': 'There is no Ready → Waiting arrow: a process must be running to ask for I/O.',
  'Waiting-dispatch': 'A waiting process cannot be dispatched; it first goes to Ready when its event completes.',
  'New-dispatch': 'A new process must first be admitted to the ready queue.',
};

export function mountProcessStates() {
  let state = 'New';
  const history = [];
  const msg = h('p', { class: 'step-explain', 'aria-live': 'polite' }, 'The process is being created. Fire an event below.');
  const diagram = h('div', { class: 'state-diagram' });
  const buttons = h('div', { class: 'btn-row' });
  const histEl = h('ol', { class: 'events' });

  function fire(ev) {
    if (ev.from !== state) {
      msg.className = 'step-explain bad';
      msg.textContent = `✗ "${ev.label}" cannot happen in ${state}. ${ILLEGAL[`${state}-${ev.id}`] ?? `That event only applies to a process in ${ev.from}.`}`;
      return;
    }
    history.push(`${state} → ${ev.to} (${ev.label})`);
    state = ev.to;
    msg.className = 'step-explain good';
    msg.textContent = `✓ ${ev.from} → ${ev.to}: ${ev.why}`;
    draw();
  }

  function draw() {
    const pos = { New: [10, 20], Ready: [32, 50], Running: [68, 50], Waiting: [50, 88], Terminated: [90, 20] };
    fill(diagram, 
      ...STATES.map((s) => h('div', { class: `state-node${s === state ? ' is-current' : ''}`, style: { left: `${pos[s][0]}%`, top: `${pos[s][1]}%` }, 'aria-current': s === state ? 'step' : null }, s)),
    );
    fill(buttons, 
      ...EVENTS.map((ev) => h('button', { type: 'button', class: `btn btn-sm ${ev.from === state ? '' : 'btn-secondary'}`, onclick: () => fire(ev) }, ev.label)),
      h('button', { type: 'button', class: 'btn btn-sm btn-secondary', onclick: () => {
        state = 'New';
        history.length = 0;
        msg.className = 'step-explain';
        msg.textContent = 'Reset: a new process is being created.';
        draw();
      } }, 'Reset'),
    );
    fill(histEl, ...history.map((x) => h('li', {}, x)));
  }
  draw();
  return shell('Five-state process model', 'Only the Running process is on a CPU. Try an illegal move too — the explanation tells you why it is impossible.', diagram, h('p', { class: 'muted small' }, `Current state is highlighted. Events: ${EVENTS.map((e) => `${e.from}→${e.to}`).join(', ')}.`), buttons, msg, h('details', { class: 'events-wrap' }, h('summary', {}, 'Transition history'), histEl));
}
