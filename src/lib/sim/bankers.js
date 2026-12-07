// Banker's algorithm (safety + resource request) and multi-instance deadlock detection (Chapter 8).
// Convention from the guide: sweep P0, P1, …, P(n−1) repeatedly, taking each process that fits.

export const vec = {
  add: (a, b) => a.map((x, i) => x + b[i]),
  sub: (a, b) => a.map((x, i) => x - b[i]),
  le: (a, b) => a.every((x, i) => x <= b[i]),
  fmt: (a) => `(${a.join(', ')})`,
};

export function needMatrix(max, allocation) {
  return max.map((row, i) => vec.sub(row, allocation[i]));
}

/**
 * Generic "can everyone finish?" sweep used by both safety and detection.
 * demand[i] is Need (safety) or Request (detection).
 */
function sweep(available, allocation, demand, { finishedAtStart = [] } = {}) {
  const n = allocation.length;
  let work = [...available];
  const finish = allocation.map((_, i) => finishedAtStart.includes(i));
  const steps = [];
  const sequence = [];
  const log = [];
  let progress = true;
  let pass = 0;
  while (progress) {
    progress = false;
    pass += 1;
    for (let i = 0; i < n; i++) {
      if (finish[i]) continue;
      if (vec.le(demand[i], work)) {
        const before = work;
        work = vec.add(work, allocation[i]);
        finish[i] = true;
        sequence.push(i);
        steps.push({ process: i, workBefore: before, demand: demand[i], allocation: allocation[i], workAfter: work, pass });
        log.push({ process: i, fits: true, pass, work: before });
        progress = true;
      } else {
        log.push({ process: i, fits: false, pass, work });
      }
    }
  }
  const stuck = finish.map((f, i) => (f ? -1 : i)).filter((i) => i >= 0);
  return { steps, sequence, finish, stuck, work, log };
}

export function safety(available, max, allocation) {
  const need = needMatrix(max, allocation);
  const r = sweep(available, allocation, need);
  return { ...r, need, safe: r.stuck.length === 0 };
}

/**
 * Resource-request algorithm. Returns { outcome: 'error'|'wait'|'grant'|'deny', reason, state?, safety? }
 */
export function request(available, max, allocation, process, req) {
  const need = needMatrix(max, allocation);
  if (!vec.le(req, need[process])) {
    return { outcome: 'error', reason: `Request ${vec.fmt(req)} > Need${process} ${vec.fmt(need[process])}: the process exceeded its declared maximum.` };
  }
  if (!vec.le(req, available)) {
    return { outcome: 'wait', reason: `Request ${vec.fmt(req)} ≤ Need ✓, but not ≤ Available ${vec.fmt(available)}: not enough free resources, so P${process} must wait.` };
  }
  const newAvail = vec.sub(available, req);
  const newAlloc = allocation.map((row, i) => (i === process ? vec.add(row, req) : [...row]));
  const s = safety(newAvail, max, newAlloc);
  return {
    outcome: s.safe ? 'grant' : 'deny',
    reason: s.safe
      ? `Pretend-grant leaves a safe state <${s.sequence.map((i) => `P${i}`).join(', ')}>, so the request is granted.`
      : 'Pretend-grant leaves an unsafe state (no process can be guaranteed to finish), so roll back and make the process wait.',
    state: { available: newAvail, allocation: newAlloc },
    safety: s,
  };
}

/** Detection: Work = Available; processes holding nothing start finished; compare Request ≤ Work. */
export function detect(available, allocation, requestMatrix) {
  const holdingNothing = allocation.map((row, i) => (row.every((x) => x === 0) ? i : -1)).filter((i) => i >= 0);
  const r = sweep(available, allocation, requestMatrix, { finishedAtStart: holdingNothing });
  return { ...r, deadlocked: r.stuck, holdingNothing };
}
