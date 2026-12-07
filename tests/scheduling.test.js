import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, COMMON_SET, predictBursts } from '../src/lib/sim/scheduling.js';

const gantt = (r) => r.segments.map((s) => `${s.id ?? 'idle'}:${s.start}-${s.end}`).join(' ');
const col = (r, k) => r.rows.map((x) => x[k]);

test('FCFS matches worked example 6.1', () => {
  const r = simulate('FCFS', COMMON_SET);
  assert.equal(gantt(r), 'P1:0-7 P2:7-11 P3:11-12 P4:12-16 P5:16-19');
  assert.deepEqual(col(r, 'waiting'), [0, 5, 7, 7, 10]);
  assert.equal(r.averages.turnaround, 9.6);
  assert.equal(r.averages.waiting, 5.8);
  assert.equal(r.averages.response, 5.8);
});

test('SJF matches worked example 6.2 (tie P2/P4 goes to earlier arrival)', () => {
  const r = simulate('SJF', COMMON_SET);
  assert.equal(gantt(r), 'P1:0-7 P3:7-8 P5:8-11 P2:11-15 P4:15-19');
  assert.equal(r.averages.turnaround, 8.6);
  assert.equal(r.averages.waiting, 4.8);
});

test('SRTF matches worked example 6.3', () => {
  const r = simulate('SRTF', COMMON_SET);
  assert.equal(gantt(r), 'P1:0-2 P2:2-4 P3:4-5 P2:5-7 P5:7-10 P4:10-14 P1:14-19');
  assert.equal(r.averages.turnaround, 7.6);
  assert.equal(r.averages.waiting, 3.8);
  assert.equal(r.averages.response, 1.2);
});

test('Priority non-preemptive matches worked example 6.4', () => {
  const r = simulate('PRIORITY_NP', COMMON_SET);
  assert.equal(gantt(r), 'P1:0-7 P2:7-11 P4:11-15 P3:15-16 P5:16-19');
  assert.equal(r.averages.turnaround, 10.2);
  assert.equal(r.averages.waiting, 6.4);
});

test('Priority preemptive matches worked example 6.5', () => {
  const r = simulate('PRIORITY_P', COMMON_SET);
  assert.equal(gantt(r), 'P1:0-2 P2:2-6 P4:6-10 P1:10-15 P3:15-16 P5:16-19');
  assert.equal(r.averages.turnaround, 9.8);
  assert.equal(r.averages.waiting, 6);
  assert.equal(r.averages.response, 4.4);
});

test('Round Robin q=2 matches worked example 6.6', () => {
  const r = simulate('RR', COMMON_SET, { quantum: 2 });
  assert.equal(gantt(r), 'P1:0-2 P2:2-4 P1:4-6 P3:6-7 P2:7-9 P4:9-11 P5:11-13 P1:13-15 P4:15-17 P5:17-18 P1:18-19');
  assert.deepEqual(col(r, 'completion'), [19, 9, 7, 17, 18]);
  assert.equal(r.averages.turnaround, 10.6);
  assert.equal(r.averages.waiting, 6.8);
  assert.equal(r.averages.response, 2.2);
  assert.equal(r.dispatches, 11);
});

test('Round Robin quantum-effect table from section 6.8', () => {
  const table = {
    1: [11.2, 7.4, 1.2, 18],
    2: [10.6, 6.8, 2.2, 11],
    3: [12.6, 8.8, 3.6, 9],
    4: [9.4, 5.6, 4.6, 6],
    5: [10.2, 6.4, 4.6, 6],
    7: [9.6, 5.8, 5.8, 5],
    10: [9.6, 5.8, 5.8, 5],
  };
  for (const [q, [t, w, resp, d]] of Object.entries(table)) {
    const r = simulate('RR', COMMON_SET, { quantum: Number(q) });
    const round = (x) => Math.round(x * 10) / 10;
    assert.deepEqual([round(r.averages.turnaround), round(r.averages.waiting), round(r.averages.response), r.dispatches], [t, w, resp, d], `q=${q}`);
  }
  assert.equal(gantt(simulate('RR', COMMON_SET, { quantum: 4 })), 'P1:0-4 P2:4-8 P3:8-9 P1:9-12 P4:12-16 P5:16-19');
});

test('MLQ matches worked example 6.7', () => {
  const r = simulate('MLQ', COMMON_SET, { quantum: 2 });
  assert.equal(gantt(r), 'P1:0-2 P2:2-4 P3:4-5 P2:5-7 P5:7-10 P1:10-15 P4:15-19');
  assert.equal(r.averages.turnaround, 7.8);
  assert.equal(r.averages.waiting, 4);
  assert.equal(r.averages.response, 2.2);
});

test('MLFQ matches worked example 6.8', () => {
  const r = simulate('MLFQ', COMMON_SET, { mlfqQuanta: [2, 4] });
  assert.equal(gantt(r), 'P1:0-2 P2:2-4 P3:4-5 P4:5-7 P5:7-9 P1:9-13 P2:13-15 P4:15-17 P5:17-18 P1:18-19');
  assert.deepEqual(col(r, 'completion'), [19, 15, 5, 17, 18]);
});

test('idle time is shown when nothing has arrived', () => {
  const r = simulate('FCFS', [{ id: 'A', arrival: 2, burst: 3 }, { id: 'B', arrival: 8, burst: 1 }]);
  assert.equal(gantt(r), 'idle:0-2 A:2-5 idle:5-8 B:8-9');
  assert.equal(r.idle, 5);
  assert.equal(r.makespan, 9);
});

test('every algorithm respects invariants (chart length, no negative waits)', () => {
  const set = [
    { id: 'A', arrival: 0, burst: 5, priority: 2, queue: 'bg' },
    { id: 'B', arrival: 1, burst: 3, priority: 1, queue: 'fg' },
    { id: 'C', arrival: 3, burst: 8, priority: 3, queue: 'fg' },
    { id: 'D', arrival: 20, burst: 2, priority: 1, queue: 'bg' },
  ];
  for (const alg of ['FCFS', 'SJF', 'SRTF', 'PRIORITY_NP', 'PRIORITY_P', 'RR', 'MLQ', 'MLFQ']) {
    const r = simulate(alg, set, { quantum: 3 });
    const busy = r.segments.filter((s) => s.id).reduce((s, x) => s + x.end - x.start, 0);
    assert.equal(busy, 18, alg);
    for (const row of r.rows) {
      assert.ok(row.waiting >= 0, `${alg} ${row.id}`);
      assert.ok(row.response <= row.waiting, `${alg} ${row.id}`);
    }
  }
});

test('exponential average burst prediction', () => {
  assert.deepEqual(predictBursts([6, 4, 6], 0.5, 10), [10, 8, 6, 6]);
});
