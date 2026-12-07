import { h, fmt, select, fill } from '../lib/dom.js';
import { simulate, ALGORITHMS, COMMON_SET } from '../lib/sim/scheduling.js';
import { shell, colorClass, stepper, answerGate } from './common.js';
import { icon } from '../lib/icons.js';

export function gantt(segments, upTo = Infinity, ids = []) {
  const end = segments.length ? segments[segments.length - 1].end : 0;
  const bar = h('div', { class: 'gantt-bar', role: 'img', 'aria-label': `Gantt chart: ${segments.filter((s) => s.start < upTo).map((s) => `${s.id ?? 'idle'} ${s.start} to ${Math.min(s.end, upTo)}`).join(', ')}` });
  const ticks = h('div', { class: 'gantt-ticks', 'aria-hidden': 'true' });
  const shown = new Set([0]);
  ticks.append(h('span', { style: { left: '0%' } }, '0'));
  for (const s of segments) {
    if (s.start >= upTo) break;
    const visibleEnd = Math.min(s.end, upTo);
    const width = ((visibleEnd - s.start) / end) * 100;
    bar.append(h('div', { class: `gantt-seg ${colorClass(s.id === null ? -1 : ids.indexOf(s.id))}`, style: { left: `${(s.start / end) * 100}%`, width: `${width}%` }, title: `${s.id ?? 'idle'}: ${s.start}–${visibleEnd}` }, s.id ?? 'idle'));
    if (!shown.has(visibleEnd)) {
      shown.add(visibleEnd);
      ticks.append(h('span', { style: { left: `${(visibleEnd / end) * 100}%` } }, String(visibleEnd)));
    }
  }
  return h('div', { class: 'gantt' }, bar, ticks);
}

function metricsTable(result, showPriority, showQueue) {
  const a = result.averages;
  return h(
    'div',
    { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Per-process results' },
    h(
      'table',
      { class: 'compact' },
      h('caption', {}, 'Completion (C), turnaround T = C − arrival, waiting W = T − burst, response R = first run − arrival'),
      h('thead', {}, h('tr', {}, ['Process', 'Arrival', 'Burst', showPriority ? 'Priority' : null, showQueue ? 'Queue' : null, 'C', 'T', 'W', 'R'].filter(Boolean).map((x) => h('th', { scope: 'col' }, x)))),
      h(
        'tbody',
        {},
        result.rows.map((r) =>
          h('tr', {}, h('th', { scope: 'row' }, r.id), h('td', {}, r.arrival), h('td', {}, r.burst), showPriority ? h('td', {}, r.priority) : null, showQueue ? h('td', {}, r.queue) : null, h('td', {}, r.completion), h('td', {}, `${r.completion}−${r.arrival} = ${r.turnaround}`), h('td', {}, `${r.turnaround}−${r.burst} = ${r.waiting}`), h('td', {}, r.response)),
        ),
      ),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row', colspan: 3 + (showPriority ? 1 : 0) + (showQueue ? 1 : 0) + 1 }, 'Average'), h('td', {}, fmt(a.turnaround)), h('td', {}, fmt(a.waiting)), h('td', {}, fmt(a.response)))),
    ),
  );
}

export function mountScheduler(props = {}) {
  let algorithm = ALGORITHMS[props.algorithm] ? props.algorithm : 'FCFS';
  let quantum = props.quantum ?? 2;
  let mlfqQuanta = props.mlfqQuanta ?? [2, 4];
  const preset = (props.processes ?? COMMON_SET).map((p) => ({ priority: 0, queue: 'fg', ...p }));
  let processes = preset.map((p) => ({ ...p }));
  let hideAnswer = false;

  const controls = h('div', { class: 'widget-controls' });
  const tableHost = h('div', { class: 'proc-editor' });
  const out = h('div', { class: 'widget-out' });

  function renderControls() {
    const usesQuantum = algorithm === 'RR' || algorithm === 'MLQ';
    fill(controls, 
      h('label', { class: 'field' }, h('span', {}, 'Algorithm'), select(Object.entries(ALGORITHMS).map(([k, v]) => [k, v.name]), algorithm, (v) => ((algorithm = v), renderAll())), h('small', { class: 'hint' }, ALGORITHMS[algorithm].preemptive ? 'Preemptive' : 'Non-preemptive')),
      usesQuantum
        ? h('label', { class: 'field field-sm' }, h('span', {}, algorithm === 'MLQ' ? 'Foreground quantum' : 'Quantum q'), h('input', { type: 'number', min: 1, max: 50, value: quantum, onchange: (e) => ((quantum = Math.max(1, Number(e.target.value) || 1)), renderAll()) }))
        : null,
      algorithm === 'MLFQ'
        ? h('label', { class: 'field' }, h('span', {}, 'Quanta Q0, Q1, … (last queue FCFS)'), h('input', { type: 'text', value: mlfqQuanta.join(', '), onchange: (e) => {
            const q = e.target.value.split(/[\s,]+/).map(Number).filter((x) => x > 0);
            if (q.length) mlfqQuanta = q;
            renderAll();
          } }))
        : null,
      h('label', { class: 'check-label' }, h('input', { type: 'checkbox', checked: hideAnswer, onchange: (e) => ((hideAnswer = e.target.checked), renderOut()) }), 'Hide the answer until I reveal it'),
    );
  }

  function renderEditor() {
    const showPri = algorithm.startsWith('PRIORITY');
    const showQueue = algorithm === 'MLQ';
    const row = (p, i) =>
      h(
        'tr',
        {},
        h('th', { scope: 'row' }, h('input', { type: 'text', value: p.id, 'aria-label': `Process ${i + 1} name`, size: 4, onchange: (e) => ((p.id = e.target.value.trim() || `P${i + 1}`), renderOut()) })),
        h('td', {}, h('input', { type: 'number', min: 0, value: p.arrival, 'aria-label': `${p.id} arrival time`, onchange: (e) => ((p.arrival = Math.max(0, Number(e.target.value) || 0)), renderOut()) })),
        h('td', {}, h('input', { type: 'number', min: 1, value: p.burst, 'aria-label': `${p.id} CPU burst`, onchange: (e) => ((p.burst = Math.max(1, Number(e.target.value) || 1)), renderOut()) })),
        showPri ? h('td', {}, h('input', { type: 'number', value: p.priority, 'aria-label': `${p.id} priority`, onchange: (e) => ((p.priority = Number(e.target.value) || 0), renderOut()) })) : null,
        showQueue ? h('td', {}, select([['fg', 'foreground (RR)'], ['bg', 'background (FCFS)']], p.queue, (v) => ((p.queue = v), renderOut()))) : null,
        h('td', {}, h('button', { type: 'button', class: 'btn btn-secondary btn-sm btn-icon', 'aria-label': `Remove ${p.id}`, title: `Remove ${p.id}`, disabled: processes.length <= 1, onclick: () => (processes.splice(i, 1), renderAll()) }, icon('x', { size: 14 }))),
      );
    fill(tableHost, 
      h(
        'div',
        { class: 'table-wrap' },
        h('table', { class: 'compact editable' }, h('caption', {}, 'Process table (edit any cell)'), h('thead', {}, h('tr', {}, ['Process', 'Arrival', 'Burst', showPri ? 'Priority (1 = highest)' : null, showQueue ? 'Queue' : null, h('span', { class: 'visually-hidden' }, 'Remove')].filter((x) => x !== null).map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, processes.map(row))),
      ),
      h(
        'div',
        { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: processes.length >= 10, onclick: () => {
          const last = processes[processes.length - 1];
          processes.push({ id: `P${processes.length + 1}`, arrival: last ? last.arrival + 1 : 0, burst: 3, priority: 1, queue: 'fg' });
          renderAll();
        } }, icon('plus', { size: 14 }), 'Add process'),
        h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => ((processes = preset.map((p) => ({ ...p }))), renderAll()) }, icon('refresh', { size: 14 }), 'Reset to example'),
      ),
    );
  }

  function renderOut() {
    let result;
    try {
      result = simulate(algorithm, processes, { quantum, mlfqQuanta });
    } catch (err) {
      fill(out, h('p', { class: 'widget-error', role: 'alert' }, err.message));
      return;
    }
    const ids = processes.map((p) => p.id);
    const chartHost = h('div');
    const eventsList = h('ol', { class: 'events' });
    const items = result.events.map((e) => {
      const li = h('li', { 'data-time': e.time }, h('span', { class: 'ev-time' }, `t = ${e.time}`), h('span', { class: 'ev-text' }, e.text), h('span', { class: 'ev-queue' }, `Ready: ${e.queue}`));
      eventsList.append(li);
      return li;
    });
    const st = stepper(result.makespan, (t) => {
      fill(chartHost, gantt(result.segments, t === result.makespan ? Infinity : t, ids));
      items.forEach((li) => {
        const et = Number(li.dataset.time);
        li.hidden = et > t;
        li.classList.toggle('is-current', et === t || (et < t && !items.some((o) => Number(o.dataset.time) > et && Number(o.dataset.time) <= t)));
      });
    }, { label: 'Time', start: result.makespan });
    const summary = h(
      'div',
      { class: 'stat-row' },
      stat('Avg turnaround', fmt(result.averages.turnaround)),
      stat('Avg waiting', fmt(result.averages.waiting)),
      stat('Avg response', fmt(result.averages.response)),
      stat('CPU utilization', `${fmt(result.utilization * 100, 1)}%`),
      stat('Dispatches', result.dispatches),
    );
    const content = h(
      'div',
      {},
      h('h3', {}, 'Gantt chart'),
      chartHost,
      st.el,
      summary,
      metricsTable(result, algorithm.startsWith('PRIORITY'), algorithm === 'MLQ'),
      h('details', { class: 'events-wrap', open: true }, h('summary', {}, 'Event-by-event narration (ready queue after each decision)'), eventsList),
      props.compare ? compareTable() : null,
    );
    fill(out, answerGate(content, hideAnswer));
  }

  function compareTable() {
    const rows = Object.keys(ALGORITHMS).map((alg) => {
      const r = simulate(alg, processes, { quantum, mlfqQuanta });
      return h('tr', { class: alg === algorithm ? 'is-current' : '' }, h('th', { scope: 'row' }, ALGORITHMS[alg].name), h('td', {}, fmt(r.averages.turnaround)), h('td', {}, fmt(r.averages.waiting)), h('td', {}, fmt(r.averages.response)), h('td', {}, r.dispatches));
    });
    return h('div', { class: 'table-wrap' }, h('table', { class: 'compact' }, h('caption', {}, `All algorithms on this process set (q = ${quantum}; MLFQ quanta ${mlfqQuanta.join('/')})`), h('thead', {}, h('tr', {}, ['Algorithm', 'Avg T', 'Avg W', 'Avg R', 'Dispatches'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, rows)));
  }

  function renderAll() {
    renderControls();
    renderEditor();
    renderOut();
  }
  renderAll();
  return shell('CPU scheduling simulator', 'Edit the processes, pick an algorithm, and step through time. Ties: earlier arrival, then lower index. Lower priority number = higher priority.', controls, tableHost, out);
}

export function stat(label, value) {
  return h('div', { class: 'stat' }, h('span', { class: 'stat-value' }, String(value)), h('span', { class: 'stat-label' }, label));
}
