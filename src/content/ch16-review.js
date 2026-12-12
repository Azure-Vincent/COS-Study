// Chapter 16: Cheat sheet and mixed practice

const mixedSet = [
  { id: 'P1', arrival: 0, burst: 5, priority: 2 },
  { id: 'P2', arrival: 1, burst: 2, priority: 1 },
  { id: 'P3', arrival: 3, burst: 6, priority: 3 },
  { id: 'P4', arrival: 4, burst: 3, priority: 1 },
];

const mixedSetTable = {
  type: 'table',
  caption: 'Process set for Problems 1, 5 and 9',
  headers: ['Process', 'Arrival time', 'CPU burst', 'Priority (1 = highest)'],
  rows: [
    ['P1', '0', '5', '2'],
    ['P2', '1', '2', '1'],
    ['P3', '3', '6', '3'],
    ['P4', '4', '3', '1'],
  ],
};

const forkLoop = `for (int i = 0; i < 2; i++) {
    fork();
    printf("-\\n");
}`;

const semDeadlock = `/* Semaphores S = 1, Q = 1 */

/* P0 */                 /* P1 */
wait(S);                 wait(Q);
wait(Q);                 wait(S);
/* ... */                /* ... */
signal(S);               signal(Q);
signal(Q);               signal(S);`;

// Page table for Problem 4: only page 10 is resident (frame 7).
const m4PageTable = [null, null, null, null, null, null, null, null, null, null, 7, null, null, null, null, null];

export default {
  id: 'ch16',
  number: 16,
  slug: 'review-cheat-sheet',
  title: 'Cheat sheet and mixed practice',
  unit: 'Review',
  summary: 'Every formula and algorithm from the course on one page, the invariants any correct answer has to satisfy, and a mixed problem set with simulators so you can check your work.',
  bigIdea: `<p>Nearly every number-crunching problem in this course comes from a short list of <b>formulas</b> (turnaround, waiting, EAT, page/offset split, Amdahl, inode size…) and a short list of <b>algorithms</b> (CPU scheduling, page replacement, Banker's, disk scheduling). Each algorithm is a fixed procedure. Once you apply its rule and its tie-breaking convention step by step, there's only one answer it can give.</p>
<p>This chapter puts all of them in one place. It also lists the <b>invariants</b> every correct answer satisfies, so you can tell a slip from a right answer. It finishes with a <b>mixed set</b> of twelve problems, each a different type, and each one followed by a simulator that's already loaded with that problem's data.</p>`,
  objectives: [
    'Remember and use the course formulas: scheduling metrics, exponential averaging, Amdahl\'s law, paging, EAT, frame allocation, disk latency, inode size and bitmap size.',
    'Compare the CPU-scheduling, page-replacement and disk-scheduling algorithms by their rule, what they\'re good at and where they fall down.',
    'Sum up the main facts about mutexes, semaphores, condition variables, the bounded buffer and the deadlock conditions.',
    'Check a worked answer against invariants like "Gantt length = Σ bursts + idle" and "final Work = total resources".',
    'Solve a mixed set of problems on scheduling, memory, deadlock, disks, synchronization, threads and file systems.',
  ],
  sections: [
    {
      id: 'ch16-formulas',
      number: '16.1',
      title: 'Formula sheet',
      blocks: [
        { type: 'table', caption: 'Formula sheet', headers: ['Quantity', 'Formula', 'What it means'], rows: [
          ['Turnaround time', 'T = completion − arrival', 'Total time in the system, from arrival to finish.'],
          ['Waiting time', 'W = T − burst (total time in the ready queue)', 'Turnaround minus the time actually spent running.'],
          ['Response time', 'R = first time on CPU − arrival', 'How long until the process first gets the CPU.'],
          ['CPU utilization; throughput', 'busy time / total time; jobs completed / time', 'Fraction of time the CPU is busy; completion rate.'],
          ['Exponential average (SJF prediction)', 'τ<sub>n+1</sub> = α·t<sub>n</sub> + (1 − α)·τ<sub>n</sub>', 't<sub>n</sub> = actual length of the last burst, τ<sub>n</sub> = previous prediction; α weights recent history.'],
          ['RR useful-work fraction', 'q / (q + context-switch time)', 'Fraction of CPU time doing real work when every quantum ends in a switch.'],
          ['Amdahl\'s law', 'speedup ≤ 1 / (S + (1 − S)/N); maximum = 1/S', 'S = serial fraction, N = cores. The serial part caps the speedup.'],
          ['Page / offset bits', 'offset bits = log₂(page size); page bits = address bits − offset bits', 'The low bits address bytes within a page; the rest number the page.'],
          ['Page number / offset', 'p = addr div page_size; d = addr mod page_size; phys = f × page_size + d', 'Translation replaces p with the frame f and keeps d.'],
          ['Page-table size', '(# pages) × (entry size) = 2<sup>page bits</sup> × entry size', 'One entry for every possible page in a single-level table.'],
          ['EAT with TLB', 'α(ε + m) + (1 − α)(ε + 2m)  [ε = TLB time, m = memory time]', 'A hit costs one memory access; a miss costs a page-table read plus the access.'],
          ['EAT with page faults', '(1 − p)·m + p·(fault service time)', 'p = page-fault rate; even tiny p dominates because faults take milliseconds.'],
          ['Proportional frame allocation', 'a<sub>i</sub> = (s<sub>i</sub> / S) × m', 's<sub>i</sub> = size of process i, S = Σ s<sub>i</sub>, m = available frames.'],
          ['Rotational latency (average)', '½ × 60 / RPM seconds', 'On average the sector is half a revolution away.'],
          ['Max file size (inode)', '(D + P + P² + P³) × B, where P = B / pointer size and D = number of direct pointers', 'B = block size. Each indirection level multiplies the reachable blocks by P.'],
          ['Bitmap size', 'disk size / block size bits', 'One bit per block.'],
          ['Banker\'s', 'Need = Max − Allocation; pick i with Need<sub>i</sub> ≤ Work; Work += Allocation<sub>i</sub>', 'A process that can finish returns everything it holds.'],
          ['Fork count', 'n unconditional forks in sequence → 2<sup>n</sup> processes', 'Every existing process executes each fork, doubling the count.'],
        ] },
        { type: 'note', title: 'Why EAT with page faults is so touchy', html: 'Say m = 200 ns and a fault takes 8 ms (8,000,000 ns) to service. A fault rate of just p = 0.001 gives 0.999 × 200 + 0.001 × 8,000,000 = 199.8 + 8,000 ≈ 8,200 ns, so memory looks about 40× slower. The fault term swamps everything because servicing a fault takes tens of thousands of times longer than a memory access.' },
        { type: 'widget', name: 'amdahl', props: { parallel: 0.9, cores: 8 }, caption: 'Amdahl\'s law: with 90% of the code parallel, 8 cores give you 1 / (0.1 + 0.9/8) ≈ 4.7×, and no number of cores can ever beat 1/0.1 = 10×. Drag the core count up and watch the curve flatten out toward 1/S.' },
        { type: 'check', question: 'Addresses are 32 bits and pages are 4 KB. How many bits go to the page number, and how many to the offset?', choices: [
          { text: 'Page 12 bits, offset 20 bits', correct: false, why: 'Flipped. The offset has to reach every byte in a page, and log₂(4096) = 12 bits.' },
          { text: 'Page 20 bits, offset 12 bits', correct: true, why: 'Right. offset = log₂(4096) = 12; page = 32 − 12 = 20.' },
          { text: 'Page 22 bits, offset 10 bits', correct: false, why: '10 offset bits only cover 1 KB pages.' },
          { text: 'Page 4 bits, offset 28 bits', correct: false, why: 'The offset comes from the page size, not the "4" in 4 KB: log₂(4 × 1024) = 12.' },
        ] },
        { type: 'check', question: 'A disk spins at 7,200 RPM. What\'s its average rotational latency?', choices: [
          { text: 'About 8.33 ms', correct: false, why: 'That\'s a full revolution (60 / 7200 s). On average the sector is only half a revolution away.' },
          { text: 'About 4.17 ms', correct: true, why: 'Right. ½ × 60 / 7200 s = 0.004167 s ≈ 4.17 ms.' },
          { text: 'About 0.14 ms', correct: false, why: 'That mixes up revolutions per minute and per second, and goes the wrong direction.' },
          { text: '7.2 ms', correct: false, why: 'Rotational latency isn\'t just the RPM number read as milliseconds.' },
        ] },
      ],
    },
    {
      id: 'ch16-algorithms',
      number: '16.2',
      title: 'Algorithm summary tables',
      blocks: [
        { type: 'table', caption: 'CPU scheduling at a glance', headers: ['Algorithm', 'Preemptive?', 'Picks', 'Strength', 'Weakness'], rows: [
          ['FCFS', 'No', 'earliest arrival', 'simple, no starvation', 'convoy effect; poor average wait'],
          ['SJF', 'No', 'shortest burst', 'optimal average wait (non-preemptive)', 'needs burst prediction; starvation'],
          ['SRTF', 'Yes', 'shortest remaining', 'optimal average wait overall', 'starvation; more switches'],
          ['Priority', 'Either', 'best (lowest) number', 'expresses importance', 'starvation, fixed by aging'],
          ['Round Robin', 'Yes', 'head of the queue, for one quantum', 'good response time, fair', 'higher turnaround; q trade-off'],
          ['MLQ', 'Yes (between queues)', 'highest non-empty queue', 'different policy per class', 'rigid; low queues starve'],
          ['MLFQ', 'Yes', 'highest queue; demote CPU hogs', 'learns behavior; great response', 'many parameters; needs aging'],
        ] },
        { type: 'widget', name: 'scheduler', props: { algorithm: 'FCFS', compare: true }, caption: 'The guide\'s usual process set P1 to P5 run under every algorithm, side by side. Line up the average waiting and response columns against the "Strength" and "Weakness" entries above: SRTF should win on waiting, and RR on response.' },
        { type: 'table', caption: 'Page replacement at a glance', headers: ['Algorithm', 'Evicts', 'Notes'], rows: [
          ['FIFO', 'the page loaded longest ago', 'simple; Belady\'s anomaly possible'],
          ['OPT', 'the page used furthest in the future', 'minimum faults; not implementable; a benchmark'],
          ['LRU', 'the page used longest ago', 'stack algorithm (no anomaly); costly to implement exactly'],
          ['Clock (second chance)', 'the first page with reference bit 0 at the hand', 'LRU approximation; behaves as FIFO when all bits are 1'],
        ] },
        { type: 'table', caption: 'Disk scheduling at a glance', headers: ['Algorithm', 'Rule', 'Note'], rows: [
          ['FCFS', 'arrival order', 'fair but slow'],
          ['SSTF', 'closest request', 'starvation possible'],
          ['SCAN / LOOK', 'sweep, reverse at the edge / at the last request', 'elevator'],
          ['C-SCAN / C-LOOK', 'sweep one way, jump back', 'uniform waiting times'],
        ] },
        { type: 'table', caption: 'Synchronization at a glance', headers: ['Tool', 'Key facts'], rows: [
          ['Mutex / spinlock', 'acquire/release; a spinlock busy-waits (good for short critical sections on multicore)'],
          ['Semaphore', '<code>wait</code>: S−− and block if &lt; 0; <code>signal</code>: S++ and wake one. Binary = lock; counting = N resources; initialized to 0 = ordering'],
          ['Condition variable', '<code>wait</code> releases the lock and sleeps; <code>signal</code> with no waiter is lost; always use a <code>while</code> loop'],
          ['Bounded buffer', 'mutex = 1, empty = N, full = 0; do <code>wait(empty)</code> or <code>wait(full)</code> before <code>wait(mutex)</code>'],
          ['Deadlock conditions', 'mutual exclusion, hold and wait, no preemption, circular wait (all four are needed)'],
        ] },
        { type: 'reveal', prompt: 'Why does a producer have to do <code>wait(empty)</code> <em>before</em> <code>wait(mutex)</code>?', answer: 'Picture the buffer being full. If the producer grabs the mutex first, it then blocks on <code>empty</code> while still holding the mutex. The consumer, the one who\'d free up a slot, needs the mutex to take an item out, so it blocks too. Deadlock. If you wait on the counting semaphore first, a process only takes the mutex when it can actually make progress.' },
        { type: 'check', question: 'Someone writes a condition-variable wait as <code>if (count == 0) wait(&amp;cv, &amp;m);</code>. What can go wrong?', choices: [
          { text: 'Nothing. <code>if</code> and <code>while</code> do the same thing here.', correct: false, why: 'They don\'t. After waking up, the condition might not be true anymore, and <code>if</code> never checks it again.' },
          { text: 'By the time it wakes up, another thread may have already taken the item (or the wake-up was spurious), so the thread carries on with <code>count == 0</code>.', correct: true, why: 'Right. Between the signal and the moment the woken thread gets the lock back, the state can change. A <code>while</code> loop re-tests the condition before moving on.' },
          { text: 'The <code>wait</code> call never releases the mutex.', correct: false, why: 'A condition-variable wait always releases the mutex while it sleeps and grabs it again on waking.' },
          { text: 'A signal sent earlier gets remembered and wakes it right away.', correct: false, why: 'It\'s the opposite: a signal with nobody waiting is lost. Condition variables have no memory, unlike semaphores.' },
        ] },
      ],
    },
    {
      id: 'ch16-invariants',
      number: '16.3',
      title: 'Verification invariants and conventions',
      blocks: [
        { type: 'p', html: 'Every algorithm\'s output has to obey a few simple facts. If a worked answer breaks one of them, there\'s a mistake somewhere, and the broken invariant usually tells you where to look.' },
        { type: 'table', caption: 'Invariants that any correct answer satisfies', headers: ['Problem type', 'Invariant', 'Why it holds'], rows: [
          ['CPU scheduling', 'Gantt chart length = Σ bursts + idle time', 'The CPU is either running some process\'s burst or idle at every instant.'],
          ['CPU scheduling', 'No waiting time is negative; R ≤ W for every process (equal for non-preemptive algorithms)', 'W = T − burst counts all time spent ready; the wait before the first run is part of it.'],
          ['CPU scheduling', 'average turnaround − average waiting = average burst', 'T − W = burst for each process, so the averages differ by the mean burst.'],
          ['Page replacement', 'fault count ≥ number of distinct pages (when frames start empty); OPT ≤ every other algorithm', 'Each distinct page must be loaded at least once; OPT is the minimum by definition.'],
          ['Address translation', 'the offset bits are unchanged: physical and logical addresses agree in their low (offset) bits', 'Translation replaces only the page number with a frame number.'],
          ['Banker\'s algorithm', 'final Work = total resources (Available + Σ Allocation)', 'When every process has finished, all allocated instances have been returned.'],
          ['Frame allocation', 'Σ a<sub>i</sub> = m (before rounding)', 'The proportions s<sub>i</sub>/S add up to 1.'],
          ['Disk scheduling', 'total head movement = the sum of the legs', 'Each leg is |next − current|; the total is just their sum.'],
        ] },
        { type: 'definitions', title: 'Conventions this guide uses everywhere', items: [
          { term: 'Priority direction', html: 'Lower number = higher priority. (Windows is the odd one out: there, higher numbers win.)' },
          { term: 'RR queue order', html: 'If a new process arrives at the same instant another one gets preempted, the new arrival goes into the Round Robin ready queue <b>before</b> the preempted one.' },
          { term: 'SRTF / preemptive ties', html: 'A process that just arrived only preempts if its remaining time (or priority) is <b>strictly</b> better. On a tie, the running process keeps going.' },
          { term: 'C-SCAN return seek', html: 'When C-SCAN jumps from one end of the disk back to the other, that jump counts toward total head movement (and so does C-LOOK\'s jump back to the lowest request).' },
        ] },
        { type: 'check', question: 'Four processes have bursts of 5, 3, 8 and 4, and the CPU sits idle for 2 time units in total. The schedule starts at time 0. When does the Gantt chart end?', choices: [
          { text: '20', correct: false, why: 'That\'s just Σ bursts. The idle time takes up room on the timeline too.' },
          { text: '18', correct: false, why: 'You add idle time, you don\'t subtract it. The CPU spends that time doing nothing, but the clock still runs.' },
          { text: '22', correct: true, why: 'Right. Gantt length = Σ bursts + idle = (5 + 3 + 8 + 4) + 2 = 22.' },
          { text: 'It depends on the algorithm.', correct: false, why: 'The order changes, but the total length doesn\'t (as long as the idle time is the same): every unit is either a burst unit or idle.' },
        ] },
      ],
    },
    {
      id: 'ch16-mixed',
      number: '16.4',
      title: 'Mixed practice set',
      blocks: [
        { type: 'p', html: 'Twelve problems, each a different type. Do each one on paper first, then use the simulator right after it to check your answer step by step. Full worked solutions are in the Practice tab (M1 to M12).' },
        { type: 'heading', text: 'Problem 1 (Scheduling): SRTF' },
        { type: 'p', html: 'For this set, find the average waiting time under <b>SRTF</b>.' },
        mixedSetTable,
        { type: 'widget', name: 'scheduler', props: { algorithm: 'SRTF', processes: mixedSet }, caption: 'Check your Gantt chart. Step to t = 4: P4 shows up with 3 units, and P1 also has exactly 3 left. Watch how the tie gets broken (no preemption on a tie).' },
        { type: 'reveal', prompt: 'Answer to Problem 1', answer: 'Gantt: P1 from 0 to 1, P2 from 1 to 3, P1 from 3 to 7, P4 from 7 to 10, P3 from 10 to 16. Average waiting = 12/4 = <b>3</b> (turnaround 7, response 2.5).' },
        { type: 'heading', text: 'Problem 2 (Virtual memory): LRU, FIFO and OPT' },
        { type: 'p', html: 'Take the reference string 0, 1, 2, 0, 3, 0, 4, 2, 3, 0 with 3 frames, and count the faults for LRU, FIFO and OPT.' },
        { type: 'widget', name: 'pageReplacement', props: { algorithm: 'LRU', frames: 3, refs: [0, 1, 2, 0, 3, 0, 4, 2, 3, 0] }, caption: 'Starts on LRU. Switch to FIFO and OPT to check the other two counts, and try CLOCK to see how the approximation stacks up.' },
        { type: 'reveal', prompt: 'Answer to Problem 2', answer: 'LRU = <b>8</b>, FIFO = <b>9</b>, OPT = <b>6</b> faults.' },
        { type: 'heading', text: 'Problem 3 (Deadlock): Banker\'s safety' },
        { type: 'p', html: 'There are two resource types, with 6 and 4 instances in total. Allocation: P0 (1,1), P1 (2,1), P2 (1,1). Max: P0 (3,2), P1 (4,2), P2 (2,3). Is the state safe?' },
        { type: 'widget', name: 'bankers', props: { resources: ['A', 'B'], available: [2, 1], max: [[3, 2], [4, 2], [2, 3]], allocation: [[1, 1], [2, 1], [1, 1]] }, caption: 'Available is already set to (6 − 4, 4 − 3) = (2, 1). Step through the safety algorithm and watch the Work vector land on the totals (6, 4) at the end.' },
        { type: 'reveal', prompt: 'Answer to Problem 3', answer: 'Safe, with the sequence &lt;P0, P1, P2&gt;. (P2 can\'t go first: it needs 2 of B and only 1 is free.)' },
        { type: 'heading', text: 'Problem 4 (Memory): page/offset split' },
        { type: 'p', html: 'Addresses are 32 bits and pages are 8 KB. Split <code>0x00015A3C</code> into a page number and an offset. If that page lives in frame 7, what\'s the physical address?' },
        { type: 'widget', name: 'addressTranslation', props: { pageSize: 8192, addressBits: 32, pageTable: m4PageTable, address: 88636 }, caption: 'The logical address 0x00015A3C = 88,636 is already loaded, with page 10 mapped to frame 7 (every other page is invalid). Compare the binary split with your 19-bit page / 13-bit offset.' },
        { type: 'reveal', prompt: 'Answer to Problem 4', answer: 'Page = <b>10</b>, offset = <b>6,716</b>; physical = 7 × 8192 + 6716 = <b>64,060 = 0xFA3C</b>.' },
        { type: 'heading', text: 'Problem 5 (Scheduling): Round Robin, q = 2' },
        { type: 'p', html: 'Same set as Problem 1, but now with <b>Round Robin and q = 2</b>. Give the average waiting and response times.' },
        { type: 'widget', name: 'scheduler', props: { algorithm: 'RR', quantum: 2, processes: mixedSet }, caption: 'Keep an eye on the ready queue at t = 2 and t = 4: new arrivals go into the queue ahead of the process that just got preempted.' },
        { type: 'reveal', prompt: 'Answer to Problem 5', answer: 'Average waiting = 21/4 = <b>5.25</b>; average response = 8/4 = <b>2</b>.' },
        { type: 'heading', text: 'Problem 6 (Processes): fork in a loop' },
        { type: 'p', html: 'How many lines does this print (to a terminal)?' },
        { type: 'code', language: 'c', code: forkLoop },
        { type: 'widget', name: 'forkTree', props: { forks: 2 }, caption: 'The process tree for two forks: you end up with 4 processes. Careful, though: <code>printf</code> is <em>inside</em> the loop here, so count lines per iteration (2 processes print in iteration 0, 4 in iteration 1) instead of one line per final process.' },
        { type: 'reveal', prompt: 'Answer to Problem 6', answer: '<b>6</b> lines: 2 + 4.' },
        { type: 'heading', text: 'Problem 7 (Disk): SSTF, SCAN and C-LOOK' },
        { type: 'p', html: 'The head is at 100 (cylinders 0 to 199, moving up). The queue is 55, 58, 39, 18, 90, 160, 150, 38, 184. Give the total head movement for SSTF, SCAN and C-LOOK.' },
        { type: 'widget', name: 'diskScheduling', props: { algorithm: 'SSTF', head: 100, requests: [55, 58, 39, 18, 90, 160, 150, 38, 184], maxCylinder: 199, direction: 'up' }, caption: 'Starts on SSTF. Switch to SCAN and C-LOOK and compare each list of legs with yours.' },
        { type: 'reveal', prompt: 'Answer to Problem 7', answer: 'SSTF = <b>248</b>, SCAN = <b>280</b>, C-LOOK = <b>322</b>.' },
        { type: 'heading', text: 'Problem 8 (Synchronization): semaphore order' },
        { type: 'p', html: 'Semaphores S = Q = 1. Show how these two processes can deadlock, then fix it.' },
        { type: 'code', language: 'c', code: semDeadlock },
        { type: 'reveal', prompt: 'Answer to Problem 8', answer: 'P0 does <code>wait(S)</code>, there\'s a switch, P1 does <code>wait(Q)</code>, and now each one blocks on the other\'s semaphore: circular wait. Fix: have both acquire in the same order, <code>wait(S); wait(Q);</code>.' },
        { type: 'heading', text: 'Problem 9 (Scheduling): preemptive priority' },
        { type: 'p', html: 'Same set as Problem 1, now with <b>preemptive priority</b> (lower number = higher priority). Give the average waiting time.' },
        { type: 'widget', name: 'scheduler', props: { algorithm: 'PRIORITY_P', processes: mixedSet }, caption: 'Watch t = 1 and t = 4, where a priority-1 arrival kicks P1 (priority 2) off the CPU.' },
        { type: 'reveal', prompt: 'Answer to Problem 9', answer: 'Average waiting = 12/4 = <b>3</b> (average response 1.75).' },
        { type: 'heading', text: 'Problem 10 (Memory): EAT' },
        { type: 'p', html: 'The TLB hit ratio is 90%, a memory access takes 50 ns, and the TLB time is small enough to ignore. What\'s the EAT?' },
        { type: 'widget', name: 'eat', props: { memoryTime: 50, tlbTime: 0, hitRatio: 0.9, levels: 1 }, caption: 'Already set up for the problem. Push the hit ratio to 0.99 to see how much a better TLB gets you.' },
        { type: 'reveal', prompt: 'Answer to Problem 10', answer: 'EAT = 0.9 × 50 + 0.1 × (50 + 50) = <b>55 ns</b>.' },
        { type: 'heading', text: 'Problem 11 (Threads): Amdahl' },
        { type: 'p', html: 'A program is 80% parallel. What\'s its speedup on 4 cores, and what\'s the most it could ever get?' },
        { type: 'widget', name: 'amdahl', props: { parallel: 0.8, cores: 4 }, caption: 'Already set to 80% parallel on 4 cores. Crank up the cores and watch the curve creep toward its ceiling.' },
        { type: 'reveal', prompt: 'Answer to Problem 11', answer: '<b>2.5×</b> on 4 cores, and <b>5×</b> at most.' },
        { type: 'heading', text: 'Problem 12 (File systems): maximum file size' },
        { type: 'p', html: 'Blocks are 8 KB and pointers are 4 bytes. The inode has 12 direct pointers, 1 single indirect and 1 double indirect (no triple). What\'s the maximum file size?' },
        { type: 'widget', name: 'inodeSize', props: { blockSize: 8192, pointerSize: 4, direct: 12, single: 1, double: 1, triple: 0 }, caption: 'Already set up for the problem (triple = 0). Compare its term-by-term breakdown with yours.' },
        { type: 'reveal', prompt: 'Answer to Problem 12', answer: '4,196,364 blocks × 8192 = <b>34,376,613,888 bytes ≈ 32.02 GiB</b>.' },
      ],
    },
  ],
  checkYourself: [
    { q: 'Write down the formulas for turnaround, waiting and response time.', a: 'T = completion − arrival; W = T − burst; R = first time on CPU − arrival.' },
    { q: 'What\'s the EAT with a TLB, if ε is the TLB time, m the memory time and α the hit ratio?', a: 'α(ε + m) + (1 − α)(ε + 2m).' },
    { q: 'What\'s the maximum file size for an inode with D direct pointers plus one single, one double and one triple indirect pointer?', a: '(D + P + P² + P³) × B, where B is the block size and P = B / pointer size.' },
    { q: 'Which page-replacement algorithm can show Belady\'s anomaly, and which ones are guaranteed not to?', a: 'FIFO can. LRU (a stack algorithm) and OPT can\'t.' },
    { q: 'Name the four deadlock conditions.', a: 'Mutual exclusion, hold and wait, no preemption, circular wait. You need all four for a deadlock.' },
    { q: 'Once the Banker\'s safety algorithm has finished every process, what should the Work vector equal?', a: 'The total number of instances of each resource (Available + Σ Allocation).' },
  ],
  quiz: [
    { id: 'ch16-q1', question: 'A single-level page table has 2<sup>20</sup> entries, 4 bytes each. How big is it?', choices: [
      { text: '4 KB', correct: false, why: 'That\'s the size of one 4 KB page, not 2<sup>20</sup> entries.' },
      { text: '1 MB', correct: false, why: 'That counts the entries (2<sup>20</sup>) but forgets each one is 4 bytes.' },
      { text: '4 MB', correct: true, why: 'Right. 2<sup>20</sup> × 4 B = 2<sup>22</sup> B = 4 MB, and that\'s per process. That size is exactly why multi-level tables exist.' },
      { text: '80 bits', correct: false, why: 'Multiplying the exponent (20) by 4 doesn\'t mean anything. Size is entries × entry size.' },
    ] },
    { id: 'ch16-q2', question: 'A memory access takes 200 ns, a page fault takes 8 ms to service, and the fault rate is 0.001. What\'s the effective access time?', choices: [
      { text: 'About 200 ns', correct: false, why: 'That ignores the fault term, which averages 8,000 ns and swamps everything else.' },
      { text: 'About 8.2 μs', correct: true, why: 'Right. 0.999 × 200 + 0.001 × 8,000,000 = 199.8 + 8,000 = 8,199.8 ns ≈ 8.2 μs.' },
      { text: 'About 8 ms', correct: false, why: 'Only 1 access in 1,000 faults, so the fault cost gets weighted by p.' },
      { text: '208 ns', correct: false, why: 'That adds 8, as if milliseconds were nanoseconds. 8 ms = 8,000,000 ns.' },
    ] },
    { id: 'ch16-q3', question: 'SJF prediction with α = 0.5: the previous prediction was 10 and the last burst actually took 6. What\'s the next prediction?', choices: [
      { text: '6', correct: false, why: 'That\'s what α = 1 would give (only the last burst counts).' },
      { text: '10', correct: false, why: 'That\'s α = 0 (history only, ignoring the new measurement).' },
      { text: '16', correct: false, why: 'The formula is a weighted average. You don\'t just add them up.' },
      { text: '8', correct: true, why: 'Right. τ = 0.5 × 6 + 0.5 × 10 = 3 + 5 = 8.' },
    ] },
    { id: 'ch16-q4', question: 'Round Robin uses a 4 ms quantum and a context switch takes 1 ms. If every quantum gets used fully, what fraction of CPU time goes to useful work?', choices: [
      { text: '80%', correct: true, why: 'Right. q / (q + switch) = 4 / 5 = 0.8.' },
      { text: '75%', correct: false, why: 'That\'s (4 − 1)/4. The switch isn\'t carved out of the quantum; it gets tacked on after it.' },
      { text: '20%', correct: false, why: 'That\'s the overhead fraction (1/5), not the useful part.' },
      { text: '25%', correct: false, why: '1/4 compares the switch to the quantum alone, but the full period is q + switch.' },
    ] },
    { id: 'ch16-q5', question: 'A 1 TB (2<sup>40</sup> bytes) disk uses 4 KB blocks. How big is the free-space bitmap?', choices: [
      { text: '256 MB', correct: false, why: 'That\'s 2<sup>28</sup> <em>bytes</em>. The bitmap uses one <em>bit</em> per block, so you still need to divide by 8.' },
      { text: '32 MB', correct: true, why: 'Right. 2<sup>40</sup> / 2<sup>12</sup> = 2<sup>28</sup> blocks → 2<sup>28</sup> bits = 2<sup>25</sup> bytes = 32 MB.' },
      { text: '4 KB', correct: false, why: 'One block can\'t hold a bit for each of 2<sup>28</sup> blocks.' },
      { text: '1 GB', correct: false, why: 'Too big by a factor of 32. Redo blocks = disk / block size.' },
    ] },
    { id: 'ch16-q6', question: 'A finished Banker\'s safety trace ends with Work = (9, 5, 7), but the system has 10, 5 and 7 instances of the three resources. What does that tell you?', choices: [
      { text: 'The state is unsafe.', correct: false, why: 'Unsafe shows up as getting stuck with processes that can\'t finish, not as a wrong final Work. If every process finished, Work has to equal the totals.' },
      { text: 'One instance of resource A is gone for good.', correct: false, why: 'Resources don\'t just vanish. The mismatch is in the arithmetic.' },
      { text: 'Nothing. Final Work can be anything.', correct: false, why: 'It can\'t. Once every process has finished, everything they held has been handed back, so Work = Available + Σ Allocation = the totals.' },
      { text: 'There\'s an arithmetic slip somewhere (Available, Need, or one of the additions).', correct: true, why: 'Right. Final Work = total resources is an invariant. A mismatch in A means a mistake in working out Available or in adding some Allocation.' },
    ] },
    { id: 'ch16-q7', question: 'A producer does <code>wait(mutex)</code> and then <code>wait(empty)</code>. What happens when the buffer is full?', choices: [
      { text: 'It blocks on <code>empty</code> while holding the mutex, so no consumer can get in to free a slot. Deadlock.', correct: true, why: 'Right, and that\'s why you wait on the counting semaphore before the mutex.' },
      { text: 'It overwrites the oldest item.', correct: false, why: 'The semaphores prevent overflow, so nothing gets overwritten. The problem is the order of the waits.' },
      { text: 'It spins until a slot opens up. Wastes CPU, but it works.', correct: false, why: 'A semaphore wait blocks. And no slot ever opens up, because the consumer can\'t get the mutex.' },
      { text: 'Nothing. The order of the waits doesn\'t matter.', correct: false, why: 'The order of the <code>wait</code>s does matter (the order of the <code>signal</code>s doesn\'t).' },
    ] },
    { id: 'ch16-q8', question: 'Clock (second chance) finds every page\'s reference bit set to 1. What does it do?', choices: [
      { text: 'It evicts a random page.', correct: false, why: 'Clock is deterministic. It just follows the hand.' },
      { text: 'It clears every bit as it sweeps, comes back around to where it started, and evicts that page, which is exactly what FIFO would pick.', correct: true, why: 'Right. With all bits at 1, every page uses up its second chance and the hand comes back to the first page, so it acts like FIFO.' },
      { text: 'It evicts the most recently used page.', correct: false, why: 'Clock approximates LRU. It never goes out of its way to evict the most recent page.' },
      { text: 'It refuses to evict anything and the fault fails.', correct: false, why: 'It always finds a victim, at worst after one full sweep.' },
    ] },
    { id: 'ch16-q9', question: 'One process runs three unconditional <code>fork()</code> calls in a row. How many processes are there afterward?', choices: [
      { text: '3', correct: false, why: 'That counts the calls, not the processes. Every process that exists runs each later fork.' },
      { text: '4', correct: false, why: 'That\'s 1 + 3, as if only the original process forked.' },
      { text: '6', correct: false, why: 'The count doubles at each fork: 1 → 2 → 4 → 8.' },
      { text: '8', correct: true, why: 'Right. 2<sup>3</sup> = 8, since every fork doubles the number of processes.' },
    ] },
    { id: 'ch16-q10', question: 'A program is 90% parallel. What\'s the most speedup any number of cores could give it?', choices: [
      { text: '90×', correct: false, why: 'The parallel fraction isn\'t a speedup. The limit is 1/S, where S is the serial fraction.' },
      { text: '10×', correct: true, why: 'Right. S = 0.1, so the max is 1 / 0.1 = 10×: the serial 10% always takes its full time.' },
      { text: 'Unlimited', correct: false, why: 'Only if S = 0. Any serial part at all caps the speedup.' },
      { text: '1.9×', correct: false, why: 'That\'s roughly the speedup on 2 cores (1 / (0.1 + 0.45) ≈ 1.8), not the limit.' },
    ] },
    { id: 'ch16-q11', question: 'Two processes of 10 and 127 pages split 62 free frames using proportional allocation. Roughly how many frames does each one get?', choices: [
      { text: '31 and 31', correct: false, why: 'That\'s equal allocation, which ignores how big each process is.' },
      { text: '10 and 52', correct: false, why: 'Proportional allocation doesn\'t hand a process all its pages first.' },
      { text: 'About 4 and about 57', correct: true, why: 'Right. a₁ = 10/137 × 62 ≈ 4.5 and a₂ = 127/137 × 62 ≈ 57.5; round down to whole frames and you get about 4 and 57.' },
      { text: '5 and 62', correct: false, why: 'The allocations have to add up to the 62 frames that are available.' },
    ] },
    { id: 'ch16-q12', question: 'An inode has 12 direct pointers and one single indirect pointer, nothing else. Blocks are 4 KB and pointers are 4 bytes. What\'s the maximum file size?', choices: [
      { text: '48 KB', correct: false, why: 'That only counts the 12 direct blocks and forgets about the single indirect block.' },
      { text: '4 MB exactly', correct: false, why: 'That only counts the 1024 blocks behind the single indirect pointer and forgets the 12 direct ones.' },
      { text: '4 GB', correct: false, why: 'You\'d need a double indirect pointer for that (1024² blocks).' },
      { text: '(12 + 1024) × 4096 = 4,243,456 bytes (about 4.05 MB)', correct: true, why: 'Right. P = 4096 / 4 = 1024 pointers per block, so you get 12 + 1024 = 1036 blocks of 4096 bytes.' },
    ] },
  ],
  practice: [
    { id: 'ch16-p1', level: 'Exam', prompt: '<b>M1 (Scheduling).</b> For this set, find the average waiting time under SRTF.<br>P1: arrival 0, burst 5, priority 2. P2: arrival 1, burst 2, priority 1. P3: arrival 3, burst 6, priority 3. P4: arrival 4, burst 3, priority 1. (Priority 1 = highest.)', answer: `At t = 1, P2 (2) preempts P1 (4 left). At t = 3, P2 finishes, and P1 (4 left) beats P3 (6). At t = 4, P4 shows up with 3, and P1 also has exactly 3 left. That's a tie, so there's no preemption (strict rule), and P1 finishes at 7. Then P4 (3) goes before P3 (6).
<pre>| P1 | P2 |   P1    |  P4   |     P3      |
0    1    3         7      10            16</pre>
<pre>Process  Arrival  Burst  Completion  Turnaround   Waiting      Response
                                     = C − A      = T − B      = first run − A
P1       0        5      7           7 − 0 = 7    7 − 5 = 2    0
P2       1        2      3           3 − 1 = 2    2 − 2 = 0    0
P3       3        6      16          16 − 3 = 13  13 − 6 = 7   7
P4       4        3      10          10 − 4 = 6   6 − 3 = 3    3
Average                              28/4 = 7     12/4 = 3     10/4 = 2.5</pre>
So the average waiting time is <b>3</b>.` },
    { id: 'ch16-p2', level: 'Exam', prompt: '<b>M2 (Virtual memory).</b> Take the reference string 0, 1, 2, 0, 3, 0, 4, 2, 3, 0 with 3 frames, and count the faults for LRU, FIFO and OPT.', answer: `LRU:
<pre>Ref     0  1  2  0  3  0  4  2  3  0
F0      0  0  0  0  0  0  0  0  3  3
F1         1  1  1  3  3  3  2  2  2
F2            2  2  2  2  4  4  4  0
Fault?  F  F  F  ·  F  ·  F  F  F  F</pre>
FIFO:
<pre>Ref     0  1  2  0  3  0  4  2  3  0
F0      0  0  0  0  3  3  3  2  2  2
F1         1  1  1  1  0  0  0  3  3
F2            2  2  2  2  4  4  4  0
Fault?  F  F  F  ·  F  F  F  F  F  F</pre>
OPT:
<pre>Ref     0  1  2  0  3  0  4  2  3  0
F0      0  0  0  0  0  0  4  4  4  4
F1         1  1  1  3  3  3  3  3  3
F2            2  2  2  2  2  2  2  0
Fault?  F  F  F  ·  F  ·  F  ·  ·  F</pre>
That gives LRU = <b>8</b>, FIFO = <b>9</b>, OPT = <b>6</b>.` },
    { id: 'ch16-p3', level: 'Exam', prompt: '<b>M3 (Deadlock).</b> There are two resource types, with 6 and 4 instances in total. Allocation: P0 (1,1), P1 (2,1), P2 (1,1). Max: P0 (3,2), P1 (4,2), P2 (2,3). Is the state safe?', answer: `First, Available = (6 − 4, 4 − 3) = (2, 1). Need: P0 (2,1), P1 (2,1), P2 (1,2).
<pre>Step  Work before  Pick (Need ≤ Work)  Need   + Allocation  Work after
1     (2 1)        P0                  (2 1)  (1 1)         (3 2)
2     (3 2)        P1                  (2 1)  (2 1)         (5 3)
3     (5 3)        P2                  (1 2)  (1 1)         (6 4)</pre>
<b>Safe</b>: &lt;P0, P1, P2&gt;. (P2 can't go first, because it needs 2 of B and only 1 is free.) The final Work (6, 4) matches the totals, just like it has to.` },
    { id: 'ch16-p4', level: 'Medium', prompt: '<b>M4 (Memory).</b> Addresses are 32 bits and pages are 8 KB. Split <code>0x00015A3C</code> into a page number and an offset. If that page lives in frame 7, what\'s the physical address?', answer: '8 KB = 2<sup>13</sup>, so the offset gets 13 bits and the page number gets the other 19. 0x15A3C = 88,636. Page = 88,636 div 8192 = <b>10</b>, and the offset = 88,636 − 81,920 = <b>6,716</b>. Physical = 7 × 8192 + 6716 = 57,344 + 6,716 = <b>64,060 = 0xFA3C</b>. (Sanity check: the low 13 bits, 0x1A3C = 6,716, are the same in both addresses.)' },
    { id: 'ch16-p5', level: 'Exam', prompt: '<b>M5 (Scheduling).</b> Same set as M1, but with Round Robin and q = 2. Give the average waiting and response times.', answer: `<pre>| P1 | P2 | P1 | P3 | P4 | P1 | P3 | P4 | P3 |
0    2    4    6    8    10   11   13   14   16</pre>
<pre>Process  Arrival  Burst  Completion  Turnaround    Waiting       Response
                                     = C − A       = T − B       = first run − A
P1       0        5      11          11 − 0 = 11   11 − 5 = 6    0
P2       1        2      4           4 − 1 = 3     3 − 2 = 1     1
P3       3        6      16          16 − 3 = 13   13 − 6 = 7    3
P4       4        3      14          14 − 4 = 10   10 − 3 = 7    4
Average                              37/4 = 9.25   21/4 = 5.25   8/4 = 2</pre>
Average waiting = <b>5.25</b>, and average response = <b>2</b>. Waiting comes out worse than SRTF, but every job gets started within 2 time units of showing up.` },
    { id: 'ch16-p6', level: 'Easy', prompt: '<b>M6 (Processes).</b> How many lines does this code print (to a terminal)?', code: forkLoop, answer: '<b>6</b> lines. In iteration 0, the fork leaves you with 2 processes, and they print 2 lines. In iteration 1, each of those forks, so now there are 4 processes, and they print 4 lines. 2 + 4 = 6 (checked on a real terminal).' },
    { id: 'ch16-p7', level: 'Exam', prompt: '<b>M7 (Disk).</b> The head is at 100 (cylinders 0 to 199, moving up). The queue is 55, 58, 39, 18, 90, 160, 150, 38, 184. Give the total head movement for SSTF, SCAN and C-LOOK.', answer: '<b>SSTF:</b> 100 → 90 → 58 → 55 → 39 → 38 → 18 → 150 → 160 → 184 = 10 + 32 + 3 + 16 + 1 + 20 + 132 + 10 + 24 = <b>248</b>.<br><b>SCAN (up):</b> 100 → 150 → 160 → 184 → 199 → 90 → 58 → 55 → 39 → 38 → 18 = 50 + 10 + 24 + 15 + 109 + 32 + 3 + 16 + 1 + 20 = <b>280</b>.<br><b>C-LOOK (up):</b> 100 → 150 → 160 → 184 → 18 → 38 → 39 → 55 → 58 → 90 = 50 + 10 + 24 + 166 + 20 + 1 + 16 + 3 + 32 = <b>322</b>.' },
    { id: 'ch16-p8', level: 'Medium', prompt: '<b>M8 (Synchronization).</b> Semaphores S = Q = 1. P0 and P1 run the code below. Show how they can deadlock, then fix it.', code: semDeadlock, answer: 'P0: <code>wait(S)</code> succeeds (S = 0). Context switch. P1: <code>wait(Q)</code> succeeds (Q = 0). P1: <code>wait(S)</code> blocks. P0: <code>wait(Q)</code> blocks. Each one is holding what the other needs, so they both wait forever: a <b>circular wait</b>.<br><b>Fix:</b> make both processes acquire in the same order, <code>wait(S); wait(Q);</code>.' },
    { id: 'ch16-p9', level: 'Exam', prompt: '<b>M9 (Scheduling).</b> Same set as M1, now with preemptive priority (lower number = higher priority). Give the average waiting time.', answer: `At t = 1, P2 (1) preempts P1 (2). At t = 3, P1 picks back up. At t = 4, P4 (1) preempts P1. At t = 7, P1 runs its last 3 units (done at 10). P3 (3) goes last.
<pre>| P1 | P2 | P1 |  P4   |  P1   |     P3      |
0    1    3    4       7      10            16</pre>
<pre>Process  Arrival  Burst  Priority  Completion  Turnaround    Waiting      Response
                                               = C − A       = T − B      = first run − A
P1       0        5      2         10          10 − 0 = 10   10 − 5 = 5   0
P2       1        2      1         3           3 − 1 = 2     2 − 2 = 0    0
P3       3        6      3         16          16 − 3 = 13   13 − 6 = 7   7
P4       4        3      1         7           7 − 4 = 3     3 − 3 = 0    0
Average                                        28/4 = 7      12/4 = 3     7/4 = 1.75</pre>
So the average waiting time is <b>3</b>.` },
    { id: 'ch16-p10', level: 'Easy', prompt: '<b>M10 (Memory).</b> The TLB hit ratio is 90%, a memory access takes 50 ns, and the TLB time is small enough to ignore. What\'s the EAT?', answer: 'EAT = 0.9 × 50 + 0.1 × (50 + 50) = 45 + 10 = <b>55 ns</b>.' },
    { id: 'ch16-p11', level: 'Easy', prompt: '<b>M11 (Threads).</b> A program is 80% parallel. What\'s its speedup on 4 cores, and what\'s the most it could ever get?', answer: '1 / (0.2 + 0.8/4) = 1 / 0.4 = <b>2.5×</b>. The ceiling is 1 / 0.2 = <b>5×</b>.' },
    { id: 'ch16-p12', level: 'Medium', prompt: '<b>M12 (File systems).</b> Blocks are 8 KB and pointers are 4 bytes. The inode has 12 direct pointers, 1 single indirect and 1 double indirect (no triple). What\'s the maximum file size?', answer: 'Pointers per block = 8192 / 4 = 2048. Blocks = 12 + 2048 + 2048² = 12 + 2,048 + 4,194,304 = 4,196,364. Size = 4,196,364 × 8192 = <b>34,376,613,888 bytes ≈ 32.02 GiB</b>.' },
  ],
};
