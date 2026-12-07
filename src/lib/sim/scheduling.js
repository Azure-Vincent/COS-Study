// CPU scheduling simulator.
// Implements the guide's conventions (Chapter 6.2):
//  1. Ties on the algorithm's criterion go to the earlier arrival, then the lower process index.
//  2. Lower priority number = higher priority.
//  3. Preemptive algorithms preempt only on a strict improvement.
//  4. Round Robin: a new arrival is enqueued before a process whose quantum expires at the same instant.
//  5. Context-switch time is 0.

export const ALGORITHMS = {
  FCFS: { label: 'FCFS', name: 'First-Come, First-Served', preemptive: false },
  SJF: { label: 'SJF', name: 'Shortest-Job-First (non-preemptive)', preemptive: false },
  SRTF: { label: 'SRTF', name: 'Shortest-Remaining-Time-First', preemptive: true },
  PRIORITY_NP: { label: 'Priority (NP)', name: 'Priority, non-preemptive', preemptive: false },
  PRIORITY_P: { label: 'Priority (P)', name: 'Priority, preemptive', preemptive: true },
  RR: { label: 'RR', name: 'Round Robin', preemptive: true },
  MLQ: { label: 'MLQ', name: 'Multilevel queue (fg RR / bg FCFS)', preemptive: true },
  MLFQ: { label: 'MLFQ', name: 'Multilevel feedback queue', preemptive: true },
};

export const COMMON_SET = [
  { id: 'P1', arrival: 0, burst: 7, priority: 3, queue: 'bg' },
  { id: 'P2', arrival: 2, burst: 4, priority: 1, queue: 'fg' },
  { id: 'P3', arrival: 4, burst: 1, priority: 4, queue: 'fg' },
  { id: 'P4', arrival: 5, burst: 4, priority: 2, queue: 'bg' },
  { id: 'P5', arrival: 6, burst: 3, priority: 5, queue: 'fg' },
];

function normalize(processes) {
  return processes.map((p, index) => ({
    id: String(p.id ?? `P${index + 1}`),
    arrival: Math.max(0, Math.floor(Number(p.arrival) || 0)),
    burst: Math.max(1, Math.floor(Number(p.burst) || 1)),
    priority: Number.isFinite(Number(p.priority)) ? Number(p.priority) : 0,
    queue: p.queue === 'bg' ? 'bg' : 'fg',
    index,
  }));
}

/**
 * Run a scheduling algorithm.
 * @returns {{segments, rows, averages, events, dispatches, makespan, idle}}
 *   segments: merged Gantt pieces [{ id|null, start, end }] (null = idle)
 *   rows: per process { id, arrival, burst, priority, completion, turnaround, waiting, response }
 *   events: narration [{ time, text, queue }]
 */
export function simulate(algorithm, processList, options = {}) {
  if (!ALGORITHMS[algorithm]) throw new Error(`Unknown algorithm ${algorithm}`);
  const quantum = Math.max(1, Math.floor(options.quantum ?? 2));
  const mlfqQuanta = (options.mlfqQuanta ?? [2, 4]).map((q) => Math.max(1, Math.floor(q)));
  const procs = normalize(processList);
  const n = procs.length;
  const remaining = procs.map((p) => p.burst);
  const firstRun = new Array(n).fill(null);
  const completion = new Array(n).fill(null);
  const level = new Array(n).fill(0); // MLFQ level
  const events = [];
  const slots = []; // one entry per time unit: process index or null

  // Queues. Single-queue algorithms use queues[0]. MLQ: 0 = fg, 1 = bg. MLFQ: one per level.
  const levels = algorithm === 'MLFQ' ? mlfqQuanta.length + 1 : algorithm === 'MLQ' ? 2 : 1;
  const queues = Array.from({ length: levels }, () => []);
  const queueOf = (i) => {
    if (algorithm === 'MLQ') return procs[i].queue === 'bg' ? 1 : 0;
    if (algorithm === 'MLFQ') return level[i];
    return 0;
  };
  const quantumFor = (i) => {
    if (algorithm === 'RR') return quantum;
    if (algorithm === 'MLQ') return procs[i].queue === 'bg' ? Infinity : quantum;
    if (algorithm === 'MLFQ') return level[i] < mlfqQuanta.length ? mlfqQuanta[level[i]] : Infinity;
    return Infinity;
  };

  const keyOf = (i) => {
    switch (algorithm) {
      case 'SJF': return procs[i].burst;
      case 'SRTF': return remaining[i];
      case 'PRIORITY_NP':
      case 'PRIORITY_P': return procs[i].priority;
      default: return procs[i].arrival;
    }
  };
  const better = (a, b) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    if (ka !== kb) return ka < kb;
    if (procs[a].arrival !== procs[b].arrival) return procs[a].arrival < procs[b].arrival;
    return procs[a].index < procs[b].index;
  };
  const isQueueAlgo = algorithm === 'RR' || algorithm === 'MLQ' || algorithm === 'MLFQ' || algorithm === 'FCFS';
  const pickBest = (q) => q.reduce((best, i) => (best === null || better(i, best) ? i : best), null);

  const queueSnapshot = () => {
    const name = (i) => {
      if (algorithm === 'SRTF') return `${procs[i].id}(${remaining[i]})`;
      if (algorithm === 'PRIORITY_NP' || algorithm === 'PRIORITY_P') return `${procs[i].id}(pri ${procs[i].priority})`;
      if (algorithm === 'SJF') return `${procs[i].id}(${procs[i].burst})`;
      return procs[i].id;
    };
    if (levels === 1) return queues[0].map(name).join(', ') || '—';
    const labels = algorithm === 'MLQ' ? ['fg', 'bg'] : queues.map((_, l) => `Q${l}`);
    return queues.map((q, l) => `${labels[l]}: [${q.map(name).join(', ')}]`).join('  ');
  };

  const order = [...procs.keys()].sort((a, b) => procs[a].arrival - procs[b].arrival || a - b);
  let nextArrival = 0;
  let running = null;
  let sliceUsed = 0;
  let done = 0;
  let t = 0;
  const guard = procs.reduce((s, p) => s + p.burst, 0) + Math.max(0, ...procs.map((p) => p.arrival)) + 5;

  while (done < n && t <= guard) {
    const notes = [];
    // 1. Arrivals at time t join their queue's tail.
    const arrived = [];
    while (nextArrival < n && procs[order[nextArrival]].arrival <= t) {
      const i = order[nextArrival++];
      queues[queueOf(i)].push(i);
      arrived.push(procs[i].id);
    }
    if (arrived.length) notes.push(`${arrived.join(', ')} arrive${arrived.length === 1 ? 's' : ''}`);

    // 2. Quantum expiry: the expired process goes behind the new arrivals.
    if (running !== null && sliceUsed >= quantumFor(running)) {
      const old = running;
      if (algorithm === 'MLFQ' && level[old] < levels - 1) {
        level[old] += 1;
        notes.push(`${procs[old].id} used its full quantum → demoted to Q${level[old]} (${remaining[old]} left)`);
      } else {
        notes.push(`${procs[old].id}'s quantum expires (${remaining[old]} left) → back of the queue`);
      }
      queues[queueOf(old)].push(old);
      running = null;
      sliceUsed = 0;
    }

    // 3. Preemption checks.
    if (running !== null) {
      if (algorithm === 'SRTF' || algorithm === 'PRIORITY_P') {
        const best = pickBest(queues[0]);
        if (best !== null && keyOf(best) < keyOf(running)) {
          const what = algorithm === 'SRTF' ? `remaining ${keyOf(best)} < ${keyOf(running)}` : `priority ${keyOf(best)} beats ${keyOf(running)}`;
          notes.push(`${procs[best].id} preempts ${procs[running].id} (${what})`);
          queues[0].push(running);
          running = null;
          sliceUsed = 0;
        }
      } else if (algorithm === 'MLQ' || algorithm === 'MLFQ') {
        const myLevel = queueOf(running);
        const higher = queues.findIndex((q, l) => l < myLevel && q.length > 0);
        if (higher !== -1) {
          notes.push(`${procs[queues[higher][0]].id} in a higher queue preempts ${procs[running].id} (${remaining[running]} left; it keeps its place at the front of its queue)`);
          queues[myLevel].unshift(running);
          running = null;
          sliceUsed = 0;
        }
      }
    }

    // 4. Dispatch if the CPU is free.
    if (running === null) {
      let chosen = null;
      if (isQueueAlgo) {
        const l = queues.findIndex((q) => q.length > 0);
        if (l !== -1) chosen = queues[l].shift();
      } else {
        chosen = pickBest(queues[0]);
        if (chosen !== null) queues[0].splice(queues[0].indexOf(chosen), 1);
      }
      if (chosen !== null) {
        running = chosen;
        sliceUsed = 0;
        if (firstRun[chosen] === null) firstRun[chosen] = t;
        notes.push(`dispatch ${procs[chosen].id}${dispatchReason(algorithm, procs[chosen], remaining[chosen], level[chosen])}`);
      }
    }

    if (notes.length) events.push({ time: t, text: notes.join('; '), queue: queueSnapshot() });

    // 5. Run one time unit (or idle).
    if (running === null) {
      slots.push(null);
    } else {
      slots.push(running);
      remaining[running] -= 1;
      sliceUsed += 1;
      if (remaining[running] === 0) {
        completion[running] = t + 1;
        done += 1;
        events.push({ time: t + 1, text: `${procs[running].id} finishes`, queue: queueSnapshot() });
        running = null;
        sliceUsed = 0;
      }
    }
    t += 1;
  }

  // Merge slots into Gantt segments.
  const segments = [];
  slots.forEach((s, time) => {
    const last = segments[segments.length - 1];
    if (last && last.index === s) last.end = time + 1;
    else segments.push({ index: s, id: s === null ? null : procs[s].id, start: time, end: time + 1 });
  });
  // Merge adjacent narration events at the same time.
  const merged = [];
  for (const e of events) {
    const last = merged[merged.length - 1];
    if (last && last.time === e.time) {
      last.text += `; ${e.text}`;
      last.queue = e.queue;
    } else merged.push({ ...e });
  }

  const rows = procs.map((p, i) => {
    const turnaround = completion[i] - p.arrival;
    return {
      id: p.id,
      arrival: p.arrival,
      burst: p.burst,
      priority: p.priority,
      queue: p.queue,
      completion: completion[i],
      turnaround,
      waiting: turnaround - p.burst,
      response: firstRun[i] - p.arrival,
    };
  });
  const avg = (k) => (n ? rows.reduce((s, r) => s + r[k], 0) / n : 0);
  const busy = slots.filter((s) => s !== null).length;
  return {
    segments: segments.map(({ id, start, end }) => ({ id, start, end })),
    rows,
    averages: { turnaround: avg('turnaround'), waiting: avg('waiting'), response: avg('response') },
    events: merged,
    dispatches: segments.filter((s) => s.index !== null).length,
    makespan: slots.length,
    idle: slots.length - busy,
    utilization: slots.length ? busy / slots.length : 0,
  };
}

function dispatchReason(algorithm, p, remaining, level) {
  switch (algorithm) {
    case 'FCFS': return ` (earliest arrival, t=${p.arrival})`;
    case 'SJF': return ` (shortest burst, ${p.burst})`;
    case 'SRTF': return ` (shortest remaining, ${remaining})`;
    case 'PRIORITY_NP':
    case 'PRIORITY_P': return ` (best priority, ${p.priority})`;
    case 'RR': return ' (front of the ready queue)';
    case 'MLQ': return p.queue === 'bg' ? ' (foreground empty → background FCFS)' : ' (foreground RR)';
    case 'MLFQ': return ` (from Q${level})`;
    default: return '';
  }
}

/** Exponential average prediction of the next CPU burst: τ(n+1) = α·t(n) + (1−α)·τ(n). */
export function predictBursts(actual, alpha, tau0) {
  const out = [tau0];
  for (const t of actual) out.push(alpha * t + (1 - alpha) * out[out.length - 1]);
  return out;
}
