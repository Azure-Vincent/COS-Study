// Chapter 6 — CPU scheduling
// Source: COP 4610 study guide, Chapter 6 and its Answer Key.

// ---------- helpers (build tables / text from the guide's numbers) ----------

const fmt = (x) => String(Number(x.toFixed(2)));

// Gantt chart as a two-row table: the time interval of every slice and who runs in it.
function gantt(segs, caption) {
  return {
    type: 'table',
    caption,
    headers: ['Time', ...segs.map(([, s, e]) => `${s}–${e}`)],
    rows: [['Runs', ...segs.map(([id]) => (id === 'idle' ? '<i>idle</i>' : `<b>${id}</b>`))]],
  };
}

// Gantt chart as one line of text (for practice answers, which cannot hold tables).
function ganttText(segs) {
  return `<code>${segs.map(([id, s, e]) => `${id} ${s}–${e}`).join(' | ')}</code>`;
}

// rows: [id, arrival, burst, priority|null, completion, response]
function metrics(rows) {
  const out = rows.map(([id, a, b, p, c, r]) => {
    const t = c - a;
    const w = t - b;
    return { id, a, b, p, c, r, t, w };
  });
  const n = out.length;
  const sum = (k) => out.reduce((acc, x) => acc + x[k], 0);
  return { out, n, sT: sum('t'), sW: sum('w'), sR: sum('r') };
}

function metricsTable(rows, caption) {
  const withPrio = rows.some((r) => r[3] !== null);
  const { out, n, sT, sW, sR } = metrics(rows);
  const headers = ['Process', 'Arrival', 'Burst', ...(withPrio ? ['Priority'] : []), 'Completion',
    'Turnaround<br>= C − A', 'Waiting<br>= T − B', 'Response<br>= first run − A'];
  const body = out.map((x) => [x.id, x.a, x.b, ...(withPrio ? [x.p] : []), x.c,
    `${x.c} − ${x.a} = ${x.t}`, `${x.t} − ${x.b} = ${x.w}`, `${x.r}`].map(String));
  body.push(['<b>Average</b>', '', '', ...(withPrio ? [''] : []), '',
    `${sT}/${n} = ${fmt(sT / n)}`, `${sW}/${n} = ${fmt(sW / n)}`, `${sR}/${n} = ${fmt(sR / n)}`]);
  return { type: 'table', caption, headers, rows: body };
}

function metricsText(rows) {
  const { out, n, sT, sW, sR } = metrics(rows);
  const items = out.map((x) => `<li>${x.id}: C = ${x.c}, T = ${x.c} − ${x.a} = ${x.t}, W = ${x.t} − ${x.b} = ${x.w}, R = ${x.r}</li>`).join('');
  return `<ul>${items}</ul>Averages: turnaround ${sT}/${n} = ${fmt(sT / n)}, waiting ${sW}/${n} = ${fmt(sW / n)}, response ${sR}/${n} = ${fmt(sR / n)}.`;
}

// ---------- the guide's common process set (Section 6.3) ----------

const COMMON = [
  { id: 'P1', arrival: 0, burst: 7, priority: 3 },
  { id: 'P2', arrival: 2, burst: 4, priority: 1 },
  { id: 'P3', arrival: 4, burst: 1, priority: 4 },
  { id: 'P4', arrival: 5, burst: 4, priority: 2 },
  { id: 'P5', arrival: 6, burst: 3, priority: 5 },
];
const MLQ_SET = COMMON.map((p) => ({ ...p, queue: ['P2', 'P3', 'P5'].includes(p.id) ? 'fg' : 'bg' }));

// Practice-problem process sets
const SET_P3 = [
  { id: 'P1', arrival: 0, burst: 6 },
  { id: 'P2', arrival: 1, burst: 3 },
  { id: 'P3', arrival: 2, burst: 8 },
  { id: 'P4', arrival: 3, burst: 2 },
  { id: 'P5', arrival: 5, burst: 4 },
];
const SET_P6 = [
  { id: 'P1', arrival: 0, burst: 5, priority: 3 },
  { id: 'P2', arrival: 1, burst: 3, priority: 1 },
  { id: 'P3', arrival: 2, burst: 2, priority: 4 },
  { id: 'P4', arrival: 4, burst: 4, priority: 2 },
  { id: 'P5', arrival: 15, burst: 2, priority: 1 },
];
const SET_P9 = [
  { id: 'P1', arrival: 0, burst: 10 },
  { id: 'P2', arrival: 2, burst: 3 },
  { id: 'P3', arrival: 4, burst: 6 },
];
const SET_P10 = [
  { id: 'P1', arrival: 0, burst: 3 },
  { id: 'P2', arrival: 2, burst: 6 },
  { id: 'P3', arrival: 4, burst: 4 },
  { id: 'P4', arrival: 6, burst: 5 },
  { id: 'P5', arrival: 8, burst: 2 },
];

// ---------- worked-example data (Gantt slices and per-process rows) ----------

const G = {
  FCFS: [['P1', 0, 7], ['P2', 7, 11], ['P3', 11, 12], ['P4', 12, 16], ['P5', 16, 19]],
  SJF: [['P1', 0, 7], ['P3', 7, 8], ['P5', 8, 11], ['P2', 11, 15], ['P4', 15, 19]],
  SRTF: [['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 5], ['P2', 5, 7], ['P5', 7, 10], ['P4', 10, 14], ['P1', 14, 19]],
  PNP: [['P1', 0, 7], ['P2', 7, 11], ['P4', 11, 15], ['P3', 15, 16], ['P5', 16, 19]],
  PP: [['P1', 0, 2], ['P2', 2, 6], ['P4', 6, 10], ['P1', 10, 15], ['P3', 15, 16], ['P5', 16, 19]],
  RR2: [['P1', 0, 2], ['P2', 2, 4], ['P1', 4, 6], ['P3', 6, 7], ['P2', 7, 9], ['P4', 9, 11], ['P5', 11, 13],
    ['P1', 13, 15], ['P4', 15, 17], ['P5', 17, 18], ['P1', 18, 19]],
  RR4: [['P1', 0, 4], ['P2', 4, 8], ['P3', 8, 9], ['P1', 9, 12], ['P4', 12, 16], ['P5', 16, 19]],
  MLQ: [['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 5], ['P2', 5, 7], ['P5', 7, 10], ['P1', 10, 15], ['P4', 15, 19]],
  MLFQ: [['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 5], ['P4', 5, 7], ['P5', 7, 9], ['P1', 9, 13], ['P2', 13, 15],
    ['P4', 15, 17], ['P5', 17, 18], ['P1', 18, 19]],
};

// [id, arrival, burst, priority|null, completion, response]
const M = {
  FCFS: [['P1', 0, 7, null, 7, 0], ['P2', 2, 4, null, 11, 5], ['P3', 4, 1, null, 12, 7], ['P4', 5, 4, null, 16, 7], ['P5', 6, 3, null, 19, 10]],
  SJF: [['P1', 0, 7, null, 7, 0], ['P2', 2, 4, null, 15, 9], ['P3', 4, 1, null, 8, 3], ['P4', 5, 4, null, 19, 10], ['P5', 6, 3, null, 11, 2]],
  SRTF: [['P1', 0, 7, null, 19, 0], ['P2', 2, 4, null, 7, 0], ['P3', 4, 1, null, 5, 0], ['P4', 5, 4, null, 14, 5], ['P5', 6, 3, null, 10, 1]],
  PNP: [['P1', 0, 7, 3, 7, 0], ['P2', 2, 4, 1, 11, 5], ['P3', 4, 1, 4, 16, 11], ['P4', 5, 4, 2, 15, 6], ['P5', 6, 3, 5, 19, 10]],
  PP: [['P1', 0, 7, 3, 15, 0], ['P2', 2, 4, 1, 6, 0], ['P3', 4, 1, 4, 16, 11], ['P4', 5, 4, 2, 10, 1], ['P5', 6, 3, 5, 19, 10]],
  RR2: [['P1', 0, 7, null, 19, 0], ['P2', 2, 4, null, 9, 0], ['P3', 4, 1, null, 7, 2], ['P4', 5, 4, null, 17, 4], ['P5', 6, 3, null, 18, 5]],
  MLQ: [['P1', 0, 7, null, 15, 0], ['P2', 2, 4, null, 7, 0], ['P3', 4, 1, null, 5, 0], ['P4', 5, 4, null, 19, 10], ['P5', 6, 3, null, 10, 1]],
  MLFQ: [['P1', 0, 7, null, 19, 0], ['P2', 2, 4, null, 15, 0], ['P3', 4, 1, null, 5, 0], ['P4', 5, 4, null, 17, 0], ['P5', 6, 3, null, 18, 1]],
};

// Practice data
const PG = {
  p2a: [['P1', 0, 24], ['P2', 24, 27], ['P3', 27, 30]],
  p2b: [['P1', 0, 3], ['P2', 3, 6], ['P3', 6, 30]],
  p3a: [['P1', 0, 6], ['P2', 6, 9], ['P3', 9, 17], ['P4', 17, 19], ['P5', 19, 23]],
  p3b: [['P1', 0, 6], ['P4', 6, 8], ['P2', 8, 11], ['P5', 11, 15], ['P3', 15, 23]],
  p4: [['P1', 0, 1], ['P2', 1, 4], ['P4', 4, 6], ['P5', 6, 10], ['P1', 10, 15], ['P3', 15, 23]],
  p5: [['P1', 0, 3], ['P2', 3, 6], ['P3', 6, 9], ['P4', 9, 11], ['P1', 11, 14], ['P5', 14, 17], ['P3', 17, 20], ['P5', 20, 21], ['P3', 21, 23]],
  p6a: [['P1', 0, 5], ['P2', 5, 8], ['P4', 8, 12], ['P3', 12, 14], ['idle', 14, 15], ['P5', 15, 17]],
  p6b: [['P1', 0, 1], ['P2', 1, 4], ['P4', 4, 8], ['P1', 8, 12], ['P3', 12, 14], ['idle', 14, 15], ['P5', 15, 17]],
  p9: [['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 6], ['P1', 6, 10], ['P2', 10, 11], ['P3', 11, 15], ['P1', 15, 19]],
  p10fcfs: [['P1', 0, 3], ['P2', 3, 9], ['P3', 9, 13], ['P4', 13, 18], ['P5', 18, 20]],
  p10sjf: [['P1', 0, 3], ['P2', 3, 9], ['P5', 9, 11], ['P3', 11, 15], ['P4', 15, 20]],
  p10srtf: [['P1', 0, 3], ['P2', 3, 4], ['P3', 4, 8], ['P5', 8, 10], ['P2', 10, 15], ['P4', 15, 20]],
  p10rr: [['P1', 0, 2], ['P2', 2, 4], ['P1', 4, 5], ['P3', 5, 7], ['P2', 7, 9], ['P4', 9, 11], ['P3', 11, 13], ['P5', 13, 15], ['P2', 15, 17], ['P4', 17, 20]],
};
const PM = {
  p3a: [['P1', 0, 6, null, 6, 0], ['P2', 1, 3, null, 9, 5], ['P3', 2, 8, null, 17, 7], ['P4', 3, 2, null, 19, 14], ['P5', 5, 4, null, 23, 14]],
  p3b: [['P1', 0, 6, null, 6, 0], ['P2', 1, 3, null, 11, 7], ['P3', 2, 8, null, 23, 13], ['P4', 3, 2, null, 8, 3], ['P5', 5, 4, null, 15, 6]],
  p4: [['P1', 0, 6, null, 15, 0], ['P2', 1, 3, null, 4, 0], ['P3', 2, 8, null, 23, 13], ['P4', 3, 2, null, 6, 1], ['P5', 5, 4, null, 10, 1]],
  p5: [['P1', 0, 6, null, 14, 0], ['P2', 1, 3, null, 6, 2], ['P3', 2, 8, null, 23, 4], ['P4', 3, 2, null, 11, 6], ['P5', 5, 4, null, 21, 9]],
  p6a: [['P1', 0, 5, 3, 5, 0], ['P2', 1, 3, 1, 8, 4], ['P3', 2, 2, 4, 14, 10], ['P4', 4, 4, 2, 12, 4], ['P5', 15, 2, 1, 17, 0]],
  p6b: [['P1', 0, 5, 3, 12, 0], ['P2', 1, 3, 1, 4, 0], ['P3', 2, 2, 4, 14, 10], ['P4', 4, 4, 2, 8, 0], ['P5', 15, 2, 1, 17, 0]],
  p9: [['P1', 0, 10, null, 19, 0], ['P2', 2, 3, null, 11, 0], ['P3', 4, 6, null, 15, 0]],
  p10srtf: [['P1', 0, 3, null, 3, 0], ['P2', 2, 6, null, 15, 1], ['P3', 4, 4, null, 8, 0], ['P4', 6, 5, null, 20, 9], ['P5', 8, 2, null, 10, 0]],
};


// ---------- chapter ----------

export default {
  id: 'ch06',
  number: 6,
  slug: 'cpu-scheduling',
  title: 'CPU scheduling',
  unit: 'Process management',
  summary: 'How the OS picks the next process to run: FCFS, SJF, SRTF, priority, Round Robin, multilevel and feedback queues, simulated by hand on one common process set.',
  bigIdea: `There are usually more ready processes than CPU cores, so the OS must keep deciding who runs next.
Think of a single checkout lane at a grocery store. Serving customers in arrival order is fair but slow if someone
has a full cart. Letting people with one item go first makes most people happy but might leave the full-cart shopper
waiting forever. Giving everyone two minutes at a time feels responsive but adds a lot of switching.
<b>Every scheduling algorithm is one of these trade-offs.</b> Exams test you by making you simulate the algorithms by
hand, so this chapter works every algorithm on the same set of processes, which lets you compare them directly.`,
  objectives: [
    'Define CPU/I-O bursts, the short-term scheduler, the dispatcher, and preemptive versus non-preemptive scheduling.',
    'Compute turnaround, waiting and response time (and their averages) from a Gantt chart, using T = C − A, W = T − B and R = first run − A.',
    'Simulate FCFS, SJF, SRTF, non-preemptive and preemptive priority, Round Robin, MLQ and MLFQ by hand, applying the guide\'s tie-breaking rules.',
    'Predict the next CPU burst with exponential averaging and explain why SJF can only be approximated.',
    'Explain the convoy effect, starvation and aging, and the effect of the RR quantum on response time and overhead.',
    'Compare the algorithms on throughput, turnaround, waiting and response time and outline multiprocessor, real-time and Linux CFS scheduling.',
  ],
  sections: [
    // ------------------------------------------------------------------ 6.1
    {
      id: 'ch06-basics',
      number: '6.1',
      title: 'Basic concepts',
      blocks: [
        {
          type: 'p',
          html: `A running program does not use the CPU continuously. It computes for a while, then asks for I/O (read a
file, wait for a keystroke, send a packet) and sits idle until the device answers. While it waits, the CPU would be
wasted, so the OS gives the CPU to another ready process. Deciding <i>which</i> ready process gets the CPU next is
<b>CPU scheduling</b>.`,
        },
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'CPU burst / I/O burst', html: `A process alternates between computing (a <b>CPU burst</b>) and waiting for I/O (an <b>I/O burst</b>). <b>CPU-bound</b> processes have long CPU bursts. <b>I/O-bound</b> (interactive) processes have many short ones. Exam problems give you just one CPU burst per process.` },
            { term: 'CPU scheduler (short-term scheduler)', html: 'Picks a process from the ready queue to run next. It runs very often (every few milliseconds), so it must be fast.' },
            { term: 'Dispatcher', html: 'The code that actually hands the CPU to the chosen process: it performs the context switch, switches to user mode, and jumps to the right instruction in the process. The time this takes is the <b>dispatch latency</b>.' },
            { term: 'Non-preemptive (cooperative)', html: 'Once a process has the CPU, it keeps it until it finishes its burst or blocks.' },
            { term: 'Preemptive', html: 'The OS can take the CPU away from a running process, on a timer interrupt or when a more important process arrives.' },
          ],
        },
        {
          type: 'keyIdea',
          title: 'When does the scheduler run?',
          html: `Scheduling decisions happen when a process
<ol><li>goes from <b>running to waiting</b> (it starts I/O or waits for a child),</li>
<li>goes from <b>running to ready</b> (it is preempted, e.g. by a timer interrupt),</li>
<li>goes from <b>waiting to ready</b> (its I/O completed), or</li>
<li><b>terminates</b>.</li></ol>
A scheduler that acts only in cases 1 and 4 is <b>non-preemptive</b>: in those cases the running process gave up the CPU
by itself, so the OS has no choice but to pick someone else. Acting in cases 2 and 3 means taking the CPU from a process
that could still run, which is preemption.`,
        },
        {
          type: 'note',
          title: 'Why the scheduler and the dispatcher are separate ideas',
          html: `The scheduler is the <i>policy</i> (which process?), the dispatcher is the <i>mechanism</i> (how do we switch to it?).
Dispatch latency is pure overhead: no user work happens while registers are saved and restored. That is why algorithms
that switch very often (Round Robin with a tiny quantum) pay a real price, as Section 6.8 shows.`,
        },
        {
          type: 'check',
          question: 'A process is running when a disk I/O for a <i>different</i> process completes, and the OS immediately re-evaluates who should run. Which kind of scheduling decision is this?',
          choices: [
            { text: 'Non-preemptive: the running process has not blocked', correct: false, why: 'A non-preemptive scheduler would never make a decision here; it only acts when the running process blocks (case 1) or terminates (case 4).' },
            { text: 'Preemptive: a waiting-to-ready transition (case 3) can take the CPU from a process that could keep running', correct: true, why: 'The newly ready process may be more important, and the OS is willing to take the CPU away from the running one. Decisions in cases 2 and 3 are what make a scheduler preemptive.' },
            { text: 'Neither: I/O completion never triggers scheduling', correct: false, why: 'Waiting → ready is one of the four listed decision points (case 3).' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.2
    {
      id: 'ch06-criteria',
      number: '6.2',
      title: 'Criteria and formulas',
      blocks: [
        {
          type: 'table',
          caption: 'What we measure (memorize these formulas)',
          headers: ['Criterion', 'Definition', 'Goal'],
          rows: [
            ['CPU utilization', 'fraction of time the CPU is busy = busy time / total time', 'maximize'],
            ['Throughput', 'number of processes completed per unit time', 'maximize'],
            ['Turnaround time', '<b>T = completion time − arrival time</b>', 'minimize'],
            ['Waiting time', 'total time spent in the ready queue: <b>W = turnaround − burst</b>', 'minimize'],
            ['Response time', 'time until the process first gets the CPU: <b>R = first start − arrival</b>', 'minimize'],
          ],
        },
        {
          type: 'p',
          html: `For a non-preemptive algorithm, a process runs in one piece, so <b>R = W</b>. Averages are the sum divided by the
number of processes.`,
        },
        {
          type: 'note',
          title: 'Why W = T − B works even with preemption',
          html: `Turnaround is the whole time the process exists in the system (from arrival to completion). During that time it is
either running or sitting in the ready queue (exam problems have a single CPU burst and no I/O). The running part adds up
to exactly its burst B, so everything else, W = T − B, is time spent waiting, no matter how many separate gaps there were.
That is why you should <i>not</i> compute waiting as "start − arrival" for a preempted process: it misses the later gaps.`,
        },
        {
          type: 'keyIdea',
          title: 'Tie-breaking conventions used in this guide (state them on exams!)',
          html: `<ol>
<li>When two processes tie on the algorithm's criterion (equal bursts, equal priorities, …), the one that <b>arrived first</b> wins. If they also arrived at the same time, the <b>lower process number</b> wins.</li>
<li>Priority: a <b>lower number means a higher priority</b> (Silberschatz convention), so priority 1 beats priority 3.</li>
<li>Preemptive algorithms preempt <b>only on a strict improvement</b>. A newly arrived process with a remaining time (or priority) equal to the running one does not preempt it.</li>
<li>Round Robin: a new arrival joins the tail of the ready queue. If a process arrives at the same instant another's quantum expires, the <b>new arrival is enqueued first</b>, and the preempted process goes behind it.</li>
<li>Context-switch time is 0 unless the problem says otherwise.</li>
</ol>`,
        },
        {
          type: 'reveal',
          prompt: 'Why does it matter that rule 3 says "strict improvement"? What would change if equal values preempted?',
          answer: `Every preemption costs a context switch and gains nothing when the newcomer is no better than the running process.
With a "ties preempt" rule, the Gantt chart (and often the response and waiting times) of a hand-worked problem would
change, so two students using different rules would get different answers. Stating the rule makes your answer gradeable.`,
        },
        {
          type: 'check',
          question: 'A process arrives at t = 2 with a burst of 4. It first runs at t = 11 and completes at t = 15. What is its waiting time?',
          choices: [
            { text: '13', correct: false, why: '13 is the turnaround time T = 15 − 2. Waiting subtracts the burst: 13 − 4.' },
            { text: '9', correct: true, why: 'T = 15 − 2 = 13, W = 13 − 4 = 9. It ran in one piece (11 → 15), so R = 11 − 2 = 9 as well.' },
            { text: '11', correct: false, why: '11 is the first-run time, not a duration. Response time is 11 − 2 = 9.' },
            { text: '4', correct: false, why: '4 is the burst, the time it spent running, which is exactly what waiting time excludes.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.3
    {
      id: 'ch06-common-set',
      number: '6.3',
      title: 'The common process set',
      blocks: [
        {
          type: 'p',
          html: `Every algorithm below uses these five processes (times in milliseconds). Total CPU work = 7 + 4 + 1 + 4 + 3 = 19,
and there is never an idle gap, so every chart ends at time 19.`,
        },
        {
          type: 'table',
          caption: 'The common process set',
          headers: ['Process', 'Arrival time', 'CPU burst', 'Priority (1 = highest)'],
          rows: [
            ['P1', '0', '7', '3'],
            ['P2', '2', '4', '1'],
            ['P3', '4', '1', '4'],
            ['P4', '5', '4', '2'],
            ['P5', '6', '3', '5'],
          ],
        },
        {
          type: 'note',
          title: 'Why every chart ends at 19',
          html: `The CPU is busy whenever some arrived process is unfinished. P1 arrives at 0 and runs for at least the first two
units under any algorithm, and by then P2 has arrived, and so on: there is always work available. With no idle time, the
last completion is just the total work, 19, whatever the order. Only the <i>order</i> (and so T, W and R) changes between
algorithms. When a set has a gap between arrivals (see Practice 6), the chart must show an <i>idle</i> slice.`,
        },
      ],
    },

    // ------------------------------------------------------------------ 6.4
    {
      id: 'ch06-fcfs',
      number: '6.4',
      title: 'First-Come, First-Served (FCFS)',
      blocks: [
        {
          type: 'p',
          html: `Run processes in arrival order, each to completion (<b>non-preemptive</b>). It is simple (one FIFO queue) and fair
in a queue sense, but short jobs stuck behind long ones wait a lot.`,
        },
        {
          type: 'example',
          title: 'Worked example 6.1 — FCFS',
          steps: [
            't = 0: only P1 has arrived, so P1 runs its whole burst, 0 → 7.',
            't = 7: P2 (arrived 2), P3 (4), P4 (5) and P5 (6) are waiting. The earliest arrival is P2, which runs 7 → 11.',
            'Then P3 runs 11 → 12, P4 runs 12 → 16 and P5 runs 16 → 19, in arrival order.',
          ],
          conclusion: 'Average turnaround 9.6, average waiting 5.8, average response 5.8 (R = W because FCFS is non-preemptive).',
        },
        gantt(G.FCFS, 'Gantt chart — FCFS'),
        metricsTable(M.FCFS, 'Worked example 6.1 — per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'FCFS', processes: COMMON },
          caption: 'Step through FCFS on the common set and watch the ready queue grow behind P1. Then edit P1\'s burst to 1 and see how much everyone\'s waiting time drops.',
        },
        {
          type: 'keyIdea',
          title: 'Convoy effect',
          html: `Under FCFS, one long CPU-bound process holds the CPU while many short (often I/O-bound) processes pile up behind it,
like cars behind a slow truck. Devices and the CPU both end up underused: the I/O-bound jobs cannot issue their next I/O
request until they get a turn on the CPU, so the disks sit idle; then, when the long job finally blocks, they all run
quickly and go to I/O, and the CPU sits idle. (Practice 6.2 shows it numerically.)`,
        },
        {
          type: 'check',
          question: 'Why is FCFS a poor choice for an interactive (time-sharing) system?',
          choices: [
            { text: 'It can starve processes forever', correct: false, why: 'FCFS cannot starve anyone: every process eventually reaches the front of the queue. The problem is how long that can take.' },
            { text: 'Its context-switch overhead is too high', correct: false, why: 'FCFS has the fewest possible switches (one per process). Overhead is not its weakness.' },
            { text: 'It is non-preemptive, so one long burst makes every later arrival wait for its entire length', correct: true, why: 'A user who presses a key behind a long CPU-bound job gets no response until that job finishes or blocks: the convoy effect.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.5
    {
      id: 'ch06-sjf',
      number: '6.5',
      title: 'Shortest-Job-First (SJF, non-preemptive)',
      blocks: [
        {
          type: 'p',
          html: `When the CPU becomes free, pick the ready process with the <b>shortest next CPU burst</b>. SJF is <b>provably
optimal for average waiting time</b> among non-preemptive algorithms, because moving a short job ahead of a long one
reduces the short job's wait by more than it increases the long one's.`,
        },
        {
          type: 'reveal',
          prompt: 'Two jobs are ready at the same time: A with burst 2 and B with burst 10. Compute the average wait for both orders. Why does short-first always win?',
          answer: `A then B: waits 0 and 2, average 1. B then A: waits 0 and 10, average 5. Whoever goes second waits for the
first job's whole burst, so you want the first job to be the short one. Applying this "swap" argument to any pair of
adjacent jobs that are out of order shows that sorting by burst minimizes the total (and so the average) wait.`,
        },
        {
          type: 'keyIdea',
          title: 'The catch: predicting the next burst (exponential averaging)',
          html: `The OS cannot know the length of the next burst. Real systems predict it with an <b>exponential average</b>:
<p><b>τ<sub>n+1</sub> = α·t<sub>n</sub> + (1 − α)·τ<sub>n</sub></b></p>
where t<sub>n</sub> is the actual length of the last burst, τ<sub>n</sub> was the previous prediction, and 0 ≤ α ≤ 1
(often α = ½).`,
        },
        {
          type: 'note',
          title: 'What α does',
          html: `<ul><li><b>α = 0</b>: τ<sub>n+1</sub> = τ<sub>n</sub>. Recent behaviour is ignored; the prediction never changes.</li>
<li><b>α = 1</b>: τ<sub>n+1</sub> = t<sub>n</sub>. Only the last burst counts; history is forgotten.</li>
<li><b>α = ½</b>: recent and past history weigh equally. Expanding the formula, τ<sub>n+1</sub> = α·t<sub>n</sub> + (1−α)·α·t<sub>n−1</sub> + (1−α)<sup>2</sup>·α·t<sub>n−2</sub> + …, so each older burst counts for a factor (1 − α) less. That geometric decay is why it is called an <i>exponential</i> average.</li></ul>`,
        },
        {
          type: 'example',
          title: 'Exponential averaging, step by step (α = ½, τ₀ = 10)',
          intro: 'The standard textbook sequence: the observed bursts are 6, 4, 6, 4, 13, 13, 13. Each new prediction averages the last actual burst with the last prediction.',
          steps: [
            'τ<sub>1</sub> = ½·6 + ½·10 = 8',
            'τ<sub>2</sub> = ½·4 + ½·8 = 6',
            'τ<sub>3</sub> = ½·6 + ½·6 = 6',
            'τ<sub>4</sub> = ½·4 + ½·6 = 5',
            'τ<sub>5</sub> = ½·13 + ½·5 = 9',
            'τ<sub>6</sub> = ½·13 + ½·9 = 11',
            'τ<sub>7</sub> = ½·13 + ½·11 = 12',
          ],
          conclusion: 'When the process changes behaviour (bursts jump to 13), the prediction follows, but with a lag: 9, 11, 12, approaching 13.',
        },
        {
          type: 'example',
          title: 'Worked example 6.2 — SJF',
          steps: [
            't = 0: only P1 is ready, so it runs 0 → 7. It is non-preemptive, so it is not interrupted even though shorter jobs arrive at 2, 4, 5 and 6.',
            't = 7: ready bursts are P2 = 4, P3 = 1, P4 = 4, P5 = 3. The shortest is P3, which runs 7 → 8.',
            't = 8: P2 = 4, P4 = 4, P5 = 3, so P5 runs 8 → 11.',
            't = 11: P2 = 4 and P4 = 4 tie, and the tie-break picks the earlier arrival, P2 (arrived 2). P2 runs 11 → 15, then P4 runs 15 → 19.',
          ],
          conclusion: 'Average turnaround 8.6, waiting 4.8, response 4.8, better than FCFS\'s 9.6 / 5.8 / 5.8 on the same set.',
        },
        gantt(G.SJF, 'Gantt chart — SJF'),
        metricsTable(M.SJF, 'Worked example 6.2 — per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SJF', processes: COMMON },
          caption: 'Watch the decision at t = 11, where P2 and P4 tie at 4 and the earlier arrival wins. Try changing P4\'s burst to 3 and predict the new order before you run it.',
        },
        {
          type: 'check',
          question: 'Under SJF, could a long job wait forever?',
          choices: [
            { text: 'Yes: if short jobs keep arriving, the long job is never the shortest ready job when the CPU frees up', correct: true, why: 'SJF is a priority scheme (priority = burst length), so it shares priority scheduling\'s danger of starvation.' },
            { text: 'No: non-preemptive algorithms cannot starve anyone', correct: false, why: 'Non-preemption only means a running job is not interrupted. A job that never gets <i>picked</i> can still starve.' },
            { text: 'No: the tie-breaking rule eventually favors the earliest arrival', correct: false, why: 'Ties only matter when bursts are equal. A shorter newcomer is never tied with the long job.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.6
    {
      id: 'ch06-srtf',
      number: '6.6',
      title: 'Shortest-Remaining-Time-First (SRTF = preemptive SJF)',
      blocks: [
        {
          type: 'p',
          html: `Whenever a new process arrives, compare its burst with the <b>remaining</b> time of the running process. If the
newcomer is strictly shorter, preempt. SRTF gives the lowest average waiting time of all the algorithms here.`,
        },
        {
          type: 'example',
          title: 'Worked example 6.3 — SRTF (write the remaining times at every event)',
          steps: [
            't = 0: P1 (remaining 7) runs.',
            't = 2: P2 arrives with 4. P1 has 7 − 2 = 5 left. 4 &lt; 5, so preempt, and P2 runs.',
            't = 4: P3 arrives with 1. P2 has 2 left. 1 &lt; 2, so preempt, and P3 runs 4 → 5 and finishes.',
            't = 5: ready are P1 = 5, P2 = 2 and P4 = 4 (P4 just arrived). The shortest is P2, which runs.',
            't = 6: P5 arrives with 3. P2 has 1 left, so no preemption. P2 finishes at 7.',
            't = 7: P1 = 5, P4 = 4, P5 = 3, so P5 runs 7 → 10.',
            't = 10: P1 = 5, P4 = 4, so P4 runs 10 → 14. Then P1 runs 14 → 19.',
          ],
          conclusion: 'Notice that P1 started first (response 0) yet finished last. Its waiting time is 19 − 0 − 7 = 12, all of it spent preempted.',
        },
        gantt(G.SRTF, 'Gantt chart — SRTF'),
        metricsTable(M.SRTF, 'Worked example 6.3 — per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SRTF', processes: COMMON },
          caption: 'Follow the remaining-time column at every arrival (t = 2, 4, 5, 6). Then set P5\'s burst to 1 and check whether it now preempts P2 at t = 6 (remember: only a strict improvement preempts).',
        },
        {
          type: 'note',
          title: 'Why W ≠ R here',
          html: `In a preemptive schedule a process can run, be kicked out, and wait again. R only measures the first wait;
W counts every gap. P1 shows the extreme case: R = 0 but W = 12. When W &gt; R, you know the process was preempted at least once.`,
        },
        {
          type: 'check',
          question: 'At t = 2 in Worked example 6.3, why does P2 (burst 4) preempt P1 (burst 7)?',
          choices: [
            { text: 'Because 4 &lt; 7, P1\'s original burst', correct: false, why: 'Right outcome, wrong reason. SRTF compares with the <i>remaining</i> time, and this mistake gives wrong answers whenever the running job is nearly done.' },
            { text: 'Because P1 has 5 left, and 4 &lt; 5 is a strict improvement', correct: true, why: 'P1 has run 2 of its 7 units, so 5 remain. The newcomer\'s 4 is strictly shorter, so SRTF preempts.' },
            { text: 'Because new arrivals always preempt in a preemptive algorithm', correct: false, why: 'At t = 6, P5 (3) arrives and does not preempt P2, which has only 1 left. Preemption needs a strictly better value.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.7
    {
      id: 'ch06-priority',
      number: '6.7',
      title: 'Priority scheduling (non-preemptive and preemptive)',
      blocks: [
        {
          type: 'p',
          html: `Each process has a priority number, and the CPU goes to the best priority (<b>lowest number</b>). SJF is a special
case of priority scheduling where the priority is the burst length.`,
        },
        {
          type: 'definitions',
          title: 'Starvation and its cure',
          items: [
            { term: 'Starvation (indefinite blocking)', html: 'A low-priority process may never run if higher-priority work keeps arriving.' },
            { term: 'Aging', html: 'Gradually improve the priority of processes that have waited a long time (for example, lower the number by 1 every 15 minutes of waiting), so every process eventually reaches the top.' },
          ],
        },
        {
          type: 'example',
          title: 'Worked example 6.4 — Priority, non-preemptive',
          steps: [
            't = 0: only P1 (priority 3) is ready, so it runs 0 → 7 without interruption.',
            't = 7: ready priorities are P2 = 1, P3 = 4, P4 = 2, P5 = 5. The best is P2, which runs 7 → 11.',
            't = 11: P4 (2) runs 11 → 15. Then P3 (4) runs 15 → 16, then P5 (5) runs 16 → 19.',
          ],
        },
        gantt(G.PNP, 'Gantt chart — priority, non-preemptive'),
        metricsTable(M.PNP, 'Worked example 6.4 — per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'PRIORITY_NP', processes: COMMON },
          caption: 'Notice that P2, the highest-priority process, still waits 5 units for P1 to finish. Switch the algorithm to PRIORITY_P to compare.',
        },
        {
          type: 'example',
          title: 'Worked example 6.5 — Priority, preemptive',
          steps: [
            't = 0: P1 (3) runs.',
            't = 2: P2 (1) arrives. 1 is better than 3, so preempt P1 (5 left), and P2 runs.',
            't = 4: P3 (4) arrives, and is worse than P2\'s 1, so no preemption. t = 5: P4 (2) arrives, also worse than 1, so no preemption.',
            't = 6: P2 finishes. Ready are P1 (3), P3 (4), P4 (2) and P5 (5, just arrived). P4 runs 6 → 10.',
            't = 10: P1 (3) runs its last 5 units, 10 → 15. Then P3 runs 15 → 16 and P5 runs 16 → 19.',
          ],
        },
        gantt(G.PP, 'Gantt chart — priority, preemptive'),
        metricsTable(M.PP, 'Worked example 6.5 — per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'PRIORITY_P', processes: COMMON },
          caption: 'Step to t = 2 and see P2 preempt P1. To see starvation, add several priority-1 processes arriving every few units and watch P5 (priority 5) get pushed back again and again.',
        },
        {
          type: 'check',
          question: 'In preemptive priority scheduling, a process with priority 2 is running and a new process with priority 2 arrives. What happens under this guide\'s conventions?',
          choices: [
            { text: 'The newcomer preempts because it arrived more recently', correct: false, why: 'Recency is never a reason to preempt. Rule 1 actually favors the earlier arrival on ties.' },
            { text: 'Both share the CPU in Round Robin', correct: false, why: 'Plain priority scheduling has no time-slicing among equals in this guide\'s conventions.' },
            { text: 'Nothing: preemption requires a strictly better (lower) number, so the running process continues', correct: true, why: 'Rule 3: preempt only on a strict improvement. An equal priority does not preempt.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.8
    {
      id: 'ch06-rr',
      number: '6.8',
      title: 'Round Robin (RR)',
      blocks: [
        {
          type: 'p',
          html: `RR is designed for time-sharing. Each process gets at most one <b>time quantum q</b> (a time slice, typically
10–100 ms) and then goes to the back of the ready queue. It is preemptive (driven by a timer interrupt). With n ready
processes, no process waits more than <b>(n − 1)·q</b> before its next turn, which gives good response time.`,
        },
        {
          type: 'table',
          caption: 'Worked example 6.6 — Round Robin, q = 2 (track the queue: front on the left)',
          headers: ['Time', 'Runs', 'What happens', 'Ready queue afterwards'],
          rows: [
            ['0–2', 'P1', 'uses its full quantum (5 left). P2 arrives at 2 and is enqueued before P1 returns.', 'P2, P1'],
            ['2–4', 'P2', 'full quantum (2 left). P3 arrives at 4 and is enqueued before P2.', 'P1, P3, P2'],
            ['4–6', 'P1', 'full quantum (3 left). P4 (at 5) and P5 (at 6) arrive.', 'P3, P2, P4, P5, P1'],
            ['6–7', 'P3', 'needs only 1, so it finishes early and the next process starts immediately', 'P2, P4, P5, P1'],
            ['7–9', 'P2', 'last 2 units, finishes', 'P4, P5, P1'],
            ['9–11', 'P4', 'full quantum (2 left)', 'P5, P1, P4'],
            ['11–13', 'P5', 'full quantum (1 left)', 'P1, P4, P5'],
            ['13–15', 'P1', 'full quantum (1 left)', 'P4, P5, P1'],
            ['15–17', 'P4', 'finishes', 'P5, P1'],
            ['17–18', 'P5', 'finishes', 'P1'],
            ['18–19', 'P1', 'finishes', '—'],
          ],
        },
        {
          type: 'example',
          title: 'Worked example 6.6 — the key queue decisions',
          steps: [
            't = 2: P1\'s quantum expires at the same instant P2 arrives. Rule 4: the new arrival is enqueued first, so the queue is [P2, P1].',
            't = 4: P2\'s quantum expires as P3 arrives. P3 goes in before P2: [P1, P3, P2].',
            't = 6: P4 (arrived 5) is already queued; P5 arrives at 6 together with P1\'s quantum expiry, so P5 goes before P1: [P3, P2, P4, P5, P1].',
            't = 7: P3 used only 1 unit and finished, so it releases the CPU early and P2 starts at 7, not at 8.',
            'From t = 7 no more arrivals: the queue simply rotates, and processes leave as they finish (P2 at 9, P4 at 17, P5 at 18, P1 at 19).',
          ],
        },
        gantt(G.RR2, 'Gantt chart — Round Robin, q = 2'),
        metricsTable(M.RR2, 'Worked example 6.6 — per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'RR', quantum: 2, processes: COMMON },
          caption: 'Check the ready queue after every slice against the table above, especially at t = 2, 4 and 6. Then change the quantum to 1, 3, 4, 5, 7 and 10 and reproduce the quantum-effect table below.',
        },
        {
          type: 'heading',
          text: 'Effect of the quantum',
        },
        {
          type: 'p',
          html: `If q is very large, RR becomes FCFS. If q is very small, the processes appear to share the CPU evenly, but the
overhead explodes because there are many more context switches. Rule of thumb: about <b>80% of CPU bursts should be
shorter than q</b>. Turnaround time does not necessarily improve as q grows. The table below (same process set; the number
of dispatches is a proxy for context switches) shows that small q gives the best response time, while the other averages
move non-monotonically.`,
        },
        {
          type: 'table',
          caption: 'Round Robin on the common set for different quanta',
          headers: ['Quantum q', 'Avg turnaround', 'Avg waiting', 'Avg response', 'Dispatches (≈ context switches + 1)'],
          rows: [
            ['1', '11.2', '7.4', '1.2', '18'],
            ['2', '10.6', '6.8', '2.2', '11'],
            ['3', '12.6', '8.8', '3.6', '9'],
            ['4', '9.4', '5.6', '4.6', '6'],
            ['5', '10.2', '6.4', '4.6', '6'],
            ['7', '9.6', '5.8', '5.8', '5'],
            ['10', '9.6', '5.8', '5.8', '5'],
          ],
        },
        {
          type: 'note',
          title: 'Reading the table',
          html: `At q = 7 and q = 10 the numbers equal FCFS exactly (9.6 / 5.8 / 5.8, 5 dispatches): no burst is longer than 7,
so no process is ever preempted and RR <i>is</i> FCFS. At the other end, q = 1 gives the best response (1.2) but 18
dispatches. If each switch cost, say, 1 ms, q = 1 would spend half the CPU on switching (see Practice 7).`,
        },
        {
          type: 'p',
          html: 'For comparison, RR with q = 4 gives this schedule:',
        },
        gantt(G.RR4, 'Gantt chart — Round Robin, q = 4'),
        {
          type: 'check',
          question: 'Four processes are in an RR ready queue with q = 10 ms. What is the longest a process can wait before its next turn (ignoring switch time)?',
          choices: [
            { text: '40 ms', correct: false, why: 'That counts the process\'s own quantum too. It only waits for the other n − 1 processes.' },
            { text: '30 ms', correct: true, why: '(n − 1)·q = 3 × 10 = 30 ms: each of the other three processes runs at most one full quantum first.' },
            { text: '10 ms', correct: false, why: '10 ms is one quantum, the wait behind only one process.' },
            { text: 'Unbounded', correct: false, why: 'RR\'s strength is exactly this bound: every process gets a turn each round, so there is no starvation.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.9
    {
      id: 'ch06-mlq',
      number: '6.9',
      title: 'Multilevel queue (MLQ)',
      blocks: [
        {
          type: 'p',
          html: `The ready queue is split into separate <b>permanent</b> queues by process type, for example <b>foreground</b>
(interactive, using RR) and <b>background</b> (batch, using FCFS). Each queue has its own algorithm, and scheduling
<i>between</i> queues is usually <b>fixed-priority preemptive</b>: the background queue runs only when the foreground queue
is empty. (An alternative is time-slicing between queues, such as 80% foreground and 20% background.) Processes never
move between queues, so background jobs can starve.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram stack">
<div class="cell accent">Foreground queue <small>interactive · RR, q = 2 · highest priority</small></div>
<div class="cell muted">runs only when the foreground queue is empty ↓</div>
<div class="cell">Background queue <small>batch · FCFS · lowest priority</small></div>
</div>`,
          caption: 'A two-level multilevel queue. A process is assigned to one queue for life; a foreground arrival preempts a background job.',
        },
        {
          type: 'table',
          caption: 'Worked example 6.7 — queue assignment on the common set',
          headers: ['Process', 'Arrival time', 'CPU burst', 'Queue (MLQ)'],
          rows: [
            ['P1', '0', '7', 'background (FCFS)'],
            ['P2', '2', '4', 'foreground (RR, q = 2)'],
            ['P3', '4', '1', 'foreground (RR, q = 2)'],
            ['P4', '5', '4', 'background (FCFS)'],
            ['P5', '6', '3', 'foreground (RR, q = 2)'],
          ],
        },
        {
          type: 'example',
          title: 'Worked example 6.7 — MLQ on the common set',
          intro: 'Assign the queues: P2, P3 and P5 are foreground (RR, q = 2); P1 and P4 are background (FCFS). The foreground queue has absolute priority, so a foreground arrival preempts a background job.',
          steps: [
            't = 0: only P1 (background) is ready, so it runs.',
            't = 2: P2 (foreground) arrives and preempts P1 (5 left). P2 runs 2 → 4 (a full quantum, 2 left).',
            't = 4: P3 arrives (foreground). At the quantum expiry the queue is P3, P2, so P3 runs 4 → 5 and finishes.',
            't = 5: P2 runs 5 → 7 and finishes. (P5 arrives at 6 and waits in the foreground queue. P4 arrived at 5 into the background queue.)',
            't = 7: P5 runs 7 → 9 (a full quantum). It is alone in the foreground queue, so it continues 9 → 10 and finishes.',
            't = 10: the foreground queue is empty, so the background runs in FCFS order: P1 (5 left) 10 → 15, then P4 15 → 19.',
          ],
        },
        gantt(G.MLQ, 'Gantt chart — MLQ (P5\'s slice 7–10 is two quanta, 7–9 and 9–10, with no one else to run in between)'),
        metricsTable(M.MLQ, 'Worked example 6.7 — per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'MLQ', quantum: 2, processes: MLQ_SET },
          caption: 'P2, P3 and P5 are foreground (RR, q = 2); P1 and P4 are background (FCFS). Watch P4 wait from 5 to 15 even though it arrived early. Move P4 to the foreground and see how its response time changes.',
        },
        {
          type: 'check',
          question: 'Why can background jobs starve in a fixed-priority MLQ, even though FCFS (their own algorithm) never starves anyone?',
          choices: [
            { text: 'Because FCFS inside the background queue reorders jobs', correct: false, why: 'FCFS keeps arrival order. The problem is between the queues, not inside one.' },
            { text: 'Because the background queue runs only when the foreground queue is empty, and processes can never move up', correct: true, why: 'A steady stream of foreground work keeps the background queue from ever running. With permanent assignment, there is no way to escape. MLFQ with aging fixes this.' },
            { text: 'Because background jobs have longer quanta', correct: false, why: 'FCFS has no quantum at all, and quantum size is not what causes starvation here.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.10
    {
      id: 'ch06-mlfq',
      number: '6.10',
      title: 'Multilevel feedback queue (MLFQ)',
      blocks: [
        {
          type: 'p',
          html: `MLFQ is like MLQ, except that processes <b>move between queues based on their behavior</b>. That lets the
scheduler learn which jobs are short or interactive without being told. The typical rules:`,
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'New processes enter the top queue Q0, which has a small quantum.',
            'A process that uses up its whole quantum is <b>demoted</b> to the next lower queue, which has a larger quantum.',
            'Lower queues run only when all higher queues are empty, and a higher-queue arrival preempts.',
            'To prevent starvation, use <b>aging</b>: periodically move long-waiting processes back up (a "priority boost").',
          ],
        },
        {
          type: 'p',
          html: `Short and interactive jobs therefore finish in the top queues, while CPU-hungry jobs sink to the bottom. An MLFQ is
defined by its <b>number of queues</b>, <b>each queue's algorithm</b>, the <b>promotion and demotion rules</b>, and the
<b>queue a new process enters</b>.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram stack">
<div class="cell accent">Q0 <small>RR, q = 2 · new jobs enter here</small></div>
<div class="cell muted">used the full quantum → demote ↓ &#160;&#160; aging / boost ↑</div>
<div class="cell">Q1 <small>RR, q = 4</small></div>
<div class="cell muted">used the full quantum → demote ↓</div>
<div class="cell warn">Q2 <small>FCFS · CPU-bound jobs end up here</small></div>
</div>`,
          caption: 'The three-queue MLFQ used in Worked example 6.8 and Practice 9.',
        },
        {
          type: 'note',
          title: 'Why "used the full quantum" is the demotion signal',
          html: `An interactive process typically computes briefly and then blocks for I/O, giving up the CPU <i>before</i> its quantum
expires, so it stays in a high queue and gets fast response next time. A CPU-bound process always runs until the timer
fires, so each full quantum is evidence that it is a long job; demoting it gives it a bigger quantum (fewer switches) but
lower priority. The scheduler approximates SJF without having to predict bursts.`,
        },
        {
          type: 'example',
          title: 'Worked example 6.8 — MLFQ on the common set',
          intro: 'Three queues: Q0 is RR with q = 2, Q1 is RR with q = 4, and Q2 is FCFS. Rules: new jobs enter Q0, and using a full quantum means demotion. (Convention: a job preempted by a higher-queue arrival keeps its place at the front of its queue.)',
          steps: [
            '0–2: P1 uses its full 2 units in Q0 and is demoted to Q1 (5 left).',
            '2–4: P2 (arrived 2) uses its full quantum and is demoted to Q1 (2 left).',
            '4–5: P3 needs only 1 and finishes in Q0.',
            '5–7: P4 (arrived 5) uses its full quantum and is demoted to Q1 (2 left).',
            '7–9: P5 (arrived 6) uses its full quantum and is demoted to Q1 (1 left). Q0 is now empty, and Q1 = [P1, P2, P4, P5].',
            '9–13: P1 uses its full Q1 quantum of 4 and is demoted to Q2 (1 left).',
            '13–15: P2 finishes. 15–17: P4 finishes. 17–18: P5 finishes.',
            '18–19: Q1 is empty, so Q2 runs P1, which finishes.',
          ],
          conclusion: `The response time is excellent (an average of 0.2), because every newcomer gets the CPU almost immediately in Q0.
The cost is more switching and a longer turnaround than SRTF.`,
        },
        gantt(G.MLFQ, 'Gantt chart — MLFQ (Q0: RR q = 2, Q1: RR q = 4, Q2: FCFS)'),
        metricsTable(M.MLFQ, 'Worked example 6.8 — per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'MLFQ', mlfqQuanta: [2, 4], processes: COMMON },
          caption: 'Watch each process enter Q0 and get demoted when it uses a full quantum; only P3 finishes in Q0. Try mlfqQuanta [1, 2] and see the response time stay low while the number of dispatches grows.',
        },
        {
          type: 'check',
          question: 'In an MLFQ, a text editor runs for 1 ms and then waits for a keystroke, every time it is scheduled; Q0\'s quantum is 2 ms. Where does it end up?',
          choices: [
            { text: 'It stays in Q0, because it never uses a full quantum', correct: true, why: 'Demotion is triggered only by using the whole quantum. Blocking early is the signature of an interactive job, which MLFQ keeps at high priority.' },
            { text: 'It sinks to Q2 over time, because it has run many times', correct: false, why: 'MLFQ looks at how much of the quantum each burst uses, not how many bursts there have been.' },
            { text: 'It moves to Q1 after its first burst', correct: false, why: 'It used 1 of 2 ms, so it did not use its full quantum and is not demoted.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.11
    {
      id: 'ch06-compare',
      number: '6.11',
      title: 'Comparing the algorithms on the common set',
      blocks: [
        {
          type: 'table',
          caption: 'All algorithms on the common process set',
          headers: ['Algorithm', 'Avg turnaround', 'Avg waiting', 'Avg response', 'Dispatches'],
          rows: [
            ['FCFS', '9.6', '5.8', '5.8', '5'],
            ['SJF (non-preemptive)', '8.6', '4.8', '4.8', '5'],
            ['SRTF (preemptive SJF)', '7.6', '3.8', '1.2', '7'],
            ['Priority, non-preemptive', '10.2', '6.4', '6.4', '5'],
            ['Priority, preemptive', '9.8', '6', '4.4', '6'],
            ['Round Robin, q = 2', '10.6', '6.8', '2.2', '11'],
            ['Round Robin, q = 4', '9.4', '5.6', '4.6', '6'],
            ['Multilevel queue', '7.8', '4', '2.2', '7'],
            ['MLFQ (q = 2, 4, FCFS)', '11.4', '7.6', '0.2', '10'],
          ],
        },
        {
          type: 'list',
          ordered: false,
          items: [
            '<b>SRTF wins on average waiting and turnaround time</b>, which is the theory\'s prediction. It needs burst predictions, though, and it can starve long jobs.',
            '<b>RR and MLFQ win on response time</b>, which is what interactive users feel.',
            '<b>FCFS and non-preemptive priority have the worst response times</b> (5.8 and 6.4), because the long P1 runs first and everyone else waits behind it: a small convoy effect.',
            '<b>RR (q = 2) and MLFQ pay for their fast response with the highest average turnaround</b> (10.6 and 11.4), because jobs are interleaved and finish later. No single algorithm wins on every criterion.',
          ],
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SRTF', compare: true, processes: COMMON, quantum: 2, mlfqQuanta: [2, 4] },
          caption: 'All algorithms side by side on the common set. Check that the averages match the table above, then edit the process set (for example, make P1\'s burst 20) and see which algorithm\'s ranking changes most.',
        },
        {
          type: 'heading',
          text: 'Beyond a single CPU (brief)',
        },
        {
          type: 'definitions',
          title: 'Multiprocessor, real-time and Linux scheduling',
          items: [
            { term: 'Per-core run queues', html: 'With multiprocessor scheduling, each core usually has its own run queue, which avoids every core contending for one shared queue lock.' },
            { term: 'Load balancing', html: 'Moves work between cores so that no core sits idle while another has a long queue.' },
            { term: 'Processor affinity', html: 'Keeps a thread on the same core so its cache stays warm. Migrating it means its data must be reloaded into the new core\'s cache, so load balancing and affinity pull in opposite directions.' },
            { term: 'Rate-monotonic scheduling', html: 'A real-time algorithm for periodic tasks: a shorter period gets a higher fixed priority.' },
            { term: 'Earliest-deadline-first (EDF)', html: 'A real-time algorithm that always runs the task whose deadline is nearest (priorities change dynamically).' },
            { term: 'CFS (Completely Fair Scheduler)', html: 'Linux\'s scheduler. It gives each task a share of the CPU in proportion to its weight. It tracks each task\'s "virtual runtime" and always runs the task with the smallest virtual runtime.' },
          ],
        },
        {
          type: 'note',
          title: 'How CFS approximates fairness',
          html: `Virtual runtime grows while a task runs, more slowly for a high-weight (important) task. Always running the task that
has had the least (weighted) CPU time means a task that has been waiting automatically becomes the next choice, so CFS
gets aging-like fairness without separate priority queues.`,
        },
        {
          type: 'mistakes',
          title: 'Common scheduling mistakes',
          items: [
            'Letting a process run before it has arrived. Always check the arrival times at each decision.',
            'In SRTF, comparing a newcomer\'s burst with the running process\'s <i>original</i> burst instead of its <i>remaining</i> time.',
            'In RR, forgetting that a process that finishes early (in less than q) gives up the CPU immediately, or putting the preempted process ahead of a process that arrived at the same instant (check your instructor\'s rule).',
            'Computing waiting time as start − arrival for a preempted process. Use W = T − burst, which counts all of the gaps.',
            'Forgetting the idle time when no process has arrived yet. The chart must show an idle gap, and the CPU utilization drops below 100%.',
            'Mixing up the priority direction. State "lower number = higher priority" (or whatever the problem says).',
          ],
        },
        {
          type: 'check',
          question: 'A system serves mostly interactive users and you care most about how quickly a keystroke gets a reaction. Based on the comparison table, which metric should drive your choice, and which algorithms look best?',
          choices: [
            { text: 'Average turnaround; SRTF and MLQ', correct: false, why: 'Turnaround measures when jobs finish, which matters for batch work. Interactive users feel the first reaction.' },
            { text: 'Average waiting; SJF and SRTF', correct: false, why: 'Waiting time sums all gaps over the job\'s life; it is the batch-efficiency metric, not what an interactive user notices first.' },
            { text: 'Average response; MLFQ (0.2), SRTF (1.2) and RR q = 2 (2.2)', correct: true, why: 'Response time is the delay until a process first runs. MLFQ and RR also need no burst predictions, which is why time-sharing systems use RR/MLFQ-style schedulers.' },
          ],
        },
      ],
    },

    // ------------------------------------------------------------------ 6.12
    {
      id: 'ch06-try-it',
      number: '6.12',
      title: 'Try it yourself: the practice process sets',
      blocks: [
        {
          type: 'p',
          html: `These simulators are preset to the process sets of the chapter's practice problems. Work the problem on paper first,
then step through the widget to check every decision.`,
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SRTF', processes: SET_P3 },
          caption: 'Practice 3–5 set. Start with SRTF (Practice 4), then switch to FCFS and SJF (Practice 3) and to RR with quantum 3 (Practice 5) and compare with your ready-queue trace.',
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'PRIORITY_P', processes: SET_P6 },
          caption: 'Practice 6 set. P5 arrives at 15 after everything else has finished, so look for the idle slice 14–15 and compute the utilization 16/17. Switch to PRIORITY_NP for part (a).',
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'MLFQ', mlfqQuanta: [2, 4], processes: SET_P9 },
          caption: 'Practice 9 set (Q0: RR q = 2, Q1: RR q = 4, Q2: FCFS). Note how P3\'s last 4 units exactly fill its Q1 quantum and it finishes there.',
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SRTF', compare: true, quantum: 2, processes: SET_P10 },
          caption: 'Practice 10 set with all algorithms compared. Confirm the ranking SRTF &lt; SJF &lt; FCFS &lt; RR on average waiting time, and that RR still has the best average response (1.8).',
        },
      ],
    },
  ],

  checkYourself: [
    { q: 'Write the formulas for turnaround, waiting and response time.', a: 'T = completion − arrival. W = T − burst. R = first run − arrival.' },
    { q: 'Which algorithm is optimal for average waiting time, and why can\'t it be implemented exactly?', a: 'SJF (or SRTF, its preemptive form). The length of the next CPU burst is unknown, so it can only be predicted, for example by exponential averaging.' },
    { q: 'What is the convoy effect, and which algorithm suffers from it?', a: 'Short processes wait behind one long CPU-bound process, which lowers device and CPU utilization. FCFS suffers from it.' },
    { q: 'What is aging, and what problem does it solve?', a: 'Gradually raising the priority of processes that have waited a long time. It prevents starvation.' },
  ],

  quiz: [
    {
      id: 'ch06-q1',
      question: 'For any <i>non-preemptive</i> algorithm, how are a process\'s waiting time W and response time R related?',
      choices: [
        { text: 'W = R', correct: true, why: 'Once started, the process runs to completion in one piece, so its only wait is the one before its first run.' },
        { text: 'W &gt; R always', correct: false, why: 'W &gt; R happens only when the process is preempted and waits again later, which non-preemptive algorithms never do.' },
        { text: 'W = R + burst', correct: false, why: 'That confuses waiting with turnaround: T = W + burst.' },
        { text: 'They are unrelated', correct: false, why: 'Both measure ready-queue time; without preemption there is only one such interval.' },
      ],
    },
    {
      id: 'ch06-q2',
      question: 'In SRTF on the common set, P1 has response time 0 but waiting time 12. What does that tell you?',
      choices: [
        { text: 'The table has an error: W must equal R', correct: false, why: 'W = R only for non-preemptive schedules. SRTF is preemptive.' },
        { text: 'P1 arrived late', correct: false, why: 'P1 arrived at 0 and ran immediately (R = 0).' },
        { text: 'P1 was preempted and spent 12 units in the ready queue after it first started', correct: true, why: 'W = T − B = 19 − 7 = 12 counts every gap. P1 was preempted at t = 2 and waited until t = 14.' },
        { text: 'P1 had the highest priority', correct: false, why: 'SRTF ignores priorities; it compares remaining times.' },
      ],
    },
    {
      id: 'ch06-q3',
      question: 'With exponential averaging, α = 0.5 and current prediction τ<sub>n</sub> = 8, the process\'s last burst was 4. What is τ<sub>n+1</sub>?',
      choices: [
        { text: '4', correct: false, why: 'That is α = 1 behaviour (only the last burst counts).' },
        { text: '8', correct: false, why: 'That is α = 0 behaviour (history only, never updated).' },
        { text: '12', correct: false, why: '12 is the sum 4 + 8, not the weighted average.' },
        { text: '6', correct: true, why: 'τ<sub>n+1</sub> = 0.5·4 + 0.5·8 = 2 + 4 = 6.' },
      ],
    },
    {
      id: 'ch06-q4',
      question: 'What happens to Round Robin as the quantum q grows larger than every CPU burst?',
      choices: [
        { text: 'It becomes SJF', correct: false, why: 'RR never looks at burst lengths, so it cannot become SJF. It keeps queue (arrival) order.' },
        { text: 'It becomes FCFS: no process is ever preempted', correct: true, why: 'Every burst completes within one quantum, so processes simply run in queue order. In the quantum table, q = 7 and q = 10 match FCFS exactly (9.6 / 5.8 / 5.8).' },
        { text: 'Response time improves', correct: false, why: 'The opposite: larger q means later processes wait longer for their first turn (avg response rises from 1.2 at q = 1 to 5.8 at q = 7).' },
        { text: 'The number of context switches increases', correct: false, why: 'Fewer preemptions means fewer switches; dispatches fall from 18 (q = 1) to 5 (q = 7).' },
      ],
    },
    {
      id: 'ch06-q5',
      question: 'In RR, each process uses its full quantum q = 9 ms and each context switch costs 1 ms. What fraction of CPU time does useful work?',
      choices: [
        { text: '90%', correct: true, why: 'Each cycle is 9 ms of work + 1 ms of switching: 9/10 = 90%.' },
        { text: '89%', correct: false, why: 'That divides 8 by 9. The cycle length is q + switch = 10 ms, of which 9 ms are useful.' },
        { text: '100%', correct: false, why: 'Only true if switching were free (the default exam assumption, but this problem gives a 1 ms cost).' },
        { text: '50%', correct: false, why: '50% would be q = 1 ms with a 1 ms switch, as in Practice 7.' },
      ],
    },
    {
      id: 'ch06-q6',
      question: 'Why is SJF provably optimal for average waiting time among non-preemptive algorithms?',
      choices: [
        { text: 'Because short jobs are usually interactive', correct: false, why: 'The proof is purely arithmetic and does not depend on what kind of jobs are short.' },
        { text: 'Because it has the fewest context switches', correct: false, why: 'All non-preemptive algorithms have the same number of dispatches (one per process), e.g. 5 on the common set.' },
        { text: 'Because moving a short job ahead of a long one cuts the short job\'s wait by more than it adds to the long one\'s', correct: true, why: 'Whoever goes second waits for the first job\'s whole burst. Putting the short job first means the "extra" wait added is short, so every swap toward short-first lowers the total.' },
        { text: 'Because it never starves anyone', correct: false, why: 'SJF can starve long jobs. Optimal average wait and fairness are different properties.' },
      ],
    },
    {
      id: 'ch06-q7',
      question: 'Under this guide\'s RR convention, P1\'s quantum expires at t = 4 at the same instant P3 arrives. The queue before was [P2]. What is the queue afterwards?',
      choices: [
        { text: '[P2, P1, P3]', correct: false, why: 'That puts the preempted process ahead of the simultaneous arrival, the opposite of rule 4.' },
        { text: '[P2, P3, P1]', correct: true, why: 'Rule 4: when an arrival coincides with a quantum expiry, the new arrival is enqueued first and the preempted process goes behind it.' },
        { text: '[P3, P2, P1]', correct: false, why: 'A new arrival joins the tail of the queue; it does not jump ahead of P2, which was already waiting.' },
        { text: '[P1, P2, P3]', correct: false, why: 'A preempted process always goes to the back, never the front, in RR.' },
      ],
    },
    {
      id: 'ch06-q8',
      question: 'Which problem does aging solve, and in which algorithms is it needed?',
      choices: [
        { text: 'The convoy effect, in FCFS', correct: false, why: 'Convoys are about long waits behind a long job, and every FCFS job eventually runs. Aging is about jobs that might never run.' },
        { text: 'High context-switch overhead, in RR', correct: false, why: 'Overhead is controlled by the quantum size, not by aging.' },
        { text: 'Inaccurate burst predictions, in SJF', correct: false, why: 'Prediction accuracy is addressed by the exponential average and the choice of α.' },
        { text: 'Starvation, in priority-based schemes such as priority scheduling, SJF/SRTF and MLFQ', correct: true, why: 'Aging gradually improves the priority of long-waiting processes (or boosts them back to the top queue in MLFQ) so that every process eventually runs.' },
      ],
    },
    {
      id: 'ch06-q9',
      question: 'In an MLFQ, what does a process have to do to be demoted to a lower queue?',
      choices: [
        { text: 'Use up its whole quantum without blocking', correct: true, why: 'Using the full quantum signals a CPU-bound job. Processes that block early (interactive ones) stay in the high queues.' },
        { text: 'Wait a long time in the ready queue', correct: false, why: 'Long waiting triggers the opposite: aging promotes (boosts) such processes.' },
        { text: 'Perform I/O', correct: false, why: 'Blocking for I/O before the quantum expires keeps a process where it is; that is how interactive jobs keep high priority.' },
        { text: 'Arrive after the other processes', correct: false, why: 'All new processes enter the top queue Q0, regardless of arrival time.' },
      ],
    },
    {
      id: 'ch06-q10',
      question: 'A CPU is busy from 0 to 14 and from 15 to 17, idle from 14 to 15. What is the CPU utilization over [0, 17]?',
      choices: [
        { text: '100%', correct: false, why: 'The idle slice 14–15 must be counted; utilization is below 100% whenever there is an idle gap.' },
        { text: '≈ 94.1%', correct: true, why: 'Busy 16 / total 17 ≈ 0.941. This is the situation in Practice 6, where P5 arrives at 15 after the others have finished.' },
        { text: '≈ 82.4%', correct: false, why: 'That is 14/17, which ignores the busy slice 15–17.' },
        { text: '16%', correct: false, why: 'Utilization is a fraction of total time, 16/17, not the busy time itself.' },
      ],
    },
    {
      id: 'ch06-q11',
      question: 'Why does Linux keep a separate run queue per core and try to keep a thread on the same core (processor affinity)?',
      choices: [
        { text: 'Because a thread can only ever run on the core where it was created', correct: false, why: 'Threads can migrate; load balancing does exactly that when cores are unevenly loaded.' },
        { text: 'Because the thread\'s data is still in that core\'s cache, so it runs faster there', correct: true, why: 'Moving a thread to another core means its working set must be reloaded into a cold cache. Affinity keeps the cache warm; load balancing trades that off against idle cores.' },
        { text: 'Because real-time tasks require it', correct: false, why: 'Affinity is a general performance technique, not a real-time requirement.' },
        { text: 'Because CFS cannot compare virtual runtimes across cores', correct: false, why: 'CFS\'s rule (run the smallest virtual runtime) applies within a run queue; affinity is motivated by caches, not by CFS.' },
      ],
    },
    {
      id: 'ch06-q12',
      question: 'Rate-monotonic scheduling gives task A (period 20 ms) and task B (period 50 ms) fixed priorities. Which gets the higher priority?',
      choices: [
        { text: 'B, because its period is longer', correct: false, why: 'Rate-monotonic is the other way around: higher rate (shorter period) means higher priority.' },
        { text: 'Whichever has the earlier next deadline', correct: false, why: 'That is earliest-deadline-first, which uses dynamic priorities. Rate-monotonic priorities are fixed.' },
        { text: 'A, because a shorter period gets a higher fixed priority', correct: true, why: 'A must run every 20 ms, more often than B, so rate-monotonic gives it the higher fixed priority.' },
        { text: 'They share the CPU equally', correct: false, why: 'That describes fair-share scheduling such as CFS with equal weights, not rate-monotonic.' },
      ],
    },
  ],

  practice: [
    {
      id: 'ch06-p1',
      level: 'Easy',
      prompt: 'A process arrives at t = 3, has a burst of 5, first runs at t = 6 and completes at t = 14. Find its turnaround, waiting and response times.',
      answer: 'T = 14 − 3 = 11. W = 11 − 5 = 6. R = 6 − 3 = 3. (W &gt; R tells you the process was preempted at least once.)',
    },
    {
      id: 'ch06-p2',
      level: 'Easy',
      prompt: 'Three processes all arrive at t = 0 with bursts P1 = 24, P2 = 3, P3 = 3, in that order. Draw the FCFS chart and find the average waiting time. Then redo it with the long job last: P1 = 3, P2 = 3, P3 = 24. What does the difference illustrate?',
      answer: `Order 24, 3, 3: ${ganttText(PG.p2a)}<br>
The waits are 0, 24 and 27, so the average is 51/3 = 17.<br>
With the long job last (3, 3, 24): ${ganttText(PG.p2b)}<br>
The waits are 0, 3 and 6, so the average is 9/3 = 3.<br>
The same jobs give a wait more than 5× longer when the long job goes first. That is the <b>convoy effect</b>, and it is why SJF is optimal.`,
    },
    {
      id: 'ch06-p3',
      level: 'Medium',
      prompt: `For this set, draw the Gantt charts and compute the average waiting and turnaround times under (a) FCFS and (b) non-preemptive SJF.<br>
<ul><li>P1: arrival 0, burst 6</li><li>P2: arrival 1, burst 3</li><li>P3: arrival 2, burst 8</li><li>P4: arrival 3, burst 2</li><li>P5: arrival 5, burst 4</li></ul>`,
      answer: `<b>(a) FCFS</b><br>${ganttText(PG.p3a)}${metricsText(PM.p3a)}<br><br>
<b>(b) SJF.</b> At t = 6 the ready bursts are P2 = 3, P3 = 8, P4 = 2 and P5 = 4, so P4 runs. At t = 8, P2 (3) runs. At t = 11, P5 (4) runs, and P3 (8) runs last.<br>
${ganttText(PG.p3b)}${metricsText(PM.p3b)}`,
    },
    {
      id: 'ch06-p4',
      level: 'Medium',
      prompt: 'Same set as Problem 3: schedule it with SRTF. Give the chart and all four metrics for each process.',
      answer: `At t = 1, P2 (3) beats P1's remaining 5, so it preempts. At t = 2, P3 (8) does not preempt. At t = 3, P4 (2) is not shorter than P2's remaining 1. At t = 4, P2 finishes and P4 (2) is the shortest. At t = 5, P5 (4) arrives but does not beat P4's remaining 1. At t = 6 the ready jobs are P1 = 5, P3 = 8 and P5 = 4, so P5 runs. At t = 10, P1 (5) runs, then P3.<br>
${ganttText(PG.p4)}${metricsText(PM.p4)}`,
    },
    {
      id: 'ch06-p5',
      level: 'Medium',
      prompt: 'Same set as Problem 3: schedule it with Round Robin, q = 3. Show the ready queue after each slice.',
      answer: `Ready queue after each slice (front first):
<ul><li>After 0–3 P1: [P2, P3, P4, P1]</li>
<li>After 3–6 P2 (done): [P3, P4, P1, P5]</li>
<li>After 6–9 P3: [P4, P1, P5, P3]</li>
<li>After 9–11 P4 (done): [P1, P5, P3]</li>
<li>After 11–14 P1 (done): [P5, P3]</li>
<li>After 14–17 P5: [P3, P5]</li>
<li>After 17–20 P3: [P5, P3]</li>
<li>After 20–21 P5 (done): [P3]</li>
<li>Then 21–23 P3 (done).</li></ul>
${ganttText(PG.p5)}${metricsText(PM.p5)}`,
    },
    {
      id: 'ch06-p6',
      level: 'Medium',
      prompt: `For this set (lower number = higher priority), schedule it with (a) non-preemptive priority and (b) preemptive priority. Note any idle time and give the CPU utilization over [0, 17].<br>
<ul><li>P1: arrival 0, burst 5, priority 3</li><li>P2: arrival 1, burst 3, priority 1</li><li>P3: arrival 2, burst 2, priority 4</li><li>P4: arrival 4, burst 4, priority 2</li><li>P5: arrival 15, burst 2, priority 1</li></ul>`,
      answer: `<b>(a) Non-preemptive priority.</b> P1 runs 0–5. At t = 5, the ready set is P2 (1), P3 (4) and P4 (2), so P2 runs, then P4, then P3. The CPU is idle 14–15 until P5 arrives.<br>
${ganttText(PG.p6a)}${metricsText(PM.p6a)}<br><br>
<b>(b) Preemptive priority.</b> At t = 1, P2 (1) preempts P1 (3). At t = 4, P2 finishes, and P4 (2), arriving at that moment, beats P1 (3) and P3 (4). P1 resumes at 8, and P3 runs at 12. Idle 14–15, then P5.<br>
${ganttText(PG.p6b)}${metricsText(PM.p6b)}<br><br>
CPU utilization over [0, 17] in both cases = busy 16 / total 17 ≈ 94.1%.`,
    },
    {
      id: 'ch06-p7',
      level: 'Medium',
      prompt: 'In Round Robin, the quantum is 4 ms and a context switch costs 1 ms. What fraction of CPU time does useful work if every process uses its full quantum? What if q = 1 ms? Use the result to explain why q must be large compared with the switch time.',
      answer: 'Each cycle is 4 ms of work + 1 ms of switching, so useful = 4/5 = 80%. With q = 1: 1/(1 + 1) = 50%, so half the CPU is wasted on switching. The quantum must be large compared with the switch cost, or overhead dominates. It should still be small enough to keep response time good.',
    },
    {
      id: 'ch06-p8',
      level: 'Medium',
      prompt: 'Use exponential averaging with α = 0.5 and an initial guess τ<sub>0</sub> = 10 to predict the next burst after observed bursts of 6, 4 and 6.',
      answer: 'τ<sub>1</sub> = 0.5·6 + 0.5·10 = 8. τ<sub>2</sub> = 0.5·4 + 0.5·8 = 6. τ<sub>3</sub> = 0.5·6 + 0.5·6 = 6. The predicted next burst is <b>6</b>.',
    },
    {
      id: 'ch06-p9',
      level: 'Exam',
      prompt: `Schedule this set with an MLFQ: Q0 is RR with q = 2, Q1 is RR with q = 4, and Q2 is FCFS. New jobs enter Q0, and a job that uses its full quantum is demoted. Give the chart, the completion times and the average waiting time.<br>
<ul><li>P1: arrival 0, burst 10</li><li>P2: arrival 2, burst 3</li><li>P3: arrival 4, burst 6</li></ul>`,
      answer: `<ul><li>0–2: P1 uses its Q0 quantum, demoted to Q1 (8 left).</li>
<li>2–4: P2 is demoted to Q1 (1 left).</li>
<li>4–6: P3 is demoted to Q1 (4 left). Q1 = [P1, P2, P3].</li>
<li>6–10: P1 uses its Q1 quantum, demoted to Q2 (4 left).</li>
<li>10–11: P2 finishes.</li>
<li>11–15: P3 finishes (its last 4 units exactly fill the quantum).</li>
<li>15–19: P1 runs in Q2 and finishes.</li></ul>
${ganttText(PG.p9)}${metricsText(PM.p9)}`,
    },
    {
      id: 'ch06-p10',
      level: 'Exam',
      prompt: `For this set, compute the average waiting time under FCFS, SJF, SRTF and RR (q = 2), and rank the algorithms.<br>
<ul><li>P1: arrival 0, burst 3</li><li>P2: arrival 2, burst 6</li><li>P3: arrival 4, burst 4</li><li>P4: arrival 6, burst 5</li><li>P5: arrival 8, burst 2</li></ul>`,
      answer: `<b>FCFS:</b> ${ganttText(PG.p10fcfs)}<br>
<b>SJF:</b> at t = 3 only P2 is ready, so it runs to 9. At 9, P5 (2) &lt; P3 (4) &lt; P4 (5).<br>${ganttText(PG.p10sjf)}<br>
<b>SRTF:</b> at t = 4, P3 (4) beats P2's remaining 5. At t = 8, P3 finishes, and P5 (2) arrives and is the shortest. Then P2 (5) runs, then P4 (5): the tie goes to the earlier arrival, P2.<br>${ganttText(PG.p10srtf)}<br>
<b>RR, q = 2:</b> ${ganttText(PG.p10rr)}<br><br>
Average waiting times: FCFS = 23/5 = 4.6, SJF = 18/5 = 3.6, SRTF = 16/5 = 3.2, RR(2) = 30/5 = 6.0.<br>
<b>Ranking (best first): SRTF &lt; SJF &lt; FCFS &lt; RR.</b> RR has the worst waiting time but the best average response time (1.8).<br><br>
Full table for SRTF, the best algorithm:${metricsText(PM.p10srtf)}<br>
Per-process waits for the others: FCFS 0, 1, 5, 7, 10; SJF 0, 1, 7, 9, 1; RR 2, 9, 5, 9, 5.`,
    },
  ],
};
