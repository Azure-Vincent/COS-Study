// Chapter 7 — Synchronization
export default {
  id: 'ch07',
  number: 7,
  slug: 'synchronization',
  title: 'Synchronization',
  unit: 'Concurrency',
  summary: 'Why shared data breaks under concurrency, and how locks, semaphores, monitors and condition variables make updates indivisible.',
  bigIdea: `When threads (or processes sharing memory) touch the same data at the same time, the result can depend on the exact timing, and the timing changes from run to run. Picture two roommates who share a whiteboard listing the milk in the fridge. Each one reads "2", goes shopping, and writes "3". They bought two cartons, but the board says 3. <b>Synchronization</b> is the set of tools (locks, semaphores, condition variables) that makes "read the board, update it" happen as one indivisible step.`,
  objectives: [
    'Explain why <code>counter++</code> is a race and trace an interleaving that loses an update.',
    'State the three requirements of a critical-section solution and test a proposed solution against them.',
    'Explain how Peterson\'s algorithm, test-and-set / compare-and-swap, mutexes and spinlocks provide mutual exclusion, and their limits.',
    'Trace semaphore values (including negative values) and use semaphores for mutual exclusion, counting and ordering.',
    'Solve the bounded-buffer, readers–writers and dining-philosophers problems with semaphores or monitors, and spot common synchronization bugs.',
  ],
  sections: [
    // ------------------------------------------------------------------ 7.1
    {
      id: 'ch07-race',
      number: '7.1',
      title: 'Race conditions, step by step',
      blocks: [
        { type: 'p', html: `Here is a race in real code: two threads each add 1 to a shared counter a million times. Both threads run the same function <code>inc</code>, and both touch the same global variable <code>counter</code>. Global variables live in the data segment, which all threads of a process share.` },
        {
          type: 'code',
          language: 'c',
          code: `#include <stdio.h>
#include <pthread.h>

long counter = 0;                      /* shared variable */

void *inc(void *arg) {
    (void)arg;
    for (int i = 0; i < 1000000; i++)
        counter++;                   /* NOT atomic: load, add, store */
    return NULL;
}

int main(void) {
    pthread_t a, b;
    pthread_create(&a, NULL, inc, NULL);
    pthread_create(&b, NULL, inc, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("counter = %ld (expected 2000000)\\n", counter);
    return 0;
}`,
          output: `counter = 1051300 (expected 2000000)
counter = 1120993 (expected 2000000)
counter = 1007659 (expected 2000000)`,
          caption: 'Three runs of the same program, three different wrong answers.',
        },
        { type: 'p', html: `Each run gives a different wrong answer. Why? Compiled without optimization, <code>counter++</code> becomes three machine instructions (real gcc output):` },
        {
          type: 'code',
          language: 'text',
          code: `mov   rax, QWORD PTR counter[rip]   ; 1. LOAD counter into register
add   rax, 1                        ; 2. ADD   1 to the register
mov   QWORD PTR counter[rip], rax   ; 3. STORE register back to counter`,
          caption: 'counter++ in x86-64 assembly: a read, a modify, and a write.',
        },
        { type: 'note', title: 'Why registers matter', html: `The ADD happens in a CPU register, not in memory. Every thread has its own copy of the registers (the OS saves and restores them on each context switch). So between the LOAD and the STORE, each thread is working on a <i>private copy</i> of the value. If another thread changes <code>counter</code> in memory during that window, the first thread does not see it, and its STORE overwrites the other thread's work.` },
        {
          type: 'example',
          title: 'Worked example 7.1 — The interleaving that loses an update',
          intro: `The counter starts at 5. Each thread has its own register (registers are per-thread), and a context switch can happen between any two instructions.`,
          steps: [
            `<b>Step 1.</b> Thread A: LOAD counter. A's reg = 5, B's reg = –, counter = 5.`,
            `<b>Step 2.</b> Thread A: ADD 1. A's reg = 6, B's reg = –, counter = 5. (The 6 exists only in A's register.)`,
            `<b>Step 3.</b> Timer interrupt: context switch to B. A's reg = 6 (saved), B's reg = –, counter = 5.`,
            `<b>Step 4.</b> Thread B: LOAD counter. A's reg = 6, B's reg = 5, counter = 5. B reads the <i>old</i> value because A never stored its result.`,
            `<b>Step 5.</b> Thread B: ADD 1. A's reg = 6, B's reg = 6, counter = 5.`,
            `<b>Step 6.</b> Thread B: STORE. A's reg = 6, B's reg = 6, counter = 6.`,
            `<b>Step 7.</b> Thread A: STORE (switch back to A). A's reg = 6, B's reg = 6, counter = 6. A writes the 6 it computed back in step 2, on top of B's 6.`,
          ],
          conclusion: `Two increments ran, but the counter went from 5 to 6, so one update was lost.`,
        },
        {
          type: 'table',
          caption: 'Worked example 7.1 as a table',
          headers: ['Step', 'Thread A', 'Thread B', "A's reg", "B's reg", 'counter'],
          rows: [
            ['1', 'LOAD counter', '', '5', '–', '5'],
            ['2', 'ADD 1', '', '6', '–', '5'],
            ['3', '<i>timer interrupt: context switch to B</i>', '', '6', '–', '5'],
            ['4', '', 'LOAD counter', '6', '5', '5'],
            ['5', '', 'ADD 1', '6', '6', '5'],
            ['6', '', 'STORE', '6', '6', '6'],
            ['7', 'STORE (switch back to A)', '', '6', '6', '6'],
          ],
        },
        { type: 'keyIdea', title: 'Race condition', html: `A <b>race condition</b> is any situation where the outcome depends on the order in which concurrent operations interleave. Even a single <code>add [mem], 1</code> instruction is not safe on a multicore machine without the special <code>lock</code> prefix, because two cores can both read the old value.` },
        {
          type: 'widget',
          name: 'raceCondition',
          props: { initial: 5, preset: 'lost-update' },
          caption: 'Try it: the preset reproduces Worked example 7.1. Step through it and watch one increment vanish. Then reorder the steps so A finishes its STORE before B LOADs (a serial order) and the counter reaches 7. Finally, turn on the mutex and notice that no interleaving can lose the update any more.',
        },
        {
          type: 'check',
          question: `Two threads each run <code>counter++</code> once on a counter that starts at 0. Which final values are possible?`,
          choices: [
            { text: 'Only 2', correct: false, why: 'That assumes each increment is indivisible. It is three instructions, and a switch between LOAD and STORE lets both threads read 0.' },
            { text: '1 or 2', correct: true, why: 'If the two LOAD-ADD-STORE sequences do not overlap, you get 2. If both threads LOAD 0 before either STOREs, both store 1 and one update is lost.' },
            { text: '0, 1 or 2', correct: false, why: 'Each thread always stores at least the value 1 (it loaded 0 or 1 and added 1), so 0 is impossible.' },
            { text: 'Any value, because the result is undefined garbage', correct: false, why: 'The result is unpredictable in <i>which</i> of the possible orders happens, but each possible order gives a well-defined value: 1 or 2.' },
          ],
        },
        {
          type: 'reveal',
          prompt: `In the million-iteration program, the totals were around 1.0–1.1 million, not 2 million. Why do so many updates get lost, rather than just a few?`,
          answer: `Each time a thread is preempted between its LOAD and STORE, the other thread may run many thousands of increments. When the first thread resumes, its single STORE writes back a stale value and wipes out all of them. On a multicore machine the two threads also run truly in parallel, so their load/add/store sequences overlap constantly.`,
        },
      ],
    },
    // ------------------------------------------------------------------ 7.2
    {
      id: 'ch07-cs-problem',
      number: '7.2',
      title: 'The critical-section problem',
      blocks: [
        { type: 'p', html: `To fix races we first need a precise statement of what "fixed" means. The code that touches shared data is singled out, and we ask for a protocol around it.` },
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Critical section (CS)', html: `A piece of code that accesses shared data. Each thread's code is structured as: <b>entry section</b> (ask permission) → <b>critical section</b> → <b>exit section</b> (release) → <b>remainder section</b>.` },
            { term: 'Mutual exclusion', html: `At most one thread is in its critical section at a time.` },
            { term: 'Progress', html: `If no thread is in its CS and some want to enter, then only the threads trying to enter take part in the decision, and the decision cannot be postponed forever. (A thread in its remainder section cannot block others.)` },
            { term: 'Bounded waiting', html: `There is a limit on how many times other threads can enter their CS after a thread has asked to enter and before it is allowed in. In other words, no starvation.` },
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">entry section <small>ask permission</small></div><div class="arrow">→</div><div class="cell accent">critical section <small>touch shared data</small></div><div class="arrow">→</div><div class="cell">exit section <small>release</small></div><div class="arrow">→</div><div class="cell muted">remainder section <small>everything else</small></div></div>`,
          caption: 'The structure of every thread in the critical-section problem. The loop repeats: after the remainder section the thread may come back to the entry section.',
        },
        { type: 'keyIdea', title: 'Three requirements of a correct solution', html: `<ol><li><b>Mutual exclusion</b>: at most one thread in the CS at a time.</li><li><b>Progress</b>: if the CS is free and someone wants in, someone gets in, and threads that are not trying cannot hold up the decision.</li><li><b>Bounded waiting</b>: a waiting thread cannot be passed over forever.</li></ol>` },
        { type: 'note', title: 'Why three requirements and not one', html: `Mutual exclusion alone is easy to achieve badly: "never let anyone in" satisfies it. Progress rules out solutions that stall when the CS is free. Bounded waiting rules out solutions that let one unlucky thread lose every race. Each requirement closes a loophole the others leave open.` },
        {
          type: 'check',
          question: `A lock lets threads in strictly alternately: thread 0, then 1, then 0, ... Thread 0 has finished and will not want the CS again for an hour. Thread 1 wants in now and must wait for thread 0. Which requirement is violated?`,
          choices: [
            { text: 'Mutual exclusion', correct: false, why: 'Only one thread is ever inside, so mutual exclusion holds.' },
            { text: 'Progress', correct: true, why: 'The CS is free and thread 1 wants in, but a thread in its remainder section (thread 0) is blocking the decision. That is exactly what progress forbids.' },
            { text: 'Bounded waiting', correct: false, why: 'Bounded waiting is about how many times <i>others</i> enter before you. Here nobody else enters at all; the problem is that the decision is stuck.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 7.3
    {
      id: 'ch07-peterson',
      number: '7.3',
      title: "Peterson's solution (two threads, software only)",
      blocks: [
        { type: 'p', html: `Peterson's solution uses only ordinary loads and stores to two shared variables. It works for exactly two threads, numbered 0 and 1.` },
        {
          type: 'code',
          language: 'c',
          code: `int turn;             /* whose turn it is to defer */
bool flag[2] = {false, false};   /* flag[i] = "thread i wants in" */

/* code for thread i (j = 1 - i is the other thread) */
while (true) {
    flag[i] = true;          /* I want to enter            */
    turn = j;                /* but you go first if you want */
    while (flag[j] && turn == j)
        ;                    /* busy-wait                   */
    /* ---- critical section ---- */
    flag[i] = false;         /* exit section                */
    /* ---- remainder section ---- */
}`,
          caption: "Peterson's algorithm for thread i.",
        },
        { type: 'p', html: `The idea is politeness: each thread announces that it wants in (<code>flag[i] = true</code>) and then offers the turn to the other (<code>turn = j</code>). It waits only if the other thread also wants in <i>and</i> the turn currently belongs to the other thread.` },
        {
          type: 'list',
          ordered: false,
          items: [
            `<b>Mutual exclusion.</b> For both threads to be inside, both flags must be true, and each must have found its while-condition false, meaning <code>turn == i</code> for one and <code>turn == j</code> for the other. But <code>turn</code> holds a single value, and whoever wrote it last waits.`,
            `<b>Progress.</b> If j does not want in (<code>flag[j]</code> false), i enters immediately.`,
            `<b>Bounded waiting.</b> After i sets <code>turn = j</code>, j gets at most one entry before it, on its next attempt, sets <code>turn = i</code> and lets i in.`,
          ],
        },
        { type: 'note', title: 'Caveat: real hardware', html: `Modern CPUs and compilers reorder memory operations, so Peterson's algorithm can fail on real hardware unless you add memory barriers. For example, the store to <code>flag[i]</code> may still be sitting in a store buffer when the other core reads <code>flag[i]</code>, so both threads see the other's flag as false. It is taught for the reasoning, not for production use.` },
        {
          type: 'reveal',
          prompt: `Both threads arrive at almost the same time. Thread 0 writes <code>turn = 1</code>, then thread 1 writes <code>turn = 0</code>. Who enters first?`,
          answer: `Thread 0. The last write left <code>turn == 0</code>. Thread 1 checks <code>flag[0] &amp;&amp; turn == 0</code>, which is true, so it spins. Thread 0 checks <code>flag[1] &amp;&amp; turn == 1</code>, which is false, so it enters. "Whoever wrote turn last waits."`,
        },
        {
          type: 'check',
          question: `What would go wrong if a thread skipped <code>turn = j</code> and used only the flags (<code>flag[i] = true; while (flag[j]) ;</code>)?`,
          choices: [
            { text: 'Both threads could enter the CS together.', correct: false, why: 'With only flags, a thread waits whenever the other flag is set, so two threads cannot both pass. The failure is the opposite.' },
            { text: 'If both set their flags before either tests, both spin forever.', correct: true, why: 'Each sees the other\'s flag true and waits for it to clear, which never happens. That is a deadlock and violates progress. The <code>turn</code> variable is the tie-breaker that prevents it.' },
            { text: 'Nothing; turn is only an optimization.', correct: false, why: '<code>turn</code> is what breaks the tie when both threads want in at once; without it the algorithm can deadlock.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 7.4
    {
      id: 'ch07-atomic',
      number: '7.4',
      title: 'Hardware support: atomic instructions',
      blocks: [
        { type: 'p', html: `An <b>atomic</b> operation happens all at once: no other thread can see it half-done. CPUs provide atomic <b>read-modify-write</b> instructions. They close the window between "test" and "set" that a software lock leaves open.` },
        {
          type: 'code',
          language: 'c',
          code: `/* test_and_set: ATOMICALLY return the old value and set to true */
bool test_and_set(bool *target) { bool rv = *target; *target = true; return rv; }

/* compare_and_swap: ATOMICALLY: if *value == expected, set it to new_value; return old */
int compare_and_swap(int *value, int expected, int new_value) {
    int temp = *value;
    if (*value == expected) *value = new_value;
    return temp;
}

/* lock with test_and_set */
while (test_and_set(&lock)) ;    /*spin*/
/* critical section */
lock = false;

/* lock with CAS */
while (compare_and_swap(&lock, 0, 1) != 0) ;
/* critical section */
lock = 0;`,
          caption: 'The semantics of test-and-set and compare-and-swap, and a spin lock built from each.',
        },
        { type: 'p', html: `(The C functions above only describe what the hardware does in one indivisible step. Written in ordinary C they would not be atomic.)` },
        { type: 'note', title: 'How the TAS lock works', html: `<code>lock</code> is false when free. <code>test_and_set(&amp;lock)</code> sets it to true and returns what it was. If it returned false, the lock was free and <i>you</i> just took it, so the loop ends. If it returned true, someone else holds it; you set it to true again (no harm) and keep spinning. Because the read and the write are one indivisible step, two threads can never both see "false". CAS works the same way: it swaps 0 to 1 only if the value is still 0, and returns 0 only to the single winner.` },
        { type: 'p', html: `A real, tested C11 version uses <code>atomic_flag</code>:` },
        {
          type: 'code',
          language: 'c',
          code: `atomic_flag lk = ATOMIC_FLAG_INIT;     /* the hardware test-and-set bit */
long counter = 0;

void acquire(void) { while (atomic_flag_test_and_set(&lk)) ; /* spin */ }
void release(void) { atomic_flag_clear(&lk); }`,
          output: `counter = 2000000`,
          caption: 'Two threads doing a million locked increments each printed counter = 2000000.',
        },
        { type: 'keyIdea', title: 'What simple atomic locks guarantee', html: `These simple locks give <b>mutual exclusion</b> and <b>progress</b> but not <b>bounded waiting</b>, because an unlucky thread might lose the race every time. (A version with a <code>waiting[]</code> array fixes this: on release, the holder scans forward for the next waiting thread and hands the lock directly to it, so each waiter is served within n − 1 turns.)` },
        {
          type: 'check',
          question: `Why does a test-and-set lock not guarantee bounded waiting?`,
          choices: [
            { text: 'Because test-and-set is not really atomic on multicore CPUs.', correct: false, why: 'It is atomic; that is why mutual exclusion holds. The issue is fairness, not atomicity.' },
            { text: 'Because when the lock is released, whichever spinner happens to execute test-and-set first wins, and nothing stops the same thread from winning every time.', correct: true, why: 'There is no queue or turn order. A thread can keep losing the race indefinitely, which is starvation.' },
            { text: 'Because the lock holder may never release it.', correct: false, why: 'A correct program releases the lock. Bounded waiting is about who gets it next, assuming it is released.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 7.5
    {
      id: 'ch07-mutex',
      number: '7.5',
      title: 'Mutex locks and spinlocks',
      blocks: [
        {
          type: 'definitions',
          title: 'Mutex lock',
          items: [
            { term: 'Mutex', html: `A mutex ("mutual exclusion") is a lock with two operations: <code>acquire()</code> (wait until the lock is free, then take it) and <code>release()</code>. Only the thread that acquired it should release it. In pthreads: <code>pthread_mutex_lock(&amp;m)</code> and <code>pthread_mutex_unlock(&amp;m)</code>.` },
            { term: 'Spinlock', html: `A lock whose waiting is <b>busy waiting</b>: it loops, burning CPU, until the lock is free. That wastes CPU on a single core, but it is good on multicore when the lock is held only briefly, because it avoids two context switches. A <b>blocking mutex</b> instead puts the waiter to sleep.` },
          ],
        },
        { type: 'note', title: 'Why a spinlock is bad on one core', html: `On a single core, while the waiter spins, the lock holder is <i>not running</i>, so it cannot release the lock. The spinner just burns its whole time slice for nothing. On a multicore machine the holder runs on another core and may release the lock within nanoseconds, which is cheaper than sleeping (one context switch) and being woken (another).` },
        {
          type: 'code',
          language: 'c',
          code: `long counter = 0;
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

void *inc(void *arg) {
    (void)arg;
    for (int i = 0; i < 1000000; i++) {
        pthread_mutex_lock(&lock);   /* enter critical section */
        counter++;
        pthread_mutex_unlock(&lock); /* leave critical section */
    }
    return NULL;
}`,
          output: `counter = 2000000 (expected 2000000)`,
          caption: 'The racy counter from 7.1, fixed with a pthread mutex.',
        },
        { type: 'p', html: `Now the result is correct every run, because LOAD-ADD-STORE can no longer interleave between the threads. The cost is that the locked loop is slower, so keep critical sections short.` },
        {
          type: 'check',
          question: `A lock protects a critical section that runs for about 50 nanoseconds, on an 8-core machine. Which kind of lock is the better fit, and why?`,
          choices: [
            { text: 'A blocking mutex, because spinning always wastes CPU.', correct: false, why: 'Sleeping costs a context switch to block and another to wake, which is far more than 50 ns. For very short holds on multicore, spinning is cheaper.' },
            { text: 'A spinlock, because the holder (on another core) will release it soon, and spinning briefly is cheaper than two context switches.', correct: true, why: 'This is exactly the case where spinlocks shine: multicore and short critical sections.' },
            { text: 'Neither; with 8 cores no lock is needed.', correct: false, why: 'More cores make races more likely, not less: threads truly run at the same time.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 7.6
    {
      id: 'ch07-semaphores',
      number: '7.6',
      title: 'Semaphores',
      blocks: [
        {
          type: 'keyIdea',
          title: 'Semaphore (Dijkstra)',
          html: `A semaphore S is an integer accessed only through two atomic operations:<br><code>wait(S) { S--; if (S &lt; 0) block this thread on S's queue; }</code> (also called <code>P()</code>, <code>down()</code>, <code>sem_wait</code>)<br><code>signal(S) { S++; if (S &lt;= 0) wake one thread blocked on S; }</code> (also called <code>V()</code>, <code>up()</code>, <code>sem_post</code>)<br>(In this textbook implementation, a negative value −k means k threads are waiting.) In simple terms: wait takes one unit and sleeps if none are left, and signal returns one unit and wakes a sleeper if there is one.`,
        },
        { type: 'note', title: 'Reading the value', html: `A positive value is the number of units still available. Zero means none are free and nobody is waiting. A negative value −k means none are free and k threads are queued. That is why <code>signal</code> wakes someone when the value <i>after</i> incrementing is still ≤ 0: it was negative before, so somebody was waiting. (POSIX <code>sem_t</code> never shows a negative value; it just reports 0 while threads wait. The textbook definition is the one used in exam traces.)` },
        {
          type: 'definitions',
          title: 'Three ways to use a semaphore',
          items: [
            { term: 'Binary semaphore', html: `Values 0/1, initialized to 1. Acts like a mutex lock.` },
            { term: 'Counting semaphore', html: `Initialized to N. Controls access to N identical resources, such as N buffer slots or N database connections.` },
            { term: 'Ordering semaphore', html: `Initialized to 0. To force "S1 runs before S2", thread A does <code>S1; signal(sync);</code> and thread B does <code>wait(sync); S2;</code>.` },
          ],
        },
        {
          type: 'example',
          title: 'Worked example 7.2 — Tracing a counting semaphore',
          intro: `S = 2 (two printers). Threads T1, T2, T3 each do <code>wait(S); print; signal(S);</code>.`,
          steps: [
            `<b>T1 wait</b>: S = 2 − 1 = 1. Blocked queue: –. T1 gets a printer.`,
            `<b>T2 wait</b>: S = 1 − 1 = 0. Blocked queue: –. T2 gets the second printer.`,
            `<b>T3 wait</b>: S = 0 − 1 = −1. Blocked queue: T3. None left, so T3 blocks.`,
            `<b>T1 signal</b>: S = −1 + 1 = 0. Blocked queue: –. S ≤ 0, so wake T3, which gets T1's printer.`,
            `<b>T2 signal</b>: S = 0 + 1 = 1. Blocked queue: –.`,
            `<b>T3 signal</b>: S = 1 + 1 = 2. Blocked queue: –. Back to the initial value.`,
          ],
          conclusion: `Every wait is matched by a signal, so S returns to its initial value 2.`,
        },
        {
          type: 'table',
          caption: 'Worked example 7.2 as a table',
          headers: ['Event', 'S after', 'Blocked queue', 'Comment'],
          rows: [
            ['T1 wait', '1', '–', 'T1 gets a printer'],
            ['T2 wait', '0', '–', 'T2 gets the second printer'],
            ['T3 wait', '−1', 'T3', 'none left, so T3 blocks'],
            ['T1 signal', '0', '–', 'S ≤ 0, so wake T3, which gets T1\'s printer'],
            ['T2 signal', '1', '–', ''],
            ['T3 signal', '2', '–', 'back to the initial value'],
          ],
        },
        {
          type: 'check',
          question: `A semaphore initialized to 0 is used for ordering: A does <code>S1; signal(sync);</code>, B does <code>wait(sync); S2;</code>. A runs first and signals before B ever reaches its wait. What happens?`,
          choices: [
            { text: 'The signal is lost, so B blocks forever.', correct: false, why: 'That is how a condition variable behaves. A semaphore remembers: the signal raised the value to 1.' },
            { text: 'sync becomes 1; when B later waits, it decrements to 0 and continues without blocking.', correct: true, why: 'A semaphore has memory. The unit A deposited is still there for B to take, so S2 still runs after S1.' },
            { text: 'B runs S2 before S1.', correct: false, why: 'B cannot get past wait until sync has been signaled, which happens only after S1.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 7.7
    {
      id: 'ch07-monitors',
      number: '7.7',
      title: 'Monitors and condition variables',
      blocks: [
        { type: 'p', html: `Semaphores are powerful but easy to misuse: swap a wait and a signal and you get either no mutual exclusion or a deadlock. A <b>monitor</b> is a higher-level construct (an object or module) whose procedures run with automatic mutual exclusion: only one thread can be active inside the monitor at a time. To wait for a condition inside the monitor, it uses <b>condition variables</b>:` },
        {
          type: 'definitions',
          title: 'Condition variable operations',
          items: [
            { term: 'x.wait()', html: `The caller releases the monitor lock and sleeps until another thread signals x. When it wakes, it holds the lock again.` },
            { term: 'x.signal()', html: `Wakes one waiting thread. If no thread is waiting, nothing happens. Unlike a semaphore, a condition variable has no memory. (<b>broadcast</b> wakes all waiters.)` },
          ],
        },
        { type: 'p', html: `In C, a monitor is built by hand from a mutex plus <code>pthread_cond_t</code> variables. <code>pthread_cond_wait(&amp;cv, &amp;m)</code> atomically releases <code>m</code> and sleeps. Most real systems use <b>signal-and-continue (Mesa)</b> semantics: the woken thread does not run immediately, and by the time it does, the condition may be false again. "Spurious wakeups" can also happen. So always re-check the condition in a <code>while</code> loop.` },
        { type: 'note', title: 'Why the release must be atomic with the sleep', html: `If <code>pthread_cond_wait</code> unlocked the mutex and <i>then</i> went to sleep as two separate steps, another thread could slip in between, change the state and signal. The signal would find no sleeper and be lost (condition variables have no memory), and the first thread would then sleep forever. Doing both in one step closes that window.` },
        {
          type: 'table',
          caption: 'Semaphore signal vs. condition-variable signal',
          headers: ['', 'Semaphore <code>signal</code>', 'Condition variable <code>signal</code>'],
          rows: [
            ['Has state?', 'Yes: an integer count', 'No: just a queue of sleepers'],
            ['Nobody waiting', 'Value goes up; a later wait passes without blocking', 'Nothing happens; the signal is lost'],
            ['Used with', 'Stand-alone', 'Always with a mutex and a state variable checked in a while loop'],
          ],
        },
        {
          type: 'check',
          question: `Under Mesa (signal-and-continue) semantics, a consumer wakes from <code>pthread_cond_wait(&amp;not_empty, &amp;m)</code>. What can it assume about the buffer?`,
          choices: [
            { text: 'The buffer is definitely non-empty, because someone signaled not_empty.', correct: false, why: 'The signaler kept running, and another consumer may have grabbed the item before this thread reacquired the lock. Spurious wakeups are also possible.' },
            { text: 'Nothing: it must re-check <code>count == 0</code> in a while loop.', correct: true, why: 'Under Mesa semantics a wakeup is only a hint that the condition <i>might</i> be true now.' },
            { text: 'The buffer is full.', correct: false, why: 'not_empty says nothing about fullness, and even its own condition must be re-checked.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 7.8
    {
      id: 'ch07-bounded-buffer',
      number: '7.8',
      title: 'Classic problem 1: the bounded buffer (producer–consumer)',
      blocks: [
        { type: 'p', html: `Producers put items into a fixed-size buffer of N slots, and consumers take them out. We need (1) mutual exclusion on the buffer indices, (2) producers to wait when the buffer is full, and (3) consumers to wait when it is empty.` },
        {
          type: 'keyIdea',
          title: 'Semaphore solution — three semaphores',
          html: `<code>mutex = 1</code> (protects the buffer), <code>empty = N</code> (counts free slots), <code>full = 0</code> (counts filled slots).`,
        },
        {
          type: 'table',
          caption: 'Producer and consumer with semaphores',
          headers: ['Producer', 'Consumer'],
          rows: [
            ['<code>wait(empty);</code> // a free slot?', '<code>wait(full);</code> // an item?'],
            ['<code>wait(mutex);</code>', '<code>wait(mutex);</code>'],
            ['add item to buffer', 'remove item from buffer'],
            ['<code>signal(mutex);</code>', '<code>signal(mutex);</code>'],
            ['<code>signal(full);</code> // one more item', '<code>signal(empty);</code> // one more free slot'],
          ],
        },
        {
          type: 'code',
          language: 'c',
          code: `#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define BUFSZ 5
#define ITEMS 10
int buffer[BUFSZ];
int in = 0, out = 0;                  /* next slot to fill / to empty */

sem_t empty;                         /* counts empty slots, starts BUFSZ */
sem_t full;                          /* counts full slots, starts 0      */
pthread_mutex_t mutex = PTHREAD_MUTEX_INITIALIZER;

void *producer(void *arg) {
    (void)arg;
    for (int item = 1; item <= ITEMS; item++) {
        sem_wait(&empty);            /* wait for a free slot */
        pthread_mutex_lock(&mutex);
        buffer[in] = item;
        in = (in + 1) % BUFSZ;
        pthread_mutex_unlock(&mutex);
        sem_post(&full);             /* one more full slot */
    }
    return NULL;
}

void *consumer(void *arg) {
    (void)arg;
    long sum = 0;
    for (int k = 0; k < ITEMS; k++) {
        sem_wait(&full);             /* wait for an item */
        pthread_mutex_lock(&mutex);
        int item = buffer[out];
        out = (out + 1) % BUFSZ;
        pthread_mutex_unlock(&mutex);
        sem_post(&empty);            /* one more free slot */
        sum += item;
    }
    printf("consumer got all items, sum = %ld (expected 55)\\n", sum);
    return NULL;
}

int main(void) {
    sem_init(&empty, 0, BUFSZ);      /* 0 = shared between threads */
    sem_init(&full, 0, 0);
    pthread_t p, c;
    pthread_create(&p, NULL, producer, NULL);
    pthread_create(&c, NULL, consumer, NULL);
    pthread_join(p, NULL);
    pthread_join(c, NULL);
    sem_destroy(&empty); sem_destroy(&full);
    return 0;
}`,
          output: `consumer got all items, sum = 55 (expected 55)`,
          caption: 'A tested bounded buffer with POSIX semaphores and a pthread mutex (items 1..10 sum to 55).',
        },
        { type: 'p', html: `<b>Why it works:</b> <code>empty</code> and <code>full</code> do the counting and the sleeping, and the mutex makes the index updates atomic. Note the invariant <code>empty + full = N</code> whenever no thread is in the middle of an operation.` },
        { type: 'mistakes', title: 'Order matters', items: [`If a producer did <code>wait(mutex)</code> before <code>wait(empty)</code> on a full buffer, it would sleep while holding the mutex. The consumer could then never get in to free a slot, which is a deadlock. Always wait on the counting semaphore first, then take the mutex.`] },
        {
          type: 'reveal',
          prompt: `Does the order of the two <i>signal</i> operations at the end (<code>signal(mutex); signal(full);</code>) matter the same way?`,
          answer: `No. Signals never block, so swapping them cannot cause a deadlock. Signaling <code>full</code> while still holding the mutex just means a woken consumer may briefly wait for the mutex. Only the order of <i>waits</i> is dangerous.`,
        },
        { type: 'p', html: `The same buffer as a monitor (mutex + condition variables), tested to give <code>sum = 55</code>:` },
        {
          type: 'code',
          language: 'c',
          code: `void put(int item) {
    pthread_mutex_lock(&m);
    while (count == BUFSZ)               /* WHILE, not if! */
        pthread_cond_wait(&not_full, &m);/* releases m while asleep */
    buffer[in] = item; in = (in + 1) % BUFSZ; count++;
    pthread_cond_signal(&not_empty);
    pthread_mutex_unlock(&m);
}

int get(void) {
    pthread_mutex_lock(&m);
    while (count == 0)
        pthread_cond_wait(&not_empty, &m);
    int item = buffer[out]; out = (out + 1) % BUFSZ; count--;
    pthread_cond_signal(&not_full);
    pthread_mutex_unlock(&m);
    return item;
}`,
          caption: 'Bounded buffer as a hand-built monitor. Here the state variable count replaces the two counting semaphores.',
        },
        {
          type: 'check',
          question: `In the semaphore solution, the buffer is empty and a consumer runs <code>wait(mutex); wait(full);</code> (the two waits swapped). What happens?`,
          choices: [
            { text: 'The consumer reads garbage from an empty slot.', correct: false, why: 'It never reaches the read: <code>wait(full)</code> blocks it first.' },
            { text: 'Deadlock: the consumer sleeps on full while holding the mutex, so the producer blocks on wait(mutex) and can never signal full.', correct: true, why: 'This is the classic wait-order bug. Each is waiting for something only the other can provide.' },
            { text: 'Nothing changes; the order of waits is irrelevant.', correct: false, why: 'The order of waits matters precisely because a wait can sleep while you hold something.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 7.9
    {
      id: 'ch07-readers-writers',
      number: '7.9',
      title: 'Classic problem 2: readers–writers',
      blocks: [
        { type: 'p', html: `Many threads may read shared data at the same time, but a writer needs exclusive access. In the <b>"first readers–writers problem"</b> (readers have preference), the first reader locks writers out and the last reader lets them back in:` },
        {
          type: 'code',
          language: 'c',
          code: `semaphore rw_mutex = 1;     /* exclusive access for writers             */
semaphore mutex    = 1;     /* protects read_count                      */
int read_count     = 0;

Writer:
   wait(rw_mutex);
   ... write ...
   signal(rw_mutex);

Reader:
   wait(mutex);
   read_count++;
   if (read_count == 1) wait(rw_mutex);     /* first reader */
   signal(mutex);
   ... read (many at once) ...
   wait(mutex);
   read_count--;
   if (read_count == 0) signal(rw_mutex);   /* last reader */
   signal(mutex);`,
          caption: 'First readers–writers solution (readers have preference).',
        },
        { type: 'p', html: `<b>Why it works:</b> writers and the <i>group</i> of readers compete for <code>rw_mutex</code>. While at least one reader is inside, new readers skip <code>rw_mutex</code>. The separate <code>mutex</code> protects <code>read_count</code>, because <code>read_count++</code> is itself a read-modify-write race.` },
        { type: 'note', title: 'Drawback: writer starvation', html: `A steady stream of readers can starve writers: as long as <code>read_count</code> never drops to 0, <code>rw_mutex</code> is never released. (The "second" readers–writers problem gives writers priority instead, and then readers can starve.) A C version of this code was tested with 3 readers and 2 writers and gave the correct final value. Pthreads provides this pattern as <code>pthread_rwlock_t</code>.` },
        {
          type: 'reveal',
          prompt: `A writer is inside. Reader R1 arrives, then reader R2. Where does each one block?`,
          answer: `R1 takes <code>mutex</code>, sets <code>read_count</code> to 1, and blocks on <code>wait(rw_mutex)</code> <i>while still holding mutex</i>. R2 then blocks on <code>wait(mutex)</code>. When the writer signals rw_mutex, R1 proceeds, releases mutex, and R2 enters as a non-first reader without touching rw_mutex.`,
        },
        {
          type: 'check',
          question: `Why does only the <i>first</i> reader wait on <code>rw_mutex</code>?`,
          choices: [
            { text: 'So that the readers as a group hold the write lock once, letting any number of readers read concurrently while writers are kept out.', correct: true, why: 'The first reader locks writers out on behalf of everyone; the last one lets them back in.' },
            { text: 'Because rw_mutex can only be waited on once in total.', correct: false, why: 'Writers wait on it repeatedly. It is a normal binary semaphore.' },
            { text: 'To give writers priority.', correct: false, why: 'It does the opposite: readers that arrive while others are reading skip the line, which can starve writers.' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 7.10
    {
      id: 'ch07-philosophers',
      number: '7.10',
      title: 'Classic problem 3: the dining philosophers',
      blocks: [
        { type: 'p', html: `Five philosophers sit at a round table with one chopstick between each pair. To eat, a philosopher needs both neighboring chopsticks. The naive solution, "pick up the left, then the right", deadlocks if all five pick up their left chopstick at the same moment: each then waits forever for the right one.` },
        {
          type: 'figure',
          html: `<svg viewBox="0 0 320 300" width="320" height="300" role="img" aria-label="Five philosophers around a table, each holding the left chopstick and waiting for the right one">
<defs><marker id="ch07-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<circle cx="160" cy="150" r="70" fill="none" stroke="currentColor" stroke-width="2"/>
<g font-size="13" text-anchor="middle" fill="currentColor">
<circle cx="160" cy="40" r="20" fill="none" stroke="currentColor"/><text x="160" y="45">P0</text>
<circle cx="265" cy="116" r="20" fill="none" stroke="currentColor"/><text x="265" y="121">P1</text>
<circle cx="225" cy="240" r="20" fill="none" stroke="currentColor"/><text x="225" y="245">P2</text>
<circle cx="95" cy="240" r="20" fill="none" stroke="currentColor"/><text x="95" y="245">P3</text>
<circle cx="55" cy="116" r="20" fill="none" stroke="currentColor"/><text x="55" y="121">P4</text>
<text x="215" y="85">c1</text>
<text x="240" y="185">c2</text>
<text x="160" y="232">c3</text>
<text x="80" y="185">c4</text>
<text x="105" y="85">c0</text>
</g>
<g stroke="currentColor" stroke-width="1.5" fill="none" stroke-dasharray="4 3" marker-end="url(#ch07-arr)">
<line x1="178" y1="52" x2="206" y2="78"/>
<line x1="258" y1="135" x2="245" y2="170"/>
<line x1="208" y1="232" x2="175" y2="228"/>
<line x1="88" y1="221" x2="82" y2="195"/>
<line x1="68" y1="100" x2="96" y2="86"/>
</g>
<text x="160" y="155" font-size="12" text-anchor="middle" fill="currentColor">each holds one,</text>
<text x="160" y="170" font-size="12" text-anchor="middle" fill="currentColor">waits for the next</text>
</svg>`,
          caption: 'Naive dining philosophers. Philosopher i holds chopstick i (its left) and waits (dashed arrow) for chopstick (i + 1) mod 5, which its neighbor holds. The waits form a cycle of length 5, so nobody eats.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>At most four at the table:</b> a counting semaphore initialized to 4. With only four philosophers and five chopsticks, at least one of them can always get two chopsticks.`,
            `<b>Both or none:</b> pick up both chopsticks only if both are free, inside a critical section or a monitor. No philosopher ever holds one while waiting for the other.`,
            `<b>Asymmetry or ordering:</b> always pick up the lower-numbered chopstick first, which breaks the circular wait (Chapter 8).`,
          ],
        },
        { type: 'p', html: `The tested version of fix 3:` },
        {
          type: 'code',
          language: 'c',
          code: `void *philosopher(void *arg) {
    int i = *(int *)arg;
    int left = i, right = (i + 1) % N;
    /* Break circular wait: always pick up the LOWER-numbered chopstick first */
    int first = left < right ? left : right;
    int second = left < right ? right : left;
    for (int k = 0; k < 100000; k++) {
        pthread_mutex_lock(&chopstick[first]);
        pthread_mutex_lock(&chopstick[second]);
        meals[i]++;                                   /* eat */
        pthread_mutex_unlock(&chopstick[second]);
        pthread_mutex_unlock(&chopstick[first]);      /* think */
    }
    return NULL;
}`,
          caption: 'Dining philosophers with resource ordering. All five philosophers ate 100,000 times each with no deadlock.',
        },
        { type: 'p', html: `Philosopher 4's chopsticks are 4 and 0, so it picks up 0 first. That single reversal makes a cycle impossible. Note that deadlock freedom does not by itself guarantee freedom from starvation.` },
        {
          type: 'reveal',
          prompt: `With ordering, suppose P0–P3 each grab their lower chopstick (0, 1, 2, 3) at the same moment. Why can nobody get stuck forever?`,
          answer: `P4 also wants chopstick 0 first, which P0 holds, so P4 waits <i>without holding anything</i>. Chopstick 4 stays free, so P3 can take it (its second) and eat. When P3 finishes it frees 3, so P2 can eat, and so on back to P0. The chain of waits runs in one direction and ends at a free chopstick.`,
        },
        {
          type: 'check',
          question: `The "at most four at the table" fix uses a semaphore initialized to 4. Which kind of semaphore use is this?`,
          choices: [
            { text: 'Binary semaphore used as a mutex', correct: false, why: 'A mutex allows one thread in; this allows four.' },
            { text: 'Counting semaphore limiting access to N identical "seats"', correct: true, why: 'Each philosopher does wait(seats) before picking up chopsticks and signal(seats) after eating, so at most 4 compete at once.' },
            { text: 'Ordering semaphore', correct: false, why: 'Ordering semaphores start at 0 and enforce "A before B". This one starts at 4 and limits concurrency.' },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common synchronization bugs',
          items: [
            `Forgetting to unlock on an early return or error path. The next thread then waits forever.`,
            `Wrong order of wait operations, such as taking the mutex before <code>empty</code> in the bounded buffer, which causes deadlock.`,
            `<code>if</code> instead of <code>while</code> around <code>pthread_cond_wait</code>, which lets a woken thread proceed when the condition is false again.`,
            `Signal before wait (<b>lost wakeup</b>): condition variables do not remember signals. Always guard a wait with a state variable checked under the lock.`,
            `Locking only the writers: readers of shared data that can change also need protection (or atomics).`,
            `Inconsistent lock order across threads (A then B in one thread, B then A in another), which causes deadlock (Chapter 8).`,
            `<b>Priority inversion</b>: a high-priority thread waits for a lock held by a low-priority thread, which is itself preempted by a medium-priority thread. The fix is <b>priority inheritance</b>: the lock holder temporarily inherits the waiter's priority.`,
          ],
        },
        { type: 'note', title: 'Why priority inheritance fixes inversion', html: `Without it, the medium-priority thread keeps the low-priority holder off the CPU, so the lock is never released and the high-priority thread waits behind a thread it should outrank. Boosting the holder to the waiter's priority lets it run ahead of the medium thread, finish its critical section quickly and release the lock; then its priority drops back.` },
      ],
    },
  ],
  checkYourself: [
    { q: 'Name and define the three requirements of a critical-section solution.', a: `<b>Mutual exclusion</b>: at most one thread in the CS. <b>Progress</b>: if the CS is free, a thread that wants in gets in, and the decision is not postponed by threads that are not trying to enter. <b>Bounded waiting</b>: there is a limit on how many times others can go ahead of a waiting thread.` },
    { q: 'Why is <code>counter++</code> not safe across threads?', a: `It is three instructions (load, add, store), and another thread can run between them, so an update gets lost.` },
    { q: "What is the difference between a semaphore's signal and a condition variable's signal when nobody is waiting?", a: `A semaphore signal increments the value, so the "signal" is remembered for a future wait. A condition-variable signal with no waiter does nothing and is lost.` },
    { q: 'What are the initial values of <code>mutex</code>, <code>empty</code> and <code>full</code> in the bounded-buffer solution?', a: `<code>mutex = 1</code>, <code>empty = N</code>, <code>full = 0</code>.` },
  ],
  practice: [
    {
      id: 'ch07-p1',
      level: 'Easy',
      prompt: `Shared <code>x = 0</code>. Thread A runs <code>x = x + 1</code>, and thread B runs <code>x = x + 2</code>. Each statement is LOAD, ADD, STORE. List every possible final value of x and give an interleaving for each.`,
      answer: `The possible final values are <b>1, 2, 3</b> (confirmed by enumerating all 20 interleavings of the six instructions).<ul><li><b>3</b>: run A completely, then B, or B then A.</li><li><b>1</b>: A LOAD (0), B LOAD (0), B ADD, B STORE (x = 2), A ADD, A STORE (x = 1), so B's update is lost.</li><li><b>2</b>: A LOAD (0), B LOAD (0), A ADD, A STORE (x = 1), B ADD, B STORE (x = 2), so A's update is lost.</li></ul>`,
    },
    {
      id: 'ch07-p2',
      level: 'Easy',
      prompt: `A counting semaphore is initialized to 3. Five threads each call <code>wait</code> once and nobody signals yet. What is the semaphore's value (textbook definition), and how many threads are blocked?`,
      answer: `3 − 5 = <b>−2</b>. The first three waits succeed (3 → 0), and the next two block, so <b>2 threads are blocked</b>, which is what the magnitude of −2 means.`,
    },
    {
      id: 'ch07-p3',
      level: 'Medium',
      prompt: `Use semaphores to make statement S2 in thread B always run after statement S1 in thread A. Give the initial value.`,
      answer: `Use a semaphore <code>sync</code> initialized to <b>0</b>. Thread A: <code>S1; signal(sync);</code>. Thread B: <code>wait(sync); S2;</code>. If B gets there first, the wait finds 0 and B blocks until A signals.`,
    },
    {
      id: 'ch07-p4',
      level: 'Medium',
      prompt: `Someone proposes this lock, with <code>lock</code> a normal int. Show an interleaving in which two threads are in the CS together.`,
      code: `while (lock == 1) ;
lock = 1;
/* CS */
lock = 0;`,
      answer: `<code>lock = 0</code>. Thread A tests <code>lock == 1</code>, which is false, so it exits the loop. A context switch happens before A sets the lock. Thread B tests <code>lock == 1</code>, false, exits the loop, sets <code>lock = 1</code> and enters the CS. Back in A, A sets <code>lock = 1</code> and enters the CS. Both threads are in the CS. The test and the set are not atomic, which is exactly the problem test-and-set solves.`,
    },
    {
      id: 'ch07-p5',
      level: 'Medium',
      prompt: `In the bounded-buffer solution, what goes wrong if the consumer does <code>wait(mutex); wait(full);</code> instead of <code>wait(full); wait(mutex);</code>?`,
      answer: `If the buffer is empty, the consumer takes the mutex and then blocks on <code>full</code> while holding the mutex. The producer then blocks on <code>wait(mutex)</code> and can never add an item, so it never signals <code>full</code>. That is a <b>deadlock</b>.`,
    },
    {
      id: 'ch07-p6',
      level: 'Medium',
      prompt: `Explain why <code>pthread_cond_wait</code> must be called inside a <code>while</code> loop rather than an <code>if</code>.`,
      answer: `When the waiting thread wakes, it must re-acquire the mutex, and another thread may get there first and make the condition false again (for example, another consumer takes the only item). Spurious wakeups are also allowed. A <code>while</code> loop re-checks the condition after every wakeup, while an <code>if</code> would go ahead on a false condition, for example reading from an empty buffer.`,
    },
    {
      id: 'ch07-p7',
      level: 'Medium',
      prompt: `Show that "strict alternation" satisfies mutual exclusion but violates progress.`,
      code: `while (turn != i) ;
/* CS */
turn = j;`,
      answer: `<b>Mutual exclusion holds</b> because <code>turn</code> has one value at a time, so only the thread whose turn it is can be inside.<br><b>Progress fails</b>: suppose <code>turn = 0</code> and thread 0 is in its long remainder section and does not want to enter. Thread 1 wants to enter and the CS is free, yet thread 1 must wait until thread 0 enters and leaves its CS again. A thread outside its CS is blocking another thread, which violates progress.`,
    },
    {
      id: 'ch07-p8',
      level: 'Medium',
      prompt: `In the first readers–writers solution, why is <code>read_count</code> protected by its own <code>mutex</code>? What could go wrong without it?`,
      answer: `<code>read_count++</code> and <code>--</code> are themselves read-modify-write races. Without the mutex, two readers could both see <code>read_count == 1</code> (or both miss it), so both or neither would do <code>wait(rw_mutex)</code>. Or the "last reader" check could be wrong, so <code>rw_mutex</code> is released while a reader is still reading (a writer then corrupts the data for that reader) or is never released (writers starve forever).`,
    },
    {
      id: 'ch07-p9',
      level: 'Exam',
      prompt: `Five dining philosophers use the naive left-then-right protocol. Describe the deadlock precisely, then give two different fixes and explain which Coffman condition each one breaks (see Chapter 8).`,
      answer: `<b>Deadlock:</b> all five philosophers pick up their left chopstick at the same time. Each one now holds one chopstick and waits for the right one, which its neighbor holds. That is a cycle of 5 waits, so no one ever eats.<br><b>Fixes:</b><ul><li>(a) <b>Resource ordering</b>, always picking up the lower-numbered chopstick first, breaks <b>circular wait</b>.</li><li>(b) <b>Pick up both or none</b>, checking and taking both chopsticks inside a monitor, breaks <b>hold and wait</b>.</li><li>(c) Allowing <b>at most 4 philosophers</b> to sit at once also prevents the cycle (at least one of them can always get two chopsticks).</li></ul>`,
    },
    {
      id: 'ch07-p10',
      level: 'Exam',
      prompt: `Write the pseudocode for a bounded buffer of size N using a monitor with condition variables <code>notFull</code> and <code>notEmpty</code>.`,
      answer: `The monitor guarantees mutual exclusion, and the condition variables handle waiting. Each wait is inside a <code>while</code> so the condition is re-checked after every wakeup. The tested pthread equivalent is in Section 7.8.`,
      answerCode: `monitor BoundedBuffer {
    item buffer[N]; int count = 0, in = 0, out = 0;
    condition notFull, notEmpty;

    void put(item x) {
        while (count == N) notFull.wait();
        buffer[in] = x; in = (in + 1) % N; count++;
        notEmpty.signal();
    }
    item get() {
        while (count == 0) notEmpty.wait();
        item x = buffer[out]; out = (out + 1) % N; count--;
        notFull.signal();
        return x;
    }
}`,
    },
  ],
  quiz: [
    {
      id: 'ch07-q1',
      question: `Shared <code>x = 10</code>. Thread A runs <code>x = x * 2</code> and thread B runs <code>x = x + 1</code>, each as LOAD, compute, STORE. Which final value is <b>impossible</b>?`,
      choices: [
        { text: '21', correct: false, why: 'Possible: A runs completely (20), then B (21).' },
        { text: '22', correct: false, why: 'Possible: B runs completely (11), then A (22).' },
        { text: '11', correct: false, why: 'Possible: both LOAD 10, A stores 20, then B stores 11, so A\'s update is lost.' },
        { text: '42', correct: true, why: 'Each thread runs its statement once, so the largest result is 22. 42 would need A to double twice.' },
      ],
    },
    {
      id: 'ch07-q2',
      question: `Why is a single <code>add [mem], 1</code> instruction still unsafe on a multicore machine without the <code>lock</code> prefix?`,
      choices: [
        { text: 'Because the OS can preempt a thread in the middle of an instruction.', correct: false, why: 'Interrupts are taken between instructions, so on one core a single instruction is not split. The danger is a second core.' },
        { text: 'Because internally it still reads and then writes memory, and another core can read the old value between those two steps.', correct: true, why: 'Without <code>lock</code>, two cores can both read the old value and both write old + 1. The prefix makes the read-modify-write atomic across cores.' },
        { text: 'Because add only works on registers.', correct: false, why: 'x86 does allow a memory operand; the problem is atomicity, not legality.' },
        { text: 'It is safe; the lock prefix only improves speed.', correct: false, why: 'The lock prefix is slower, not faster. It exists precisely to make the operation atomic.' },
      ],
    },
    {
      id: 'ch07-q3',
      question: `A semaphore S starts at 1. The events are: T1 wait, T2 wait, T3 wait, T1 signal. Using the textbook definition, what is S after these four events, and how many threads are blocked?`,
      choices: [
        { text: 'S = −1, one thread blocked', correct: true, why: '1 → 0 (T1 in) → −1 (T2 blocks) → −2 (T3 blocks) → −1 after T1 signals and wakes T2. T3 is still blocked: −1 means one waiter.' },
        { text: 'S = 0, no thread blocked', correct: false, why: 'Three waits and one signal leave the value at 1 − 3 + 1 = −1, not 0.' },
        { text: 'S = −2, two threads blocked', correct: false, why: 'That was the value before T1 signaled. The signal raises it to −1 and wakes one waiter.' },
        { text: 'S = 1, no thread blocked', correct: false, why: 'Only one of the three waits has been matched by a signal.' },
      ],
    },
    {
      id: 'ch07-q4',
      question: `Peterson's algorithm is correct on paper. Why can it fail on a modern multicore CPU?`,
      choices: [
        { text: 'Because it only works for two threads.', correct: false, why: 'That limits its use, but with two threads it still fails on real hardware for another reason.' },
        { text: 'Because busy-waiting is not allowed in user space.', correct: false, why: 'Busy waiting is allowed (spinlocks do it); it is just wasteful.' },
        { text: 'Because the CPU and compiler may reorder its loads and stores, so a thread can read the other\'s flag before its own write to flag is visible.', correct: true, why: 'The proof assumes memory operations happen in program order. Without memory barriers, both threads can see the other flag as false and both enter.' },
        { text: 'Because turn can hold two values at once on a multicore machine.', correct: false, why: 'A memory word holds one value; the issue is the order in which writes become visible.' },
      ],
    },
    {
      id: 'ch07-q5',
      question: `A thread on a <b>single-core</b> machine tries to take a spinlock that another thread holds. What happens during the spinning thread's time slice?`,
      choices: [
        { text: 'The spinner wastes its entire slice, because the holder cannot run to release the lock until the spinner is preempted.', correct: true, why: 'This is why spinlocks are a poor fit for single-core systems and long critical sections.' },
        { text: 'The holder releases the lock quickly because it runs in parallel.', correct: false, why: 'On one core nothing runs in parallel. The holder is not running while the spinner spins.' },
        { text: 'The OS automatically converts the spinlock into a sleeping mutex.', correct: false, why: 'A spinlock is just a loop; the OS does not know it is waiting.' },
        { text: 'The spinner gets the lock immediately because test-and-set is atomic.', correct: false, why: 'Atomicity guarantees only one winner; it does not make a held lock free.' },
      ],
    },
    {
      id: 'ch07-q6',
      question: `In the bounded buffer with N = 5, the producer has added 5 items and the consumer has not run yet. What are <code>empty</code> and <code>full</code>?`,
      choices: [
        { text: 'empty = 5, full = 0', correct: false, why: 'Those are the initial values. Each produced item moves one unit from empty to full.' },
        { text: 'empty = −5, full = 5', correct: false, why: 'empty only goes negative if a producer blocks. Five producer waits on a value of 5 all succeed.' },
        { text: 'empty = 0, full = 0', correct: false, why: 'Each signal(full) raises full, so it is 5, not 0.' },
        { text: 'empty = 0, full = 5', correct: true, why: 'Five wait(empty) calls took empty from 5 to 0, and five signal(full) calls took full from 0 to 5. A sixth put would block on wait(empty).' },
      ],
    },
    {
      id: 'ch07-q7',
      question: `A thread calls <code>pthread_cond_signal(&amp;cv)</code> when no thread is waiting on <code>cv</code>. A moment later another thread calls <code>pthread_cond_wait(&amp;cv, &amp;m)</code> without checking any state variable. What happens?`,
      choices: [
        { text: 'The waiter returns immediately because the earlier signal was saved.', correct: false, why: 'That is semaphore behavior. Condition variables have no memory.' },
        { text: 'The program crashes because signal requires a waiter.', correct: false, why: 'Signaling with no waiter is legal; it simply does nothing.' },
        { text: 'The waiter may sleep forever: the signal was lost (a "lost wakeup").', correct: true, why: 'This is why every wait must be guarded by a state variable checked under the lock: if the condition is already true, you never call wait.' },
        { text: 'The waiter returns with an error code.', correct: false, why: 'There is no error. It just waits for a future signal.' },
      ],
    },
    {
      id: 'ch07-q8',
      question: `In the first readers–writers solution, which situation can lead to starvation?`,
      choices: [
        { text: 'A writer starves when readers keep arriving so that read_count never returns to 0.', correct: true, why: 'Only the last reader signals rw_mutex. With overlapping readers there is never a "last" one, so the writer waits indefinitely.' },
        { text: 'Readers starve when a single writer holds rw_mutex for a long time.', correct: false, why: 'A long write delays readers, but the writer eventually finishes. That is waiting, not starvation.' },
        { text: 'Readers starve because each reader must wait on rw_mutex.', correct: false, why: 'Only the first reader waits on rw_mutex; the rest skip it. That is why readers are favored.' },
        { text: 'No starvation is possible because semaphores are fair.', correct: false, why: 'Even with a FIFO semaphore queue, the protocol lets new readers bypass a waiting writer.' },
      ],
    },
    {
      id: 'ch07-q9',
      question: `In the ordered dining-philosophers solution (lower-numbered chopstick first), which philosopher picks up its chopsticks in a <i>different</i> order from the others?`,
      choices: [
        { text: 'Philosopher 0', correct: false, why: 'P0 needs chopsticks 0 and 1 and takes 0 (its left) first, like P1–P3.' },
        { text: 'Philosopher 2', correct: false, why: 'P2 needs 2 and 3 and takes 2 (its left) first.' },
        { text: 'Philosopher 4', correct: true, why: 'P4 needs 4 and (4 + 1) mod 5 = 0. The lower one is 0, its right, so it takes right first. That single reversal breaks the cycle.' },
        { text: 'None; they all pick up left first', correct: false, why: 'If they all did, the circular wait would remain possible.' },
      ],
    },
    {
      id: 'ch07-q10',
      question: `A low-priority thread L holds a mutex. High-priority H blocks on it. Medium-priority M, which does not need the mutex, becomes ready. With plain priority scheduling, what happens, and what fixes it?`,
      choices: [
        { text: 'H runs immediately because it has the highest priority; no fix is needed.', correct: false, why: 'H is blocked on the mutex, so it cannot run no matter its priority.' },
        { text: 'L and H deadlock. Fix: resource ordering.', correct: false, why: 'There is no cycle: L is not waiting for anything H holds. It is an inversion, not a deadlock.' },
        { text: 'M is blocked by the mutex too. Fix: use a spinlock.', correct: false, why: 'M never touches the mutex. A spinlock for H would make things worse by burning CPU.' },
        { text: 'M preempts L, so L cannot release the mutex and H waits behind M (priority inversion). Fix: priority inheritance, so L temporarily runs at H\'s priority.', correct: true, why: 'Boosting L lets it outrank M, finish the critical section and release the lock, after which H runs.' },
      ],
    },
    {
      id: 'ch07-q11',
      question: `Which properties does a simple <code>test_and_set</code> spinlock provide?`,
      choices: [
        { text: 'Mutual exclusion, progress and bounded waiting', correct: false, why: 'Bounded waiting is missing: nothing orders the spinners, so one can lose every time.' },
        { text: 'Only mutual exclusion', correct: false, why: 'Progress holds too: if the lock is free, some spinner\'s test_and_set will succeed.' },
        { text: 'Mutual exclusion and progress, but not bounded waiting', correct: true, why: 'Atomicity gives exclusion, and a free lock is always grabbed by someone. A waiting[] array is needed for bounded waiting.' },
        { text: 'Bounded waiting only', correct: false, why: 'Mutual exclusion is the one thing it does guarantee, and bounded waiting is the one it lacks.' },
      ],
    },
  ],
};
