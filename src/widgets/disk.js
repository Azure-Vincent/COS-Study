import { h, select, fill } from '../lib/dom.js';
import { simulateDisk, DISK_ALGORITHMS } from '../lib/sim/disk.js';
import { shell, stepper, parseNumberList, answerGate } from './common.js';
import { stat } from './scheduler.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  kids.forEach((k) => el.append(k));
  return el;
};

function chart(path, max, upto) {
  const W = 640;
  const rowH = 26;
  const pad = { l: 16, r: 16, t: 28, b: 10 };
  const H = pad.t + rowH * (path.length - 1) + pad.b + 6;
  const x = (c) => pad.l + (c / max) * (W - pad.l - pad.r);
  const y = (i) => pad.t + i * rowH;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'disk-chart', role: 'img', 'aria-label': `Head path: ${path.slice(0, upto + 1).map((p) => p.cylinder).join(' → ')}` });
  svg.append(s('line', { x1: x(0), y1: 14, x2: x(max), y2: 14, class: 'axis' }));
  for (const c of [0, Math.round(max / 4), Math.round(max / 2), Math.round((3 * max) / 4), max]) {
    svg.append(s('text', { x: x(c), y: 10, 'text-anchor': 'middle', class: 'tick' }, String(c)));
  }
  for (let i = 1; i <= upto; i++) {
    const a = path[i - 1];
    const b = path[i];
    svg.append(s('line', { x1: x(a.cylinder), y1: y(i - 1), x2: x(b.cylinder), y2: y(i), class: b.jump ? 'leg jump' : 'leg' }));
  }
  path.slice(0, upto + 1).forEach((p, i) => {
    svg.append(s('circle', { cx: x(p.cylinder), cy: y(i), r: 4.5, class: `pt ${p.kind}` }));
    const right = x(p.cylinder) < W - 60;
    svg.append(s('text', { x: x(p.cylinder) + (right ? 8 : -8), y: y(i) + 4, 'text-anchor': right ? 'start' : 'end', class: 'pt-label' }, String(p.cylinder)));
  });
  return svg;
}

export function mountDisk(props = {}) {
  let algorithm = DISK_ALGORITHMS[props.algorithm] ? props.algorithm : 'FCFS';
  let head = props.head ?? 53;
  let requests = props.requests ?? [98, 183, 37, 122, 14, 124, 65, 67];
  let max = props.maxCylinder ?? 199;
  let direction = props.direction === 'down' ? 'down' : 'up';
  let hide = false;
  const controls = h('div', { class: 'widget-controls' });
  const out = h('div', { class: 'widget-out' });

  function render() {
    fill(controls, 
      h('label', { class: 'field' }, h('span', {}, 'Algorithm'), select(Object.keys(DISK_ALGORITHMS).map((k) => [k, DISK_ALGORITHMS[k].split(' — ')[0]]), algorithm, (v) => ((algorithm = v), render())), h('small', { class: 'hint' }, DISK_ALGORITHMS[algorithm].split(' — ')[1])),
      h('label', { class: 'field field-sm' }, h('span', {}, 'Head at'), h('input', { type: 'number', min: 0, max, value: head, onchange: (e) => ((head = Math.min(max, Math.max(0, Number(e.target.value) || 0))), render()) })),
      h('label', { class: 'field field-sm' }, h('span', {}, 'Last cylinder'), h('input', { type: 'number', min: 1, value: max, onchange: (e) => ((max = Math.max(1, Number(e.target.value) || 199)), render()) })),
      h('label', { class: 'field' }, h('span', {}, 'Direction'), select([['up', `toward ${max} (up)`], ['down', 'toward 0 (down)']], direction, (v) => ((direction = v), render()))),
      h('label', { class: 'field field-wide' }, h('span', {}, 'Request queue (arrival order)'), h('input', { type: 'text', inputmode: 'numeric', value: requests.join(', '), onchange: (e) => {
        const r = parseNumberList(e.target.value).filter((c) => c >= 0 && c <= max).slice(0, 20);
        if (r.length) requests = r;
        render();
      } })),
      h('label', { class: 'check-label' }, h('input', { type: 'checkbox', checked: hide, onchange: (e) => ((hide = e.target.checked), render()) }), 'Hide the answer until I reveal it'),
    );
    const r = simulateDisk(algorithm, head, requests, { maxCylinder: max, direction });
    const chartHost = h('div', { class: 'chart-host' });
    const legsText = h('p', { class: 'step-explain', 'aria-live': 'polite' });
    const st = stepper(r.path.length - 1, (k) => {
      fill(chartHost, chart(r.path, max, k));
      const sum = r.legs.slice(0, k).reduce((a, b) => a + b, 0);
      legsText.textContent = k === 0
        ? `Head starts at ${head}.`
        : `${r.path.slice(0, k + 1).map((p) => p.cylinder).join(' → ')}   Movement = ${r.legs.slice(0, k).join(' + ')} = ${sum}${r.path[k].jump ? '  (includes the return seek)' : ''}`;
    }, { label: 'Move', start: r.path.length - 1 });
    const compare = h(
      'div',
      { class: 'table-wrap' },
      h('table', { class: 'compact' }, h('caption', {}, 'Total head movement for every algorithm (return seeks included)'), h('thead', {}, h('tr', {}, ['Algorithm', 'Moving up', 'Moving down'].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, Object.keys(DISK_ALGORITHMS).map((alg) => h('tr', { class: alg === algorithm ? 'is-current' : '' }, h('th', { scope: 'row' }, alg), h('td', {}, simulateDisk(alg, head, requests, { maxCylinder: max, direction: 'up' }).total), h('td', {}, simulateDisk(alg, head, requests, { maxCylinder: max, direction: 'down' }).total))))),
    );
    fill(out, answerGate(h('div', {}, chartHost, st.el, legsText, h('div', { class: 'stat-row' }, stat('Total head movement', r.total), stat('Requests served', requests.length)), compare), hide));
  }
  render();
  return shell('Disk-scheduling simulator', 'Time runs downward; dashed lines are C-SCAN / C-LOOK return seeks.', controls, out);
}
