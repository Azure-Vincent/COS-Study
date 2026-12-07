// Disk (HDD) scheduling (Chapter 11.2). Totals include the C-SCAN / C-LOOK return seek,
// as in the guide ("the arm physically moves").

export const DISK_ALGORITHMS = {
  FCFS: 'FCFS — arrival order',
  SSTF: 'SSTF — closest request next (tie → lower cylinder)',
  SCAN: 'SCAN — elevator, to the disk edge then reverse',
  LOOK: 'LOOK — elevator, reverse at the last request',
  CSCAN: 'C-SCAN — one direction, return seek to the other edge',
  CLOOK: 'C-LOOK — one direction, jump back to the farthest request',
};

/**
 * @returns {{ path: Array<{ cylinder, kind: 'start'|'request'|'edge', jump?: true }>, legs: number[], total, order: number[] }}
 */
export function simulateDisk(algorithm, head, requests, { maxCylinder = 199, direction = 'up' } = {}) {
  if (!DISK_ALGORITHMS[algorithm]) throw new Error(`Unknown algorithm ${algorithm}`);
  const path = [{ cylinder: head, kind: 'start' }];
  const visit = (c, kind = 'request') => path.push({ cylinder: c, kind });
  // `jump: true` marks the end of a C-SCAN / C-LOOK return seek (no requests served on the way).
  const up = direction === 'up';
  const pending = [...requests];

  if (algorithm === 'FCFS') {
    pending.forEach((c) => visit(c));
  } else if (algorithm === 'SSTF') {
    let pos = head;
    while (pending.length) {
      // Closest; a distance tie goes to the lower cylinder (the guide's convention).
      let best = 0;
      pending.forEach((c, i) => {
        const d = Math.abs(c - pos);
        const bd = Math.abs(pending[best] - pos);
        if (d < bd || (d === bd && c < pending[best])) best = i;
      });
      pos = pending.splice(best, 1)[0];
      visit(pos);
    }
  } else {
    const lower = pending.filter((c) => c < head).sort((a, b) => b - a); // descending from head
    const upper = pending.filter((c) => c >= head).sort((a, b) => a - b); // ascending from head
    const first = up ? upper : lower;
    const second = up ? lower : upper;
    const edgeAhead = up ? maxCylinder : 0;
    const edgeBehind = up ? 0 : maxCylinder;
    first.forEach((c) => visit(c));
    if (second.length) {
      if (algorithm === 'SCAN') {
        visit(edgeAhead, 'edge');
        second.forEach((c) => visit(c));
      } else if (algorithm === 'LOOK') {
        second.forEach((c) => visit(c));
      } else if (algorithm === 'CSCAN') {
        visit(edgeAhead, 'edge');
        visit(edgeBehind, 'edge');
        path[path.length - 1].jump = true;
        [...second].reverse().forEach((c) => visit(c));
      } else if (algorithm === 'CLOOK') {
        [...second].reverse().forEach((c, i) => {
          visit(c);
          if (i === 0) path[path.length - 1].jump = true; // the return seek lands on the farthest request
        });
      }
    }
  }
  const legs = path.slice(1).map((p, i) => Math.abs(p.cylinder - path[i].cylinder));
  return {
    path,
    legs,
    total: legs.reduce((a, b) => a + b, 0),
    order: path.filter((p) => p.kind === 'request').map((p) => p.cylinder),
  };
}
