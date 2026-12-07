// Chapter 8 — Deadlock

const ARROW_DEFS = (id) => `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>`;

const FIG_8_1 = `<svg viewBox="0 0 320 240" width="320" height="240" role="img" aria-label="Resource-allocation graph with a deadlock between P1 and P2">
${ARROW_DEFS('ch08-a1')}
<g fill="none" stroke="currentColor" stroke-width="2">
<rect x="135" y="15" width="50" height="36" rx="3"/>
<rect x="135" y="189" width="50" height="36" rx="3"/>
<circle cx="50" cy="120" r="24"/>
<circle cx="270" cy="120" r="24"/>
</g>
<g fill="currentColor">
<circle cx="160" cy="33" r="4"/>
<circle cx="160" cy="207" r="4"/>
</g>
<g font-size="14" text-anchor="middle" fill="currentColor">
<text x="160" y="12">R1</text>
<text x="160" y="240">R2</text>
<text x="50" y="125">P1</text>
<text x="270" y="125">P2</text>
</g>
<g stroke="currentColor" stroke-width="2" fill="none" marker-end="url(#ch08-a1)">
<line x1="156" y1="37" x2="68" y2="104"/>
<line x1="164" y1="203" x2="252" y2="136"/>
</g>
<g stroke="var(--danger, currentColor)" stroke-width="2" fill="none" stroke-dasharray="6 4" marker-end="url(#ch08-a1)">
<line x1="66" y1="138" x2="137" y2="190"/>
<line x1="254" y1="102" x2="183" y2="50"/>
</g>
</svg>`;

const FIG_8_2 = `<svg viewBox="0 0 340 330" width="340" height="330" role="img" aria-label="Resource-allocation graph with a cycle but no deadlock">
${ARROW_DEFS('ch08-a2')}
<g fill="none" stroke="currentColor" stroke-width="2">
<circle cx="170" cy="30" r="22"/>
<rect x="135" y="95" width="70" height="36" rx="3"/>
<circle cx="45" cy="165" r="22"/>
<circle cx="295" cy="165" r="22"/>
<rect x="135" y="200" width="70" height="36" rx="3"/>
<circle cx="170" cy="300" r="22"/>
</g>
<g fill="currentColor">
<circle cx="155" cy="113" r="4"/><circle cx="185" cy="113" r="4"/>
<circle cx="155" cy="218" r="4"/><circle cx="185" cy="218" r="4"/>
</g>
<g font-size="14" text-anchor="middle" fill="currentColor">
<text x="170" y="35">P2</text>
<text x="225" y="118">R1</text>
<text x="45" y="170">P1</text>
<text x="295" y="170">P3</text>
<text x="225" y="223">R2</text>
<text x="170" y="305">P4</text>
</g>
<g stroke="currentColor" stroke-width="2" fill="none" marker-end="url(#ch08-a2)">
<line x1="155" y1="109" x2="164" y2="52"/>
<line x1="189" y1="116" x2="275" y2="155"/>
<line x1="151" y1="221" x2="63" y2="178"/>
<line x1="185" y1="222" x2="172" y2="278"/>
</g>
<g stroke="var(--danger, currentColor)" stroke-width="2" fill="none" stroke-dasharray="6 4" marker-end="url(#ch08-a2)">
<line x1="63" y1="152" x2="136" y2="124"/>
<line x1="277" y1="178" x2="205" y2="210"/>
</g>
</svg>`;

const FIG_P4 = `<svg viewBox="0 0 360 200" width="360" height="200" role="img" aria-label="Resource-allocation graph for practice problem 4">
${ARROW_DEFS('ch08-a3')}
<g fill="none" stroke="currentColor" stroke-width="2">
<circle cx="40" cy="60" r="22"/>
<rect x="125" y="42" width="50" height="36" rx="3"/>
<circle cx="250" cy="60" r="22"/>
<rect x="225" y="142" width="50" height="36" rx="3"/>
<circle cx="320" cy="160" r="22"/>
</g>
<g fill="currentColor"><circle cx="150" cy="60" r="4"/><circle cx="250" cy="160" r="4"/></g>
<g font-size="14" text-anchor="middle" fill="currentColor">
<text x="40" y="65">P3</text>
<text x="150" y="35">R1</text>
<text x="250" y="65">P1</text>
<text x="210" y="165">R2</text>
<text x="320" y="165">P2</text>
</g>
<g stroke="currentColor" stroke-width="2" fill="none" marker-end="url(#ch08-a3)">
<line x1="154" y1="60" x2="226" y2="60"/>
<line x1="254" y1="160" x2="296" y2="160"/>
</g>
<g stroke="var(--danger, currentColor)" stroke-width="2" fill="none" stroke-dasharray="6 4" marker-end="url(#ch08-a3)">
<line x1="62" y1="60" x2="123" y2="60"/>
<line x1="250" y1="82" x2="250" y2="140"/>
</g>
</svg>`;

export default {
  id: 'ch08',
  number: 8,
  slug: 'deadlock',
  title: 'Deadlock',
  unit: 'Concurrency',
  summary: 'The four conditions for deadlock, resource-allocation graphs, and the four strategies: prevention, avoidance (Banker\'s algorithm), detection and recovery, or ignoring it.',
  bigIdea: `Picture four cars at a four-way stop, each one inching forward and blocking the car to its left. Nobody can move, and nobody will back up, so they wait forever. A <b>deadlock</b> is the same thing with processes: each one holds something and waits for something another one holds, around a cycle. Unlike a race condition, a deadlock does not produce wrong answers. It produces no answers at all.`,
  objectives: [
    'State the four Coffman conditions and explain why each is necessary but together not sufficient.',
    'Read a resource-allocation graph and decide whether a cycle means a guaranteed deadlock or only a possible one.',
    'Explain how each prevention technique breaks one condition, and why lock ordering is the practical choice.',
    'Run the Banker\'s safety and resource-request algorithms by hand and give a safe sequence or reject a request.',
    'Run the multiple-instance detection algorithm, identify the deadlocked processes, and describe recovery options.',
  ],
  sections: [
    // ------------------------------------------------------------------ intro definitions
    {
      id: 'ch08-intro',
      number: '8.0',
      title: 'Resources and deadlock',
      blocks: [
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Resource', html: `Anything a process must acquire before using it, such as a mutex lock, a semaphore, a printer or a block of memory. A resource type may have several identical <b>instances</b>. A process uses a resource in three steps: <b>request → use → release</b>.` },
            { term: 'Deadlock', html: `A set of processes in which every process is waiting for an event (usually a resource release) that only another process in the set can cause.` },
            { term: 'Starvation', html: `A process waits indefinitely while others keep making progress. In a deadlock, nobody in the set makes progress.` },
          ],
        },
        { type: 'note', title: 'Deadlock vs. starvation', html: `Starvation is unfairness: the system as a whole is still moving, but one process keeps losing. Deadlock is a standstill: the processes in the set can never proceed, no matter how long you wait, because each is waiting on another member of the same set. A starving process could get lucky; a deadlocked one cannot.` },
        {
          type: 'check',
          question: `In the first readers–writers solution, a writer waits for hours because new readers keep arriving. Is this a deadlock?`,
          choices: [
            { text: 'Yes, because the writer waits indefinitely.', correct: false, why: 'Waiting a long time is not enough. In a deadlock <i>nobody</i> in the set progresses; here the readers progress fine.' },
            { text: 'No, it is starvation: others keep making progress while the writer is passed over.', correct: true, why: 'The writer could proceed the moment read_count drops to 0. The system is moving, just not fairly.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 8.1
    {
      id: 'ch08-coffman',
      number: '8.1',
      title: 'The four necessary conditions (Coffman conditions)',
      blocks: [
        { type: 'p', html: `A deadlock can happen only if all four of these hold at the same time:` },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Mutual exclusion</b>: at least one resource is non-sharable (only one process can use it at a time).`,
            `<b>Hold and wait</b>: a process holds at least one resource while waiting to acquire more.`,
            `<b>No preemption</b>: resources cannot be taken away. A process releases them only voluntarily.`,
            `<b>Circular wait</b>: there is a cycle P0 → P1 → … → Pn → P0, where each process waits for a resource held by the next.`,
          ],
        },
        { type: 'keyIdea', title: 'Necessary, not sufficient', html: `Every deadlock has all four conditions, but having all four does not guarantee a deadlock (see Figure 8.2). Mnemonic: <b>"My Hungry Neighbor Cycles"</b>, for <b>M</b>utual exclusion, <b>H</b>old and wait, <b>N</b>o preemption, <b>C</b>ircular wait.` },
        { type: 'note', title: 'Why each condition is needed', html: `If the resource were sharable, nobody would need to wait for it. If processes never held one resource while waiting for another, a waiting process would block nobody. If resources could be taken away, the OS could break the standoff by force. And without a cycle, the chain of waits ends at some process that is not waiting, which will eventually finish and release what it holds. Remove any one of the four and the standstill cannot form.` },
        {
          type: 'check',
          question: `All four Coffman conditions currently hold in a system. What can you conclude?`,
          choices: [
            { text: 'The system is deadlocked.', correct: false, why: 'The conditions are necessary, not sufficient. With multi-instance resources, a cycle can exist and still resolve (Figure 8.2).' },
            { text: 'A deadlock is possible but not certain.', correct: true, why: 'All four are required for deadlock, but they do not force it. You still need to check whether some process can finish and break the cycle.' },
            { text: 'No deadlock is possible.', correct: false, why: 'This is backwards: deadlock is ruled out only if at least one condition fails.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 8.2
    {
      id: 'ch08-rag',
      number: '8.2',
      title: 'Resource-allocation graphs (RAGs)',
      blocks: [
        { type: 'p', html: `A RAG draws processes as circles and resource types as boxes, with one dot per instance. A <b>request edge</b> P → R means P is waiting for R. An <b>assignment edge</b> R → P (drawn from a dot) means P holds one instance of R.` },
        {
          type: 'keyIdea',
          title: 'Reading a RAG',
          html: `<ul><li><b>No cycle</b> → no deadlock.</li><li><b>A cycle, and every resource in it has one instance</b> → deadlock, guaranteed.</li><li><b>A cycle with multi-instance resources</b> → maybe deadlock. Check whether some process outside the cycle (or one that is not waiting) can finish and release an instance that breaks the cycle.</li></ul>`,
        },
        {
          type: 'figure',
          html: FIG_8_1,
          caption: 'Figure 8.1 — Deadlock. P1 holds R1 and requests R2; P2 holds R2 and requests R1. Single instances plus a cycle mean a deadlock. Solid arrows: assignment (resource → process). Dashed arrows: request (process → resource).',
        },
        {
          type: 'figure',
          html: FIG_8_2,
          caption: 'Figure 8.2 — A cycle but no deadlock: P1 → R1 → P3 → R2 → P1. R1 and R2 each have two instances (R1 is held by P2 and P3; R2 by P1 and P4). P2 and P4 are not waiting, so when P4 releases its R2 instance, P3 can proceed. Solid arrows: assignment. Dashed arrows: request.',
        },
        { type: 'note', title: 'Why multiple instances change the answer', html: `With one instance, "P3 waits for R2" means "P3 waits for <i>the</i> process holding R2". With two instances, P3 is waiting for <i>either</i> holder, and one of them (P4) is outside the cycle and not waiting for anything. P4 will finish and release its instance, P3 gets it, finishes, and releases R1 so P1 can proceed. The cycle dissolves.` },
        {
          type: 'reveal',
          prompt: `In Figure 8.2, suppose P4 also requested R1 (and P2 still holds the other R1 instance and waits for nothing). Is there a deadlock now?`,
          answer: `No. P2 is still not waiting, so it will finish and release its R1 instance. That instance can go to P1 or P4; either one can then finish, releasing an R2 instance for P3, and so on. As long as one process in the picture can finish, the chain can unwind.`,
        },
        {
          type: 'check',
          question: `A RAG has a cycle P1 → R1 → P2 → R2 → P1, and R1 and R2 each have exactly one instance. Is there a deadlock?`,
          choices: [
            { text: 'Yes, guaranteed.', correct: true, why: 'With single instances, each request in the cycle can only be satisfied by the next process in the cycle, which is itself waiting. Nothing can break it.' },
            { text: 'Maybe; it depends on other processes.', correct: false, why: 'That is the rule for multi-instance resources. With one instance per resource, no outside process can supply another copy.' },
            { text: 'No, a cycle alone never means deadlock.', correct: false, why: 'With single-instance resources, a cycle is both necessary and sufficient for deadlock.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 8.3
    {
      id: 'ch08-strategies',
      number: '8.3',
      title: 'Four ways to handle deadlock',
      blocks: [
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Prevention</b>: design the system so that at least one Coffman condition can never hold.`,
            `<b>Avoidance</b>: use advance knowledge of the maximum needs, and grant a request only if the system stays in a safe state (the Banker's algorithm).`,
            `<b>Detection and recovery</b>: let deadlocks happen, detect them, and recover.`,
            `<b>Ignore the problem</b> (the "ostrich algorithm"). Most general-purpose OSes, including Linux and Windows, do this for application locks, leaving it to programmers.`,
          ],
        },
        { type: 'note', title: 'Why ignoring it is common', html: `Prevention restricts how programs can request resources, avoidance needs information programs usually cannot provide (their maximum needs) and costs a check on every request, and detection costs periodic graph searches plus a painful recovery. If deadlocks are rare, the cheapest policy overall is to let the programmer avoid them (for example by lock ordering) and restart the occasional stuck program.` },
        {
          type: 'check',
          question: `What is the key difference between prevention and avoidance?`,
          choices: [
            { text: 'Prevention makes one Coffman condition structurally impossible; avoidance lets all four hold but decides each request at run time to stay in a safe state.', correct: true, why: 'Prevention is a design rule (e.g., lock ordering). Avoidance is a run-time check (e.g., Banker\'s algorithm) that needs maximum-need information.' },
            { text: 'Prevention detects deadlocks after they happen; avoidance stops them beforehand.', correct: false, why: 'Detecting after the fact is the third strategy, detection and recovery. Both prevention and avoidance stop deadlock beforehand.' },
            { text: 'They are two names for the same thing.', correct: false, why: 'They differ in when and how they act: design time vs. each request at run time.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 8.4
    {
      id: 'ch08-prevention',
      number: '8.4',
      title: 'Prevention: break one condition',
      blocks: [
        {
          type: 'table',
          caption: 'Prevention techniques, one per Coffman condition',
          headers: ['Condition', 'How to break it', 'Drawback'],
          rows: [
            ['Mutual exclusion', 'make resources sharable (read-only files)', 'impossible for inherently exclusive things like locks or printers'],
            ['Hold and wait', 'request all resources at once before starting, or release everything you hold before requesting more', 'low utilization; starvation of processes needing many popular resources'],
            ['No preemption', 'if a request cannot be granted, take away (preempt) what the requester holds, and it restarts later', 'only works for resources whose state can be saved, like the CPU or memory, not mutexes'],
            ['Circular wait', 'number all resource types and always request in increasing order', 'programmers must follow the order. This is the most practical method and is used in real kernels'],
          ],
        },
        { type: 'keyIdea', title: 'Why ordering works', html: `If every process requests resources in increasing numeric order, then along any chain of waits the resource numbers strictly increase, so the chain can never loop back to its start.` },
        {
          type: 'example',
          title: 'Ordering in action',
          intro: `Thread A runs <code>lock(m1); lock(m2);</code> and thread B runs <code>lock(m2); lock(m1);</code>. Number the locks m1 = 1, m2 = 2.`,
          steps: [
            `Without ordering: A takes m1, B takes m2, then A waits for m2 (held by B) and B waits for m1 (held by A). That is a cycle: deadlock.`,
            `Apply the rule "always lock in increasing order": B must lock m1 before m2, exactly like A.`,
            `Now whoever gets m1 first is the only one that can go on to request m2. The other thread waits for m1 <i>while holding nothing</i>, so it blocks no one.`,
            `A process holding number k only ever waits for a number greater than k. A cycle would need some wait to go from a higher number back to a lower one, which the rule forbids.`,
          ],
          conclusion: `This is the fix used in the dining-philosophers code of Chapter 7: always pick up the lower-numbered chopstick first.`,
        },
        {
          type: 'check',
          question: `A system spools all printer output to disk, and a daemon prints the files one at a time. Which Coffman condition does this break for user processes?`,
          choices: [
            { text: 'Hold and wait', correct: false, why: 'Processes may still hold other resources while waiting for something; spooling does not change that.' },
            { text: 'Mutual exclusion', correct: true, why: 'Many processes can "print" to the spool at once, so the printer is effectively made sharable from their point of view.' },
            { text: 'Circular wait', correct: false, why: 'Spooling imposes no order on requests.' },
            { text: 'No preemption', correct: false, why: 'Nothing is taken away from anyone.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 8.5
    {
      id: 'ch08-bankers',
      number: '8.5',
      title: "Avoidance: safe states and the Banker's algorithm",
      blocks: [
        {
          type: 'keyIdea',
          title: 'Safe state',
          html: `A state is <b>safe</b> if there is some ordering of all the processes (a <b>safe sequence</b>) &lt;Pa, Pb, …&gt; such that each process's remaining need can be met by the currently available resources plus everything held by the processes before it in the sequence. Safe means no deadlock is possible. <b>Unsafe means a deadlock is possible but not certain.</b> Avoidance algorithms keep the system in safe states.`,
        },
        { type: 'note', title: 'The banker analogy', html: `A bank has limited cash and customers with credit limits. The banker never lends money unless, after the loan, there is still some order in which every customer could be paid up to their full limit, finish their project and repay. "Safe" does not mean everyone gets money right now; it means there is a guaranteed way out even in the worst case, where every customer asks for their maximum.` },
        { type: 'p', html: `<b>The Banker's algorithm</b> (for multiple instances). For n processes and m resource types it uses:` },
        {
          type: 'definitions',
          title: "Banker's data structures",
          items: [
            { term: 'Available[m]', html: `The free instances of each type.` },
            { term: 'Max[n][m]', html: `Each process's declared maximum demand.` },
            { term: 'Allocation[n][m]', html: `What each process currently holds.` },
            { term: 'Need[n][m]', html: `<code>Need = Max − Allocation</code>: what each process may still request.` },
          ],
        },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Safety algorithm.</b> (1) Set Work = Available and Finish[i] = false for all i. (2) Find an i with Finish[i] = false and Need<sub>i</sub> ≤ Work (every component). (3) Pretend it finishes: Work = Work + Allocation<sub>i</sub>, Finish[i] = true, and go to step 2. (4) If every Finish is true, the state is safe.`,
            `<b>Convention used here:</b> sweep P0, P1, …, P(n−1) repeatedly, taking each process that fits as you pass it. Other orders can give a different safe sequence, and any valid one is accepted.`,
            `<b>Resource-request algorithm</b> for a request vector Request<sub>i</sub>: (1) if Request<sub>i</sub> &gt; Need<sub>i</sub>, it is an error (the process exceeded its claim); (2) if Request<sub>i</sub> &gt; Available, the process must wait; (3) otherwise pretend to grant it: Available −= Request, Allocation<sub>i</sub> += Request, Need<sub>i</sub> −= Request. Then run the safety algorithm. If the result is safe, grant the request. If not, roll back and make the process wait.`,
          ],
        },
        { type: 'note', title: 'Why Work grows by Allocation, not Need', html: `When we "pretend" process i finishes, we first imagine giving it its remaining Need (possible because Need ≤ Work), and then it finishes and returns <i>everything</i> it holds: its Allocation plus the Need it just borrowed. Net effect on Work: −Need + (Allocation + Need) = +Allocation.` },
        {
          type: 'table',
          caption: 'Worked example 8.1 — the state (totals A = 10, B = 5, C = 7)',
          headers: ['Process', 'Allocation (A B C)', 'Max (A B C)', 'Need = Max − Alloc (A B C)'],
          rows: [
            ['P0', '0 1 0', '7 5 3', '7 4 3'],
            ['P1', '2 0 0', '3 2 2', '1 2 2'],
            ['P2', '3 0 2', '9 0 2', '6 0 0'],
            ['P3', '2 1 1', '2 2 2', '0 1 1'],
            ['P4', '0 0 2', '4 3 3', '4 3 1'],
          ],
        },
        {
          type: 'example',
          title: "Worked example 8.1 — Banker's algorithm, fully worked",
          intro: `Five processes P0–P4 and three resource types A, B, C with 10, 5 and 7 instances in total. The current Allocation and Max are in the table above.`,
          steps: [
            `<b>Step 1, Available.</b> Allocated totals: A = 0+2+3+2+0 = 7, B = 1+0+0+1+0 = 2, C = 0+0+2+1+2 = 5. Available = (10−7, 5−2, 7−5) = <b>(3, 3, 2)</b>.`,
            `<b>Step 2, Need = Max − Allocation</b>, computed in the table above: P0 (7,4,3), P1 (1,2,2), P2 (6,0,0), P3 (0,1,1), P4 (4,3,1).`,
            `<b>Step 3, safety check, first sweep.</b> Work = (3, 3, 2). P0 needs (7,4,3), but 7 &gt; 3, so skip it. P1 needs (1,2,2) ≤ (3,3,2), so it can finish: Work = (3,3,2) + (2,0,0) = (5, 3, 2).`,
            `P2 needs (6,0,0), and 6 &gt; 5, so skip it.`,
            `P3 needs (0,1,1) ≤ (5,3,2), so it fits: Work = (5,3,2) + (2,1,1) = (7, 4, 3).`,
            `P4 needs (4,3,1) ≤ (7,4,3), so it fits: Work = (7,4,3) + (0,0,2) = (7, 4, 5).`,
            `<b>Second sweep.</b> P0 needs (7,4,3) ≤ (7,4,5), so it fits: Work = (7,4,5) + (0,1,0) = (7, 5, 5).`,
            `P2 needs (6,0,0) ≤ (7,5,5), so it fits: Work = (7,5,5) + (3,0,2) = (10, 5, 7).`,
          ],
          conclusion: `Every process can finish, so the state is <b>SAFE</b> with sequence <b>&lt;P1, P3, P4, P0, P2&gt;</b>. (The final Work, (10, 5, 7), equals the totals. That is a good check.) The textbook's &lt;P1, P3, P4, P2, P0&gt; is also valid.`,
        },
        {
          type: 'table',
          caption: 'Worked example 8.1 — safety trace',
          headers: ['Step', 'Work before', 'Pick (Need ≤ Work)', 'Need', '+ Allocation', 'Work after'],
          rows: [
            ['1', '(3 3 2)', 'P1', '(1 2 2)', '(2 0 0)', '(5 3 2)'],
            ['2', '(5 3 2)', 'P3', '(0 1 1)', '(2 1 1)', '(7 4 3)'],
            ['3', '(7 4 3)', 'P4', '(4 3 1)', '(0 0 2)', '(7 4 5)'],
            ['4', '(7 4 5)', 'P0', '(7 4 3)', '(0 1 0)', '(7 5 5)'],
            ['5', '(7 5 5)', 'P2', '(6 0 0)', '(3 0 2)', '(10 5 7)'],
          ],
        },
        {
          type: 'widget',
          name: 'bankers',
          props: {
            resources: ['A', 'B', 'C'],
            available: [3, 3, 2],
            max: [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]],
            allocation: [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]],
            mode: 'safety',
          },
          caption: 'Try it: this is the state of Worked example 8.1. Step through the safety algorithm and compare the Work vector with the trace table. Then lower Available to (2, 3, 0) and watch the sequence change, or raise P3\'s Max until the state becomes unsafe.',
        },
        {
          type: 'example',
          title: 'Worked example 8.2 — Resource requests in the same state',
          intro: `Start from the state of Worked example 8.1 (Available = (3, 3, 2)).`,
          steps: [
            `<b>(a) P1 requests (1, 0, 2).</b> Check 1: (1,0,2) ≤ Need<sub>1</sub> (1,2,2) ✓. Check 2: (1,0,2) ≤ Available (3,3,2) ✓.`,
            `Pretend to grant it: Available = (2, 3, 0), Allocation<sub>1</sub> = (3, 0, 2), Need<sub>1</sub> = (0, 2, 0).`,
            `Run the safety algorithm (trace in the table below): P1 (5 3 2), P3 (7 4 3), P4 (7 4 5), P0 (7 5 5), P2 (10 5 7). The state is safe (&lt;P1, P3, P4, P0, P2&gt;), so <b>grant the request</b>.`,
            `<b>(b) Next, P4 requests (3, 3, 0).</b> (3,3,0) ≤ Need<sub>4</sub> (4,3,1) ✓, but (3,3,0) ≤ Available (2,3,0)? No, since 3 &gt; 2. There are not enough free resources, so <b>P4 must wait</b>.`,
            `<b>(c) Instead, P0 requests (0, 2, 0).</b> (0,2,0) ≤ Need<sub>0</sub> (7,4,3) ✓ and ≤ Available (2,3,0) ✓. Pretend: Available = (2, 1, 0).`,
            `Safety: P0 needs (7,2,3), no; P1 needs (0,2,0), but B 2 &gt; 1, no; P2 needs (6,0,0), no; P3 needs (0,1,1), but C 1 &gt; 0, no; P4 needs (4,3,1), no.`,
            `No process can finish, so the state is <b>unsafe</b>. <b>Deny the request and roll back</b>, even though the resources are physically available.`,
          ],
          conclusion: `Parts (b) and (c) both make the process wait, for different reasons: in (b) the resources are not there; in (c) they are there, but handing them out would leave no guaranteed way for everyone to finish.`,
        },
        {
          type: 'table',
          caption: 'Worked example 8.2(a) — safety trace after granting P1 (1, 0, 2)',
          headers: ['Step', 'Work before', 'Pick (Need ≤ Work)', 'Need', '+ Allocation', 'Work after'],
          rows: [
            ['1', '(2 3 0)', 'P1', '(0 2 0)', '(3 0 2)', '(5 3 2)'],
            ['2', '(5 3 2)', 'P3', '(0 1 1)', '(2 1 1)', '(7 4 3)'],
            ['3', '(7 4 3)', 'P4', '(4 3 1)', '(0 0 2)', '(7 4 5)'],
            ['4', '(7 4 5)', 'P0', '(7 4 3)', '(0 1 0)', '(7 5 5)'],
            ['5', '(7 5 5)', 'P2', '(6 0 0)', '(3 0 2)', '(10 5 7)'],
          ],
        },
        {
          type: 'widget',
          name: 'bankers',
          props: {
            resources: ['A', 'B', 'C'],
            available: [3, 3, 2],
            max: [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]],
            allocation: [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]],
            request: { process: 1, vector: [1, 0, 2] },
            mode: 'safety',
          },
          caption: 'Try it: this replays Worked example 8.2(a), P1 requesting (1, 0, 2). Confirm the request is granted. Then change the request to P0 asking for (0, 2, 0) (part c) and watch the safety check fail even though Available covers it.',
        },
        {
          type: 'check',
          question: `In Worked example 8.2(c), the request (0, 2, 0) fits within both Need<sub>0</sub> and Available. Why is it still denied?`,
          choices: [
            { text: 'Because P0 already holds a B instance.', correct: false, why: 'Holding resources is normal; the algorithm only checks Need and Available, then safety.' },
            { text: 'Because after the pretend grant, Available = (2, 1, 0) and no process\'s Need fits, so no safe sequence exists.', correct: true, why: 'Avoidance refuses any grant that leads to an unsafe state, even if the resources are physically free.' },
            { text: 'Because the system would be deadlocked immediately.', correct: false, why: 'Unsafe does not mean deadlocked. It means the OS could no longer guarantee every process can finish.' },
          ],
        },
        {
          type: 'check',
          question: `Work = (3, 3, 2) and a process's Need is (1, 4, 0). Its Need sums to 5, which is less than Work's sum of 8. Can it be picked?`,
          choices: [
            { text: 'Yes, because 5 ≤ 8.', correct: false, why: 'Comparing sums is a classic mistake. Resources of different types are not interchangeable.' },
            { text: 'No, because B: 4 &gt; 3. Need ≤ Work must hold for every component.', correct: true, why: 'Each resource type is checked separately. One shortfall is enough to rule the process out.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 8.6
    {
      id: 'ch08-detection',
      number: '8.6',
      title: 'Detection and recovery',
      blocks: [
        { type: 'p', html: `<b>Single instance of each resource:</b> collapse the RAG into a <b>wait-for graph</b> (Pi → Pj means Pi waits for a resource Pj holds). There is a deadlock if and only if the wait-for graph has a cycle. A cycle search costs O(n²).` },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">P1</div><div class="arrow">waits for R2, held by →</div><div class="cell">P2</div><div class="arrow">waits for R1, held by →</div><div class="cell bad">P1 (cycle)</div></div>`,
          caption: 'Figure 8.1 collapsed into a wait-for graph: P1 → P2 → P1. The resource nodes disappear; only "who waits for whom" remains.',
        },
        { type: 'p', html: `<b>Multiple instances:</b> run a Banker-like algorithm, but use the current <b>Request</b> matrix instead of Need. Start with Work = Available, and Finish[i] = true for any process holding nothing. Repeatedly find an unfinished process with Request<sub>i</sub> ≤ Work, and add its Allocation to Work. Any process left unfinished is deadlocked.` },
        { type: 'note', title: 'Why Request and not Need', html: `Avoidance plans for the worst case (every process may ask for its full Max), so it uses Need. Detection asks a different question: given what processes are <i>actually waiting for right now</i>, can they all eventually be satisfied? It optimistically assumes a process whose current request can be granted will finish and release everything without asking for more. If that assumption is wrong, the next detection run will catch it.` },
        {
          type: 'table',
          caption: 'Worked example 8.3 — the state (totals A = 7, B = 2, C = 6; Available = (0, 0, 0))',
          headers: ['Process', 'Allocation (A B C)', 'Request (A B C)'],
          rows: [
            ['P0', '0 1 0', '0 0 0'],
            ['P1', '2 0 0', '2 0 2'],
            ['P2', '3 0 3', '0 0 0'],
            ['P3', '2 1 1', '1 0 0'],
            ['P4', '0 0 2', '0 0 2'],
          ],
        },
        {
          type: 'example',
          title: 'Worked example 8.3 — Detection with multiple instances',
          intro: `Totals: A = 7, B = 2, C = 6. Available = (0, 0, 0). Allocation and Request are in the table above.`,
          steps: [
            `Work = (0,0,0). P0's request (0,0,0) ≤ Work, so Work = (0,0,0) + (0,1,0) = (0,1,0).`,
            `P1's (2,0,2) does not fit.`,
            `P2's (0,0,0) fits, so Work = (0,1,0) + (3,0,3) = (3,1,3).`,
            `P3's (1,0,0) fits, so Work = (3,1,3) + (2,1,1) = (5,2,4).`,
            `P4's (0,0,2) fits, so Work = (5,2,4) + (0,0,2) = (5,2,6).`,
            `P1's (2,0,2) now fits, so Work = (5,2,6) + (2,0,0) = (7,2,6). Everyone finishes: <b>no deadlock</b> (order &lt;P0, P2, P3, P4, P1&gt;).`,
            `<b>Change one thing:</b> P2 also requests one more C, so Request<sub>2</sub> = (0,0,1). Now only P0 can finish (Work = (0,1,0)), and no other request fits: P1 needs A, P2 needs C, P3 needs A, P4 needs C, and Work has none of either.`,
          ],
          conclusion: `With Request<sub>2</sub> = (0,0,1), <b>P1, P2, P3 and P4 are deadlocked</b>.`,
        },
        {
          type: 'widget',
          name: 'bankers',
          props: {
            resources: ['A', 'B', 'C'],
            available: [0, 0, 0],
            allocation: [[0, 1, 0], [2, 0, 0], [3, 0, 3], [2, 1, 1], [0, 0, 2]],
            requestMatrix: [[0, 0, 0], [2, 0, 2], [0, 0, 0], [1, 0, 0], [0, 0, 2]],
            mode: 'detection',
          },
          caption: 'Try it: this is Worked example 8.3. Step through detection and confirm everyone finishes in the order P0, P2, P3, P4, P1. Then change P2\'s request to (0, 0, 1) and watch P1–P4 stay unfinished (deadlocked).',
        },
        {
          type: 'widget',
          name: 'bankers',
          props: {
            resources: ['A', 'B', 'C'],
            available: [0, 0, 0],
            allocation: [[0, 1, 0], [2, 0, 0], [3, 0, 3], [2, 1, 1], [0, 0, 2]],
            requestMatrix: [[0, 0, 0], [2, 0, 2], [0, 0, 1], [1, 0, 0], [0, 0, 2]],
            mode: 'detection',
          },
          caption: 'The "change one thing" variant: Request2 = (0, 0, 1). Only P0 finishes; P1, P2, P3 and P4 are reported as deadlocked. Try releasing a resource (raise Available) to see which single extra instance would break the deadlock.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Terminate processes</b>: abort all deadlocked processes (simple but costly), or abort them one at a time until the cycle disappears, choosing victims by priority, work done or resources held.`,
            `<b>Preempt resources</b>: pick a victim, take its resources, and roll it back to a safe checkpoint. Guard against starvation, so the same process is not chosen every time (for example, count rollbacks in the cost).`,
          ],
        },
        {
          type: 'check',
          question: `Detection finds P1–P4 deadlocked. The OS aborts P3 (holding (2, 1, 1)). Using Worked example 8.3's changed state (Work = (0, 1, 0) after P0), what happens next?`,
          choices: [
            { text: 'Still deadlocked: freeing P3\'s resources does not help anyone.', correct: false, why: 'Work becomes (2, 2, 1). P2 needs (0, 0, 1), which now fits.' },
            { text: 'Work becomes (2, 2, 1); P2\'s (0, 0, 1) fits, then P2 returns (3, 0, 3), and P1 and P4 can finish too.', correct: true, why: 'Aborting one victim was enough here: after P2, Work = (5, 2, 4), which covers P1 (2, 0, 2) and P4 (0, 0, 2).' },
            { text: 'All remaining processes must also be aborted.', correct: false, why: 'Aborting one at a time and re-running detection is exactly to avoid killing more processes than necessary.' },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common deadlock mistakes',
          items: [
            `Saying "a cycle means deadlock" without checking for multiple instances.`,
            `Saying "unsafe means deadlocked". Unsafe means only that a deadlock <i>may</i> occur.`,
            `In the Banker's algorithm, comparing <b>Max</b> (instead of <b>Need</b>) with Work, or adding <b>Need</b> (instead of <b>Allocation</b>) to Work when a process finishes. A finishing process returns what it holds.`,
            `Comparing vectors by their sum. Need ≤ Work must hold for <b>every component</b>.`,
            `Forgetting to check Request ≤ Need and Request ≤ Available before pretending to grant a request.`,
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'List the four Coffman conditions.', a: `Mutual exclusion, hold and wait, no preemption, circular wait.` },
    { q: 'When does a cycle in a RAG guarantee deadlock?', a: `When every resource type in the cycle has exactly one instance.` },
    { q: 'What is the difference between prevention and avoidance?', a: `Prevention makes one of the four conditions structurally impossible. Avoidance allows all four but decides each request at run time, using maximum-need information, so the system stays in a safe state.` },
    { q: "In the Banker's algorithm, what is added to Work when a process is chosen?", a: `The chosen process's <b>Allocation</b>, the resources it returns when it finishes.` },
  ],
  practice: [
    {
      id: 'ch08-p1',
      level: 'Easy',
      prompt: `For each, say which Coffman condition it breaks: (a) spooling all printer output to disk, (b) requiring threads to acquire locks in alphabetical order, (c) requesting all resources at program start, (d) the OS taking memory away from a waiting process.`,
      answer: `(a) <b>Mutual exclusion</b>: the printer is effectively made sharable, since many processes can "print" to the spool at once.<br>(b) <b>Circular wait</b>.<br>(c) <b>Hold and wait</b>.<br>(d) <b>No preemption</b>.`,
    },
    {
      id: 'ch08-p2',
      level: 'Easy',
      prompt: `Thread A runs <code>lock(m1); lock(m2); … unlock(m2); unlock(m1);</code> and thread B runs <code>lock(m2); lock(m1); …</code>. Show the interleaving that deadlocks and give a one-line fix.`,
      answer: `A: <code>lock(m1)</code> ✓. Context switch. B: <code>lock(m2)</code> ✓. B: <code>lock(m1)</code> blocks, because A holds it. A: <code>lock(m2)</code> blocks, because B holds it. Both wait forever.<br><b>Fix:</b> make B also lock m1 before m2, so every thread uses the same lock order.`,
    },
    {
      id: 'ch08-p3',
      level: 'Medium',
      prompt: `A system has 3 identical printers shared by 2 processes, each needing at most 2. Can it deadlock? What if there are 3 processes, each needing at most 2? (Hint: find the worst case.)`,
      answer: `<b>Two processes:</b> the worst case is that each holds 1 printer, leaving 1 free. Whoever asks next gets it, finishes and releases 2, so there is <b>no deadlock</b>.<br><b>Three processes:</b> the worst case is that each holds 1, leaving 0 free. All three request a second printer, and none is available, so <b>deadlock is possible</b>.<br>(General rule: no deadlock if the total &gt; Σ(max<sub>i</sub> − 1).)`,
    },
    {
      id: 'ch08-p4',
      level: 'Medium',
      prompt: `Draw a RAG for: R1 (1 instance) is held by P1; R2 (1 instance) is held by P2; P1 requests R2; P3 requests R1. Is there a deadlock?`,
      answer: `${FIG_P4}<br>The edges are R1 → P1, R2 → P2, P1 → R2 and P3 → R1 (solid = assignment, dashed = request). There is <b>no cycle</b>, because P2 is not waiting for anything, so there is <b>no deadlock</b>. P2 finishes and releases R2. P1 gets R2, finishes and releases R1. Then P3 gets R1.`,
    },
    {
      id: 'ch08-p5',
      level: 'Medium',
      prompt: `Resource types A, B, C, D. Available = (1, 5, 2, 0).<br>P0: Allocation 0 0 1 2, Max 0 0 1 2<br>P1: Allocation 1 0 0 0, Max 1 7 5 0<br>P2: Allocation 1 3 5 4, Max 2 3 5 6<br>P3: Allocation 0 6 3 2, Max 0 6 5 2<br>P4: Allocation 0 0 1 4, Max 0 6 5 6<br>(a) Compute Need. (b) Is the state safe? Give a safe sequence. (c) Can a request of (0, 4, 2, 0) from P1 be granted immediately?`,
      answer: `<b>(a) Need:</b> P0 (0,0,0,0), P1 (0,7,5,0), P2 (1,0,0,2), P3 (0,0,2,0), P4 (0,6,4,2).<br><br><b>(b)</b> Safety check from Work = (1,5,2,0):<br>1. Work (1 5 2 0): pick P0, Need (0 0 0 0), + Allocation (0 0 1 2) → (1 5 3 2)<br>2. Work (1 5 3 2): pick P2, Need (1 0 0 2), + Allocation (1 3 5 4) → (2 8 8 6)<br>3. Work (2 8 8 6): pick P3, Need (0 0 2 0), + Allocation (0 6 3 2) → (2 14 11 8)<br>4. Work (2 14 11 8): pick P4, Need (0 6 4 2), + Allocation (0 0 1 4) → (2 14 12 12)<br>5. Work (2 14 12 12): pick P1, Need (0 7 5 0), + Allocation (1 0 0 0) → (3 14 12 12)<br><b>Safe</b>, with sequence <b>&lt;P0, P2, P3, P4, P1&gt;</b>.<br><br><b>(c)</b> Request (0,4,2,0) ≤ Need<sub>1</sub> (0,7,5,0) ✓, and ≤ Available (1,5,2,0) ✓. Pretend to grant it: Available = (1,1,0,0), Allocation<sub>1</sub> = (1,4,2,0), Need<sub>1</sub> = (0,3,3,0). Safety:<br>1. Work (1 1 0 0): pick P0, Need (0 0 0 0), + Allocation (0 0 1 2) → (1 1 1 2)<br>2. Work (1 1 1 2): pick P2, Need (1 0 0 2), + Allocation (1 3 5 4) → (2 4 6 6)<br>3. Work (2 4 6 6): pick P3, Need (0 0 2 0), + Allocation (0 6 3 2) → (2 10 9 8)<br>4. Work (2 10 9 8): pick P4, Need (0 6 4 2), + Allocation (0 0 1 4) → (2 10 10 12)<br>5. Work (2 10 10 12): pick P1, Need (0 3 3 0), + Allocation (1 4 2 0) → (3 14 12 12)<br>The state is still safe, so <b>the request can be granted</b>.`,
    },
    {
      id: 'ch08-p6',
      level: 'Medium',
      prompt: `Available = (1, 1, 1). Allocation: P0 (1,1,0), P1 (2,0,1), P2 (1,1,1). Max: P0 (4,3,1), P1 (2,1,2), P2 (3,3,3). Is the state safe?`,
      answer: `Need: P0 (3,2,1), P1 (0,1,1), P2 (2,2,2). Work = (1,1,1). P1's need (0,1,1) fits, so Work = (1,1,1) + (2,0,1) = (3,1,2). Now P0 needs B = 2 &gt; 1, and P2 needs B = 2 &gt; 1. Neither can finish, so the state is <b>UNSAFE</b>. (This does not mean a deadlock exists yet, only that one is possible.)`,
    },
    {
      id: 'ch08-p7',
      level: 'Medium',
      prompt: `Detection: Available = (0, 0, 0). Allocation: P0 (1,0,1), P1 (1,1,0), P2 (0,1,0), P3 (0,0,1). Request: P0 (0,1,1), P1 (1,0,0), P2 (0,0,0), P3 (1,1,0). Which processes, if any, are deadlocked?`,
      answer: `Work = (0,0,0). P2's request (0,0,0) fits, so P2 finishes and Work = (0,1,0). P0 requests (0,1,1), but C 1 &gt; 0. P1 requests (1,0,0), but A 1 &gt; 0. P3 requests (1,1,0), but A 1 &gt; 0. Nothing else fits, so <b>P0, P1 and P3 are deadlocked</b>.`,
    },
    {
      id: 'ch08-p8',
      level: 'Exam',
      prompt: `Explain why resource ordering prevents deadlock, and why it is preferred over the Banker's algorithm in real operating systems.`,
      answer: `With a global order, a process holding resource number k only ever waits for resources numbered greater than k. In any chain of waiting processes the numbers therefore strictly increase, so the chain can never return to its start, and a cycle (circular wait) is impossible.<br>It is preferred because it costs nothing at run time and needs no advance knowledge of maximum needs. The Banker's algorithm needs every process to declare its maximum, assumes a fixed number of processes and resources, and runs an O(m·n²) check on every request. Those assumptions do not fit general-purpose operating systems.`,
    },
  ],
  quiz: [
    {
      id: 'ch08-q1',
      question: `A mutex-based program deadlocks. Which statement must be true?`,
      choices: [
        { text: 'At least one thread holds a lock while waiting for another lock, and the waits form a cycle.', correct: true, why: 'Every deadlock satisfies all four Coffman conditions, including hold and wait and circular wait.' },
        { text: 'Some thread was preempted while holding a lock.', correct: false, why: 'Preemption of the CPU is irrelevant; "no preemption" refers to resources, which here are never taken away.' },
        { text: 'The program has a race condition that corrupted a lock variable.', correct: false, why: 'Deadlock happens with perfectly correct locks; it is about the order in which they are acquired.' },
        { text: 'The program ran on a single core.', correct: false, why: 'Deadlock happens on any number of cores.' },
      ],
    },
    {
      id: 'ch08-q2',
      question: `In Figure 8.2 (cycle P1 → R1 → P3 → R2 → P1 with two instances each), why is there no deadlock?`,
      choices: [
        { text: 'Because the cycle has only two processes.', correct: false, why: 'A two-process cycle with single instances (Figure 8.1) is a deadlock. Size is not the point.' },
        { text: 'Because request edges do not count in a cycle.', correct: false, why: 'A cycle in a RAG is made of request and assignment edges alternately.' },
        { text: 'Because R1 and R2 are sharable.', correct: false, why: 'Each instance is still used exclusively. Having two instances is different from being sharable.' },
        { text: 'Because P2 and P4 hold instances but are not waiting, so they can finish and release instances that let P1 or P3 proceed.', correct: true, why: 'With multiple instances, a waiter can be satisfied by any holder, including one outside the cycle.' },
      ],
    },
    {
      id: 'ch08-q3',
      question: `A system has 5 identical tape drives and n processes, each needing at most 3. What is the largest n for which deadlock is impossible? (Use: no deadlock if total &gt; Σ(max<sub>i</sub> − 1).)`,
      choices: [
        { text: 'n = 2', correct: true, why: 'Worst case each holds 2 (= 4 drives), leaving 1 free, so someone can finish. With n = 3, Σ = 6 ≥ 5: e.g. holdings 2, 2, 1 leave 0 free while all wait, a possible deadlock.' },
        { text: 'n = 1', correct: false, why: 'Too conservative: with n = 2, Σ(3 − 1) = 4 &lt; 5, still safe.' },
        { text: 'n = 3', correct: false, why: 'Σ(3 − 1) = 6, which is not less than 5. Holdings of 2, 2, 1 use all 5 drives, and every process still wants more.' },
        { text: 'n = 5', correct: false, why: 'Each process could hold 1 drive, using all 5, and all wait for a second.' },
      ],
    },
    {
      id: 'ch08-q4',
      question: `Why does "request all resources at program start" prevent deadlock?`,
      choices: [
        { text: 'It breaks hold and wait: a process never holds some resources while waiting for others.', correct: true, why: 'Either it gets everything at once, or it waits holding nothing, so it blocks nobody.' },
        { text: 'It breaks mutual exclusion.', correct: false, why: 'The resources are still used exclusively.' },
        { text: 'It breaks no preemption.', correct: false, why: 'Nothing is taken away from a process.' },
        { text: 'It breaks circular wait directly by numbering resources.', correct: false, why: 'Numbering is the ordering technique. All-at-once removes holding while waiting; any cycle is impossible as a side effect.' },
      ],
    },
    {
      id: 'ch08-q5',
      question: `Why is "no preemption" hard to break for mutex locks, even though it is easy for the CPU?`,
      choices: [
        { text: 'Because taking a mutex away mid-critical-section would expose the protected data in a half-updated state; the CPU\'s state, by contrast, can be saved and restored.', correct: true, why: 'Preemption only works for resources whose state can be saved, like CPU registers or memory pages.' },
        { text: 'Because mutexes are implemented in hardware.', correct: false, why: 'They are usually software objects built on atomic instructions; the issue is the data they protect.' },
        { text: 'Because the OS does not know which thread holds a mutex.', correct: false, why: 'Even if it knew, preempting the lock would break the invariants the lock protects.' },
      ],
    },
    {
      id: 'ch08-q6',
      question: `Available = (1, 0, 2). P0 has Allocation (1, 1, 0) and Need (2, 1, 0). P1 has Allocation (0, 1, 1) and Need (1, 0, 1). Is the state safe?`,
      choices: [
        { text: 'No, because P0\'s Need (2, 1, 0) exceeds Available.', correct: false, why: 'P0 does not have to go first. Check whether anyone can finish and release resources.' },
        { text: 'Safe, because the sum of Available (3) is at least the sum of P1\'s Need (2).', correct: false, why: 'Comparing sums is a classic mistake, and safety needs <i>every</i> process to finish, not just one.' },
        { text: 'Unsafe: P1 can finish (Work becomes (1, 1, 3)), but then P0 needs A = 2 &gt; 1.', correct: true, why: 'Work = (1,0,2) + (0,1,1) = (1,1,3). P0\'s Need (2,1,0) fails on A. No safe sequence exists.' },
        { text: 'Safe with sequence &lt;P1, P0&gt;.', correct: false, why: 'After P1, Work = (1,1,3), and P0 needs 2 of A.' },
      ],
    },
    {
      id: 'ch08-q7',
      question: `A process makes a request with Request<sub>i</sub> &gt; Need<sub>i</sub>. What does the resource-request algorithm do?`,
      choices: [
        { text: 'Makes the process wait until resources are free.', correct: false, why: 'Waiting is the response to Request &gt; Available. Exceeding Need is a different, fatal problem.' },
        { text: 'Grants it if the resulting state is safe.', correct: false, why: 'The safety check is never reached; the request violates the process\'s declared maximum.' },
        { text: 'Raises an error: the process exceeded its declared maximum claim.', correct: true, why: 'Avoidance depends on Max being honest. A process asking beyond it breaks the algorithm\'s assumptions.' },
        { text: 'Increases Max automatically.', correct: false, why: 'Max is declared in advance; changing it on the fly would invalidate past safety decisions.' },
      ],
    },
    {
      id: 'ch08-q8',
      question: `In the Banker's safety algorithm, a student updates Work = Work + Need<sub>i</sub> when process i is picked. What is wrong?`,
      choices: [
        { text: 'Nothing; Need is what the process returns.', correct: false, why: 'A finishing process returns what it holds, its Allocation (plus the Need it borrowed, which cancels out).' },
        { text: 'It should be Work + Max<sub>i</sub>.', correct: false, why: 'The process never actually holds Max until the imagined grant; adding Max would double-count the Need part that came from Work.' },
        { text: 'It should be Work − Need<sub>i</sub>.', correct: false, why: 'That models only the grant and forgets that the process then finishes and releases resources.' },
        { text: 'It should be Work + Allocation<sub>i</sub>, because the finishing process returns everything it holds.', correct: true, why: 'Imagining the grant (−Need) and then the full release (+Allocation + Need) nets +Allocation.' },
      ],
    },
    {
      id: 'ch08-q9',
      question: `An avoidance algorithm reports that the current state is unsafe. What does that tell you?`,
      choices: [
        { text: 'A deadlock may occur in the future if processes request their maximums; the OS can no longer guarantee every process will finish.', correct: true, why: 'Safe guarantees a way out; unsafe only removes the guarantee.' },
        { text: 'Some processes are deadlocked right now.', correct: false, why: 'Unsafe is not deadlocked. Processes may release resources early or never ask for their full Max.' },
        { text: 'The system must abort a process immediately.', correct: false, why: 'Avoidance never lets the system enter an unsafe state in the first place; recovery is for detected deadlocks.' },
        { text: 'The Need matrix contains negative numbers.', correct: false, why: 'Need = Max − Allocation is never negative if processes respect their claims.' },
      ],
    },
    {
      id: 'ch08-q10',
      question: `In a system where every resource has a single instance, the wait-for graph is P1 → P2, P2 → P3, P3 → P1, P4 → P1. Which processes are deadlocked?`,
      choices: [
        { text: 'P1, P2 and P3 only', correct: false, why: 'P4 is not in the cycle, but it waits for P1, which will never release. P4 can never proceed either.' },
        { text: 'None, since P4 can break the cycle', correct: false, why: 'P4 holds nothing anyone is waiting for and is itself waiting; it cannot break anything.' },
        { text: 'All four: P1, P2, P3 in the cycle, and P4 waits on P1, which never progresses', correct: true, why: 'Any process waiting on a deadlocked process is stuck forever too, and every process in this set waits on another member of it.' },
        { text: 'Only P4', correct: false, why: 'The cycle P1 → P2 → P3 → P1 with single instances is a definite deadlock.' },
      ],
    },
    {
      id: 'ch08-q11',
      question: `Why do Linux and Windows mostly use the "ostrich algorithm" for application locks instead of the Banker's algorithm?`,
      choices: [
        { text: 'Because the Banker\'s algorithm gives wrong answers.', correct: false, why: 'It is correct; it just needs information and assumptions general-purpose systems cannot provide.' },
        { text: 'Because deadlock is impossible on modern hardware.', correct: false, why: 'Deadlock is a logical property of lock usage; hardware does not prevent it.' },
        { text: 'Because the kernel cannot see application locks at all.', correct: false, why: 'Many locks (futexes, kernel objects) do involve the kernel; the reason is cost and missing information, not visibility.' },
        { text: 'Because it needs every process to declare its maximum in advance, assumes fixed processes and resources, and costs a safety check on every request.', correct: true, why: 'Those costs and assumptions do not fit general-purpose OSes, so they leave deadlock avoidance to programmers (lock ordering).' },
      ],
    },
  ],
};
