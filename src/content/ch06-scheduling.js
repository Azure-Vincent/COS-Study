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
  summary: `How the OS decides which process runs next: FCFS, SJF, SRTF, priority, Round Robin, and multilevel and feedback queues, all simulated by hand on one shared process set.`,
  bigIdea: `Most of the time there are more ready processes than CPU cores, so the OS has to keep deciding who goes next. Picture a single checkout lane at a grocery store. Serving people in the order they showed up is fair, but it's slow if someone ahead of you has a full cart. Letting the one-item people go first keeps most folks happy, but the full-cart shopper might end up waiting forever. Giving everyone two minutes at a time feels responsive, but now you're switching between customers constantly. <b>Every scheduling algorithm is one of these trade-offs.</b> Exams test this by making you simulate the algorithms by hand, so this chapter runs every algorithm on the same set of processes, which means you can compare them head to head.`,
  objectives: [
    `Define CPU/I-O bursts, the short-term scheduler, the dispatcher, and preemptive vs non-preemptive scheduling.`,
    `Work out turnaround, waiting and response time (and their averages) from a Gantt chart, using T = C − A, W = T − B and R = first run − A.`,
    `Simulate FCFS, SJF, SRTF, non-preemptive and preemptive priority, Round Robin, MLQ and MLFQ by hand, using the guide's tie-breaking rules.`,
    `Predict the next CPU burst with exponential averaging, and explain why SJF can only ever be approximated.`,
    `Explain the convoy effect, starvation and aging, and what the RR quantum does to response time and overhead.`,
    `Compare the algorithms on throughput, turnaround, waiting and response time, and sketch out multiprocessor, real-time and Linux CFS scheduling.`,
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
          html: `A running program doesn't use the CPU nonstop. It computes for a while, then asks for I/O (read a file, wait for a keystroke, send a packet) and just sits there until the device answers. If nothing else happened, the CPU would be wasted during that wait, so the OS hands it to another ready process. Deciding <i>which</i> ready process gets the CPU next is what <b>CPU scheduling</b> is.`,
        },
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'CPU burst / I/O burst', html: `A process flips back and forth between computing (a <b>CPU burst</b>) and waiting on I/O (an <b>I/O burst</b>). <b>CPU-bound</b> processes have long CPU bursts. <b>I/O-bound</b> (interactive) processes have lots of short ones. On exam problems you only get one CPU burst per process.` },
            { term: 'CPU scheduler (short-term scheduler)', html: `Picks a process from the ready queue to run next. It runs really often (every few milliseconds), so it has to be fast.` },
            { term: 'Dispatcher', html: `The code that actually hands the CPU over to the chosen process: it does the context switch, switches to user mode, and jumps to the right instruction in that process. How long all that takes is the <b>dispatch latency</b>.` },
            { term: 'Non-preemptive (cooperative)', html: `Once a process has the CPU, it keeps it until it finishes its burst or blocks.` },
            { term: 'Preemptive', html: `The OS can yank the CPU away from a running process, on a timer interrupt or when a more important process shows up.` },
          ],
        },
        {
          type: 'keyIdea',
          title: 'When does the scheduler run?',
          html: `Scheduling decisions happen when a process <ol><li>goes from <b>running to waiting</b> (it starts I/O or waits for a child),</li> <li>goes from <b>running to ready</b> (it gets preempted, e.g. by a timer interrupt),</li> <li>goes from <b>waiting to ready</b> (its I/O finished), or</li> <li><b>terminates</b>.</li></ol> If the scheduler only acts in cases 1 and 4, it's <b>non-preemptive</b>: in those cases the running process gave up the CPU on its own, so the OS has no choice but to pick someone else. Acting in cases 2 and 3 means taking the CPU from a process that could still keep running, and that's preemption.`,
        },
        {
          type: 'note',
          title: 'Why the scheduler and the dispatcher are separate ideas',
          html: `The scheduler is the <i>policy</i> (which process?), and the dispatcher is the <i>mechanism</i> (how do we actually switch to it?). Dispatch latency is pure overhead: no user work gets done while registers are being saved and restored. That's why algorithms that switch a lot (Round Robin with a tiny quantum) pay a real price, as you'll see in Section 6.8.`,
        },
        {
          type: 'check',
          question: `A process is running when a disk I/O for a <i>different</i> process finishes, and the OS immediately rethinks who should run. What kind of scheduling decision is this?`,
          choices: [
            { text: `Non-preemptive: the running process hasn't blocked`, correct: false, why: `A non-preemptive scheduler would never make a decision here. It only acts when the running process blocks (case 1) or terminates (case 4).` },
            { text: `Preemptive: a waiting-to-ready transition (case 3) can take the CPU from a process that could keep running`, correct: true, why: `Right. The newly ready process might be more important, and the OS is willing to pull the CPU away from the one that's running. Making decisions in cases 2 and 3 is exactly what makes a scheduler preemptive.` },
            { text: `Neither: I/O completion never triggers scheduling`, correct: false, why: `Waiting → ready is one of the four decision points on the list (case 3).` },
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
          caption: `What we measure (you'll want these formulas memorized)`,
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
          html: `With a non-preemptive algorithm, a process runs in one piece, so <b>R = W</b>. Averages are just the sum divided by the number of processes.`,
        },
        {
          type: 'note',
          title: 'Why W = T − B works even with preemption',
          html: `Turnaround is the whole time the process is in the system (arrival to completion). During that time it's either running or sitting in the ready queue (exam problems have a single CPU burst and no I/O). The running part adds up to exactly its burst B, so everything else, W = T − B, is time spent waiting, no matter how many separate gaps there were. That's why you should <i>not</i> compute waiting as "start − arrival" for a process that got preempted: you'd miss the later gaps.`,
        },
        {
          type: 'keyIdea',
          title: `Tie-breaking conventions this guide uses (say them on exams!)`,
          html: `<ol> <li>When two processes tie on the algorithm's criterion (equal bursts, equal priorities, …), whoever <b>arrived first</b> wins. If they also arrived at the same time, the <b>lower process number</b> wins.</li> <li>Priority: a <b>lower number means higher priority</b> (the Silberschatz convention), so priority 1 beats priority 3.</li> <li>Preemptive algorithms only preempt on a <b>strict improvement</b>. A newcomer whose remaining time (or priority) is equal to the running one's doesn't preempt it.</li> <li>Round Robin: a new arrival joins the tail of the ready queue. If a process arrives at the exact moment someone else's quantum runs out, the <b>new arrival goes in first</b>, and the preempted process lines up behind it.</li> <li>Context-switch time is 0 unless the problem says otherwise.</li> </ol>`,
        },
        {
          type: 'reveal',
          prompt: `Why does it matter that rule 3 says "strict improvement"? What would change if equal values preempted too?`,
          answer: `Every preemption costs a context switch, and you gain nothing when the newcomer is no better than what's already running. Under a "ties preempt" rule, the Gantt chart (and often the response and waiting times) of a hand-worked problem would come out different, so two students using different rules would get different answers. Stating your rule is what makes your answer gradeable.`,
        },
        {
          type: 'check',
          question: `A process arrives at t = 2 with a burst of 4. It first runs at t = 11 and finishes at t = 15. What's its waiting time?`,
          choices: [
            { text: '13', correct: false, why: `13 is the turnaround time, T = 15 − 2. For waiting you subtract the burst: 13 − 4.` },
            { text: '9', correct: true, why: `Right. T = 15 − 2 = 13, W = 13 − 4 = 9. It ran in one piece (11 → 15), so R = 11 − 2 = 9 too.` },
            { text: '11', correct: false, why: `11 is when it first ran, not a duration. The response time is 11 − 2 = 9.` },
            { text: '4', correct: false, why: `4 is the burst, the time it spent running, which is exactly what waiting time leaves out.` },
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
          html: `Every algorithm below uses these five processes (times in milliseconds). Total CPU work = 7 + 4 + 1 + 4 + 3 = 19, and there's never an idle gap, so every chart ends at time 19.`,
        },
        {
          type: 'table',
          caption: `The common process set`,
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
          html: `The CPU is busy any time some process that has arrived isn't finished yet. P1 arrives at 0 and runs for at least the first two units no matter the algorithm, and by then P2 has shown up, and so on, so there's always work to do. With no idle time, the last completion is just the total work, 19, whatever the order. Only the <i>order</i> (and so T, W and R) changes from one algorithm to the next. When a set has a gap between arrivals (see Practice 6), the chart has to show an <i>idle</i> slice.`,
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
          html: `Run processes in the order they arrived, each one all the way to completion (<b>non-preemptive</b>). It's simple (one FIFO queue) and fair in the waiting-in-line sense, but short jobs stuck behind long ones wait a lot.`,
        },
        {
          type: 'example',
          title: `Worked example 6.1: FCFS`,
          steps: [
            `t = 0: only P1 has arrived, so P1 runs its whole burst, 0 → 7.`,
            `t = 7: P2 (arrived 2), P3 (4), P4 (5) and P5 (6) are all waiting. P2 arrived earliest, so it runs 7 → 11.`,
            `Then P3 runs 11 → 12, P4 runs 12 → 16 and P5 runs 16 → 19, in arrival order.`,
          ],
          conclusion: `Average turnaround 9.6, average waiting 5.8, average response 5.8 (R = W because FCFS is non-preemptive).`,
        },
        gantt(G.FCFS, 'Gantt chart: FCFS'),
        metricsTable(M.FCFS, 'Worked example 6.1: per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'FCFS', processes: COMMON },
          caption: `Step through FCFS on the common set and watch the ready queue pile up behind P1. Then change P1's burst to 1 and see how much everyone's waiting time drops.`,
        },
        {
          type: 'keyIdea',
          title: 'Convoy effect',
          html: `Under FCFS, one long CPU-bound process hogs the CPU while a bunch of short (often I/O-bound) processes pile up behind it, like cars stuck behind a slow truck. Both the devices and the CPU end up underused. The I/O-bound jobs can't send their next I/O request until they get a turn on the CPU, so the disks sit idle; then when the long job finally blocks, they all run quickly and go off to I/O, and now the CPU sits idle. (Practice 6.2 shows this with numbers.)`,
        },
        {
          type: 'check',
          question: `Why is FCFS a bad fit for an interactive (time-sharing) system?`,
          choices: [
            { text: `It can starve processes forever`, correct: false, why: `FCFS can't starve anyone, since every process eventually gets to the front of the line. The problem is how long that can take.` },
            { text: `Its context-switch overhead is too high`, correct: false, why: `FCFS has the fewest switches possible (one per process). Overhead isn't its weak spot.` },
            { text: `It's non-preemptive, so one long burst makes every later arrival wait out its entire length`, correct: true, why: `Right. A user who presses a key behind a long CPU-bound job gets no response until that job finishes or blocks. That's the convoy effect.` },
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
          html: `When the CPU frees up, pick the ready process with the <b>shortest next CPU burst</b>. SJF is <b>provably optimal for average waiting time</b> among non-preemptive algorithms, because moving a short job in front of a long one cuts the short job's wait by more than it adds to the long one's.`,
        },
        {
          type: 'reveal',
          prompt: `Two jobs are ready at the same time: A with burst 2 and B with burst 10. Work out the average wait for both orders. Why does short-first always win?`,
          answer: `A then B: waits of 0 and 2, average 1. B then A: waits of 0 and 10, average 5. Whoever goes second waits for the first job's entire burst, so you want the short one going first. If you apply this "swap" argument to any pair of neighboring jobs that are out of order, you can show that sorting by burst minimizes the total (and therefore the average) wait.`,
        },
        {
          type: 'keyIdea',
          title: `The catch: predicting the next burst (exponential averaging)`,
          html: `The OS has no way of knowing how long the next burst will be. Real systems guess it with an <b>exponential average</b>: <p><b>τ<sub>n+1</sub> = α·t<sub>n</sub> + (1 − α)·τ<sub>n</sub></b></p> where t<sub>n</sub> is how long the last burst actually was, τ<sub>n</sub> was the previous prediction, and 0 ≤ α ≤ 1 (α = ½ is common).`,
        },
        {
          type: 'note',
          title: 'What α does',
          html: `<ul><li><b>α = 0</b>: τ<sub>n+1</sub> = τ<sub>n</sub>. Recent behaviour gets ignored, and the prediction never changes.</li> <li><b>α = 1</b>: τ<sub>n+1</sub> = t<sub>n</sub>. Only the last burst counts, and all the history is forgotten.</li> <li><b>α = ½</b>: recent and past history count equally. If you expand the formula, τ<sub>n+1</sub> = α·t<sub>n</sub> + (1−α)·α·t<sub>n−1</sub> + (1−α)<sup>2</sup>·α·t<sub>n−2</sub> + …, so each older burst counts for a factor of (1 − α) less. That geometric decay is why it's called an <i>exponential</i> average.</li></ul>`,
        },
        {
          type: 'example',
          title: `Exponential averaging, step by step (α = ½, τ₀ = 10)`,
          intro: `Here's the standard textbook sequence. The observed bursts are 6, 4, 6, 4, 13, 13, 13, and each new prediction averages the last actual burst with the last prediction.`,
          steps: [
            'τ<sub>1</sub> = ½·6 + ½·10 = 8',
            'τ<sub>2</sub> = ½·4 + ½·8 = 6',
            'τ<sub>3</sub> = ½·6 + ½·6 = 6',
            'τ<sub>4</sub> = ½·4 + ½·6 = 5',
            'τ<sub>5</sub> = ½·13 + ½·5 = 9',
            'τ<sub>6</sub> = ½·13 + ½·9 = 11',
            'τ<sub>7</sub> = ½·13 + ½·11 = 12',
          ],
          conclusion: `When the process changes its behaviour (bursts jump to 13), the prediction follows along, but with a lag: 9, 11, 12, creeping up toward 13.`,
        },
        {
          type: 'example',
          title: `Worked example 6.2: SJF`,
          steps: [
            `t = 0: only P1 is ready, so it runs 0 → 7. It's non-preemptive, so nothing interrupts it, even though shorter jobs show up at 2, 4, 5 and 6.`,
            `t = 7: the ready bursts are P2 = 4, P3 = 1, P4 = 4, P5 = 3. P3 is shortest, so it runs 7 → 8.`,
            `t = 8: P2 = 4, P4 = 4, P5 = 3, so P5 runs 8 → 11.`,
            `t = 11: P2 = 4 and P4 = 4 tie, and the tie-break goes to the earlier arrival, P2 (arrived 2). P2 runs 11 → 15, then P4 runs 15 → 19.`,
          ],
          conclusion: `Average turnaround 8.6, waiting 4.8, response 4.8. That beats FCFS's 9.6 / 5.8 / 5.8 on the same set.`,
        },
        gantt(G.SJF, 'Gantt chart: SJF'),
        metricsTable(M.SJF, 'Worked example 6.2: per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SJF', processes: COMMON },
          caption: `Watch the decision at t = 11, where P2 and P4 tie at 4 and the earlier arrival wins. Try changing P4's burst to 3 and guess the new order before you run it.`,
        },
        {
          type: 'check',
          question: `Under SJF, could a long job end up waiting forever?`,
          choices: [
            { text: `Yes: if short jobs keep arriving, the long job is never the shortest ready job when the CPU frees up`, correct: true, why: `Right. SJF is really a priority scheme (priority = burst length), so it inherits priority scheduling's starvation problem.` },
            { text: `No: non-preemptive algorithms can't starve anyone`, correct: false, why: `Non-preemptive just means a running job doesn't get interrupted. A job that never gets <i>picked</i> can still starve.` },
            { text: `No: the tie-breaking rule eventually favors the earliest arrival`, correct: false, why: `Ties only matter when bursts are equal, and a shorter newcomer is never tied with the long job.` },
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
          html: `Every time a new process arrives, compare its burst with the <b>remaining</b> time of the process that's running. If the newcomer is strictly shorter, preempt. SRTF gets the lowest average waiting time of all the algorithms here.`,
        },
        {
          type: 'example',
          title: `Worked example 6.3: SRTF (write down the remaining times at every event)`,
          steps: [
            `t = 0: P1 (remaining 7) runs.`,
            `t = 2: P2 shows up with 4. P1 has 7 − 2 = 5 left. 4 &lt; 5, so preempt, and P2 runs.`,
            `t = 4: P3 shows up with 1. P2 has 2 left. 1 &lt; 2, so preempt, and P3 runs 4 → 5 and finishes.`,
            `t = 5: ready are P1 = 5, P2 = 2 and P4 = 4 (P4 just arrived). P2 is shortest, so it runs.`,
            `t = 6: P5 shows up with 3. P2 only has 1 left, so no preemption. P2 finishes at 7.`,
            `t = 7: P1 = 5, P4 = 4, P5 = 3, so P5 runs 7 → 10.`,
            `t = 10: P1 = 5, P4 = 4, so P4 runs 10 → 14. Then P1 runs 14 → 19.`,
          ],
          conclusion: `Notice P1 started first (response 0) but finished dead last. Its waiting time is 19 − 0 − 7 = 12, and all of that was spent preempted.`,
        },
        gantt(G.SRTF, 'Gantt chart: SRTF'),
        metricsTable(M.SRTF, 'Worked example 6.3: per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SRTF', processes: COMMON },
          caption: `Follow the remaining-time column at every arrival (t = 2, 4, 5, 6). Then set P5's burst to 1 and check whether it now preempts P2 at t = 6 (remember, only a strict improvement preempts).`,
        },
        {
          type: 'note',
          title: 'Why W ≠ R here',
          html: `In a preemptive schedule a process can run, get kicked off, and wait again. R only measures that first wait, while W counts every gap. P1 is the extreme case here: R = 0 but W = 12. Whenever W &gt; R, you know the process got preempted at least once.`,
        },
        {
          type: 'check',
          question: `At t = 2 in Worked example 6.3, why does P2 (burst 4) preempt P1 (burst 7)?`,
          choices: [
            { text: `Because 4 &lt; 7, P1's original burst`, correct: false, why: `Right outcome, wrong reason. SRTF compares against the <i>remaining</i> time, and this mistake gives you wrong answers whenever the running job is almost done.` },
            { text: `Because P1 has 5 left, and 4 &lt; 5 is a strict improvement`, correct: true, why: `Right. P1 has already run 2 of its 7 units, so 5 are left. The newcomer's 4 is strictly shorter, so SRTF preempts.` },
            { text: `Because new arrivals always preempt in a preemptive algorithm`, correct: false, why: `At t = 6, P5 (3) arrives and doesn't preempt P2, which only has 1 left. Preemption needs a strictly better value.` },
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
          html: `Every process has a priority number, and the CPU goes to the best priority (the <b>lowest number</b>). SJF is actually a special case of priority scheduling, where the priority is the burst length.`,
        },
        {
          type: 'definitions',
          title: 'Starvation and its cure',
          items: [
            { term: 'Starvation (indefinite blocking)', html: `A low-priority process might never run if higher-priority work keeps showing up.` },
            { term: 'Aging', html: `Slowly bump up the priority of processes that have been waiting a long time (say, lower the number by 1 for every 15 minutes of waiting), so every process eventually makes it to the top.` },
          ],
        },
        {
          type: 'example',
          title: `Worked example 6.4: Priority, non-preemptive`,
          steps: [
            `t = 0: only P1 (priority 3) is ready, so it runs 0 → 7 with no interruptions.`,
            `t = 7: the ready priorities are P2 = 1, P3 = 4, P4 = 2, P5 = 5. P2 is best, so it runs 7 → 11.`,
            `t = 11: P4 (2) runs 11 → 15. Then P3 (4) runs 15 → 16, then P5 (5) runs 16 → 19.`,
          ],
        },
        gantt(G.PNP, 'Gantt chart: priority, non-preemptive'),
        metricsTable(M.PNP, 'Worked example 6.4: per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'PRIORITY_NP', processes: COMMON },
          caption: `Notice that P2, the highest-priority process, still waits 5 units for P1 to finish. Switch the algorithm to PRIORITY_P to compare.`,
        },
        {
          type: 'example',
          title: `Worked example 6.5: Priority, preemptive`,
          steps: [
            `t = 0: P1 (3) runs.`,
            `t = 2: P2 (1) arrives. 1 beats 3, so P1 gets preempted (5 left) and P2 runs.`,
            `t = 4: P3 (4) arrives, but it's worse than P2's 1, so no preemption. t = 5: P4 (2) arrives, also worse than 1, so still no preemption.`,
            `t = 6: P2 finishes. Ready are P1 (3), P3 (4), P4 (2) and P5 (5, just arrived). P4 runs 6 → 10.`,
            `t = 10: P1 (3) runs its last 5 units, 10 → 15. Then P3 runs 15 → 16 and P5 runs 16 → 19.`,
          ],
        },
        gantt(G.PP, 'Gantt chart: priority, preemptive'),
        metricsTable(M.PP, 'Worked example 6.5: per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'PRIORITY_P', processes: COMMON },
          caption: `Step to t = 2 and watch P2 preempt P1. Want to see starvation? Add several priority-1 processes arriving every few units and watch P5 (priority 5) get pushed back over and over.`,
        },
        {
          type: 'check',
          question: `In preemptive priority scheduling, a priority-2 process is running and a new priority-2 process arrives. What happens under this guide's conventions?`,
          choices: [
            { text: `The newcomer preempts because it arrived more recently`, correct: false, why: `Being newer is never a reason to preempt. In fact, rule 1 favors the earlier arrival on ties.` },
            { text: `Both share the CPU in Round Robin`, correct: false, why: `Under this guide's conventions, plain priority scheduling doesn't time-slice between equals.` },
            { text: `Nothing: preemption needs a strictly better (lower) number, so the running process keeps going`, correct: true, why: `Right. Rule 3: only preempt on a strict improvement, and an equal priority doesn't count.` },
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
          html: `RR is built for time-sharing. Each process gets at most one <b>time quantum q</b> (a time slice, usually 10 to 100 ms) and then goes to the back of the ready queue. It's preemptive (a timer interrupt drives it). With n ready processes, nobody waits more than <b>(n − 1)·q</b> before their next turn, which gives you good response time.`,
        },
        {
          type: 'table',
          caption: `Worked example 6.6: Round Robin, q = 2 (keep track of the queue, front on the left)`,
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
          title: `Worked example 6.6: the queue decisions that matter`,
          steps: [
            `t = 2: P1's quantum runs out at the same instant P2 arrives. Rule 4 says the new arrival goes in first, so the queue is [P2, P1].`,
            `t = 4: P2's quantum runs out just as P3 arrives. P3 goes in ahead of P2: [P1, P3, P2].`,
            `t = 6: P4 (arrived 5) is already in line; P5 arrives at 6, the same moment P1's quantum expires, so P5 goes ahead of P1: [P3, P2, P4, P5, P1].`,
            `t = 7: P3 only needed 1 unit and finished, so it gives up the CPU early and P2 starts at 7, not 8.`,
            `From t = 7 on there are no more arrivals. The queue just rotates, and processes drop out as they finish (P2 at 9, P4 at 17, P5 at 18, P1 at 19).`,
          ],
        },
        gantt(G.RR2, 'Gantt chart: Round Robin, q = 2'),
        metricsTable(M.RR2, 'Worked example 6.6: per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'RR', quantum: 2, processes: COMMON },
          caption: `Check the ready queue after every slice against the table above, especially at t = 2, 4 and 6. Then change the quantum to 1, 3, 4, 5, 7 and 10 and see if you can reproduce the quantum-effect table below.`,
        },
        {
          type: 'heading',
          text: 'Effect of the quantum',
        },
        {
          type: 'p',
          html: `If q is huge, RR turns into FCFS. If q is tiny, the processes look like they're sharing the CPU evenly, but the overhead blows up because there are way more context switches. Rule of thumb: about <b>80% of CPU bursts should be shorter than q</b>. And turnaround time doesn't necessarily get better as q grows. The table below (same process set; the dispatch count stands in for context switches) shows that small q gives the best response time, while the other averages bounce around non-monotonically.`,
        },
        {
          type: 'table',
          caption: `Round Robin on the common set with different quanta`,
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
          html: `At q = 7 and q = 10 the numbers match FCFS exactly (9.6 / 5.8 / 5.8, 5 dispatches): no burst is longer than 7, so nothing ever gets preempted and RR <i>is</i> FCFS. At the other extreme, q = 1 gives the best response (1.2) but costs 18 dispatches. If each switch took, say, 1 ms, q = 1 would burn half the CPU on switching (see Practice 7).`,
        },
        {
          type: 'p',
          html: `For comparison, here's the schedule RR gives with q = 4:`,
        },
        gantt(G.RR4, 'Gantt chart: Round Robin, q = 4'),
        {
          type: 'check',
          question: `Four processes are in an RR ready queue with q = 10 ms. What's the longest a process can wait before its next turn (ignoring switch time)?`,
          choices: [
            { text: '40 ms', correct: false, why: `That counts the process's own quantum too. It only has to wait for the other n − 1 processes.` },
            { text: '30 ms', correct: true, why: `Right. (n − 1)·q = 3 × 10 = 30 ms, since each of the other three processes runs at most one full quantum first.` },
            { text: '10 ms', correct: false, why: `10 ms is one quantum, which is the wait behind just one process.` },
            { text: 'Unbounded', correct: false, why: `This bound is exactly what RR is good at: every process gets a turn every round, so nobody starves.` },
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
          html: `The ready queue gets split into separate <b>permanent</b> queues by process type, for example <b>foreground</b> (interactive, using RR) and <b>background</b> (batch, using FCFS). Each queue runs its own algorithm, and scheduling <i>between</i> the queues is usually <b>fixed-priority preemptive</b>: the background queue only runs when the foreground queue is empty. (Another option is time-slicing between the queues, like 80% foreground and 20% background.) Processes never move between queues, so background jobs can starve.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram stack">
<div class="cell accent">Foreground queue <small>interactive · RR, q = 2 · highest priority</small></div>
<div class="cell muted">runs only when the foreground queue is empty ↓</div>
<div class="cell">Background queue <small>batch · FCFS · lowest priority</small></div>
</div>`,
          caption: `A two-level multilevel queue. A process is stuck in one queue for life, and a foreground arrival preempts a background job.`,
        },
        {
          type: 'table',
          caption: `Worked example 6.7: queue assignment on the common set`,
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
          title: `Worked example 6.7: MLQ on the common set`,
          intro: `First assign the queues: P2, P3 and P5 are foreground (RR, q = 2); P1 and P4 are background (FCFS). The foreground queue has absolute priority, so a foreground arrival preempts a background job.`,
          steps: [
            `t = 0: only P1 (background) is ready, so it runs.`,
            `t = 2: P2 (foreground) arrives and preempts P1 (5 left). P2 runs 2 → 4 (a full quantum, 2 left).`,
            `t = 4: P3 arrives (foreground). When the quantum expires the queue is P3, P2, so P3 runs 4 → 5 and finishes.`,
            `t = 5: P2 runs 5 → 7 and finishes. (P5 shows up at 6 and waits in the foreground queue. P4 arrived at 5 into the background queue.)`,
            `t = 7: P5 runs 7 → 9 (a full quantum). It's alone in the foreground queue, so it keeps going 9 → 10 and finishes.`,
            `t = 10: the foreground queue is empty, so the background runs in FCFS order: P1 (5 left) 10 → 15, then P4 15 → 19.`,
          ],
        },
        gantt(G.MLQ, `Gantt chart: MLQ (P5's slice 7 to 10 is really two quanta, 7 to 9 and 9 to 10, with nobody else to run in between)`),
        metricsTable(M.MLQ, 'Worked example 6.7: per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'MLQ', quantum: 2, processes: MLQ_SET },
          caption: `P2, P3 and P5 are foreground (RR, q = 2); P1 and P4 are background (FCFS). Watch P4 wait from 5 all the way to 15 even though it arrived early. Move P4 to the foreground and see what happens to its response time.`,
        },
        {
          type: 'check',
          question: `Why can background jobs starve in a fixed-priority MLQ, even though FCFS (their own algorithm) never starves anybody?`,
          choices: [
            { text: `Because FCFS inside the background queue reorders jobs`, correct: false, why: `FCFS keeps arrival order. The problem is between the queues, not inside one.` },
            { text: `Because the background queue only runs when the foreground queue is empty, and processes can never move up`, correct: true, why: `Right. A steady stream of foreground work means the background queue never gets to run, and with permanent assignment there's no way out. MLFQ with aging fixes this.` },
            { text: `Because background jobs have longer quanta`, correct: false, why: `FCFS doesn't have a quantum at all, and quantum size isn't what causes starvation here.` },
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
          html: `MLFQ is like MLQ, except processes <b>move between queues based on how they behave</b>. That way the scheduler figures out which jobs are short or interactive without anyone telling it. The usual rules:`,
        },
        {
          type: 'list',
          ordered: true,
          items: [
            `New processes start in the top queue, Q0, which has a small quantum.`,
            `A process that uses up its whole quantum gets <b>demoted</b> to the next queue down, which has a bigger quantum.`,
            `Lower queues only run when all the higher queues are empty, and an arrival in a higher queue preempts.`,
            `To keep things from starving, use <b>aging</b>: every so often, move processes that have waited a long time back up (a "priority boost").`,
          ],
        },
        {
          type: 'p',
          html: `So short and interactive jobs finish up in the top queues, while CPU-hungry jobs sink to the bottom. An MLFQ is defined by its <b>number of queues</b>, <b>each queue's algorithm</b>, the <b>promotion and demotion rules</b>, and <b>which queue a new process enters</b>.`,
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
          caption: `The three-queue MLFQ used in Worked example 6.8 and Practice 9.`,
        },
        {
          type: 'note',
          title: 'Why "used the full quantum" is the demotion signal',
          html: `An interactive process usually computes for a moment and then blocks on I/O, giving up the CPU <i>before</i> its quantum runs out, so it stays in a high queue and gets a fast response next time too. A CPU-bound process always runs until the timer goes off, so every full quantum is evidence that it's a long job. Demoting it gives it a bigger quantum (fewer switches) but lower priority. The upshot is the scheduler approximates SJF without having to predict any bursts.`,
        },
        {
          type: 'example',
          title: `Worked example 6.8: MLFQ on the common set`,
          intro: `Three queues: Q0 is RR with q = 2, Q1 is RR with q = 4, and Q2 is FCFS. The rules: new jobs enter Q0, and using a full quantum gets you demoted. (Convention: a job that gets preempted by a higher-queue arrival keeps its spot at the front of its queue.)`,
          steps: [
            `0 to 2: P1 uses its full 2 units in Q0 and gets demoted to Q1 (5 left).`,
            `2 to 4: P2 (arrived 2) uses its full quantum and gets demoted to Q1 (2 left).`,
            `4 to 5: P3 only needs 1 and finishes in Q0.`,
            `5 to 7: P4 (arrived 5) uses its full quantum and gets demoted to Q1 (2 left).`,
            `7 to 9: P5 (arrived 6) uses its full quantum and gets demoted to Q1 (1 left). Q0 is empty now, and Q1 = [P1, P2, P4, P5].`,
            `9 to 13: P1 uses its full Q1 quantum of 4 and gets demoted to Q2 (1 left).`,
            `13 to 15: P2 finishes. 15 to 17: P4 finishes. 17 to 18: P5 finishes.`,
            `18 to 19: Q1 is empty, so Q2 runs P1, which finishes.`,
          ],
          conclusion: `Response time is excellent (an average of 0.2), because every newcomer gets the CPU almost right away in Q0. What you pay for it is more switching and a longer turnaround than SRTF.`,
        },
        gantt(G.MLFQ, 'Gantt chart: MLFQ (Q0: RR q = 2, Q1: RR q = 4, Q2: FCFS)'),
        metricsTable(M.MLFQ, 'Worked example 6.8: per-process metrics'),
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'MLFQ', mlfqQuanta: [2, 4], processes: COMMON },
          caption: `Watch each process enter Q0 and get demoted once it uses a full quantum; only P3 finishes in Q0. Try mlfqQuanta [1, 2] and you'll see the response time stay low while the number of dispatches climbs.`,
        },
        {
          type: 'check',
          question: `In an MLFQ, a text editor runs for 1 ms and then waits for a keystroke, every single time it's scheduled. Q0's quantum is 2 ms. Where does it end up?`,
          choices: [
            { text: `It stays in Q0, because it never uses a full quantum`, correct: true, why: `Right. Demotion only happens when a process uses the whole quantum. Blocking early is the signature of an interactive job, and MLFQ keeps those at high priority.` },
            { text: `It sinks to Q2 over time, because it has run many times`, correct: false, why: `MLFQ looks at how much of the quantum each burst uses, not at how many bursts there have been.` },
            { text: `It moves to Q1 after its first burst`, correct: false, why: `It used 1 of its 2 ms, so it didn't use the full quantum and doesn't get demoted.` },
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
          caption: `Every algorithm on the common process set`,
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
            `<b>SRTF wins on average waiting and turnaround time</b>, just like the theory predicts. It needs burst predictions, though, and it can starve long jobs.`,
            `<b>RR and MLFQ win on response time</b>, which is the thing interactive users actually feel.`,
            `<b>FCFS and non-preemptive priority have the worst response times</b> (5.8 and 6.4), because the long P1 runs first and everybody else waits behind it: a mini convoy effect.`,
            `<b>RR (q = 2) and MLFQ pay for their fast response with the highest average turnaround</b> (10.6 and 11.4), because jobs get interleaved and finish later. No one algorithm wins on every criterion.`,
          ],
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SRTF', compare: true, processes: COMMON, quantum: 2, mlfqQuanta: [2, 4] },
          caption: `All the algorithms side by side on the common set. Check that the averages match the table above, then edit the process set (for example, make P1's burst 20) and see whose ranking changes the most.`,
        },
        {
          type: 'heading',
          text: 'Beyond a single CPU (brief)',
        },
        {
          type: 'definitions',
          title: 'Multiprocessor, real-time and Linux scheduling',
          items: [
            { term: 'Per-core run queues', html: `In multiprocessor scheduling, each core usually gets its own run queue, so the cores aren't all fighting over one shared queue lock.` },
            { term: 'Load balancing', html: `Shifts work between cores so no core sits idle while another one has a long queue.` },
            { term: 'Processor affinity', html: `Keeps a thread on the same core so its cache stays warm. Moving it means its data has to be reloaded into the new core's cache, so load balancing and affinity pull in opposite directions.` },
            { term: 'Rate-monotonic scheduling', html: `A real-time algorithm for periodic tasks: the shorter the period, the higher the fixed priority.` },
            { term: 'Earliest-deadline-first (EDF)', html: `A real-time algorithm that always runs whichever task has the nearest deadline (so priorities change dynamically).` },
            { term: 'CFS (Completely Fair Scheduler)', html: `Linux's scheduler. It gives each task a share of the CPU proportional to its weight. It keeps track of each task's "virtual runtime" and always runs the task with the smallest one.` },
          ],
        },
        {
          type: 'note',
          title: 'How CFS approximates fairness',
          html: `Virtual runtime goes up while a task runs, and it goes up more slowly for a high-weight (important) task. Since CFS always runs the task that's had the least (weighted) CPU time, a task that's been waiting automatically becomes the next pick, so CFS gets aging-style fairness without needing separate priority queues.`,
        },
        {
          type: 'mistakes',
          title: 'Common scheduling mistakes',
          items: [
            `Letting a process run before it's even arrived. Check the arrival times at every decision.`,
            `In SRTF, comparing a newcomer's burst with the running process's <i>original</i> burst instead of its <i>remaining</i> time.`,
            `In RR, forgetting that a process that finishes early (in less than q) gives up the CPU right away, or putting the preempted process ahead of one that arrived at the same instant (check your instructor's rule).`,
            `Computing waiting time as start − arrival for a process that got preempted. Use W = T − burst, which counts all the gaps.`,
            `Forgetting about idle time when no process has arrived yet. The chart has to show an idle gap, and CPU utilization drops below 100%.`,
            `Getting the priority direction backwards. Write down "lower number = higher priority" (or whatever the problem says).`,
          ],
        },
        {
          type: 'check',
          question: `A system serves mostly interactive users, and what you care about most is how fast a keystroke gets a reaction. Going by the comparison table, which metric should drive your choice, and which algorithms look best?`,
          choices: [
            { text: `Average turnaround; SRTF and MLQ`, correct: false, why: `Turnaround measures when jobs finish, which matters for batch work. Interactive users feel the first reaction.` },
            { text: `Average waiting; SJF and SRTF`, correct: false, why: `Waiting time adds up every gap over the job's whole life. It's the batch-efficiency metric, not what an interactive user notices first.` },
            { text: `Average response; MLFQ (0.2), SRTF (1.2) and RR q = 2 (2.2)`, correct: true, why: `Right. Response time is the delay until a process first runs. MLFQ and RR also don't need burst predictions, which is why time-sharing systems use RR/MLFQ-style schedulers.` },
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
          html: `These simulators come preset with the process sets from this chapter's practice problems. Do the problem on paper first, then step through the widget to check every decision.`,
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SRTF', processes: SET_P3 },
          caption: `Set for Practice 3 to 5. Start with SRTF (Practice 4), then switch to FCFS and SJF (Practice 3) and to RR with quantum 3 (Practice 5), and compare against your ready-queue trace.`,
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'PRIORITY_P', processes: SET_P6 },
          caption: `Set for Practice 6. P5 arrives at 15, after everything else is done, so look for the idle slice 14 to 15 and work out the utilization 16/17. Switch to PRIORITY_NP for part (a).`,
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'MLFQ', mlfqQuanta: [2, 4], processes: SET_P9 },
          caption: `Set for Practice 9 (Q0: RR q = 2, Q1: RR q = 4, Q2: FCFS). Notice how P3's last 4 units exactly fill its Q1 quantum, so it finishes right there.`,
        },
        {
          type: 'widget',
          name: 'scheduler',
          props: { algorithm: 'SRTF', compare: true, quantum: 2, processes: SET_P10 },
          caption: `Set for Practice 10 with every algorithm compared. Confirm the ranking SRTF &lt; SJF &lt; FCFS &lt; RR on average waiting time, and that RR still has the best average response (1.8).`,
        },
      ],
    },
  ],

  checkYourself: [
    { q: `Write down the formulas for turnaround, waiting and response time.`, a: `T = completion − arrival. W = T − burst. R = first run − arrival.` },
    { q: `Which algorithm is optimal for average waiting time, and why can't you implement it exactly?`, a: `SJF (or SRTF, its preemptive version). You don't know how long the next CPU burst will be, so you can only predict it, for example with exponential averaging.` },
    { q: `What's the convoy effect, and which algorithm suffers from it?`, a: `Short processes get stuck waiting behind one long CPU-bound process, which drags down device and CPU utilization. FCFS is the one that suffers from it.` },
    { q: `What's aging, and what problem does it solve?`, a: `Slowly raising the priority of processes that have been waiting a long time. It prevents starvation.` },
  ],

  quiz: [
    {
      id: 'ch06-q1',
      question: `For any <i>non-preemptive</i> algorithm, how do a process's waiting time W and response time R relate?`,
      choices: [
        { text: 'W = R', correct: true, why: `Right. Once it starts, the process runs to completion in one piece, so the only wait it ever has is the one before its first run.` },
        { text: 'W &gt; R always', correct: false, why: `W &gt; R only happens when the process gets preempted and waits again later, and non-preemptive algorithms never do that.` },
        { text: 'W = R + burst', correct: false, why: `That mixes up waiting and turnaround: T = W + burst.` },
        { text: `They're unrelated`, correct: false, why: `Both measure time in the ready queue, and without preemption there's only one such stretch.` },
      ],
    },
    {
      id: 'ch06-q2',
      question: `In SRTF on the common set, P1 has response time 0 but waiting time 12. What does that tell you?`,
      choices: [
        { text: 'The table has an error: W must equal R', correct: false, why: `W = R only holds for non-preemptive schedules, and SRTF is preemptive.` },
        { text: 'P1 arrived late', correct: false, why: `P1 arrived at 0 and ran right away (R = 0).` },
        { text: 'P1 was preempted and spent 12 units in the ready queue after it first started', correct: true, why: `Right. W = T − B = 19 − 7 = 12 counts every gap. P1 got preempted at t = 2 and waited until t = 14.` },
        { text: 'P1 had the highest priority', correct: false, why: `SRTF doesn't care about priorities; it compares remaining times.` },
      ],
    },
    {
      id: 'ch06-q3',
      question: `With exponential averaging, α = 0.5 and the current prediction τ<sub>n</sub> = 8, the process's last burst was 4. What's τ<sub>n+1</sub>?`,
      choices: [
        { text: '4', correct: false, why: `That's how α = 1 behaves (only the last burst counts).` },
        { text: '8', correct: false, why: `That's how α = 0 behaves (history only, never updated).` },
        { text: '12', correct: false, why: `12 is the sum 4 + 8, not the weighted average.` },
        { text: '6', correct: true, why: `Right. τ<sub>n+1</sub> = 0.5·4 + 0.5·8 = 2 + 4 = 6.` },
      ],
    },
    {
      id: 'ch06-q4',
      question: `What happens to Round Robin once the quantum q is bigger than every CPU burst?`,
      choices: [
        { text: 'It becomes SJF', correct: false, why: `RR never looks at burst lengths, so it can't turn into SJF. It sticks to queue (arrival) order.` },
        { text: 'It becomes FCFS: no process is ever preempted', correct: true, why: `Right. Every burst finishes within one quantum, so processes just run in queue order. In the quantum table, q = 7 and q = 10 match FCFS exactly (9.6 / 5.8 / 5.8).` },
        { text: 'Response time improves', correct: false, why: `It's the opposite: a bigger q means later processes wait longer for their first turn (avg response goes from 1.2 at q = 1 up to 5.8 at q = 7).` },
        { text: 'The number of context switches increases', correct: false, why: `Fewer preemptions means fewer switches; dispatches drop from 18 (q = 1) to 5 (q = 7).` },
      ],
    },
    {
      id: 'ch06-q5',
      question: `In RR, every process uses its full quantum q = 9 ms, and each context switch costs 1 ms. What fraction of CPU time goes to useful work?`,
      choices: [
        { text: '90%', correct: true, why: `Right. Each cycle is 9 ms of work + 1 ms of switching: 9/10 = 90%.` },
        { text: '89%', correct: false, why: `That's 8 divided by 9. The cycle length is q + switch = 10 ms, and 9 ms of that is useful.` },
        { text: '100%', correct: false, why: `That's only true if switching were free (the default exam assumption, but this problem gives you a 1 ms cost).` },
        { text: '50%', correct: false, why: `50% is what you'd get with q = 1 ms and a 1 ms switch, like in Practice 7.` },
      ],
    },
    {
      id: 'ch06-q6',
      question: `Why is SJF provably optimal for average waiting time among non-preemptive algorithms?`,
      choices: [
        { text: 'Because short jobs are usually interactive', correct: false, why: `The proof is pure arithmetic; it doesn't care what kind of jobs happen to be short.` },
        { text: 'Because it has the fewest context switches', correct: false, why: `All non-preemptive algorithms have the same number of dispatches (one per process), e.g. 5 on the common set.` },
        { text: `Because moving a short job ahead of a long one cuts the short job's wait by more than it adds to the long one's`, correct: true, why: `Right. Whoever goes second waits out the first job's whole burst. Putting the short job first means the "extra" wait you add is short, so every swap toward short-first lowers the total.` },
        { text: 'Because it never starves anyone', correct: false, why: `SJF can starve long jobs. Having the best average wait and being fair are two different properties.` },
      ],
    },
    {
      id: 'ch06-q7',
      question: `Under this guide's RR convention, P1's quantum runs out at t = 4, the same instant P3 arrives. The queue before was [P2]. What's the queue afterwards?`,
      choices: [
        { text: '[P2, P1, P3]', correct: false, why: `That puts the preempted process ahead of the arrival that came in at the same moment, which is the opposite of rule 4.` },
        { text: '[P2, P3, P1]', correct: true, why: `Right. Rule 4: when an arrival lines up with a quantum expiry, the new arrival goes in first and the preempted process goes behind it.` },
        { text: '[P3, P2, P1]', correct: false, why: `A new arrival joins the tail of the queue. It doesn't cut ahead of P2, who was already waiting.` },
        { text: '[P1, P2, P3]', correct: false, why: `In RR a preempted process always goes to the back, never the front.` },
      ],
    },
    {
      id: 'ch06-q8',
      question: `What problem does aging solve, and which algorithms need it?`,
      choices: [
        { text: 'The convoy effect, in FCFS', correct: false, why: `Convoys are about long waits behind a long job, and every FCFS job does eventually run. Aging is for jobs that might never run.` },
        { text: 'High context-switch overhead, in RR', correct: false, why: `The quantum size controls overhead, not aging.` },
        { text: 'Inaccurate burst predictions, in SJF', correct: false, why: `Prediction accuracy is handled by the exponential average and how you pick α.` },
        { text: 'Starvation, in priority-based schemes such as priority scheduling, SJF/SRTF and MLFQ', correct: true, why: `Right. Aging slowly improves the priority of processes that have waited a long time (or boosts them back to the top queue in MLFQ), so every process eventually gets to run.` },
      ],
    },
    {
      id: 'ch06-q9',
      question: `In an MLFQ, what does a process have to do to get demoted to a lower queue?`,
      choices: [
        { text: 'Use up its whole quantum without blocking', correct: true, why: `Right. Burning the full quantum is the sign of a CPU-bound job. Processes that block early (the interactive ones) stay up in the high queues.` },
        { text: 'Wait a long time in the ready queue', correct: false, why: `Waiting a long time does the opposite: aging promotes (boosts) those processes.` },
        { text: 'Perform I/O', correct: false, why: `Blocking for I/O before the quantum runs out keeps a process right where it is; that's how interactive jobs hang on to high priority.` },
        { text: 'Arrive after the other processes', correct: false, why: `Every new process enters the top queue, Q0, no matter when it arrives.` },
      ],
    },
    {
      id: 'ch06-q10',
      question: `A CPU is busy from 0 to 14 and from 15 to 17, and idle from 14 to 15. What's the CPU utilization over [0, 17]?`,
      choices: [
        { text: '100%', correct: false, why: `You have to count the idle slice 14 to 15. Utilization is below 100% any time there's an idle gap.` },
        { text: '≈ 94.1%', correct: true, why: `Right. Busy 16 / total 17 ≈ 0.941. This is the situation in Practice 6, where P5 arrives at 15 after the others are done.` },
        { text: '≈ 82.4%', correct: false, why: `That's 14/17, which leaves out the busy slice 15 to 17.` },
        { text: '16%', correct: false, why: `Utilization is a fraction of total time, 16/17, not the busy time itself.` },
      ],
    },
    {
      id: 'ch06-q11',
      question: `Why does Linux keep a separate run queue per core and try to keep a thread on the same core (processor affinity)?`,
      choices: [
        { text: 'Because a thread can only ever run on the core where it was created', correct: false, why: `Threads can migrate; load balancing does exactly that when the cores are unevenly loaded.` },
        { text: `Because the thread's data is still in that core's cache, so it runs faster there`, correct: true, why: `Right. Moving a thread to another core means its working set has to be reloaded into a cold cache. Affinity keeps the cache warm, and load balancing trades that off against idle cores.` },
        { text: 'Because real-time tasks require it', correct: false, why: `Affinity is a general performance trick, not a real-time requirement.` },
        { text: 'Because CFS cannot compare virtual runtimes across cores', correct: false, why: `CFS's rule (run the smallest virtual runtime) applies within a run queue. Affinity is about caches, not about CFS.` },
      ],
    },
    {
      id: 'ch06-q12',
      question: `Rate-monotonic scheduling gives task A (period 20 ms) and task B (period 50 ms) fixed priorities. Which one gets the higher priority?`,
      choices: [
        { text: 'B, because its period is longer', correct: false, why: `Rate-monotonic works the other way: higher rate (shorter period) means higher priority.` },
        { text: 'Whichever has the earlier next deadline', correct: false, why: `That's earliest-deadline-first, which uses dynamic priorities. Rate-monotonic priorities are fixed.` },
        { text: 'A, because a shorter period gets a higher fixed priority', correct: true, why: `Right. A has to run every 20 ms, more often than B, so rate-monotonic gives it the higher fixed priority.` },
        { text: 'They share the CPU equally', correct: false, why: `That's fair-share scheduling, like CFS with equal weights, not rate-monotonic.` },
      ],
    },
  ],

  practice: [
    {
      id: 'ch06-p1',
      level: 'Easy',
      prompt: `A process arrives at t = 3, has a burst of 5, first runs at t = 6 and finishes at t = 14. Find its turnaround, waiting and response times.`,
      answer: `T = 14 − 3 = 11. W = 11 − 5 = 6. R = 6 − 3 = 3. (Since W &gt; R, you know the process got preempted at least once.)`,
    },
    {
      id: 'ch06-p2',
      level: 'Easy',
      prompt: `Three processes all arrive at t = 0 with bursts P1 = 24, P2 = 3, P3 = 3, in that order. Draw the FCFS chart and find the average waiting time. Then redo it with the long job last: P1 = 3, P2 = 3, P3 = 24. What does the difference show?`,
      answer: `Order 24, 3, 3: ${ganttText(PG.p2a)}<br> The waits are 0, 24 and 27, so the average is 51/3 = 17.<br> With the long job last (3, 3, 24): ${ganttText(PG.p2b)}<br> The waits are 0, 3 and 6, so the average is 9/3 = 3.<br> Same jobs, but the wait is more than 5× longer when the long job goes first. That's the <b>convoy effect</b>, and it's why SJF is optimal.`,
    },
    {
      id: 'ch06-p3',
      level: 'Medium',
      prompt: `For this set, draw the Gantt charts and work out the average waiting and turnaround times under (a) FCFS and (b) non-preemptive SJF.<br> <ul><li>P1: arrival 0, burst 6</li><li>P2: arrival 1, burst 3</li><li>P3: arrival 2, burst 8</li><li>P4: arrival 3, burst 2</li><li>P5: arrival 5, burst 4</li></ul>`,
      answer: `<b>(a) FCFS</b><br>${ganttText(PG.p3a)}${metricsText(PM.p3a)}<br><br> <b>(b) SJF.</b> At t = 6 the ready bursts are P2 = 3, P3 = 8, P4 = 2 and P5 = 4, so P4 goes. At t = 8, P2 (3) runs. At t = 11, P5 (4) runs, and P3 (8) goes last.<br> ${ganttText(PG.p3b)}${metricsText(PM.p3b)}`,
    },
    {
      id: 'ch06-p4',
      level: 'Medium',
      prompt: `Same set as Problem 3, but schedule it with SRTF. Give the chart and all four metrics for each process.`,
      answer: `At t = 1, P2 (3) beats P1's remaining 5, so it preempts. At t = 2, P3 (8) doesn't preempt. At t = 3, P4 (2) isn't shorter than P2's remaining 1. At t = 4, P2 finishes and P4 (2) is the shortest. At t = 5, P5 (4) shows up but doesn't beat P4's remaining 1. At t = 6 the ready jobs are P1 = 5, P3 = 8 and P5 = 4, so P5 runs. At t = 10, P1 (5) runs, then P3.<br> ${ganttText(PG.p4)}${metricsText(PM.p4)}`,
    },
    {
      id: 'ch06-p5',
      level: 'Medium',
      prompt: `Same set as Problem 3, but schedule it with Round Robin, q = 3. Show the ready queue after every slice.`,
      answer: `Here's the ready queue after each slice (front first): <ul><li>After P1 runs 0 to 3: [P2, P3, P4, P1]</li> <li>After P2 runs 3 to 6 (done): [P3, P4, P1, P5]</li> <li>After P3 runs 6 to 9: [P4, P1, P5, P3]</li> <li>After P4 runs 9 to 11 (done): [P1, P5, P3]</li> <li>After P1 runs 11 to 14 (done): [P5, P3]</li> <li>After P5 runs 14 to 17: [P3, P5]</li> <li>After P3 runs 17 to 20: [P5, P3]</li> <li>After P5 runs 20 to 21 (done): [P3]</li> <li>Then P3 runs 21 to 23 (done).</li></ul> ${ganttText(PG.p5)}${metricsText(PM.p5)}`,
    },
    {
      id: 'ch06-p6',
      level: 'Medium',
      prompt: `For this set (lower number = higher priority), schedule it with (a) non-preemptive priority and (b) preemptive priority. Point out any idle time and give the CPU utilization over [0, 17].<br> <ul><li>P1: arrival 0, burst 5, priority 3</li><li>P2: arrival 1, burst 3, priority 1</li><li>P3: arrival 2, burst 2, priority 4</li><li>P4: arrival 4, burst 4, priority 2</li><li>P5: arrival 15, burst 2, priority 1</li></ul>`,
      answer: `<b>(a) Non-preemptive priority.</b> P1 runs 0 to 5. At t = 5 the ready set is P2 (1), P3 (4) and P4 (2), so P2 runs, then P4, then P3. The CPU sits idle 14 to 15 until P5 arrives.<br> ${ganttText(PG.p6a)}${metricsText(PM.p6a)}<br><br> <b>(b) Preemptive priority.</b> At t = 1, P2 (1) preempts P1 (3). At t = 4, P2 finishes, and P4 (2), which arrives right then, beats P1 (3) and P3 (4). P1 picks back up at 8, and P3 runs at 12. Idle 14 to 15, then P5.<br> ${ganttText(PG.p6b)}${metricsText(PM.p6b)}<br><br> CPU utilization over [0, 17] in both cases = busy 16 / total 17 ≈ 94.1%.`,
    },
    {
      id: 'ch06-p7',
      level: 'Medium',
      prompt: `In Round Robin, the quantum is 4 ms and a context switch costs 1 ms. If every process uses its full quantum, what fraction of CPU time is useful work? What about q = 1 ms? Use the result to explain why q has to be large compared with the switch time.`,
      answer: `Each cycle is 4 ms of work + 1 ms of switching, so useful = 4/5 = 80%. With q = 1: 1/(1 + 1) = 50%, so half the CPU gets wasted on switching. The quantum has to be large compared with the switch cost, or overhead takes over. But it should still be small enough to keep response time good.`,
    },
    {
      id: 'ch06-p8',
      level: 'Medium',
      prompt: `Use exponential averaging with α = 0.5 and a starting guess τ<sub>0</sub> = 10 to predict the next burst after observed bursts of 6, 4 and 6.`,
      answer: `τ<sub>1</sub> = 0.5·6 + 0.5·10 = 8. τ<sub>2</sub> = 0.5·4 + 0.5·8 = 6. τ<sub>3</sub> = 0.5·6 + 0.5·6 = 6. So the predicted next burst is <b>6</b>.`,
    },
    {
      id: 'ch06-p9',
      level: 'Exam',
      prompt: `Schedule this set with an MLFQ: Q0 is RR with q = 2, Q1 is RR with q = 4, and Q2 is FCFS. New jobs enter Q0, and a job that uses its full quantum gets demoted. Give the chart, the completion times and the average waiting time.<br> <ul><li>P1: arrival 0, burst 10</li><li>P2: arrival 2, burst 3</li><li>P3: arrival 4, burst 6</li></ul>`,
      answer: `<ul><li>0 to 2: P1 uses its Q0 quantum and gets demoted to Q1 (8 left).</li> <li>2 to 4: P2 gets demoted to Q1 (1 left).</li> <li>4 to 6: P3 gets demoted to Q1 (4 left). Q1 = [P1, P2, P3].</li> <li>6 to 10: P1 uses its Q1 quantum and gets demoted to Q2 (4 left).</li> <li>10 to 11: P2 finishes.</li> <li>11 to 15: P3 finishes (its last 4 units fill the quantum exactly).</li> <li>15 to 19: P1 runs in Q2 and finishes.</li></ul> ${ganttText(PG.p9)}${metricsText(PM.p9)}`,
    },
    {
      id: 'ch06-p10',
      level: 'Exam',
      prompt: `For this set, work out the average waiting time under FCFS, SJF, SRTF and RR (q = 2), and rank the algorithms.<br> <ul><li>P1: arrival 0, burst 3</li><li>P2: arrival 2, burst 6</li><li>P3: arrival 4, burst 4</li><li>P4: arrival 6, burst 5</li><li>P5: arrival 8, burst 2</li></ul>`,
      answer: `<b>FCFS:</b> ${ganttText(PG.p10fcfs)}<br> <b>SJF:</b> at t = 3 only P2 is ready, so it runs to 9. At 9, P5 (2) &lt; P3 (4) &lt; P4 (5).<br>${ganttText(PG.p10sjf)}<br> <b>SRTF:</b> at t = 4, P3 (4) beats P2's remaining 5. At t = 8, P3 finishes, and P5 (2) arrives and is the shortest. Then P2 (5) runs, then P4 (5), since the tie goes to the earlier arrival, P2.<br>${ganttText(PG.p10srtf)}<br> <b>RR, q = 2:</b> ${ganttText(PG.p10rr)}<br><br> Average waiting times: FCFS = 23/5 = 4.6, SJF = 18/5 = 3.6, SRTF = 16/5 = 3.2, RR(2) = 30/5 = 6.0.<br> <b>Ranking (best first): SRTF &lt; SJF &lt; FCFS &lt; RR.</b> RR has the worst waiting time but the best average response time (1.8).<br><br> Here's the full table for SRTF, the winner:${metricsText(PM.p10srtf)}<br> Per-process waits for the others: FCFS 0, 1, 5, 7, 10; SJF 0, 1, 7, 9, 1; RR 2, 9, 5, 9, 5.`,
    },
  ],
};
