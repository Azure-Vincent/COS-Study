import { h, select, fill } from '../lib/dom.js';
import { safety, request, detect, needMatrix, vec } from '../lib/sim/bankers.js';
import { shell, stepper, parseNumberList } from './common.js';
import { icon } from '../lib/icons.js';

const clone = (m) => m.map((r) => [...r]);

export function mountBankers(props = {}) {
  const mode = props.mode === 'detection' ? 'detection' : 'safety';
  const resources = props.resources ?? ['A', 'B', 'C'];
  const defaults = {
    available: props.available ?? [3, 3, 2],
    allocation: props.allocation ?? [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]],
    second: mode === 'detection' ? props.requestMatrix ?? props.request ?? [[0, 0, 0], [2, 0, 2], [0, 0, 0], [1, 0, 0], [0, 0, 2]] : props.max ?? [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]],
  };
  let available = [...defaults.available];
  let allocation = clone(defaults.allocation);
  let second = clone(defaults.second);
  const secondName = mode === 'detection' ? 'Request' : 'Max';
  const req = mode === 'safety' && props.request && !Array.isArray(props.request) ? props.request : null;
  let reqProcess = req?.process ?? 1;
  let reqVector = req?.vector ?? resources.map(() => 0);

  const inputs = h('div', { class: 'matrix-inputs' });
  const out = h('div', { class: 'widget-out' });
  const reqOut = h('div', { class: 'widget-out' });

  const cell = (value, onchange, label) => h('input', { type: 'number', min: 0, value, 'aria-label': label, class: 'cell-input', onchange: (e) => onchange(Math.max(0, Number(e.target.value) || 0)) });

  function renderInputs() {
    const n = allocation.length;
    const head = h('tr', {}, h('th', { scope: 'col', rowspan: 2 }, 'Process'), h('th', { scope: 'colgroup', colspan: resources.length }, 'Allocation'), h('th', { scope: 'colgroup', colspan: resources.length }, secondName), h('th', { scope: 'col', rowspan: 2 }, h('span', { class: 'visually-hidden' }, 'Remove')));
    const sub = h('tr', {}, [...resources, ...resources].map((r) => h('th', { scope: 'col' }, r)));
    const rows = allocation.map((row, i) =>
      h(
        'tr',
        {},
        h('th', { scope: 'row' }, `P${i}`),
        row.map((v, j) => h('td', {}, cell(v, (x) => ((allocation[i][j] = x), compute()), `P${i} allocation ${resources[j]}`))),
        second[i].map((v, j) => h('td', {}, cell(v, (x) => ((second[i][j] = x), compute()), `P${i} ${secondName} ${resources[j]}`))),
        h('td', {}, h('button', { type: 'button', class: 'btn btn-secondary btn-sm btn-icon', disabled: n <= 1, 'aria-label': `Remove P${i}`, title: `Remove P${i}`, onclick: () => (allocation.splice(i, 1), second.splice(i, 1), renderInputs(), compute()) }, icon('x', { size: 14 }))),
      ),
    );
    fill(inputs, 
      h('div', { class: 'table-wrap' }, h('table', { class: 'compact editable' }, h('caption', {}, `Current state (${secondName === 'Max' ? 'Need = Max − Allocation is computed for you' : 'Request = what each process is waiting for right now'})`), h('thead', {}, head, sub), h('tbody', {}, rows))),
      h(
        'div',
        { class: 'widget-controls' },
        h('span', { class: 'field-label' }, 'Available'),
        available.map((v, j) => h('label', { class: 'field field-xs' }, h('span', {}, resources[j]), cell(v, (x) => ((available[j] = x), compute()), `Available ${resources[j]}`))),
        h('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: allocation.length >= 8, onclick: () => (allocation.push(resources.map(() => 0)), second.push(resources.map(() => 0)), renderInputs(), compute()) }, icon('plus', { size: 14 }), 'Add process'),
        h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => {
          available = [...defaults.available];
          allocation = clone(defaults.allocation);
          second = clone(defaults.second);
          renderInputs();
          compute();
        } }, icon('refresh', { size: 14 }), 'Reset to example'),
      ),
    );
  }

  function traceTable(result, demandLabel) {
    const logRows = h('tbody');
    const all = result.log.map((l) => {
      const d = mode === 'detection' ? second[l.process] : result.need[l.process];
      return h(
        'tr',
        { class: l.fits ? 'is-good' : 'is-bad' },
        h('td', {}, `pass ${l.pass}`),
        h('th', { scope: 'row' }, `P${l.process}`),
        h('td', {}, vec.fmt(l.work)),
        h('td', {}, vec.fmt(d)),
        h('td', {}, l.fits ? `✓ ${demandLabel} ≤ Work → finishes, Work += Alloc ${vec.fmt(allocation[l.process])} = ${vec.fmt(vec.add(l.work, allocation[l.process]))}` : `✗ ${resources.filter((_, j) => d[j] > l.work[j]).map((r) => `${r}: ${d[resources.indexOf(r)]} > ${l.work[resources.indexOf(r)]}`).join(', ')} → skip`),
      );
    });
    logRows.append(...all);
    const st = stepper(all.length, (k) => all.forEach((tr, i) => (tr.hidden = i >= k)), { label: 'Check', start: 0 });
    return h('div', {}, h('div', { class: 'table-wrap' }, h('table', { class: 'compact' }, h('caption', {}, `Sweep P0…P${allocation.length - 1} repeatedly; take each process whose ${demandLabel} ≤ Work (every component)`), h('thead', {}, h('tr', {}, ['Sweep', 'Process', 'Work before', demandLabel, 'Decision'].map((x) => h('th', { scope: 'col' }, x)))), logRows)), st.el);
  }

  function compute() {
    const bad = allocation.some((r) => r.length !== resources.length);
    if (bad) return;
    if (mode === 'safety') {
      const need = needMatrix(second, allocation);
      const negative = need.some((r) => r.some((x) => x < 0));
      const s = safety(available, second, allocation);
      fill(out, 
        h('h3', {}, 'Need = Max − Allocation'),
        h('div', { class: 'table-wrap' }, h('table', { class: 'compact' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Process'), resources.map((r) => h('th', { scope: 'col' }, r)))), h('tbody', {}, need.map((r, i) => h('tr', {}, h('th', { scope: 'row' }, `P${i}`), r.map((x) => h('td', { class: x < 0 ? 'is-fault' : '' }, x))))))),
        negative ? h('p', { class: 'widget-error', role: 'alert' }, 'Some Allocation exceeds Max (negative Need). Fix the state first.') : null,
        h('h3', {}, 'Safety algorithm'),
        traceTable(s, 'Need'),
        verdict(s.safe, s.safe ? `SAFE — safe sequence <${s.sequence.map((i) => `P${i}`).join(', ')}>. Final Work ${vec.fmt(s.work)} equals the total instances.` : `UNSAFE — ${s.stuck.map((i) => `P${i}`).join(', ')} cannot be guaranteed to finish. (Unsafe means deadlock is possible, not certain.)`),
      );
      renderRequest();
    } else {
      const d = detect(available, allocation, second);
      fill(out, 
        d.holdingNothing.length ? h('p', {}, `Processes holding nothing start as finished: ${d.holdingNothing.map((i) => `P${i}`).join(', ')}.`) : null,
        h('h3', {}, 'Detection algorithm'),
        traceTable(d, 'Request'),
        verdict(d.deadlocked.length === 0, d.deadlocked.length === 0 ? `No deadlock — completion order <${d.sequence.map((i) => `P${i}`).join(', ')}>.` : `DEADLOCK — ${d.deadlocked.map((i) => `P${i}`).join(', ')} are deadlocked: none of their requests can ever be met.`),
      );
    }
  }

  function renderRequest() {
    if (mode !== 'safety') return;
    const r = request(available, second, allocation, reqProcess, reqVector);
    fill(reqOut, 
      h('h3', {}, 'Resource-request algorithm'),
      h(
        'div',
        { class: 'widget-controls' },
        h('label', { class: 'field field-sm' }, h('span', {}, 'Process'), select(allocation.map((_, i) => [String(i), `P${i}`]), String(reqProcess), (v) => ((reqProcess = Number(v)), renderRequest()))),
        h('label', { class: 'field' }, h('span', {}, `Request (${resources.join(', ')})`), h('input', { type: 'text', value: reqVector.join(', '), onchange: (e) => {
          const v = parseNumberList(e.target.value);
          if (v.length === resources.length) reqVector = v;
          renderRequest();
        } })),
      ),
      h('ol', { class: 'prose-list' },
        h('li', {}, `Request ≤ Need${reqProcess}? ${vec.fmt(reqVector)} vs ${vec.fmt(needMatrix(second, allocation)[reqProcess])}`),
        r.outcome !== 'error' ? h('li', {}, `Request ≤ Available? ${vec.fmt(reqVector)} vs ${vec.fmt(available)}`) : null,
        r.state ? h('li', {}, `Pretend to grant: Available = ${vec.fmt(r.state.available)}, Allocation${reqProcess} = ${vec.fmt(r.state.allocation[reqProcess])}; run the safety algorithm${r.safety.safe ? ` → safe <${r.safety.sequence.map((i) => `P${i}`).join(', ')}>` : ' → no process can finish'}.`) : null,
      ),
      verdict(r.outcome === 'grant', `${{ grant: 'GRANT', deny: 'DENY (roll back, P must wait)', wait: 'WAIT', error: 'ERROR' }[r.outcome]} — ${r.reason}`),
    );
  }

  const verdict = (good, text) => h('p', { class: `verdict ${good ? 'good' : 'bad'}`, role: 'status' }, text);

  renderInputs();
  compute();
  return shell(mode === 'safety' ? "Banker's algorithm" : 'Deadlock detection (multiple instances)', 'Edit any number; the trace updates. Use Next to step through the sweep.', inputs, out, mode === 'safety' ? reqOut : null);
}
