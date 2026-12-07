import { h, select, fill } from '../lib/dom.js';
import { simulatePaging, PAGE_ALGORITHMS, parseRefs } from '../lib/sim/paging.js';
import { shell, stepper, answerGate } from './common.js';
import { stat } from './scheduler.js';

export function mountPageReplacement(props = {}) {
  let algorithm = PAGE_ALGORITHMS[props.algorithm] ? props.algorithm : 'FIFO';
  let frames = props.frames ?? 3;
  let refs = props.refs?.length ? [...props.refs] : [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
  let hide = false;
  const controls = h('div', { class: 'widget-controls' });
  const out = h('div', { class: 'widget-out' });

  function renderControls() {
    fill(controls, 
      h('label', { class: 'field' }, h('span', {}, 'Algorithm'), select(Object.keys(PAGE_ALGORITHMS).map((k) => [k, k === 'CLOCK' ? 'Clock (second chance)' : k]), algorithm, (v) => ((algorithm = v), render())), h('small', { class: 'hint' }, PAGE_ALGORITHMS[algorithm].split(' — ')[1] || PAGE_ALGORITHMS[algorithm])),
      h('label', { class: 'field field-sm' }, h('span', {}, 'Frames'), h('input', { type: 'number', min: 1, max: 8, value: frames, onchange: (e) => ((frames = Math.min(8, Math.max(1, Number(e.target.value) || 1))), render()) })),
      h('label', { class: 'field field-wide' }, h('span', {}, 'Reference string'), h('input', { type: 'text', inputmode: 'numeric', value: refs.join(', '), 'aria-describedby': 'refs-hint', onchange: (e) => {
        const r = parseRefs(e.target.value).slice(0, 40);
        if (r.length) refs = r;
        render();
      } }), h('small', { class: 'hint', id: 'refs-hint' }, 'Page numbers separated by commas or spaces (up to 40).')),
      h('label', { class: 'check-label' }, h('input', { type: 'checkbox', checked: hide, onchange: (e) => ((hide = e.target.checked), render()) }), 'Hide the answer until I reveal it'),
    );
  }

  function render() {
    renderControls();
    const r = simulatePaging(algorithm, refs, frames);
    const grid = h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Frame table' });
    const explain = h('p', { class: 'step-explain', 'aria-live': 'polite' });
    const draw = (upto) => {
      const cols = r.steps.slice(0, upto);
      const head = h('tr', {}, h('th', { scope: 'col' }, 'Ref'), refs.map((x, i) => h('th', { scope: 'col', class: i === upto - 1 ? 'is-current' : '' }, x)));
      const rows = [];
      for (let f = 0; f < frames; f++) {
        rows.push(
          h('tr', {}, h('th', { scope: 'row' }, `F${f}`), refs.map((_, i) => {
            const s = cols[i];
            if (!s) return h('td', { class: 'is-future' }, '');
            const v = s.frames[f];
            const isNew = s.loadedFrame === f;
            const bit = s.bits ? `${s.bits[f]}` : '';
            return h('td', { class: [isNew ? 'is-loaded' : '', i === upto - 1 ? 'is-current' : ''].join(' ') }, v === null ? '' : String(v), v !== null && s.bits ? h('sup', {}, bit) : null, s.hand === f && s.bits ? h('span', { class: 'hand', title: 'clock hand' }, '◄') : null);
          })),
        );
      }
      rows.push(h('tr', { class: 'fault-row' }, h('th', { scope: 'row' }, 'Fault?'), refs.map((_, i) => {
        const s = cols[i];
        return h('td', { class: s ? (s.fault ? 'is-fault' : 'is-hit') : 'is-future' }, s ? (s.fault ? 'F' : '·') : '');
      })));
      const faultsSoFar = cols.filter((s) => s.fault).length;
      fill(grid, h('table', { class: 'frame-grid' }, h('caption', {}, `${PAGE_ALGORITHMS[algorithm]} — ${frames} frame${frames > 1 ? 's' : ''}. Shaded = page just loaded.`), h('thead', {}, head), h('tbody', {}, rows)));
      explain.textContent = upto === 0 ? 'Frames start empty. Press Next to process the first reference.' : `Reference ${upto} (page ${refs[upto - 1]}): ${cols[upto - 1].reason}. Faults so far: ${faultsSoFar}.`;
    };
    const st = stepper(refs.length, draw, { label: 'Reference', start: 0 });

    // Fault counts for 1..7 frames, all algorithms: reveals Belady's anomaly.
    const maxF = Math.min(7, Math.max(4, new Set(refs).size));
    const counts = Object.keys(PAGE_ALGORITHMS).map((alg) => [alg, Array.from({ length: maxF }, (_, i) => simulatePaging(alg, refs, i + 1).faults)]);
    const anomaly = counts.find(([alg, c]) => alg === 'FIFO' && c.some((x, i) => i > 0 && x > c[i - 1]));
    const sweep = h(
      'div',
      { class: 'table-wrap' },
      h(
        'table',
        { class: 'compact' },
        h('caption', {}, 'Page faults on this string as the number of frames grows'),
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Frames'), Array.from({ length: maxF }, (_, i) => h('th', { scope: 'col' }, i + 1)))),
        h('tbody', {}, counts.map(([alg, c]) => h('tr', { class: alg === algorithm ? 'is-current' : '' }, h('th', { scope: 'row' }, alg), c.map((x, i) => h('td', { class: i > 0 && x > c[i - 1] ? 'is-fault' : '' }, x))))),
      ),
    );
    const content = h(
      'div',
      {},
      grid,
      st.el,
      explain,
      h('div', { class: 'stat-row' }, stat('Page faults', r.faults), stat('Hits', r.hits), stat('Hit ratio', `${Math.round((r.hits / refs.length) * 100)}%`)),
      sweep,
      anomaly ? h('p', { class: 'callout-inline warn' }, "Belady's anomaly: FIFO has more faults with more frames on this string (red cells). LRU and OPT are stack algorithms and never do this.") : null,
    );
    fill(out, answerGate(content, hide));
  }
  render();
  return shell('Page-replacement simulator', 'Frames start empty; a page stays in its frame until it is evicted.', controls, out);
}
