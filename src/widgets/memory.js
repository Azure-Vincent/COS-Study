import { h, fmt, select, fill } from '../lib/dom.js';
import { allocate, translate, effectiveAccessTime, inodeMaxSize, locateByte, amdahl, forkTree, isPowerOfTwo } from '../lib/sim/memory.js';
import { shell, parseNumberList, stepper } from './common.js';
import { stat } from './scheduler.js';

const num = (value, onchange, attrs = {}) => h('input', { type: 'number', value, ...attrs, onchange: (e) => onchange(Number(e.target.value)) });

/* ---------------- Address translation ---------------- */
export function mountAddressTranslation(props = {}) {
  let pageSize = props.pageSize ?? 4096;
  let table = props.pageTable ?? [1, 4, 3, 7];
  let address = props.address ?? 5000;
  let bits = props.addressBits ?? null;
  const controls = h('div', { class: 'widget-controls' });
  const out = h('div', { class: 'widget-out' });
  function render() {
    fill(controls, 
      h('label', { class: 'field' }, h('span', {}, 'Page size (bytes)'), num(pageSize, (v) => ((pageSize = Math.max(1, v || 1)), render()), { min: 1 })),
      h('label', { class: 'field' }, h('span', {}, 'Logical address (decimal or 0x…)'), h('input', { type: 'text', value: String(address), onchange: (e) => {
        const v = parseNumberList(e.target.value)[0];
        if (v !== undefined && v >= 0) address = v;
        render();
      } })),
      h('label', { class: 'field field-sm' }, h('span', {}, 'Address bits'), h('input', { type: 'number', min: 1, max: 64, value: bits ?? '', placeholder: 'auto', onchange: (e) => ((bits = Number(e.target.value) || null), render()) })),
      h('label', { class: 'field field-wide' }, h('span', {}, 'Page table: frame for page 0, 1, 2, … (– = invalid)'), h('input', { type: 'text', value: table.map((f) => (f === null ? '–' : f)).join(', '), onchange: (e) => {
        table = e.target.value.split(/[\s,]+/).filter(Boolean).map((x) => (/^[-–x]$/i.test(x) ? null : Number(x))).map((x) => (Number.isFinite(x) ? x : null));
        render();
      } })),
    );
    const r = translate(address, pageSize, table, bits ?? undefined);
    const pt = h('div', { class: 'table-wrap' }, h('table', { class: 'compact page-table' }, h('caption', {}, 'Page table'), h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Page'), h('th', { scope: 'col' }, 'Frame'), h('th', { scope: 'col' }, 'Valid'))),
      h('tbody', {}, table.map((f, p) => h('tr', { class: p === r.page ? 'is-current' : '' }, h('th', { scope: 'row' }, p), h('td', {}, f === null ? '—' : f), h('td', {}, f === null ? 'i' : 'v'))))));
    const steps = [
      `p = ${address} div ${pageSize} = <b>${r.page}</b> &nbsp; (${r.page} × ${pageSize} = ${r.page * pageSize} ≤ ${address} &lt; ${(r.page + 1) * pageSize})`,
      `d = ${address} − ${r.page * pageSize} = <b>${r.offset}</b>`,
    ];
    if (r.binary) {
      steps.push(`Binary: offset = low ${r.offsetBits} bits, page = high ${r.pageBits} bits → <code class="bits"><span class="bits-page">${r.binary.page}</span>|<span class="bits-off">${r.binary.offset}</span></code>`);
    } else if (!isPowerOfTwo(pageSize)) {
      steps.push('(Page size is not a power of 2, so the address cannot be split into bit fields — real hardware always uses powers of 2.)');
    }
    if (r.valid) {
      steps.push(`Page table: page ${r.page} → frame <b>${r.frame}</b>`);
      steps.push(`Physical = ${r.frame} × ${pageSize} + ${r.offset} = <b>${r.physical}</b>${r.binary ? ` = <code class="bits"><span class="bits-page">${r.binary.frame}</span>|<span class="bits-off">${r.binary.offset}</span></code> (0x${r.physical.toString(16).toUpperCase()})` : ''}`);
    } else {
      steps.push(r.outOfRange ? `Page ${r.page} is beyond the end of the page table → illegal address: trap to the OS.` : `Page ${r.page} is marked invalid → trap to the OS (a page fault in a demand-paged system, otherwise an illegal access).`);
    }
    fill(out, 
      h('div', { class: 'two-col' }, h('ol', { class: 'steps calc' }, steps.map((s) => h('li', { html: s }))), pt),
      h('div', { class: 'stat-row' }, stat('Page p', r.page), stat('Offset d', r.offset), stat('Frame', r.valid ? r.frame : '—'), stat('Physical', r.valid ? r.physical : 'trap')),
    );
  }
  render();
  return shell('Address translation (paging)', 'Only the page number is replaced; the offset is copied unchanged.', controls, out);
}

/* ---------------- Contiguous allocation ---------------- */
export function mountMemoryAllocation(props = {}) {
  let holes = props.holes ?? [100, 500, 200, 300, 600];
  let requests = props.requests ?? [212, 417, 112, 426];
  let strategy = props.strategy ?? 'first';
  const controls = h('div', { class: 'widget-controls' });
  const out = h('div', { class: 'widget-out' });
  function render() {
    fill(controls, 
      h('label', { class: 'field' }, h('span', {}, 'Strategy'), select([['first', 'First fit'], ['best', 'Best fit'], ['worst', 'Worst fit']], strategy, (v) => ((strategy = v), render()))),
      h('label', { class: 'field' }, h('span', {}, 'Holes in memory order (KB)'), h('input', { type: 'text', value: holes.join(', '), onchange: (e) => {
        const v = parseNumberList(e.target.value).filter((x) => x > 0).slice(0, 10);
        if (v.length) holes = v;
        render();
      } })),
      h('label', { class: 'field' }, h('span', {}, 'Requests in arrival order (KB)'), h('input', { type: 'text', value: requests.join(', '), onchange: (e) => {
        const v = parseNumberList(e.target.value).filter((x) => x > 0).slice(0, 10);
        if (v.length) requests = v;
        render();
      } })),
    );
    const r = allocate(holes, requests, strategy);
    const total = holes.reduce((a, b) => a + b, 0);
    const vis = h('div', { class: 'mem-vis' });
    const explain = h('p', { class: 'step-explain', 'aria-live': 'polite' });
    const draw = (k) => {
      const sizes = k === 0 ? holes : r.steps[k - 1].holesAfter;
      fill(vis, 
        ...holes.map((orig, i) => {
          const left = sizes[i];
          const used = orig - left;
          const highlight = k > 0 && r.steps[k - 1].hole === i;
          return h('div', { class: `mem-hole${highlight ? ' is-current' : ''}`, style: { flexGrow: String(orig) }, title: `Hole #${i + 1}: ${orig} KB` },
            h('div', { class: 'mem-used', style: { height: `${(used / orig) * 100}%` } }),
            h('span', { class: 'mem-label' }, `#${i + 1}`, h('br'), `${left}/${orig}`));
        }),
      );
      if (k === 0) explain.textContent = `Free: ${total} KB in ${holes.length} holes. Press Next to place the first request.`;
      else {
        const s = r.steps[k - 1];
        explain.textContent = s.hole === null
          ? `${s.request} KB: no hole is big enough (largest is ${Math.max(...s.holesAfter)} KB) → must wait. ${s.holesAfter.reduce((a, b) => a + b, 0)} KB is free in total: external fragmentation.`
          : `${s.request} KB → hole #${s.hole + 1} (${s.holeSizeBefore} KB), leftover ${s.leftover} KB. Holes now: ${s.holesAfter.join(', ')}.`;
      }
    };
    const st = stepper(requests.length, draw, { label: 'Request', start: 0 });
    const tbl = h('div', { class: 'table-wrap' }, h('table', { class: 'compact' }, h('thead', {}, h('tr', {}, ['Request', 'Chosen hole', 'Holes afterwards (KB)'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, r.steps.map((s) => h('tr', {}, h('th', { scope: 'row' }, `${s.request} KB`), h('td', {}, s.hole === null ? 'none fits → wait' : `#${s.hole + 1} (${s.holeSizeBefore} KB) → leftover ${s.leftover} KB`), h('td', {}, s.holesAfter.join(', ')))))));
    const summary = ['first', 'best', 'worst'].map((st2) => {
      const x = allocate(holes, requests, st2);
      return `${st2} fit: ${x.failed.length ? `${x.failed.join(', ')} KB must wait` : 'all fit'}`;
    }).join(' · ');
    fill(out, vis, st.el, explain, tbl, h('p', { class: 'muted small' }, `Compare: ${summary}`));
  }
  render();
  return shell('Contiguous allocation: first / best / worst fit', 'Each allocation splits a hole; the leftover stays a hole in place.', controls, out);
}

/* ---------------- Effective access time ---------------- */
export function mountEat(props = {}) {
  let m = props.memoryTime ?? 100;
  let t = props.tlbTime ?? 20;
  let a = props.hitRatio ?? 0.8;
  let levels = props.levels ?? 1;
  const controls = h('div', { class: 'widget-controls' });
  const out = h('div', { class: 'widget-out' });
  function render() {
    fill(controls, 
      h('label', { class: 'field field-sm' }, h('span', {}, 'Memory access m (ns)'), num(m, (v) => ((m = Math.max(0, v)), render()), { min: 0 })),
      h('label', { class: 'field field-sm' }, h('span', {}, 'TLB lookup ε (ns)'), num(t, (v) => ((t = Math.max(0, v)), render()), { min: 0 })),
      h('label', { class: 'field' }, h('span', {}, `Hit ratio α = ${Math.round(a * 1000) / 10}%`), h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: a, oninput: (e) => ((a = Number(e.target.value)), update()) })),
      h('label', { class: 'field field-sm' }, h('span', {}, 'Page-table levels'), num(levels, (v) => ((levels = Math.min(5, Math.max(1, v || 1))), render()), { min: 1, max: 5 })),
    );
    update();
  }
  function update() {
    controls.querySelector('input[type=range]').previousElementSibling.textContent = `Hit ratio α = ${Math.round(a * 1000) / 10}%`;
    const r = effectiveAccessTime({ memoryTime: m, tlbTime: t, hitRatio: a, levels });
    const missTerms = `${t ? `${t} + ` : ''}${levels > 1 ? `${levels} × ${m} (page-table levels) + ${m}` : `${m} (page table) + ${m} (data)`}`;
    fill(out, 
      h('ol', { class: 'steps calc' },
        h('li', {}, `Hit cost = ${t ? `${t} + ` : ''}${m} = ${fmt(r.hit)} ns`),
        h('li', {}, `Miss cost = ${missTerms} = ${fmt(r.miss)} ns`),
        h('li', {}, `EAT = α·hit + (1 − α)·miss = ${fmt(a, 3)} × ${fmt(r.hit)} + ${fmt(1 - a, 3)} × ${fmt(r.miss)} = `, h('b', {}, `${fmt(r.eat, 3)} ns`)),
        h('li', {}, `Slowdown vs. raw memory (${m} ns): ${m ? fmt(((r.eat - m) / m) * 100, 1) : 0}%`),
      ),
    );
  }
  render();
  return shell('Effective access time with a TLB', 'EAT = α(ε + m) + (1 − α)(ε + (levels + 1)·m). Set ε = 0 for the "TLB time negligible" form.', controls, out);
}

/* ---------------- Inode maximum size ---------------- */
const human = (bytes) => {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];
  let x = Number(bytes);
  let u = 0;
  while (x >= 1024 && u < units.length - 1) {
    x /= 1024;
    u++;
  }
  return `${fmt(x, 2)} ${units[u]}`;
};
const group = (n) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export function mountInodeSize(props = {}) {
  const cfg = { blockSize: props.blockSize ?? 4096, pointerSize: props.pointerSize ?? 4, direct: props.direct ?? 12, single: props.single ?? 1, double: props.double ?? 1, triple: props.triple ?? 1 };
  let byte = props.byteOffset ?? 60000;
  const controls = h('div', { class: 'widget-controls' });
  const out = h('div', { class: 'widget-out' });
  const fields = [['blockSize', 'Block size (bytes)'], ['pointerSize', 'Pointer size (bytes)'], ['direct', 'Direct'], ['single', 'Single indirect'], ['double', 'Double indirect'], ['triple', 'Triple indirect']];
  function render() {
    fill(controls, ...fields.map(([k, label]) => h('label', { class: 'field field-sm' }, h('span', {}, label), num(cfg[k], (v) => ((cfg[k] = Math.max(k.endsWith('Size') ? 1 : 0, Math.floor(v) || 0)), render()), { min: 0 }))));
    const r = inodeMaxSize(cfg);
    const p = r.pointersPerBlock;
    const loc = locateByte(byte, cfg);
    fill(out, 
      h('ol', { class: 'steps calc' },
        h('li', {}, `Pointers per block = ${cfg.blockSize} / ${cfg.pointerSize} = ${p}`),
        h('li', {}, `Direct: ${cfg.direct} blocks`),
        h('li', {}, `Single indirect: ${cfg.single} × ${p} = ${group(r.terms.single)} blocks`),
        h('li', {}, `Double indirect: ${cfg.double} × ${p}² = ${group(r.terms.double)} blocks`),
        h('li', {}, `Triple indirect: ${cfg.triple} × ${p}³ = ${group(r.terms.triple)} blocks`),
        h('li', {}, `Total = ${group(r.blocks)} blocks × ${cfg.blockSize} B = `, h('b', {}, `${group(r.bytes)} bytes ≈ ${human(r.bytes)}`)),
      ),
      h('div', { class: 'widget-controls' }, h('label', { class: 'field' }, h('span', {}, 'Which pointer holds byte offset…'), num(byte, (v) => ((byte = Math.max(0, Math.floor(v) || 0)), render()), { min: 0 }))),
      h('p', { class: 'step-explain' }, `Block index = ${byte} div ${cfg.blockSize} = ${loc.blockIndex}, offset ${loc.offset}. `, loc.level === 'direct' ? `Direct pointer #${loc.entry}: 1 disk read (inode in memory).` : `${loc.level} indirect range, entry ${loc.entry} of that level: ${loc.diskReads} disk reads (${loc.diskReads - 1} pointer block${loc.diskReads > 2 ? 's' : ''} + the data block).`),
    );
  }
  render();
  return shell('Inode maximum file size', 'Small files use only direct pointers; indirect levels make huge files possible.', controls, out);
}

/* ---------------- Amdahl's law ---------------- */
export function mountAmdahl(props = {}) {
  let P = props.parallel ?? 0.75;
  let N = props.cores ?? 4;
  const controls = h('div', { class: 'widget-controls' });
  const out = h('div', { class: 'widget-out' });
  function render() {
    fill(controls, 
      h('label', { class: 'field' }, h('span', {}, `Parallel fraction P = ${Math.round(P * 100)}%`), h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: P, oninput: (e) => ((P = Number(e.target.value)), update(e.target)) })),
      h('label', { class: 'field field-sm' }, h('span', {}, 'Cores N'), num(N, (v) => ((N = Math.min(4096, Math.max(1, Math.floor(v) || 1))), update()), { min: 1, max: 4096 })),
    );
    update();
  }
  function update(rangeEl) {
    if (rangeEl) rangeEl.previousElementSibling.textContent = `Parallel fraction P = ${Math.round(P * 100)}%`;
    const r = amdahl(P, N);
    const coresList = [1, 2, 4, 8, 16, 32, 64, 128, 256, 1024];
    const maxS = Math.max(...coresList.map((c) => amdahl(P, c).speedup), 1);
    const bars = h('div', { class: 'bars', role: 'img', 'aria-label': `Speedup by core count: ${coresList.map((c) => `${c} cores ${fmt(amdahl(P, c).speedup)}×`).join(', ')}` },
      coresList.map((c) => {
        const sp = amdahl(P, c).speedup;
        return h('div', { class: `bar${c === N ? ' is-current' : ''}` }, h('span', { class: 'bar-val' }, `${fmt(sp, 1)}×`), h('div', { class: 'bar-fill', style: { height: `${(sp / maxS) * 100}%` } }), h('span', { class: 'bar-label' }, c));
      }));
    fill(out, 
      h('ol', { class: 'steps calc' },
        h('li', {}, `Serial part S = 1 − P = ${fmt(r.serial, 3)}`),
        h('li', {}, `Time on ${N} cores = S + P/N = ${fmt(r.serial, 3)} + ${fmt(P, 3)}/${N} = ${fmt(r.time, 4)}`),
        h('li', {}, 'Speedup = 1 / ', `${fmt(r.time, 4)} = `, h('b', {}, `${fmt(r.speedup, 2)}×`)),
        h('li', {}, `Ceiling as N → ∞: 1 / S = ${r.limit === Infinity ? '∞ (perfectly parallel)' : `${fmt(r.limit, 2)}×`}`),
      ),
      bars,
    );
  }
  render();
  return shell("Amdahl's law", 'The serial part sets a hard ceiling on speedup.', controls, out);
}

/* ---------------- fork() tree ---------------- */
export function mountForkTree(props = {}) {
  let forks = Math.min(4, Math.max(1, props.forks ?? 3));
  const controls = h('div', { class: 'widget-controls' });
  const out = h('div', { class: 'widget-out' });
  function render() {
    fill(controls, h('label', { class: 'field field-sm' }, h('span', {}, 'Number of fork() calls'), select([1, 2, 3, 4].map((x) => [String(x), String(x)]), String(forks), (v) => ((forks = Number(v)), render()))));
    const t = forkTree(forks);
    const code = `int main(void) {\n${Array.from({ length: forks }, () => '    fork();').join('\n')}\n    printf("hello\\n");\n    return 0;\n}`;
    const byParent = new Map();
    t.nodes.forEach((n) => {
      if (n.parent !== null) byParent.set(n.parent, [...(byParent.get(n.parent) || []), n]);
    });
    const label = (n) => (n.id === 0 ? 'original process' : `child made by fork #${n.createdBy}`);
    const tree = (n) => h('li', {}, h('span', { class: `tree-node gen-${n.createdBy ?? 0}` }, `P${n.id}`, h('small', {}, ` ${label(n)}`)), byParent.has(n.id) ? h('ul', {}, byParent.get(n.id).sort((a, b) => a.createdBy - b.createdBy).map(tree)) : null);
    const lvl = h('ol', { class: 'steps calc' });
    const st = stepper(forks, (k) => {
      fill(lvl, ...Array.from({ length: k + 1 }, (_, i) => h('li', {}, i === 0 ? 'Before any fork: 1 process.' : `After fork #${i}: every existing process (${2 ** (i - 1)}) makes one child → ${2 ** i} processes.`)));
    }, { label: 'fork', start: forks });
    fill(out, 
      h('div', { class: 'two-col' }, h('pre', { class: 'mini-code' }, h('code', {}, code)), h('ul', { class: 'tree', 'aria-label': 'Process tree' }, tree(t.nodes[0]))),
      st.el,
      lvl,
      h('div', { class: 'stat-row' }, stat('Processes in total', t.total), stat('Created by fork()', t.created), stat('"hello" lines printed', t.total)),
    );
  }
  render();
  return shell('fork() process tree', 'Each fork() is executed by every process that exists at that point, so the count doubles.', controls, out);
}
