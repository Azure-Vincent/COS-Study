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
  summary: `You'll get the four conditions for deadlock, how to read resource-allocation graphs, and the four ways to deal with it: prevention, avoidance (the Banker's algorithm), detection and recovery, or just ignoring it.`,
  bigIdea: `Picture four cars at a four-way stop. Each one inches forward and ends up blocking the car to its left. Nobody can move, nobody's willing to back up, so they all sit there forever. A <b>deadlock</b> is that exact situation with processes: each one holds something and waits for something another one holds, all the way around a cycle. A race condition gives you wrong answers. A deadlock is different: you get no answers at all.`,
  objectives: [
    `Name the four Coffman conditions and explain why each one is necessary, yet all four together still aren't sufficient.`,
    `Look at a resource-allocation graph and decide whether a cycle means a guaranteed deadlock or only a possible one.`,
    `Explain which condition each prevention technique breaks, and why lock ordering is the one people actually use.`,
    `Run the Banker's safety and resource-request algorithms by hand, and either give a safe sequence or reject the request.`,
    `Run the multiple-instance detection algorithm, pick out the deadlocked processes, and describe your options for recovery.`,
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
            { term: 'Resource', html: `Anything a process has to get hold of before it can use it: a mutex lock, a semaphore, a printer, a block of memory. One resource type can have several identical <b>instances</b>. Using a resource always goes in three steps: <b>request → use → release</b>.` },
            { term: 'Deadlock', html: `A set of processes where every single one is waiting for an event (usually a resource being released) that only another process in that same set can cause.` },
            { term: 'Starvation', html: `One process waits indefinitely while the others keep making progress. Compare that with deadlock, where nobody in the set makes any progress.` },
          ],
        },
        { type: 'note', title: 'Deadlock vs. starvation', html: `Starvation is an unfairness problem. The system as a whole is still moving; one process just keeps losing. Deadlock is a full standstill. The processes in the set can never proceed, no matter how long you wait, because each one is waiting on another member of the same set. A starving process might get lucky eventually. A deadlocked one can't.` },
        {
          type: 'check',
          question: `In the first readers-writers solution, a writer waits for hours because new readers keep showing up. Is that a deadlock?`,
          choices: [
            { text: 'Yes, since the writer waits indefinitely.', correct: false, why: `Waiting a long time isn't enough. In a deadlock <i>nobody</i> in the set makes progress, and here the readers are doing just fine.` },
            { text: `No, it's starvation: everyone else keeps making progress while the writer keeps getting passed over.`, correct: true, why: `The writer could go the moment read_count hits 0. The system is moving, it's just not being fair.` },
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
        { type: 'p', html: `You can only get a deadlock if all four of these are true at the same time:` },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Mutual exclusion</b>: at least one resource can't be shared (only one process can use it at a time).`,
            `<b>Hold and wait</b>: a process is holding at least one resource while it waits to get more.`,
            `<b>No preemption</b>: nobody can take a resource away. A process gives it up only when it chooses to.`,
            `<b>Circular wait</b>: there's a cycle P0 → P1 → … → Pn → P0, where each process waits for a resource the next one holds.`,
          ],
        },
        { type: 'keyIdea', title: 'Necessary, not sufficient', html: `Every deadlock has all four conditions. But having all four doesn't guarantee a deadlock (Figure 8.2 shows one that doesn't lock up). A mnemonic that helps: <b>"My Hungry Neighbor Cycles"</b>, for <b>M</b>utual exclusion, <b>H</b>old and wait, <b>N</b>o preemption, <b>C</b>ircular wait.` },
        { type: 'note', title: 'Why each condition is needed', html: `Go through them one at a time. If the resource could be shared, nobody would ever have to wait for it. If processes never held one thing while waiting for another, a waiting process wouldn't be blocking anybody. If resources could be taken away, the OS could just break the standoff by force. And without a cycle, the chain of waits has to end at some process that isn't waiting, and that process will eventually finish and release what it holds. Take away any one of the four and the standstill can't form.` },
        {
          type: 'check',
          question: `All four Coffman conditions hold in a system right now. What can you conclude?`,
          choices: [
            { text: 'The system is deadlocked.', correct: false, why: `The conditions are necessary, not sufficient. With multi-instance resources you can have a cycle that still works itself out (Figure 8.2).` },
            { text: `A deadlock is possible, but it's not certain.`, correct: true, why: `You need all four for a deadlock, but they don't force one. You still have to check whether some process can finish and break the cycle.` },
            { text: 'No deadlock is possible.', correct: false, why: `That's backwards. Deadlock is ruled out only when at least one of the conditions fails.` },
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
        { type: 'p', html: `In a RAG, processes are circles and resource types are boxes, with one dot inside the box for each instance. A <b>request edge</b> P → R means P is waiting for R. An <b>assignment edge</b> R → P (drawn from a dot) means P is holding one instance of R.` },
        {
          type: 'keyIdea',
          title: 'Reading a RAG',
          html: `<ul><li><b>No cycle</b> → no deadlock.</li><li><b>A cycle where every resource in it has one instance</b> → deadlock, guaranteed.</li><li><b>A cycle with multi-instance resources</b> → maybe a deadlock. You have to check whether some process outside the cycle (or one that isn't waiting) can finish and release an instance that breaks the cycle.</li></ul>`,
        },
        {
          type: 'figure',
          html: FIG_8_1,
          caption: 'Figure 8.1: Deadlock. P1 holds R1 and requests R2; P2 holds R2 and requests R1. Single instances plus a cycle means deadlock. Solid arrows are assignments (resource → process). Dashed arrows are requests (process → resource).',
        },
        {
          type: 'figure',
          html: FIG_8_2,
          caption: `Figure 8.2: A cycle, but no deadlock: P1 → R1 → P3 → R2 → P1. R1 and R2 have two instances each (R1 is held by P2 and P3; R2 by P1 and P4). P2 and P4 aren't waiting on anything, so once P4 releases its R2 instance, P3 can go. Solid arrows are assignments. Dashed arrows are requests.`,
        },
        { type: 'note', title: 'Why multiple instances change the answer', html: `With one instance, "P3 waits for R2" really means "P3 waits for <i>the</i> process holding R2". With two instances, P3 is waiting for <i>either</i> holder, and one of those (P4) sits outside the cycle and isn't waiting for anything. So P4 finishes and releases its instance, P3 grabs it, finishes, and releases R1 so P1 can go. The cycle just dissolves.` },
        {
          type: 'reveal',
          prompt: `In Figure 8.2, say P4 also requested R1 (and P2 still holds the other R1 instance and isn't waiting on anything). Is there a deadlock now?`,
          answer: `Still no. P2 isn't waiting, so it'll finish and release its R1 instance. That instance can go to P1 or P4, and either of them can then finish, which frees an R2 instance for P3, and so on down the line. As long as one process in the picture can finish, the whole chain can unwind.`,
        },
        {
          type: 'check',
          question: `A RAG has a cycle P1 → R1 → P2 → R2 → P1, and R1 and R2 each have exactly one instance. Is there a deadlock?`,
          choices: [
            { text: 'Yes, guaranteed.', correct: true, why: `With single instances, each request in the cycle can only be satisfied by the next process in the cycle, and that one is waiting too. Nothing can break it.` },
            { text: 'Maybe; it depends on other processes.', correct: false, why: `That's the rule for multi-instance resources. With one instance per resource, there's no outside process that could hand over another copy.` },
            { text: 'No, a cycle alone never means deadlock.', correct: false, why: `With single-instance resources, a cycle is both necessary and sufficient for deadlock.` },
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
            `<b>Prevention</b>: design the system so at least one Coffman condition can never be true.`,
            `<b>Avoidance</b>: use advance knowledge of everyone's maximum needs, and only grant a request if the system stays in a safe state afterward (that's the Banker's algorithm).`,
            `<b>Detection and recovery</b>: let deadlocks happen, notice them, and then recover.`,
            `<b>Ignore the problem</b> (the "ostrich algorithm"). Most general-purpose OSes, Linux and Windows included, do this for application locks and leave it to the programmers.`,
          ],
        },
        { type: 'note', title: 'Why ignoring it is common', html: `Each of the other options costs something. Prevention restricts how programs can ask for resources. Avoidance needs information programs usually can't give you (their maximum needs) and adds a check to every single request. Detection costs periodic graph searches, and then recovery is painful. If deadlocks are rare, the cheapest overall policy is to let programmers avoid them (with lock ordering, say) and just restart the occasional stuck program.` },
        {
          type: 'check',
          question: `What's the big difference between prevention and avoidance?`,
          choices: [
            { text: 'Prevention makes one Coffman condition structurally impossible; avoidance lets all four hold but decides each request at run time to stay in a safe state.', correct: true, why: `Prevention is a design rule (lock ordering, for example). Avoidance is a run-time check (like the Banker's algorithm), and it needs to know maximum needs.` },
            { text: 'Prevention detects deadlocks after they happen; avoidance stops them beforehand.', correct: false, why: `Catching it after the fact is the third strategy, detection and recovery. Prevention and avoidance both stop deadlock before it happens.` },
            { text: 'They are two names for the same thing.', correct: false, why: `They act at different times and in different ways: design time vs. every request at run time.` },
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
          caption: 'Prevention techniques, one for each Coffman condition',
          headers: ['Condition', 'How to break it', 'Drawback'],
          rows: [
            ['Mutual exclusion', 'make resources sharable (read-only files)', 'impossible for inherently exclusive things like locks or printers'],
            ['Hold and wait', 'request all resources at once before starting, or release everything you hold before requesting more', 'low utilization; starvation of processes needing many popular resources'],
            ['No preemption', 'if a request cannot be granted, take away (preempt) what the requester holds, and it restarts later', 'only works for resources whose state can be saved, like the CPU or memory, not mutexes'],
            ['Circular wait', 'number all resource types and always request in increasing order', 'programmers must follow the order. This is the most practical method and is used in real kernels'],
          ],
        },
        { type: 'keyIdea', title: 'Why ordering works', html: `If every process asks for resources in increasing numeric order, then the resource numbers go strictly up along any chain of waits. So the chain can never loop back around to where it started.` },
        {
          type: 'example',
          title: 'Ordering in action',
          intro: `Thread A runs <code>lock(m1); lock(m2);</code> and thread B runs <code>lock(m2); lock(m1);</code>. Give the locks numbers: m1 = 1, m2 = 2.`,
          steps: [
            `With no ordering: A grabs m1, B grabs m2, then A waits for m2 (B has it) and B waits for m1 (A has it). That's a cycle, so you've got a deadlock.`,
            `Now apply the rule "always lock in increasing order": B has to lock m1 before m2, same as A.`,
            `Whoever gets m1 first is now the only one who can go on to ask for m2. The other thread waits for m1 <i>while holding nothing</i>, so it isn't blocking anybody.`,
            `A process holding number k only ever waits for some number bigger than k. A cycle would need a wait that goes from a higher number back to a lower one, and the rule doesn't allow that.`,
          ],
          conclusion: `This is the same fix used in the dining-philosophers code from Chapter 7: always pick up the lower-numbered chopstick first.`,
        },
        {
          type: 'check',
          question: `A system spools all printer output to disk, and a daemon prints the files one at a time. Which Coffman condition does that break for user processes?`,
          choices: [
            { text: 'Hold and wait', correct: false, why: `Processes can still hold other resources while they wait for something. Spooling doesn't change that.` },
            { text: 'Mutual exclusion', correct: true, why: `Lots of processes can "print" to the spool at once, so from their point of view the printer has effectively become sharable.` },
            { text: 'Circular wait', correct: false, why: `Spooling doesn't put any order on requests.` },
            { text: 'No preemption', correct: false, why: `Nothing gets taken away from anybody.` },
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
          html: `A state is <b>safe</b> if you can find some ordering of all the processes (a <b>safe sequence</b>) &lt;Pa, Pb, …&gt; where each process's remaining need can be covered by what's available right now plus everything held by the processes ahead of it in the sequence. Safe means no deadlock is possible. <b>Unsafe means a deadlock is possible, but not certain.</b> Avoidance algorithms keep the system in safe states.`,
        },
        { type: 'note', title: 'The banker analogy', html: `Think of a bank with limited cash and customers who each have a credit limit. The banker never makes a loan unless, after it, there's still some order in which every customer could be paid up to their full limit, finish their project and pay the bank back. "Safe" doesn't mean everybody gets money right now. It means there's a guaranteed way out even in the worst case, where every customer asks for their maximum.` },
        { type: 'p', html: `<b>The Banker's algorithm</b> (for multiple instances). With n processes and m resource types, it keeps track of:` },
        {
          type: 'definitions',
          title: "Banker's data structures",
          items: [
            { term: 'Available[m]', html: `How many free instances there are of each type.` },
            { term: 'Max[n][m]', html: `The maximum demand each process declared up front.` },
            { term: 'Allocation[n][m]', html: `What each process is holding right now.` },
            { term: 'Need[n][m]', html: `<code>Need = Max − Allocation</code>: what each process might still ask for.` },
          ],
        },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Safety algorithm.</b> (1) Set Work = Available and Finish[i] = false for every i. (2) Find an i with Finish[i] = false and Need<sub>i</sub> ≤ Work (in every component). (3) Pretend it finishes: Work = Work + Allocation<sub>i</sub>, Finish[i] = true, then go back to step 2. (4) If every Finish ends up true, the state is safe.`,
            `<b>The convention we use here:</b> sweep P0, P1, …, P(n−1) over and over, taking each process that fits as you pass it. Other orders can give you a different safe sequence, and any valid one counts.`,
            `<b>Resource-request algorithm</b> for a request vector Request<sub>i</sub>: (1) if Request<sub>i</sub> &gt; Need<sub>i</sub>, that's an error (the process went over its claim); (2) if Request<sub>i</sub> &gt; Available, the process has to wait; (3) otherwise, pretend to grant it: Available −= Request, Allocation<sub>i</sub> += Request, Need<sub>i</sub> −= Request. Then run the safety algorithm. If it comes back safe, grant the request. If not, roll it back and make the process wait.`,
          ],
        },
        { type: 'note', title: 'Why Work grows by Allocation, not Need', html: `When we "pretend" process i finishes, we first imagine handing it its remaining Need (we can, since Need ≤ Work). Then it finishes and gives back <i>everything</i> it has: its Allocation plus the Need it just borrowed. The net effect on Work is −Need + (Allocation + Need) = +Allocation.` },
        {
          type: 'table',
          caption: 'Worked example 8.1: the state (totals A = 10, B = 5, C = 7)',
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
          title: "Worked example 8.1: the Banker's algorithm, start to finish",
          intro: `Five processes, P0 through P4, and three resource types A, B, C with 10, 5 and 7 instances in total. You'll find the current Allocation and Max in the table above.`,
          steps: [
            `<b>Step 1, Available.</b> Add up what's allocated: A = 0+2+3+2+0 = 7, B = 1+0+0+1+0 = 2, C = 0+0+2+1+2 = 5. So Available = (10−7, 5−2, 7−5) = <b>(3, 3, 2)</b>.`,
            `<b>Step 2, Need = Max − Allocation</b>, already worked out in the table above: P0 (7,4,3), P1 (1,2,2), P2 (6,0,0), P3 (0,1,1), P4 (4,3,1).`,
            `<b>Step 3, safety check, first sweep.</b> Work = (3, 3, 2). P0 needs (7,4,3), but 7 &gt; 3, so skip it. P1 needs (1,2,2) ≤ (3,3,2), so it can finish: Work = (3,3,2) + (2,0,0) = (5, 3, 2).`,
            `P2 needs (6,0,0), and 6 &gt; 5, so skip it.`,
            `P3 needs (0,1,1) ≤ (5,3,2), so it fits: Work = (5,3,2) + (2,1,1) = (7, 4, 3).`,
            `P4 needs (4,3,1) ≤ (7,4,3), so it fits too: Work = (7,4,3) + (0,0,2) = (7, 4, 5).`,
            `<b>Second sweep.</b> P0 needs (7,4,3) ≤ (7,4,5), so now it fits: Work = (7,4,5) + (0,1,0) = (7, 5, 5).`,
            `P2 needs (6,0,0) ≤ (7,5,5), so it fits: Work = (7,5,5) + (3,0,2) = (10, 5, 7).`,
          ],
          conclusion: `Everybody can finish, so the state is <b>SAFE</b> with sequence <b>&lt;P1, P3, P4, P0, P2&gt;</b>. (Quick sanity check: the final Work, (10, 5, 7), matches the totals.) The textbook's &lt;P1, P3, P4, P2, P0&gt; is valid too.`,
        },
        {
          type: 'table',
          caption: 'Worked example 8.1: safety trace',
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
          caption: `Try it: this is the state from Worked example 8.1. Step through the safety algorithm and compare the Work vector with the trace table. Then drop Available to (2, 3, 0) and watch the sequence change, or bump up P3's Max until the state turns unsafe.`,
        },
        {
          type: 'example',
          title: 'Worked example 8.2: resource requests in the same state',
          intro: `Start from the state in Worked example 8.1 (Available = (3, 3, 2)).`,
          steps: [
            `<b>(a) P1 requests (1, 0, 2).</b> Check 1: (1,0,2) ≤ Need<sub>1</sub> (1,2,2) ✓. Check 2: (1,0,2) ≤ Available (3,3,2) ✓.`,
            `Pretend to grant it: Available = (2, 3, 0), Allocation<sub>1</sub> = (3, 0, 2), Need<sub>1</sub> = (0, 2, 0).`,
            `Run the safety algorithm (the trace is in the table below): P1 (5 3 2), P3 (7 4 3), P4 (7 4 5), P0 (7 5 5), P2 (10 5 7). It's safe (&lt;P1, P3, P4, P0, P2&gt;), so <b>grant the request</b>.`,
            `<b>(b) Next, P4 requests (3, 3, 0).</b> (3,3,0) ≤ Need<sub>4</sub> (4,3,1) ✓, but is (3,3,0) ≤ Available (2,3,0)? No, because 3 &gt; 2. There just aren't enough free resources, so <b>P4 has to wait</b>.`,
            `<b>(c) Instead, P0 requests (0, 2, 0).</b> (0,2,0) ≤ Need<sub>0</sub> (7,4,3) ✓ and ≤ Available (2,3,0) ✓. Pretend: Available = (2, 1, 0).`,
            `Safety: P0 needs (7,2,3), no; P1 needs (0,2,0), but B 2 &gt; 1, no; P2 needs (6,0,0), no; P3 needs (0,1,1), but C 1 &gt; 0, no; P4 needs (4,3,1), no.`,
            `Nobody can finish, so the state is <b>unsafe</b>. <b>Deny the request and roll back</b>, even though the resources are physically sitting there.`,
          ],
          conclusion: `In both (b) and (c) the process ends up waiting, but for different reasons. In (b) the resources simply aren't there. In (c) they are there, but handing them out would leave no guaranteed way for everyone to finish.`,
        },
        {
          type: 'table',
          caption: 'Worked example 8.2(a): safety trace after granting P1 (1, 0, 2)',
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
          caption: 'Try it: this replays Worked example 8.2(a), with P1 requesting (1, 0, 2). Confirm the request gets granted. Then change it to P0 asking for (0, 2, 0) (part c) and watch the safety check fail even though Available covers it.',
        },
        {
          type: 'check',
          question: `In Worked example 8.2(c), the request (0, 2, 0) fits inside both Need<sub>0</sub> and Available. So why does it still get denied?`,
          choices: [
            { text: 'Because P0 already holds a B instance.', correct: false, why: `Holding resources is totally normal. The algorithm only checks Need and Available, then safety.` },
            { text: 'Because after the pretend grant, Available = (2, 1, 0) and no process\'s Need fits, so no safe sequence exists.', correct: true, why: `Avoidance refuses any grant that lands in an unsafe state, even when the resources are physically free.` },
            { text: 'Because the system would be deadlocked immediately.', correct: false, why: `Unsafe isn't the same as deadlocked. It means the OS can't guarantee anymore that every process will finish.` },
          ],
        },
        {
          type: 'check',
          question: `Work = (3, 3, 2) and a process's Need is (1, 4, 0). Its Need adds up to 5, which is less than Work's total of 8. Can you pick it?`,
          choices: [
            { text: 'Yes, because 5 ≤ 8.', correct: false, why: `Comparing sums is a classic mistake. Different resource types aren't interchangeable.` },
            { text: 'No, because B: 4 &gt; 3. Need ≤ Work must hold for every component.', correct: true, why: `Each resource type gets checked on its own. One shortfall is all it takes to rule the process out.` },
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
        { type: 'p', html: `<b>Single instance of each resource:</b> squash the RAG down into a <b>wait-for graph</b> (Pi → Pj means Pi is waiting for a resource Pj holds). You have a deadlock if and only if the wait-for graph has a cycle. Searching for a cycle costs O(n²).` },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">P1</div><div class="arrow">waits for R2, held by →</div><div class="cell">P2</div><div class="arrow">waits for R1, held by →</div><div class="cell bad">P1 (cycle)</div></div>`,
          caption: 'Figure 8.1 squashed into a wait-for graph: P1 → P2 → P1. The resource nodes are gone, and all that\'s left is "who waits for whom".',
        },
        { type: 'p', html: `<b>Multiple instances:</b> run something like the Banker's algorithm, but use the current <b>Request</b> matrix instead of Need. Start with Work = Available, and set Finish[i] = true for any process that holds nothing. Keep finding an unfinished process with Request<sub>i</sub> ≤ Work, and add its Allocation to Work. Whatever's left unfinished at the end is deadlocked.` },
        { type: 'note', title: 'Why Request and not Need', html: `Avoidance plans for the worst case (every process might ask for its full Max), so it uses Need. Detection asks a different question: given what processes are <i>actually waiting for right now</i>, can all of them eventually be satisfied? It's optimistic. It assumes that a process whose current request can be granted will finish and release everything without asking for more. If that turns out to be wrong, the next detection run will catch it.` },
        {
          type: 'table',
          caption: 'Worked example 8.3: the state (totals A = 7, B = 2, C = 6; Available = (0, 0, 0))',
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
          title: 'Worked example 8.3: detection with multiple instances',
          intro: `Totals: A = 7, B = 2, C = 6. Available = (0, 0, 0). Allocation and Request are in the table above.`,
          steps: [
            `Work = (0,0,0). P0's request (0,0,0) ≤ Work, so Work = (0,0,0) + (0,1,0) = (0,1,0).`,
            `P1's (2,0,2) doesn't fit.`,
            `P2's (0,0,0) fits, so Work = (0,1,0) + (3,0,3) = (3,1,3).`,
            `P3's (1,0,0) fits, so Work = (3,1,3) + (2,1,1) = (5,2,4).`,
            `P4's (0,0,2) fits, so Work = (5,2,4) + (0,0,2) = (5,2,6).`,
            `Now P1's (2,0,2) fits, so Work = (5,2,6) + (2,0,0) = (7,2,6). Everybody finishes: <b>no deadlock</b> (order &lt;P0, P2, P3, P4, P1&gt;).`,
            `<b>Now change one thing:</b> P2 also asks for one more C, so Request<sub>2</sub> = (0,0,1). This time only P0 can finish (Work = (0,1,0)), and none of the other requests fit: P1 needs A, P2 needs C, P3 needs A, P4 needs C, and Work has zero of either.`,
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
          caption: `Try it: this is Worked example 8.3. Step through detection and confirm everybody finishes in the order P0, P2, P3, P4, P1. Then change P2's request to (0, 0, 1) and watch P1 through P4 stay unfinished (deadlocked).`,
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
          caption: 'The "change one thing" version: Request2 = (0, 0, 1). Only P0 finishes, and P1, P2, P3 and P4 get reported as deadlocked. Try releasing a resource (raise Available) to see which single extra instance would break the deadlock.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Terminate processes</b>: kill every deadlocked process (simple, but expensive), or kill them one at a time until the cycle goes away, choosing victims by priority, work done or resources held.`,
            `<b>Preempt resources</b>: pick a victim, take its resources, and roll it back to a safe checkpoint. Watch out for starvation so the same process doesn't get picked every time (one way: count rollbacks as part of the cost).`,
          ],
        },
        {
          type: 'check',
          question: `Detection finds P1 through P4 deadlocked. The OS aborts P3 (which holds (2, 1, 1)). Using the changed state from Worked example 8.3 (Work = (0, 1, 0) after P0), what happens next?`,
          choices: [
            { text: 'Still deadlocked: freeing P3\'s resources doesn\'t help anyone.', correct: false, why: `Work becomes (2, 2, 1). P2 needs (0, 0, 1), and that fits now.` },
            { text: 'Work becomes (2, 2, 1); P2\'s (0, 0, 1) fits, then P2 returns (3, 0, 3), and P1 and P4 can finish too.', correct: true, why: `Aborting one victim was enough here. After P2, Work = (5, 2, 4), which covers P1 (2, 0, 2) and P4 (0, 0, 2).` },
            { text: 'All remaining processes must also be aborted.', correct: false, why: `The whole point of aborting one at a time and re-running detection is to avoid killing more processes than you need to.` },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common deadlock mistakes',
          items: [
            `Saying "a cycle means deadlock" without checking whether there are multiple instances.`,
            `Saying "unsafe means deadlocked". Unsafe only means a deadlock <i>might</i> happen.`,
            `In the Banker's algorithm, comparing <b>Max</b> (instead of <b>Need</b>) against Work, or adding <b>Need</b> (instead of <b>Allocation</b>) to Work when a process finishes. A finishing process gives back what it holds.`,
            `Comparing vectors by adding them up. Need ≤ Work has to hold for <b>every component</b>.`,
            `Forgetting to check Request ≤ Need and Request ≤ Available before you pretend to grant a request.`,
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'What are the four Coffman conditions?', a: `Mutual exclusion, hold and wait, no preemption and circular wait.` },
    { q: 'When does a cycle in a RAG guarantee a deadlock?', a: `When every resource type in the cycle has exactly one instance.` },
    { q: `What's the difference between prevention and avoidance?`, a: `Prevention makes one of the four conditions structurally impossible. Avoidance lets all four hold, but decides each request at run time using maximum-need information, so the system stays in a safe state.` },
    { q: "In the Banker's algorithm, what gets added to Work when you pick a process?", a: `That process's <b>Allocation</b>, meaning the resources it gives back when it finishes.` },
  ],
  practice: [
    {
      id: 'ch08-p1',
      level: 'Easy',
      prompt: `For each one, say which Coffman condition it breaks: (a) spooling all printer output to disk, (b) making threads acquire locks in alphabetical order, (c) requesting every resource at program start, (d) the OS taking memory away from a waiting process.`,
      answer: `(a) <b>Mutual exclusion</b>: the printer has effectively become sharable, since lots of processes can "print" to the spool at once.<br>(b) <b>Circular wait</b>.<br>(c) <b>Hold and wait</b>.<br>(d) <b>No preemption</b>.`,
    },
    {
      id: 'ch08-p2',
      level: 'Easy',
      prompt: `Thread A runs <code>lock(m1); lock(m2); … unlock(m2); unlock(m1);</code> and thread B runs <code>lock(m2); lock(m1); …</code>. Show the interleaving that deadlocks, and give a one-line fix.`,
      answer: `A: <code>lock(m1)</code> ✓. Context switch. B: <code>lock(m2)</code> ✓. B: <code>lock(m1)</code> blocks, since A has it. A: <code>lock(m2)</code> blocks, since B has it. Now they both wait forever.<br><b>Fix:</b> have B lock m1 before m2 as well, so every thread uses the same lock order.`,
    },
    {
      id: 'ch08-p3',
      level: 'Medium',
      prompt: `A system has 3 identical printers shared by 2 processes, and each needs at most 2. Can it deadlock? What about 3 processes, each needing at most 2? (Hint: find the worst case.)`,
      answer: `<b>Two processes:</b> worst case, each one holds 1 printer, which leaves 1 free. Whoever asks next gets it, finishes and releases 2, so there's <b>no deadlock</b>.<br><b>Three processes:</b> worst case, each one holds 1, which leaves 0 free. All three ask for a second printer and there's none to give, so <b>deadlock is possible</b>.<br>(The general rule: no deadlock if the total &gt; Σ(max<sub>i</sub> − 1).)`,
    },
    {
      id: 'ch08-p4',
      level: 'Medium',
      prompt: `Draw a RAG for this: R1 (1 instance) is held by P1; R2 (1 instance) is held by P2; P1 requests R2; P3 requests R1. Is there a deadlock?`,
      answer: `${FIG_P4}<br>The edges are R1 → P1, R2 → P2, P1 → R2 and P3 → R1 (solid = assignment, dashed = request). There's <b>no cycle</b>, because P2 isn't waiting for anything, so there's <b>no deadlock</b>. P2 finishes and releases R2. P1 gets R2, finishes and releases R1. Then P3 gets R1.`,
    },
    {
      id: 'ch08-p5',
      level: 'Medium',
      prompt: `Resource types A, B, C, D. Available = (1, 5, 2, 0).<br>P0: Allocation 0 0 1 2, Max 0 0 1 2<br>P1: Allocation 1 0 0 0, Max 1 7 5 0<br>P2: Allocation 1 3 5 4, Max 2 3 5 6<br>P3: Allocation 0 6 3 2, Max 0 6 5 2<br>P4: Allocation 0 0 1 4, Max 0 6 5 6<br>(a) Work out Need. (b) Is the state safe? Give a safe sequence. (c) Can a request of (0, 4, 2, 0) from P1 be granted right away?`,
      answer: `<b>(a) Need:</b> P0 (0,0,0,0), P1 (0,7,5,0), P2 (1,0,0,2), P3 (0,0,2,0), P4 (0,6,4,2).<br><br><b>(b)</b> Safety check, starting from Work = (1,5,2,0):<br>1. Work (1 5 2 0): pick P0, Need (0 0 0 0), + Allocation (0 0 1 2) → (1 5 3 2)<br>2. Work (1 5 3 2): pick P2, Need (1 0 0 2), + Allocation (1 3 5 4) → (2 8 8 6)<br>3. Work (2 8 8 6): pick P3, Need (0 0 2 0), + Allocation (0 6 3 2) → (2 14 11 8)<br>4. Work (2 14 11 8): pick P4, Need (0 6 4 2), + Allocation (0 0 1 4) → (2 14 12 12)<br>5. Work (2 14 12 12): pick P1, Need (0 7 5 0), + Allocation (1 0 0 0) → (3 14 12 12)<br>It's <b>safe</b>, with sequence <b>&lt;P0, P2, P3, P4, P1&gt;</b>.<br><br><b>(c)</b> Request (0,4,2,0) ≤ Need<sub>1</sub> (0,7,5,0) ✓, and ≤ Available (1,5,2,0) ✓. Pretend to grant it: Available = (1,1,0,0), Allocation<sub>1</sub> = (1,4,2,0), Need<sub>1</sub> = (0,3,3,0). Safety:<br>1. Work (1 1 0 0): pick P0, Need (0 0 0 0), + Allocation (0 0 1 2) → (1 1 1 2)<br>2. Work (1 1 1 2): pick P2, Need (1 0 0 2), + Allocation (1 3 5 4) → (2 4 6 6)<br>3. Work (2 4 6 6): pick P3, Need (0 0 2 0), + Allocation (0 6 3 2) → (2 10 9 8)<br>4. Work (2 10 9 8): pick P4, Need (0 6 4 2), + Allocation (0 0 1 4) → (2 10 10 12)<br>5. Work (2 10 10 12): pick P1, Need (0 3 3 0), + Allocation (1 4 2 0) → (3 14 12 12)<br>It's still safe, so <b>yes, the request can be granted</b>.`,
    },
    {
      id: 'ch08-p6',
      level: 'Medium',
      prompt: `Available = (1, 1, 1). Allocation: P0 (1,1,0), P1 (2,0,1), P2 (1,1,1). Max: P0 (4,3,1), P1 (2,1,2), P2 (3,3,3). Is the state safe?`,
      answer: `Need: P0 (3,2,1), P1 (0,1,1), P2 (2,2,2). Work = (1,1,1). P1's need (0,1,1) fits, so Work = (1,1,1) + (2,0,1) = (3,1,2). Now P0 needs B = 2 &gt; 1, and P2 needs B = 2 &gt; 1. Neither one can finish, so the state is <b>UNSAFE</b>. (That doesn't mean there's a deadlock yet. It just means one is possible.)`,
    },
    {
      id: 'ch08-p7',
      level: 'Medium',
      prompt: `Detection: Available = (0, 0, 0). Allocation: P0 (1,0,1), P1 (1,1,0), P2 (0,1,0), P3 (0,0,1). Request: P0 (0,1,1), P1 (1,0,0), P2 (0,0,0), P3 (1,1,0). Which processes, if any, are deadlocked?`,
      answer: `Work = (0,0,0). P2's request (0,0,0) fits, so P2 finishes and Work = (0,1,0). P0 asks for (0,1,1), but C 1 &gt; 0. P1 asks for (1,0,0), but A 1 &gt; 0. P3 asks for (1,1,0), but A 1 &gt; 0. Nothing else fits, so <b>P0, P1 and P3 are deadlocked</b>.`,
    },
    {
      id: 'ch08-p8',
      level: 'Exam',
      prompt: `Explain why resource ordering prevents deadlock, and why real operating systems prefer it over the Banker's algorithm.`,
      answer: `With a global order, a process holding resource number k only ever waits for resources numbered higher than k. So in any chain of waiting processes, the numbers strictly go up, which means the chain can never get back to where it started. A cycle (circular wait) just can't happen.<br>Real systems prefer it because it costs nothing at run time and doesn't need to know anyone's maximum needs ahead of time. The Banker's algorithm needs every process to declare its maximum, assumes a fixed number of processes and resources, and runs an O(m·n²) check on every request. None of that fits a general-purpose operating system.`,
    },
  ],
  quiz: [
    {
      id: 'ch08-q1',
      question: `A program that uses mutexes deadlocks. Which statement has to be true?`,
      choices: [
        { text: 'At least one thread holds a lock while waiting for another lock, and the waits form a cycle.', correct: true, why: `Every deadlock satisfies all four Coffman conditions, and that includes hold and wait and circular wait.` },
        { text: 'Some thread was preempted while holding a lock.', correct: false, why: `CPU preemption has nothing to do with it. "No preemption" is about resources, and here those are never taken away.` },
        { text: 'The program has a race condition that corrupted a lock variable.', correct: false, why: `Deadlock happens with perfectly correct locks. It's about the order you grab them in.` },
        { text: 'The program ran on a single core.', correct: false, why: `Deadlock can happen on any number of cores.` },
      ],
    },
    {
      id: 'ch08-q2',
      question: `In Figure 8.2 (cycle P1 → R1 → P3 → R2 → P1, with two instances each), why isn't there a deadlock?`,
      choices: [
        { text: 'Because the cycle has only two processes.', correct: false, why: `A two-process cycle with single instances (Figure 8.1) is a deadlock. Size has nothing to do with it.` },
        { text: 'Because request edges do not count in a cycle.', correct: false, why: `A cycle in a RAG alternates between request and assignment edges.` },
        { text: 'Because R1 and R2 are sharable.', correct: false, why: `Each instance is still used by one process at a time. Having two instances isn't the same as being sharable.` },
        { text: 'Because P2 and P4 hold instances but are not waiting, so they can finish and release instances that let P1 or P3 proceed.', correct: true, why: `With multiple instances, a waiting process can be satisfied by any holder, including one outside the cycle.` },
      ],
    },
    {
      id: 'ch08-q3',
      question: `A system has 5 identical tape drives and n processes, each needing at most 3. What's the biggest n where deadlock is impossible? (Use: no deadlock if total &gt; Σ(max<sub>i</sub> − 1).)`,
      choices: [
        { text: 'n = 2', correct: true, why: `Worst case, each holds 2 (= 4 drives), leaving 1 free, so someone can finish. With n = 3, Σ = 6 ≥ 5: holdings of 2, 2, 1, for example, leave 0 free while everyone waits, so deadlock is possible.` },
        { text: 'n = 1', correct: false, why: `Too cautious. With n = 2, Σ(3 − 1) = 4 &lt; 5, which is still safe.` },
        { text: 'n = 3', correct: false, why: `Σ(3 − 1) = 6, and that's not less than 5. Holdings of 2, 2, 1 use up all 5 drives, and every process still wants more.` },
        { text: 'n = 5', correct: false, why: `Each process could hold 1 drive, using all 5, and then they all wait for a second one.` },
      ],
    },
    {
      id: 'ch08-q4',
      question: `Why does "request all resources at program start" prevent deadlock?`,
      choices: [
        { text: 'It breaks hold and wait: a process never holds some resources while waiting for others.', correct: true, why: `Either it gets everything at once, or it waits while holding nothing, so it isn't blocking anyone.` },
        { text: 'It breaks mutual exclusion.', correct: false, why: `The resources are still used exclusively.` },
        { text: 'It breaks no preemption.', correct: false, why: `Nothing gets taken away from a process.` },
        { text: 'It breaks circular wait directly by numbering resources.', correct: false, why: `Numbering is the ordering technique. All-at-once gets rid of holding while waiting, and any cycle becomes impossible as a side effect.` },
      ],
    },
    {
      id: 'ch08-q5',
      question: `Why is "no preemption" hard to break for mutex locks, when it's easy for the CPU?`,
      choices: [
        { text: 'Because taking a mutex away mid-critical-section would expose the protected data in a half-updated state; the CPU\'s state, by contrast, can be saved and restored.', correct: true, why: `Preemption only works for resources whose state you can save, like CPU registers or memory pages.` },
        { text: 'Because mutexes are implemented in hardware.', correct: false, why: `They're usually software objects built on top of atomic instructions. The problem is the data they protect.` },
        { text: 'Because the OS does not know which thread holds a mutex.', correct: false, why: `Even if it did know, yanking the lock away would break the invariants the lock is protecting.` },
      ],
    },
    {
      id: 'ch08-q6',
      question: `Available = (1, 0, 2). P0 has Allocation (1, 1, 0) and Need (2, 1, 0). P1 has Allocation (0, 1, 1) and Need (1, 0, 1). Is the state safe?`,
      choices: [
        { text: 'No, because P0\'s Need (2, 1, 0) exceeds Available.', correct: false, why: `P0 doesn't have to go first. Check whether anyone can finish and give resources back.` },
        { text: 'Safe, because the sum of Available (3) is at least the sum of P1\'s Need (2).', correct: false, why: `Comparing sums is a classic mistake, and safety needs <i>every</i> process to finish, not only one.` },
        { text: 'Unsafe: P1 can finish (Work becomes (1, 1, 3)), but then P0 needs A = 2 &gt; 1.', correct: true, why: `Work = (1,0,2) + (0,1,1) = (1,1,3). P0's Need (2,1,0) fails on A. There's no safe sequence.` },
        { text: 'Safe with sequence &lt;P1, P0&gt;.', correct: false, why: `After P1, Work = (1,1,3), and P0 needs 2 of A.` },
      ],
    },
    {
      id: 'ch08-q7',
      question: `A process makes a request where Request<sub>i</sub> &gt; Need<sub>i</sub>. What does the resource-request algorithm do?`,
      choices: [
        { text: 'Makes the process wait until resources are free.', correct: false, why: `Waiting is what happens when Request &gt; Available. Going over Need is a different problem, and a fatal one.` },
        { text: 'Grants it if the resulting state is safe.', correct: false, why: `It never even gets to the safety check, because the request breaks the process's declared maximum.` },
        { text: 'Raises an error: the process exceeded its declared maximum claim.', correct: true, why: `Avoidance only works if Max is honest. A process asking for more than that breaks the algorithm's assumptions.` },
        { text: 'Increases Max automatically.', correct: false, why: `Max is declared ahead of time. Changing it on the fly would throw out the basis for every past safety decision.` },
      ],
    },
    {
      id: 'ch08-q8',
      question: `In the Banker's safety algorithm, a student updates Work = Work + Need<sub>i</sub> when process i gets picked. What's wrong?`,
      choices: [
        { text: 'Nothing; Need is what the process returns.', correct: false, why: `A finishing process gives back what it holds, its Allocation (plus the Need it borrowed, which cancels out).` },
        { text: 'It should be Work + Max<sub>i</sub>.', correct: false, why: `The process doesn't actually hold Max until the imagined grant. Adding Max would count the Need part, which came out of Work, twice.` },
        { text: 'It should be Work − Need<sub>i</sub>.', correct: false, why: `That only models the grant and forgets that the process then finishes and releases its resources.` },
        { text: 'It should be Work + Allocation<sub>i</sub>, because the finishing process returns everything it holds.', correct: true, why: `Imagine the grant (−Need) and then the full release (+Allocation + Need), and it nets out to +Allocation.` },
      ],
    },
    {
      id: 'ch08-q9',
      question: `An avoidance algorithm says the current state is unsafe. What does that tell you?`,
      choices: [
        { text: 'A deadlock may occur in the future if processes request their maximums; the OS can no longer guarantee every process will finish.', correct: true, why: `Safe guarantees there's a way out. Unsafe just means that guarantee is gone.` },
        { text: 'Some processes are deadlocked right now.', correct: false, why: `Unsafe doesn't mean deadlocked. Processes might release resources early, or never ask for their full Max.` },
        { text: 'The system must abort a process immediately.', correct: false, why: `Avoidance never lets the system get into an unsafe state to begin with. Recovery is for deadlocks you've detected.` },
        { text: 'The Need matrix contains negative numbers.', correct: false, why: `Need = Max − Allocation is never negative as long as processes stay within their claims.` },
      ],
    },
    {
      id: 'ch08-q10',
      question: `In a system where every resource has a single instance, the wait-for graph is P1 → P2, P2 → P3, P3 → P1, P4 → P1. Which processes are deadlocked?`,
      choices: [
        { text: 'P1, P2 and P3 only', correct: false, why: `P4 isn't in the cycle, but it's waiting on P1, which is never going to release anything. So P4 can never move either.` },
        { text: 'None, since P4 can break the cycle', correct: false, why: `P4 doesn't hold anything anybody is waiting for, and it's waiting itself. It can't break anything.` },
        { text: 'All four: P1, P2, P3 in the cycle, and P4 waits on P1, which never progresses', correct: true, why: `Anything waiting on a deadlocked process is stuck forever too, and every process in this set is waiting on another member of it.` },
        { text: 'Only P4', correct: false, why: `The cycle P1 → P2 → P3 → P1 with single instances is a definite deadlock.` },
      ],
    },
    {
      id: 'ch08-q11',
      question: `Why do Linux and Windows mostly use the "ostrich algorithm" for application locks instead of the Banker's algorithm?`,
      choices: [
        { text: 'Because the Banker\'s algorithm gives wrong answers.', correct: false, why: `It's correct. It just needs information and assumptions that general-purpose systems can't provide.` },
        { text: 'Because deadlock is impossible on modern hardware.', correct: false, why: `Deadlock is a logical property of how you use locks. Hardware doesn't prevent it.` },
        { text: 'Because the kernel cannot see application locks at all.', correct: false, why: `Plenty of locks (futexes, kernel objects) do involve the kernel. The reason is cost and missing information; visibility isn't the issue.` },
        { text: 'Because it needs every process to declare its maximum in advance, assumes fixed processes and resources, and costs a safety check on every request.', correct: true, why: `Those costs and assumptions don't fit general-purpose OSes, so they leave deadlock avoidance up to programmers (lock ordering).` },
      ],
    },
  ],
};
