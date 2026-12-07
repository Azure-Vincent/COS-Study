import test from 'node:test';
import assert from 'node:assert/strict';
import { simulatePaging, parseRefs } from '../src/lib/sim/paging.js';
import { safety, request, detect, needMatrix } from '../src/lib/sim/bankers.js';
import { simulateDisk } from '../src/lib/sim/disk.js';
import { allocate, translate, effectiveAccessTime, inodeMaxSize, locateByte, amdahl, forkTree } from '../src/lib/sim/memory.js';

const REFS = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
const BELADY = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];

test('page replacement fault counts match worked examples 10.1–10.3', () => {
  assert.equal(simulatePaging('FIFO', REFS, 3).faults, 15);
  assert.equal(simulatePaging('OPT', REFS, 3).faults, 9);
  assert.equal(simulatePaging('LRU', REFS, 3).faults, 12);
});

test('FIFO frame contents keep pages in place (worked example 10.1 columns)', () => {
  const s = simulatePaging('FIFO', REFS, 3).steps;
  assert.deepEqual(s[3].frames, [2, 0, 1]);
  assert.deepEqual(s[10].frames, [0, 2, 3]);
  assert.deepEqual(s[19].frames, [7, 0, 1]);
});

test('fault-count table over frame counts (section 10.2)', () => {
  const expected = {
    FIFO: [20, 15, 15, 10, 9, 6, 6],
    LRU: [20, 17, 12, 8, 7, 6, 6],
    OPT: [20, 13, 9, 8, 7, 6, 6],
  };
  for (const [alg, counts] of Object.entries(expected)) {
    counts.forEach((c, i) => assert.equal(simulatePaging(alg, REFS, i + 1).faults, c, `${alg} ${i + 1} frames`));
  }
});

test("Belady's anomaly (worked example 10.4)", () => {
  assert.equal(simulatePaging('FIFO', BELADY, 3).faults, 9);
  assert.equal(simulatePaging('FIFO', BELADY, 4).faults, 10);
  assert.equal(simulatePaging('LRU', BELADY, 3).faults, 10);
  assert.equal(simulatePaging('LRU', BELADY, 4).faults, 8);
});

test('clock algorithm matches worked example 10.5', () => {
  const r = simulatePaging('CLOCK', [0, 1, 2, 0, 3, 0, 4, 2, 3, 0], 3);
  assert.equal(r.faults, 9);
  assert.deepEqual(r.steps[4].frames, [3, 1, 2]);
  assert.deepEqual(r.steps[4].bits, [1, 0, 0]);
  assert.equal(r.steps[4].hand, 1);
  assert.deepEqual(r.steps[9].frames, [2, 3, 0]);
});

test('parseRefs accepts commas and spaces', () => {
  assert.deepEqual(parseRefs('7, 0 1,2'), [7, 0, 1, 2]);
});

const ALLOC = [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]];
const MAX = [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]];

test("Banker's safety matches worked example 8.1", () => {
  const r = safety([3, 3, 2], MAX, ALLOC);
  assert.deepEqual(needMatrix(MAX, ALLOC)[4], [4, 3, 1]);
  assert.equal(r.safe, true);
  assert.deepEqual(r.sequence, [1, 3, 4, 0, 2]);
  assert.deepEqual(r.work, [10, 5, 7]);
});

test("Banker's requests match worked example 8.2", () => {
  const a = request([3, 3, 2], MAX, ALLOC, 1, [1, 0, 2]);
  assert.equal(a.outcome, 'grant');
  assert.deepEqual(a.state.available, [2, 3, 0]);
  const { available, allocation } = a.state;
  assert.equal(request(available, MAX, allocation, 4, [3, 3, 0]).outcome, 'wait');
  assert.equal(request(available, MAX, allocation, 0, [0, 2, 0]).outcome, 'deny');
  assert.equal(request([3, 3, 2], MAX, ALLOC, 1, [2, 0, 0]).outcome, 'error');
});

test('deadlock detection matches worked example 8.3', () => {
  const alloc = [[0, 1, 0], [2, 0, 0], [3, 0, 3], [2, 1, 1], [0, 0, 2]];
  const req = [[0, 0, 0], [2, 0, 2], [0, 0, 0], [1, 0, 0], [0, 0, 2]];
  const r = detect([0, 0, 0], alloc, req);
  assert.deepEqual(r.sequence, [0, 2, 3, 4, 1]);
  assert.deepEqual(r.deadlocked, []);
  req[2] = [0, 0, 1];
  assert.deepEqual(detect([0, 0, 0], alloc, req).deadlocked, [1, 2, 3, 4]);
});

test('disk scheduling totals match worked example 11.1 and the direction table', () => {
  const q = [98, 183, 37, 122, 14, 124, 65, 67];
  const down = { FCFS: 640, SSTF: 236, SCAN: 236, LOOK: 208, CSCAN: 386, CLOOK: 326 };
  const up = { FCFS: 640, SSTF: 236, SCAN: 331, LOOK: 299, CSCAN: 382, CLOOK: 322 };
  for (const [alg, total] of Object.entries(down)) assert.equal(simulateDisk(alg, 53, q, { direction: 'down' }).total, total, `${alg} down`);
  for (const [alg, total] of Object.entries(up)) assert.equal(simulateDisk(alg, 53, q, { direction: 'up' }).total, total, `${alg} up`);
  assert.deepEqual(simulateDisk('SSTF', 53, q).order, [65, 67, 37, 14, 98, 122, 124, 183]);
  assert.deepEqual(simulateDisk('CLOOK', 53, q).order, [65, 67, 98, 122, 124, 183, 14, 37]);
});

test('SSTF breaks a distance tie toward the lower cylinder', () => {
  assert.deepEqual(simulateDisk('SSTF', 50, [60, 40]).order, [40, 60]);
  assert.deepEqual(simulateDisk('SSTF', 50, [40, 60]).order, [40, 60]);
});

test('first/best/worst fit match worked example 9.1', () => {
  const holes = [100, 500, 200, 300, 600];
  const reqs = [212, 417, 112, 426];
  const first = allocate(holes, reqs, 'first');
  assert.deepEqual(first.steps.map((s) => s.hole), [1, 4, 1, null]);
  assert.deepEqual(first.steps[3].holesAfter, [100, 176, 200, 300, 183]);
  assert.equal(first.free, 959);
  const best = allocate(holes, reqs, 'best');
  assert.deepEqual(best.steps.map((s) => s.hole), [3, 1, 2, 4]);
  assert.deepEqual(best.steps[3].holesAfter, [100, 83, 88, 88, 174]);
  const worst = allocate(holes, reqs, 'worst');
  assert.deepEqual(worst.steps.map((s) => s.hole), [4, 1, 4, null]);
  assert.deepEqual(worst.steps[3].holesAfter, [100, 83, 200, 300, 276]);
});

test('address translation matches worked example 9.2', () => {
  const table = [0, 0, 0, 0, 9];
  const a = translate(20000, 4096, table);
  assert.equal(a.page, 4);
  assert.equal(a.offset, 3616);
  assert.equal(a.physical, 40480);
  const pt = [0, 0, 0, 0, 0, 0, 3];
  const b = translate(0x1a3f, 1024, pt, 16);
  assert.equal(b.page, 6);
  assert.equal(b.offset, 575);
  assert.equal(b.physical, 3647);
  assert.deepEqual(b.binary, { page: '000110', offset: '1000111111', frame: '000011' });
  assert.equal(translate(5000, 4096, [null, null]).valid, false);
});

test('effective access time matches worked example 9.3', () => {
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);
  close(effectiveAccessTime({ memoryTime: 100, tlbTime: 20, hitRatio: 0.8 }).eat, 140);
  close(effectiveAccessTime({ memoryTime: 100, tlbTime: 20, hitRatio: 0.99 }).eat, 121);
  close(effectiveAccessTime({ memoryTime: 10, hitRatio: 0.8 }).eat, 12);
});

test('inode maximum size and byte location match worked examples 11.2–11.3', () => {
  const r = inodeMaxSize({ blockSize: 4096, pointerSize: 4 });
  assert.equal(r.blocks, 1074791436n);
  assert.equal(r.bytes, 4402345721856n);
  assert.deepEqual(locateByte(60000, { blockSize: 4096, pointerSize: 4 }), { blockIndex: 14, offset: 2656, level: 'single', entry: 2, diskReads: 2 });
});

test("Amdahl's law matches worked example 5.1", () => {
  const r = amdahl(0.75, 4);
  assert.ok(Math.abs(r.speedup - 1 / 0.4375) < 1e-12);
  assert.equal(r.limit, 4);
  assert.ok(Math.abs(amdahl(0.6, 6).speedup - 2) < 1e-12);
});

test('fork tree doubles per fork', () => {
  assert.equal(forkTree(3).total, 8);
  assert.equal(forkTree(3).created, 7);
});
