// Memory-management calculators (Chapters 5, 9, 11).

/** Contiguous allocation: first / best / worst fit. Holes are split; leftovers stay in place. */
export function allocate(holeSizes, requests, strategy) {
  const holes = holeSizes.map((size, i) => ({ size, original: size, index: i }));
  const steps = requests.map((req) => {
    const fits = holes.filter((h) => h.size >= req);
    let chosen = null;
    if (fits.length) {
      if (strategy === 'first') chosen = fits[0];
      else if (strategy === 'best') chosen = fits.reduce((a, b) => (b.size < a.size ? b : a));
      else if (strategy === 'worst') chosen = fits.reduce((a, b) => (b.size > a.size ? b : a));
      else throw new Error(`Unknown strategy ${strategy}`);
    }
    const before = chosen ? chosen.size : null;
    if (chosen) chosen.size -= req;
    return {
      request: req,
      hole: chosen ? chosen.index : null,
      holeSizeBefore: before,
      leftover: chosen ? chosen.size : null,
      holesAfter: holes.map((h) => h.size),
    };
  });
  const free = holes.reduce((s, h) => s + h.size, 0);
  return { steps, free, failed: steps.filter((s) => s.hole === null).map((s) => s.request) };
}

const log2 = (x) => Math.log2(x);
export const isPowerOfTwo = (x) => Number.isInteger(x) && x > 0 && (x & (x - 1)) === 0;

/** Paging address translation. pageTable[p] = frame or null (invalid). */
export function translate(address, pageSize, pageTable, addressBits) {
  const offsetBits = isPowerOfTwo(pageSize) ? log2(pageSize) : null;
  const page = Math.floor(address / pageSize);
  const offset = address % pageSize;
  const bits = addressBits ?? (offsetBits !== null ? Math.max(offsetBits + 1, Math.ceil(log2(Math.max(address, 1) + 1))) : null);
  const pageBits = bits !== null && offsetBits !== null ? bits - offsetBits : null;
  const frame = page < pageTable.length ? pageTable[page] : null;
  const valid = frame !== null && frame !== undefined;
  const bin = (x, w) => (w ? x.toString(2).padStart(w, '0') : x.toString(2));
  return {
    page,
    offset,
    offsetBits,
    pageBits,
    frame: valid ? frame : null,
    valid,
    outOfRange: page >= pageTable.length,
    physical: valid ? frame * pageSize + offset : null,
    binary: offsetBits !== null && pageBits !== null
      ? { page: bin(page, pageBits), offset: bin(offset, offsetBits), frame: valid ? bin(frame, pageBits) : null }
      : null,
  };
}

/** Effective access time. levels = page-table levels walked on a TLB miss. */
export function effectiveAccessTime({ memoryTime, tlbTime = 0, hitRatio, levels = 1 }) {
  const hit = tlbTime + memoryTime;
  const miss = tlbTime + (levels + 1) * memoryTime;
  return { hit, miss, eat: hitRatio * hit + (1 - hitRatio) * miss };
}

/** Maximum file size for a classic inode. Uses BigInt so large layouts stay exact. */
export function inodeMaxSize({ blockSize, pointerSize, direct = 12, single = 1, double = 1, triple = 1 }) {
  const per = BigInt(Math.floor(blockSize / pointerSize));
  const terms = {
    direct: BigInt(direct),
    single: BigInt(single) * per,
    double: BigInt(double) * per * per,
    triple: BigInt(triple) * per * per * per,
  };
  const blocks = terms.direct + terms.single + terms.double + terms.triple;
  return { pointersPerBlock: per, terms, blocks, bytes: blocks * BigInt(blockSize) };
}

/** Which inode pointer covers a byte offset (direct / single / double / triple). */
export function locateByte(byteOffset, { blockSize, pointerSize, direct = 12 }) {
  const per = Math.floor(blockSize / pointerSize);
  const blockIndex = Math.floor(byteOffset / blockSize);
  const offset = byteOffset - blockIndex * blockSize;
  let level;
  let entry;
  if (blockIndex < direct) {
    level = 'direct';
    entry = blockIndex;
  } else if (blockIndex < direct + per) {
    level = 'single';
    entry = blockIndex - direct;
  } else if (blockIndex < direct + per + per * per) {
    level = 'double';
    entry = blockIndex - direct - per;
  } else {
    level = 'triple';
    entry = blockIndex - direct - per - per * per;
  }
  const reads = { direct: 1, single: 2, double: 3, triple: 4 }[level];
  return { blockIndex, offset, level, entry, diskReads: reads };
}

/** Amdahl's law. */
export function amdahl(parallel, cores) {
  const serial = 1 - parallel;
  return { serial, time: serial + parallel / cores, speedup: 1 / (serial + parallel / cores), limit: serial > 0 ? 1 / serial : Infinity };
}

/** Process tree for N sequential fork() calls in straight-line code. */
export function forkTree(forks) {
  let nodes = [{ id: 0, parent: null, createdBy: null }];
  for (let k = 1; k <= forks; k++) {
    const children = nodes.map((p, i) => ({ id: nodes.length + i, parent: p.id, createdBy: k }));
    nodes = nodes.concat(children);
  }
  return { nodes, total: nodes.length, created: nodes.length - 1 };
}
