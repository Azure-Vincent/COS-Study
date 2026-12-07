// Page-replacement simulator (Chapter 10). Frames start empty; a loaded page stays in the
// same frame until evicted, matching the guide's tables.

export const PAGE_ALGORITHMS = {
  FIFO: 'FIFO — evict the page loaded longest ago',
  LRU: 'LRU — evict the page used longest ago',
  OPT: 'OPT — evict the page used furthest in the future',
  CLOCK: 'Clock (second chance) — reference bits and a rotating hand',
};

/**
 * @returns {{ steps: Array<{ref, frames, bits?, hand?, fault, victim, loadedFrame, reason}>, faults, hits }}
 */
export function simulatePaging(algorithm, refs, frameCount) {
  if (!PAGE_ALGORITHMS[algorithm]) throw new Error(`Unknown algorithm ${algorithm}`);
  const n = Math.max(1, Math.floor(frameCount));
  const frames = new Array(n).fill(null);
  const loadedAt = new Array(n).fill(-1);
  const lastUse = new Map();
  const bits = new Array(n).fill(0);
  let hand = 0;
  const steps = [];
  let faults = 0;

  refs.forEach((page, pos) => {
    const where = frames.indexOf(page);
    let fault = false;
    let victim = null;
    let loadedFrame = null;
    let reason = '';
    if (where !== -1) {
      reason = `hit: page ${page} is already in F${where}`;
      if (algorithm === 'CLOCK') {
        bits[where] = 1;
        reason += ' (reference bit set to 1)';
      }
    } else {
      fault = true;
      faults += 1;
      const free = frames.indexOf(null);
      let slot;
      if (free !== -1) {
        slot = free;
        reason = `fault: free frame F${free} available`;
      } else if (algorithm === 'FIFO') {
        slot = loadedAt.indexOf(Math.min(...loadedAt));
        reason = `fault: evict page ${frames[slot]} (loaded earliest, at reference ${loadedAt[slot] + 1})`;
      } else if (algorithm === 'LRU') {
        slot = argBest(frames, (p) => -lastUse.get(p));
        reason = `fault: last uses ${frames.map((p) => `${p}@${lastUse.get(p) + 1}`).join(', ')} → evict page ${frames[slot]} (least recently used)`;
      } else if (algorithm === 'OPT') {
        const nextUse = (p) => {
          const i = refs.indexOf(p, pos + 1);
          return i === -1 ? Infinity : i;
        };
        slot = argBest(frames, (p) => nextUse(p));
        reason = `fault: next uses ${frames.map((p) => `${p}@${nextUse(p) === Infinity ? 'never' : nextUse(p) + 1}`).join(', ')} → evict page ${frames[slot]}`;
      } else {
        const cleared = [];
        while (bits[hand] === 1) {
          bits[hand] = 0;
          cleared.push(`F${hand}`);
          hand = (hand + 1) % n;
        }
        slot = hand;
        reason = `fault: ${cleared.length ? `hand clears bits of ${cleared.join(', ')} (second chance), then ` : ''}evicts page ${frames[slot]} from F${slot} (bit 0)`;
      }
      victim = frames[slot];
      frames[slot] = page;
      loadedAt[slot] = pos;
      loadedFrame = slot;
      if (algorithm === 'CLOCK') {
        bits[slot] = 1;
        hand = (slot + 1) % n;
      }
    }
    lastUse.set(page, pos);
    steps.push({
      ref: page,
      frames: [...frames],
      bits: algorithm === 'CLOCK' ? [...bits] : undefined,
      hand: algorithm === 'CLOCK' ? hand : undefined,
      fault,
      victim,
      loadedFrame,
      reason,
    });
  });
  return { steps, faults, hits: refs.length - faults };
}

// Index of the frame whose score is largest (first one wins ties, i.e. lowest frame number).
function argBest(frames, score) {
  let best = 0;
  let bestScore = -Infinity;
  frames.forEach((p, i) => {
    const s = score(p);
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  });
  return best;
}

export function parseRefs(text) {
  return String(text)
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number)
    .filter((x) => Number.isFinite(x));
}
