// Chapter 7 — Synchronization
export default {
  id: 'ch07',
  number: 7,
  slug: 'synchronization',
  title: 'Synchronization',
  unit: 'Concurrency',
  summary: 'Why shared data breaks when things run concurrently, and how locks, semaphores, monitors and condition variables make updates indivisible.',
  bigIdea: `When threads (or processes sharing memory) touch the same data at the same time, the result can depend on exactly how things get timed, and that timing changes from one run to the next. Picture two roommates sharing a whiteboard that tracks how much milk is in the fridge. Each one reads "2", goes shopping, and writes "3". They bought two cartons between them, but the board says 3. <b>Synchronization</b> is the toolkit (locks, semaphores, condition variables) that makes "read the board, then update it" happen as one indivisible step.`,
  objectives: [
    'Explain why <code>counter++</code> is a race, and trace an interleaving that loses an update.',
    'State the three requirements a critical-section solution has to meet, and test a proposed solution against them.',
    'Explain how Peterson\'s algorithm, test-and-set / compare-and-swap, mutexes and spinlocks give you mutual exclusion, and where each one falls short.',
    'Trace semaphore values (negative ones included) and use semaphores for mutual exclusion, counting and ordering.',
    'Solve the bounded-buffer, readers-writers and dining-philosophers problems with semaphores or monitors, and spot the usual synchronization bugs.',
  ],
  sections: [
    // ------------------------------------------------------------------ 7.1
    {
      id: 'ch07-race',
      number: '7.1',
      title: 'Race conditions, step by step',
      blocks: [
        { type: 'p', html: `Here's a race in real code. Two threads each add 1 to a shared counter a million times. They both run the same function <code>inc</code>, and they both touch the same global variable <code>counter</code>. Globals live in the data segment, and every thread in a process shares that.` },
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
        { type: 'p', html: `Every run gives a different wrong answer. What's going on? Compiled without optimization, <code>counter++</code> turns into three machine instructions (this is real gcc output):` },
        {
          type: 'code',
          language: 'text',
          code: `mov   rax, QWORD PTR counter[rip]   ; 1. LOAD counter into register
add   rax, 1                        ; 2. ADD   1 to the register
mov   QWORD PTR counter[rip], rax   ; 3. STORE register back to counter`,
          caption: 'counter++ in x86-64 assembly: a read, a modify, and a write.',
        },
        { type: 'note', title: 'Why registers matter here', html: `The ADD happens in a CPU register, not in memory. Each thread has its own copy of the registers (the OS saves and restores them on every context switch). So between the LOAD and the STORE, each thread is working on its own <i>private copy</i> of the value. If another thread changes <code>counter</code> in memory during that window, the first thread has no idea, and its STORE stomps on the other thread's work.` },
        {
          type: 'example',
          title: 'Worked example 7.1: The interleaving that loses an update',
          intro: `The counter starts at 5. Each thread has its own register (registers are per-thread), and a context switch can land between any two instructions.`,
          steps: [
            `<b>Step 1.</b> Thread A: LOAD counter. A's reg = 5, B's reg = (empty), counter = 5.`,
            `<b>Step 2.</b> Thread A: ADD 1. A's reg = 6, B's reg = (empty), counter = 5. (That 6 only exists in A's register.)`,
            `<b>Step 3.</b> Timer interrupt, context switch to B. A's reg = 6 (saved), B's reg = (empty), counter = 5.`,
            `<b>Step 4.</b> Thread B: LOAD counter. A's reg = 6, B's reg = 5, counter = 5. B reads the <i>old</i> value, since A never stored its result.`,
            `<b>Step 5.</b> Thread B: ADD 1. A's reg = 6, B's reg = 6, counter = 5.`,
            `<b>Step 6.</b> Thread B: STORE. A's reg = 6, B's reg = 6, counter = 6.`,
            `<b>Step 7.</b> Thread A: STORE (we've switched back to A). A's reg = 6, B's reg = 6, counter = 6. A writes the 6 it worked out back in step 2, right on top of B's 6.`,
          ],
          conclusion: `Two increments ran, but the counter only went from 5 to 6. One update just vanished.`,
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
        { type: 'keyIdea', title: 'Race condition', html: `A <b>race condition</b> is any situation where the outcome depends on the order concurrent operations happen to interleave in. Even a single <code>add [mem], 1</code> instruction isn't safe on a multicore machine unless it has the special <code>lock</code> prefix, because two cores can both read the old value.` },
        {
          type: 'widget',
          name: 'raceCondition',
          props: { initial: 5, preset: 'lost-update' },
          caption: 'Try it. The preset replays Worked example 7.1: step through it and watch one increment disappear. Then reorder the steps so A finishes its STORE before B LOADs (a serial order), and the counter gets to 7. Last, turn on the mutex and notice that no interleaving can lose the update anymore.',
        },
        {
          type: 'check',
          question: `Two threads each run <code>counter++</code> once on a counter that starts at 0. Which final values are possible?`,
          choices: [
            { text: 'Only 2', correct: false, why: 'That assumes each increment is indivisible. It\'s actually three instructions, and a switch between LOAD and STORE lets both threads read 0.' },
            { text: '1 or 2', correct: true, why: 'Right. If the two LOAD-ADD-STORE sequences don\'t overlap, you get 2. If both threads LOAD 0 before either one STOREs, they both store 1 and one update is lost.' },
            { text: '0, 1 or 2', correct: false, why: 'Each thread always stores at least 1 (it loaded 0 or 1 and added 1), so 0 can\'t happen.' },
            { text: 'Anything, because the result is undefined garbage', correct: false, why: 'What\'s unpredictable is <i>which</i> of the possible orders happens. Each possible order still gives a well-defined value: 1 or 2.' },
          ],
        },
        {
          type: 'reveal',
          prompt: `In the million-iteration program, the totals came out around 1.0 to 1.1 million, not 2 million. Why do so many updates get lost, and not just a handful?`,
          answer: `Every time a thread gets preempted between its LOAD and its STORE, the other thread might run many thousands of increments. When the first thread comes back, its one STORE writes a stale value and wipes out all of them. On a multicore machine the two threads are also running truly in parallel, so their load/add/store sequences overlap all the time.`,
        },
      ],
    },
    // ------------------------------------------------------------------ 7.2
    {
      id: 'ch07-cs-problem',
      number: '7.2',
      title: 'The critical-section problem',
      blocks: [
        { type: 'p', html: `Before we can fix races, we need to pin down exactly what "fixed" means. So we single out the code that touches shared data and ask for a protocol to wrap around it.` },
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Critical section (CS)', html: `A chunk of code that accesses shared data. Each thread's code is laid out as: <b>entry section</b> (ask permission) → <b>critical section</b> → <b>exit section</b> (release) → <b>remainder section</b>.` },
            { term: 'Mutual exclusion', html: `At most one thread is in its critical section at any time.` },
            { term: 'Progress', html: `If nobody is in their CS and some threads want to get in, only the threads trying to enter get a say in who goes next, and that decision can't be put off forever. (A thread sitting in its remainder section can't block anyone.)` },
            { term: 'Bounded waiting', html: `Once a thread has asked to enter, there's a limit on how many times other threads can enter their CS before it gets its turn. In other words, no starvation.` },
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">entry section <small>ask permission</small></div><div class="arrow">→</div><div class="cell accent">critical section <small>touch shared data</small></div><div class="arrow">→</div><div class="cell">exit section <small>release</small></div><div class="arrow">→</div><div class="cell muted">remainder section <small>everything else</small></div></div>`,
          caption: 'How every thread is structured in the critical-section problem. It loops: after the remainder section, the thread can come back around to the entry section.',
        },
        { type: 'keyIdea', title: 'The three requirements of a correct solution', html: `<ol><li><b>Mutual exclusion</b>: at most one thread in the CS at a time.</li><li><b>Progress</b>: if the CS is free and someone wants in, someone gets in, and threads that aren't trying can't hold up the decision.</li><li><b>Bounded waiting</b>: a waiting thread can't be skipped over forever.</li></ol>` },
        { type: 'note', title: 'Why three requirements and not just one', html: `Mutual exclusion on its own is easy to get in a dumb way: "never let anyone in" technically satisfies it. Progress rules out solutions that stall while the CS sits free. Bounded waiting rules out solutions where one unlucky thread loses every race. Each requirement closes a loophole the other two leave open.` },
        {
          type: 'check',
          question: `A lock lets threads in strictly alternating: thread 0, then 1, then 0, and so on. Thread 0 is done and won't want the CS again for an hour. Thread 1 wants in right now, but it has to wait for thread 0. Which requirement is broken?`,
          choices: [
            { text: 'Mutual exclusion', correct: false, why: 'Only one thread is ever inside, so mutual exclusion is fine.' },
            { text: 'Progress', correct: true, why: 'Right. The CS is free and thread 1 wants in, but a thread in its remainder section (thread 0) is blocking the decision. That\'s exactly what progress forbids.' },
            { text: 'Bounded waiting', correct: false, why: 'Bounded waiting is about how many times <i>others</i> get in ahead of you. Here nobody gets in at all; the problem is that the decision is stuck.' },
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
        { type: 'p', html: `Peterson's solution uses nothing but ordinary loads and stores to two shared variables. It works for exactly two threads, numbered 0 and 1.` },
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
        { type: 'p', html: `The idea is basically politeness. Each thread announces that it wants in (<code>flag[i] = true</code>) and then offers the turn to the other one (<code>turn = j</code>). It only waits if the other thread also wants in <i>and</i> the turn currently belongs to the other thread.` },
        {
          type: 'list',
          ordered: false,
          items: [
            `<b>Mutual exclusion.</b> For both threads to be inside, both flags would have to be true, and each thread would have to have found its while-condition false, meaning <code>turn == i</code> for one and <code>turn == j</code> for the other. But <code>turn</code> only holds one value, and whoever wrote it last is the one who waits.`,
            `<b>Progress.</b> If j doesn't want in (<code>flag[j]</code> is false), i goes straight in.`,
            `<b>Bounded waiting.</b> Once i has set <code>turn = j</code>, j gets in at most once ahead of it. On its next attempt, j sets <code>turn = i</code> and lets i through.`,
          ],
        },
        { type: 'note', title: 'Heads up: real hardware', html: `Modern CPUs and compilers reorder memory operations, so Peterson's algorithm can break on real hardware unless you add memory barriers. For example, the store to <code>flag[i]</code> might still be sitting in a store buffer when the other core reads <code>flag[i]</code>, so both threads see the other's flag as false. It's taught for the reasoning, not for production code.` },
        {
          type: 'reveal',
          prompt: `Both threads show up at almost the same moment. Thread 0 writes <code>turn = 1</code>, then thread 1 writes <code>turn = 0</code>. Who gets in first?`,
          answer: `Thread 0. The last write left <code>turn == 0</code>. Thread 1 checks <code>flag[0] &amp;&amp; turn == 0</code>, which is true, so it spins. Thread 0 checks <code>flag[1] &amp;&amp; turn == 1</code>, which is false, so it goes in. "Whoever wrote turn last waits."`,
        },
        {
          type: 'check',
          question: `What would go wrong if a thread skipped <code>turn = j</code> and just used the flags (<code>flag[i] = true; while (flag[j]) ;</code>)?`,
          choices: [
            { text: 'Both threads could end up in the CS together.', correct: false, why: 'With only flags, a thread waits any time the other flag is set, so two threads can\'t both get through. The failure goes the other way.' },
            { text: 'If both set their flags before either one tests, both spin forever.', correct: true, why: 'Right. Each sees the other\'s flag as true and waits for it to clear, which never happens. That\'s a deadlock, and it violates progress. The <code>turn</code> variable is the tie-breaker that prevents it.' },
            { text: 'Nothing. turn is only an optimization.', correct: false, why: '<code>turn</code> is what breaks the tie when both threads want in at once. Without it the algorithm can deadlock.' },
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
        { type: 'p', html: `An <b>atomic</b> operation happens all at once: no other thread can ever see it half-finished. CPUs give you atomic <b>read-modify-write</b> instructions, and those close the gap between "test" and "set" that a software lock leaves open.` },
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
        { type: 'p', html: `(Those C functions only describe what the hardware does in one indivisible step. If you actually wrote them in plain C, they wouldn't be atomic.)` },
        { type: 'note', title: 'How the TAS lock works', html: `<code>lock</code> is false when it's free. <code>test_and_set(&amp;lock)</code> sets it to true and hands back what it used to be. If you get back false, the lock was free and <i>you</i> just grabbed it, so the loop ends. If you get back true, somebody else has it; you set it to true again (no harm done) and keep spinning. Since the read and the write are one indivisible step, two threads can never both see "false". CAS works the same way: it swaps 0 to 1 only if the value is still 0, and only the single winner gets 0 back.` },
        { type: 'p', html: `Here's a real, tested C11 version using <code>atomic_flag</code>:` },
        {
          type: 'code',
          language: 'c',
          code: `atomic_flag lk = ATOMIC_FLAG_INIT;     /* the hardware test-and-set bit */
long counter = 0;

void acquire(void) { while (atomic_flag_test_and_set(&lk)) ; /* spin */ }
void release(void) { atomic_flag_clear(&lk); }`,
          output: `counter = 2000000`,
          caption: 'Two threads, each doing a million locked increments, printed counter = 2000000.',
        },
        { type: 'keyIdea', title: 'What simple atomic locks do and don\'t guarantee', html: `These simple locks give you <b>mutual exclusion</b> and <b>progress</b>, but not <b>bounded waiting</b>, since an unlucky thread could lose the race every single time. (There's a version with a <code>waiting[]</code> array that fixes this: on release, the holder scans forward for the next waiting thread and hands the lock straight to it, so every waiter gets served within n − 1 turns.)` },
        {
          type: 'check',
          question: `Why doesn't a test-and-set lock guarantee bounded waiting?`,
          choices: [
            { text: 'Because test-and-set isn\'t really atomic on multicore CPUs.', correct: false, why: 'It is atomic, and that\'s why mutual exclusion holds. The issue is fairness, not atomicity.' },
            { text: 'Because when the lock gets released, whichever spinner happens to run test-and-set first wins, and nothing stops the same thread from winning every time.', correct: true, why: 'Right. There\'s no queue and no turn order, so a thread can keep losing the race forever. That\'s starvation.' },
            { text: 'Because the lock holder might never release it.', correct: false, why: 'A correct program does release the lock. Bounded waiting is about who gets it next, assuming it gets released.' },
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
            { term: 'Mutex', html: `A mutex (short for "mutual exclusion") is a lock with two operations: <code>acquire()</code> (wait until the lock is free, then take it) and <code>release()</code>. Only the thread that acquired it should release it. In pthreads that's <code>pthread_mutex_lock(&amp;m)</code> and <code>pthread_mutex_unlock(&amp;m)</code>.` },
            { term: 'Spinlock', html: `A lock where waiting means <b>busy waiting</b>: the thread loops, burning CPU, until the lock is free. On a single core that's wasted CPU, but on multicore it's a good deal when the lock is only held briefly, because it skips two context switches. A <b>blocking mutex</b> puts the waiter to sleep instead.` },
          ],
        },
        { type: 'note', title: 'Why a spinlock is a bad idea on one core', html: `On a single core, while the waiter is spinning, the lock holder is <i>not running</i>, so it can't release the lock. The spinner just burns its whole time slice for nothing. On a multicore machine the holder is running on another core and might release the lock within nanoseconds, which is cheaper than going to sleep (one context switch) and getting woken up (another one).` },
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
        { type: 'p', html: `Now you get the right answer on every run, because the LOAD-ADD-STORE sequences can't interleave between the threads anymore. The catch is that the locked loop is slower, so keep your critical sections short.` },
        {
          type: 'check',
          question: `A lock guards a critical section that runs for about 50 nanoseconds, on an 8-core machine. Which kind of lock fits better, and why?`,
          choices: [
            { text: 'A blocking mutex, because spinning always wastes CPU.', correct: false, why: 'Sleeping costs a context switch to block and another to wake up, which is way more than 50 ns. For really short holds on multicore, spinning is cheaper.' },
            { text: 'A spinlock, because the holder (on another core) will let go soon, and spinning for a moment is cheaper than two context switches.', correct: true, why: 'Right, this is exactly where spinlocks shine: multicore plus short critical sections.' },
            { text: 'Neither. With 8 cores you don\'t need a lock.', correct: false, why: 'More cores make races more likely, not less, because threads really are running at the same time.' },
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
          html: `A semaphore S is an integer you can only touch through two atomic operations:<br><code>wait(S) { S--; if (S &lt; 0) block this thread on S's queue; }</code> (also called <code>P()</code>, <code>down()</code>, <code>sem_wait</code>)<br><code>signal(S) { S++; if (S &lt;= 0) wake one thread blocked on S; }</code> (also called <code>V()</code>, <code>up()</code>, <code>sem_post</code>)<br>(In this textbook version, a negative value −k means k threads are waiting.) Put simply: wait takes one unit and goes to sleep if there aren't any left, and signal gives one unit back and wakes up a sleeper if there is one.`,
        },
        { type: 'note', title: 'How to read the value', html: `A positive value is how many units are still available. Zero means none are free and nobody's waiting. A negative value −k means none are free and k threads are in line. That's why <code>signal</code> wakes someone up when the value <i>after</i> incrementing is still ≤ 0: it was negative before, so somebody was waiting. (POSIX <code>sem_t</code> never shows you a negative value; it just reports 0 while threads wait. Exam traces use the textbook definition.)` },
        {
          type: 'definitions',
          title: 'Three ways to use a semaphore',
          items: [
            { term: 'Binary semaphore', html: `Takes values 0/1 and starts at 1. Works like a mutex lock.` },
            { term: 'Counting semaphore', html: `Starts at N. Controls access to N identical resources, like N buffer slots or N database connections.` },
            { term: 'Ordering semaphore', html: `Starts at 0. To force "S1 runs before S2", thread A does <code>S1; signal(sync);</code> and thread B does <code>wait(sync); S2;</code>.` },
          ],
        },
        {
          type: 'example',
          title: 'Worked example 7.2: Tracing a counting semaphore',
          intro: `S = 2 (two printers). Threads T1, T2 and T3 each do <code>wait(S); print; signal(S);</code>.`,
          steps: [
            `<b>T1 wait</b>: S = 2 − 1 = 1. Blocked queue: empty. T1 gets a printer.`,
            `<b>T2 wait</b>: S = 1 − 1 = 0. Blocked queue: empty. T2 gets the second printer.`,
            `<b>T3 wait</b>: S = 0 − 1 = −1. Blocked queue: T3. There are none left, so T3 blocks.`,
            `<b>T1 signal</b>: S = −1 + 1 = 0. Blocked queue: empty. S ≤ 0, so T3 gets woken up and takes T1's printer.`,
            `<b>T2 signal</b>: S = 0 + 1 = 1. Blocked queue: empty.`,
            `<b>T3 signal</b>: S = 1 + 1 = 2. Blocked queue: empty. We're back at the starting value.`,
          ],
          conclusion: `Every wait got matched by a signal, so S ends up back at its starting value of 2.`,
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
          question: `A semaphore starting at 0 is used for ordering: A does <code>S1; signal(sync);</code>, B does <code>wait(sync); S2;</code>. A runs first and signals before B ever gets to its wait. What happens?`,
          choices: [
            { text: 'The signal is lost, so B blocks forever.', correct: false, why: 'That\'s how a condition variable acts. A semaphore remembers: the signal bumped the value up to 1.' },
            { text: 'sync becomes 1. When B waits later, it drops it to 0 and keeps going without blocking.', correct: true, why: 'Right. A semaphore has memory. The unit A dropped off is still there for B to pick up, so S2 still runs after S1.' },
            { text: 'B runs S2 before S1.', correct: false, why: 'B can\'t get past its wait until sync has been signaled, and that only happens after S1.' },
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
        { type: 'p', html: `Semaphores are powerful, but they're easy to mess up: swap a wait and a signal and you either lose mutual exclusion or get a deadlock. A <b>monitor</b> is a higher-level construct (an object or module) whose procedures run with mutual exclusion built in: only one thread can be active inside the monitor at a time. When a thread inside the monitor needs to wait for some condition, it uses <b>condition variables</b>:` },
        {
          type: 'definitions',
          title: 'Condition variable operations',
          items: [
            { term: 'x.wait()', html: `The caller gives up the monitor lock and sleeps until another thread signals x. When it wakes up, it holds the lock again.` },
            { term: 'x.signal()', html: `Wakes up one waiting thread. If nobody's waiting, nothing happens. Unlike a semaphore, a condition variable has no memory. (<b>broadcast</b> wakes up all the waiters.)` },
          ],
        },
        { type: 'p', html: `In C you build a monitor by hand out of a mutex plus some <code>pthread_cond_t</code> variables. <code>pthread_cond_wait(&amp;cv, &amp;m)</code> atomically releases <code>m</code> and goes to sleep. Most real systems use <b>signal-and-continue (Mesa)</b> semantics: the woken thread doesn't run right away, and by the time it does, the condition might be false again. "Spurious wakeups" can happen too. So always re-check the condition in a <code>while</code> loop.` },
        { type: 'note', title: 'Why releasing the lock and sleeping have to be one atomic step', html: `Suppose <code>pthread_cond_wait</code> unlocked the mutex and <i>then</i> went to sleep, as two separate steps. Another thread could sneak in between, change the state and signal. That signal would find nobody asleep and get lost (condition variables have no memory), and then the first thread would go to sleep forever. Doing both in one step closes that gap.` },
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
          question: `Under Mesa (signal-and-continue) semantics, a consumer wakes up from <code>pthread_cond_wait(&amp;not_empty, &amp;m)</code>. What can it assume about the buffer?`,
          choices: [
            { text: 'The buffer is definitely non-empty, since someone signaled not_empty.', correct: false, why: 'The signaler kept running, and another consumer might have grabbed the item before this thread got the lock back. Spurious wakeups can happen too.' },
            { text: 'Nothing. It has to re-check <code>count == 0</code> in a while loop.', correct: true, why: 'Right. Under Mesa semantics a wakeup is just a hint that the condition <i>might</i> be true now.' },
            { text: 'The buffer is full.', correct: false, why: 'not_empty tells you nothing about being full, and even its own condition has to be re-checked.' },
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
        { type: 'p', html: `Producers put items into a fixed-size buffer with N slots, and consumers take them out. We need three things: (1) mutual exclusion on the buffer indices, (2) producers waiting when the buffer is full, and (3) consumers waiting when it's empty.` },
        {
          type: 'keyIdea',
          title: 'The semaphore solution uses three semaphores',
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
        { type: 'p', html: `<b>Why it works:</b> <code>empty</code> and <code>full</code> handle the counting and the sleeping, and the mutex makes the index updates atomic. Also notice the invariant <code>empty + full = N</code>, which holds whenever no thread is partway through an operation.` },
        { type: 'mistakes', title: 'Order matters', items: [`Say a producer did <code>wait(mutex)</code> before <code>wait(empty)</code> on a full buffer. It would go to sleep holding the mutex, and the consumer could never get in to free a slot. Deadlock. Always wait on the counting semaphore first, then grab the mutex.`] },
        {
          type: 'reveal',
          prompt: `What about the order of the two <i>signal</i> operations at the end (<code>signal(mutex); signal(full);</code>)? Does that matter the same way?`,
          answer: `No. Signals never block, so swapping them can't cause a deadlock. Signaling <code>full</code> while you still hold the mutex just means a consumer you woke up might wait a moment for the mutex. Only the order of the <i>waits</i> is dangerous.`,
        },
        { type: 'p', html: `Here's the same buffer as a monitor (a mutex plus condition variables), tested to give <code>sum = 55</code>:` },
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
            { text: 'The consumer reads garbage out of an empty slot.', correct: false, why: 'It never gets as far as the read: <code>wait(full)</code> blocks it first.' },
            { text: 'Deadlock: the consumer sleeps on full while holding the mutex, so the producer blocks on wait(mutex) and can never signal full.', correct: true, why: 'Right, this is the classic wait-order bug. Each one is waiting for something only the other can provide.' },
            { text: 'Nothing changes. The order of the waits doesn\'t matter.', correct: false, why: 'The order of waits matters precisely because a wait can put you to sleep while you\'re holding something.' },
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
        { type: 'p', html: `Lots of threads can read shared data at the same time, but a writer needs the data all to itself. In the <b>"first readers-writers problem"</b> (readers get preference), the first reader locks the writers out and the last reader lets them back in:` },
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
          caption: 'The first readers-writers solution (readers get preference).',
        },
        { type: 'p', html: `<b>Why it works:</b> the writers and the <i>group</i> of readers compete for <code>rw_mutex</code>. As long as at least one reader is inside, new readers skip <code>rw_mutex</code> entirely. The separate <code>mutex</code> protects <code>read_count</code>, because <code>read_count++</code> is its own read-modify-write race.` },
        { type: 'note', title: 'The downside: writers can starve', html: `A steady stream of readers can starve the writers: as long as <code>read_count</code> never drops to 0, <code>rw_mutex</code> never gets released. (The "second" readers-writers problem flips it and gives writers priority, and then the readers can starve.) A C version of this code was tested with 3 readers and 2 writers and gave the correct final value. Pthreads gives you this pattern ready-made as <code>pthread_rwlock_t</code>.` },
        {
          type: 'reveal',
          prompt: `A writer is inside. Reader R1 shows up, then reader R2. Where does each one block?`,
          answer: `R1 takes <code>mutex</code>, sets <code>read_count</code> to 1, and blocks on <code>wait(rw_mutex)</code> <i>while still holding mutex</i>. So R2 blocks on <code>wait(mutex)</code>. When the writer signals rw_mutex, R1 goes ahead and releases mutex, and R2 comes in as a non-first reader without touching rw_mutex.`,
        },
        {
          type: 'check',
          question: `Why does only the <i>first</i> reader wait on <code>rw_mutex</code>?`,
          choices: [
            { text: 'So the readers, as a group, hold the write lock once. Any number of readers can then read at the same time while writers stay out.', correct: true, why: 'Right. The first reader locks writers out on behalf of everybody, and the last one lets them back in.' },
            { text: 'Because rw_mutex can only be waited on once, total.', correct: false, why: 'Writers wait on it over and over. It\'s a normal binary semaphore.' },
            { text: 'To give writers priority.', correct: false, why: 'It does the opposite: readers who show up while others are reading cut the line, which can starve writers.' },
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
        { type: 'p', html: `Five philosophers sit at a round table, with one chopstick between each pair. To eat, a philosopher needs both of the chopsticks next to them. The naive approach, "pick up the left one, then the right one", deadlocks if all five grab their left chopstick at the same moment: each one then waits forever for the right one.` },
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
            `<b>At most four at the table:</b> use a counting semaphore that starts at 4. With only four philosophers and five chopsticks, at least one of them can always get two chopsticks.`,
            `<b>Both or none:</b> only pick up the chopsticks if both are free, and do it inside a critical section or a monitor. That way no philosopher ever holds one while waiting for the other.`,
            `<b>Asymmetry or ordering:</b> always pick up the lower-numbered chopstick first. That breaks the circular wait (Chapter 8).`,
          ],
        },
        { type: 'p', html: `Here's the tested version of fix 3:` },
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
        { type: 'p', html: `Philosopher 4's chopsticks are 4 and 0, so it picks up 0 first. That one reversal is enough to make a cycle impossible. Keep in mind that being deadlock-free doesn't automatically mean being starvation-free.` },
        {
          type: 'reveal',
          prompt: `With ordering in place, say P0 to P3 each grab their lower chopstick (0, 1, 2, 3) at the same moment. Why can't anyone get stuck forever?`,
          answer: `P4 also wants chopstick 0 first, and P0 has it, so P4 waits <i>without holding anything</i>. That leaves chopstick 4 free, so P3 can take it (its second one) and eat. When P3 is done it frees 3, so P2 can eat, and so on back around to P0. The chain of waits only runs one way, and it ends at a free chopstick.`,
        },
        {
          type: 'check',
          question: `The "at most four at the table" fix uses a semaphore that starts at 4. What kind of semaphore use is that?`,
          choices: [
            { text: 'A binary semaphore used as a mutex', correct: false, why: 'A mutex lets one thread in. This one lets four in.' },
            { text: 'A counting semaphore limiting access to N identical "seats"', correct: true, why: 'Right. Each philosopher does wait(seats) before picking up chopsticks and signal(seats) after eating, so at most 4 are competing at once.' },
            { text: 'An ordering semaphore', correct: false, why: 'Ordering semaphores start at 0 and enforce "A before B". This one starts at 4 and caps how many run at once.' },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common synchronization bugs',
          items: [
            `Forgetting to unlock on an early return or an error path. The next thread then waits forever.`,
            `Doing the waits in the wrong order, like taking the mutex before <code>empty</code> in the bounded buffer, which causes a deadlock.`,
            `Using <code>if</code> instead of <code>while</code> around <code>pthread_cond_wait</code>, which lets a woken thread carry on even though the condition is false again.`,
            `Signal before wait (a <b>lost wakeup</b>): condition variables don't remember signals. Always guard a wait with a state variable that you check while holding the lock.`,
            `Only locking the writers: anyone reading shared data that can change needs protection too (or atomics).`,
            `Taking locks in a different order in different threads (A then B in one, B then A in another), which causes deadlock (Chapter 8).`,
            `<b>Priority inversion</b>: a high-priority thread waits on a lock held by a low-priority thread, and that low-priority thread gets preempted by a medium-priority one. The fix is <b>priority inheritance</b>: the lock holder temporarily inherits the waiter's priority.`,
          ],
        },
        { type: 'note', title: 'Why priority inheritance fixes inversion', html: `Without it, the medium-priority thread keeps the low-priority holder off the CPU, so the lock never gets released, and the high-priority thread ends up waiting behind a thread it should outrank. Bumping the holder up to the waiter's priority lets it run ahead of the medium thread, finish its critical section quickly and let go of the lock. Then its priority drops back down.` },
      ],
    },
  ],
  checkYourself: [
    { q: 'Name the three requirements of a critical-section solution and define each one.', a: `<b>Mutual exclusion</b>: at most one thread in the CS. <b>Progress</b>: if the CS is free, a thread that wants in gets in, and threads that aren't trying to enter can't put off the decision. <b>Bounded waiting</b>: there's a limit on how many times others can go ahead of a thread that's waiting.` },
    { q: 'Why isn\'t <code>counter++</code> safe across threads?', a: `It's really three instructions (load, add, store), and another thread can run in between them, so an update gets lost.` },
    { q: "When nobody is waiting, what's the difference between a semaphore's signal and a condition variable's signal?", a: `A semaphore signal bumps up the value, so the "signal" is remembered for some future wait. A condition-variable signal with nobody waiting does nothing and is just lost.` },
    { q: 'What do <code>mutex</code>, <code>empty</code> and <code>full</code> start at in the bounded-buffer solution?', a: `<code>mutex = 1</code>, <code>empty = N</code>, <code>full = 0</code>.` },
  ],
  practice: [
    {
      id: 'ch07-p1',
      level: 'Easy',
      prompt: `Shared <code>x = 0</code>. Thread A runs <code>x = x + 1</code>, and thread B runs <code>x = x + 2</code>. Each statement is a LOAD, an ADD and a STORE. List every final value x could end up with, and give an interleaving for each one.`,
      answer: `The possible final values are <b>1, 2 and 3</b> (confirmed by going through all 20 interleavings of the six instructions).<ul><li><b>3</b>: run A all the way, then B, or B then A.</li><li><b>1</b>: A LOAD (0), B LOAD (0), B ADD, B STORE (x = 2), A ADD, A STORE (x = 1), so B's update is lost.</li><li><b>2</b>: A LOAD (0), B LOAD (0), A ADD, A STORE (x = 1), B ADD, B STORE (x = 2), so A's update is lost.</li></ul>`,
    },
    {
      id: 'ch07-p2',
      level: 'Easy',
      prompt: `A counting semaphore starts at 3. Five threads each call <code>wait</code> once, and nobody has signaled yet. What's the semaphore's value (textbook definition), and how many threads are blocked?`,
      answer: `3 − 5 = <b>−2</b>. The first three waits go through (3 → 0), and the next two block, so <b>2 threads are blocked</b>. That's exactly what the magnitude of −2 tells you.`,
    },
    {
      id: 'ch07-p3',
      level: 'Medium',
      prompt: `Use semaphores to make sure statement S2 in thread B always runs after statement S1 in thread A. Give the starting value.`,
      answer: `Use a semaphore <code>sync</code> that starts at <b>0</b>. Thread A: <code>S1; signal(sync);</code>. Thread B: <code>wait(sync); S2;</code>. If B gets there first, its wait finds 0 and B blocks until A signals.`,
    },
    {
      id: 'ch07-p4',
      level: 'Medium',
      prompt: `Someone suggests this lock, where <code>lock</code> is just a normal int. Show an interleaving where two threads end up in the CS together.`,
      code: `while (lock == 1) ;
lock = 1;
/* CS */
lock = 0;`,
      answer: `Start with <code>lock = 0</code>. Thread A tests <code>lock == 1</code>, which is false, so it drops out of the loop. A context switch happens before A sets the lock. Thread B tests <code>lock == 1</code>, also false, drops out of the loop, sets <code>lock = 1</code> and goes into the CS. Back in A, A sets <code>lock = 1</code> and goes into the CS too. Now both threads are in the CS. The test and the set aren't atomic, and that's exactly the problem test-and-set solves.`,
    },
    {
      id: 'ch07-p5',
      level: 'Medium',
      prompt: `In the bounded-buffer solution, what goes wrong if the consumer does <code>wait(mutex); wait(full);</code> instead of <code>wait(full); wait(mutex);</code>?`,
      answer: `If the buffer is empty, the consumer grabs the mutex and then blocks on <code>full</code> while still holding it. The producer then blocks on <code>wait(mutex)</code> and can never add an item, so it never signals <code>full</code>. That's a <b>deadlock</b>.`,
    },
    {
      id: 'ch07-p6',
      level: 'Medium',
      prompt: `Explain why <code>pthread_cond_wait</code> has to be called inside a <code>while</code> loop and not an <code>if</code>.`,
      answer: `When the waiting thread wakes up, it has to get the mutex back, and some other thread might get there first and make the condition false again (say, another consumer takes the only item). Spurious wakeups are allowed too. A <code>while</code> loop re-checks the condition after every wakeup, but an <code>if</code> would just charge ahead on a false condition, for example reading from an empty buffer.`,
    },
    {
      id: 'ch07-p7',
      level: 'Medium',
      prompt: `Show that "strict alternation" satisfies mutual exclusion but breaks progress.`,
      code: `while (turn != i) ;
/* CS */
turn = j;`,
      answer: `<b>Mutual exclusion holds</b> because <code>turn</code> only has one value at a time, so only the thread whose turn it is can be inside.<br><b>Progress fails</b>: say <code>turn = 0</code>, and thread 0 is off in a long remainder section and doesn't want to enter. Thread 1 wants in and the CS is free, but thread 1 still has to wait until thread 0 goes through its CS again. A thread outside its CS is blocking another thread, and that breaks progress.`,
    },
    {
      id: 'ch07-p8',
      level: 'Medium',
      prompt: `In the first readers-writers solution, why does <code>read_count</code> get its own <code>mutex</code>? What could go wrong without it?`,
      answer: `<code>read_count++</code> and <code>--</code> are read-modify-write races themselves. Without the mutex, two readers could both see <code>read_count == 1</code> (or both miss it), so both of them or neither of them would do <code>wait(rw_mutex)</code>. Or the "last reader" check could come out wrong, so <code>rw_mutex</code> gets released while a reader is still reading (and then a writer corrupts the data under that reader), or it never gets released at all (and writers starve forever).`,
    },
    {
      id: 'ch07-p9',
      level: 'Exam',
      prompt: `Five dining philosophers use the naive left-then-right protocol. Describe the deadlock precisely, then give two different fixes and explain which Coffman condition each one breaks (see Chapter 8).`,
      answer: `<b>Deadlock:</b> all five philosophers pick up their left chopstick at the same time. Now each one holds one chopstick and waits for the right one, which their neighbor is holding. That's a cycle of 5 waits, so nobody ever eats.<br><b>Fixes:</b><ul><li>(a) <b>Resource ordering</b>, where you always pick up the lower-numbered chopstick first, breaks <b>circular wait</b>.</li><li>(b) <b>Pick up both or none</b>, where you check for and take both chopsticks inside a monitor, breaks <b>hold and wait</b>.</li><li>(c) Letting <b>at most 4 philosophers</b> sit down at once also prevents the cycle (at least one of them can always get two chopsticks).</li></ul>`,
    },
    {
      id: 'ch07-p10',
      level: 'Exam',
      prompt: `Write pseudocode for a bounded buffer of size N, using a monitor with condition variables <code>notFull</code> and <code>notEmpty</code>.`,
      answer: `The monitor takes care of mutual exclusion, and the condition variables handle the waiting. Every wait sits inside a <code>while</code> so the condition gets re-checked after each wakeup. You'll find the tested pthread equivalent in Section 7.8.`,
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
      question: `Shared <code>x = 10</code>. Thread A runs <code>x = x * 2</code> and thread B runs <code>x = x + 1</code>, each one as LOAD, compute, STORE. Which final value is <b>impossible</b>?`,
      choices: [
        { text: '21', correct: false, why: 'This one can happen: A runs all the way (20), then B (21).' },
        { text: '22', correct: false, why: 'This one can happen: B runs all the way (11), then A (22).' },
        { text: '11', correct: false, why: 'This one can happen: both LOAD 10, A stores 20, then B stores 11, so A\'s update is lost.' },
        { text: '42', correct: true, why: 'Right. Each thread runs its statement once, so the biggest possible result is 22. Getting 42 would need A to double twice.' },
      ],
    },
    {
      id: 'ch07-q2',
      question: `Why is a single <code>add [mem], 1</code> instruction still unsafe on a multicore machine without the <code>lock</code> prefix?`,
      choices: [
        { text: 'Because the OS can preempt a thread halfway through an instruction.', correct: false, why: 'Interrupts get handled between instructions, so on one core a single instruction isn\'t split up. The danger is a second core.' },
        { text: 'Because under the hood it still reads memory and then writes it, and another core can read the old value between those two steps.', correct: true, why: 'Right. Without <code>lock</code>, two cores can both read the old value and both write old + 1. The prefix makes the read-modify-write atomic across cores.' },
        { text: 'Because add only works on registers.', correct: false, why: 'x86 does allow a memory operand. The problem is atomicity, not whether the instruction is legal.' },
        { text: 'It\'s safe. The lock prefix just makes it faster.', correct: false, why: 'The lock prefix makes it slower, not faster. Its whole reason for existing is to make the operation atomic.' },
      ],
    },
    {
      id: 'ch07-q3',
      question: `A semaphore S starts at 1. Then these happen: T1 wait, T2 wait, T3 wait, T1 signal. Using the textbook definition, what's S after those four events, and how many threads are blocked?`,
      choices: [
        { text: 'S = −1, one thread blocked', correct: true, why: 'Right. 1 → 0 (T1 gets in) → −1 (T2 blocks) → −2 (T3 blocks) → −1 after T1 signals and wakes T2. T3 is still blocked, and −1 means one waiter.' },
        { text: 'S = 0, no thread blocked', correct: false, why: 'Three waits and one signal leave the value at 1 − 3 + 1 = −1, not 0.' },
        { text: 'S = −2, two threads blocked', correct: false, why: 'That was the value before T1 signaled. The signal raises it to −1 and wakes one waiter.' },
        { text: 'S = 1, no thread blocked', correct: false, why: 'Only one of the three waits has been matched by a signal.' },
      ],
    },
    {
      id: 'ch07-q4',
      question: `Peterson's algorithm is correct on paper. Why can it fail on a modern multicore CPU?`,
      choices: [
        { text: 'Because it only works for two threads.', correct: false, why: 'That limits where you can use it, but even with two threads it still fails on real hardware, for a different reason.' },
        { text: 'Because busy-waiting isn\'t allowed in user space.', correct: false, why: 'Busy waiting is allowed (spinlocks do it). It\'s just wasteful.' },
        { text: 'Because the CPU and compiler might reorder its loads and stores, so a thread can read the other thread\'s flag before its own write to flag is visible.', correct: true, why: 'Right. The proof assumes memory operations happen in program order. Without memory barriers, both threads can see the other flag as false and both go in.' },
        { text: 'Because turn can hold two values at once on a multicore machine.', correct: false, why: 'A memory word holds one value. The issue is the order in which writes become visible.' },
      ],
    },
    {
      id: 'ch07-q5',
      question: `On a <b>single-core</b> machine, a thread tries to take a spinlock that another thread is holding. What happens during the spinning thread's time slice?`,
      choices: [
        { text: 'The spinner wastes its whole slice, because the holder can\'t run and release the lock until the spinner gets preempted.', correct: true, why: 'Right, and that\'s why spinlocks are a bad fit for single-core systems and long critical sections.' },
        { text: 'The holder releases the lock quickly because it\'s running in parallel.', correct: false, why: 'On one core nothing runs in parallel. The holder isn\'t running while the spinner spins.' },
        { text: 'The OS automatically turns the spinlock into a sleeping mutex.', correct: false, why: 'A spinlock is just a loop. The OS has no idea it\'s waiting.' },
        { text: 'The spinner gets the lock right away because test-and-set is atomic.', correct: false, why: 'Atomicity only guarantees there\'s one winner. It doesn\'t make a held lock free.' },
      ],
    },
    {
      id: 'ch07-q6',
      question: `In the bounded buffer with N = 5, the producer has added 5 items and the consumer hasn't run yet. What are <code>empty</code> and <code>full</code>?`,
      choices: [
        { text: 'empty = 5, full = 0', correct: false, why: 'Those are the starting values. Each item produced moves one unit from empty over to full.' },
        { text: 'empty = −5, full = 5', correct: false, why: 'empty only goes negative if a producer blocks. Five producer waits on a value of 5 all go through.' },
        { text: 'empty = 0, full = 0', correct: false, why: 'Each signal(full) raises full, so it\'s 5, not 0.' },
        { text: 'empty = 0, full = 5', correct: true, why: 'Right. Five wait(empty) calls took empty from 5 down to 0, and five signal(full) calls took full from 0 up to 5. A sixth put would block on wait(empty).' },
      ],
    },
    {
      id: 'ch07-q7',
      question: `A thread calls <code>pthread_cond_signal(&amp;cv)</code> while no thread is waiting on <code>cv</code>. A moment later another thread calls <code>pthread_cond_wait(&amp;cv, &amp;m)</code> without checking any state variable. What happens?`,
      choices: [
        { text: 'The waiter returns right away because the earlier signal was saved.', correct: false, why: 'That\'s how a semaphore behaves. Condition variables have no memory.' },
        { text: 'The program crashes because signal needs a waiter.', correct: false, why: 'Signaling with nobody waiting is perfectly legal. It just does nothing.' },
        { text: 'The waiter might sleep forever: the signal got lost (a "lost wakeup").', correct: true, why: 'Right. That\'s why every wait has to be guarded by a state variable you check under the lock: if the condition is already true, you never call wait.' },
        { text: 'The waiter returns with an error code.', correct: false, why: 'There\'s no error. It just waits for some future signal.' },
      ],
    },
    {
      id: 'ch07-q8',
      question: `In the first readers-writers solution, which situation can lead to starvation?`,
      choices: [
        { text: 'A writer starves when readers keep showing up so that read_count never gets back to 0.', correct: true, why: 'Right. Only the last reader signals rw_mutex. With readers overlapping, there\'s never a "last" one, so the writer waits indefinitely.' },
        { text: 'Readers starve when one writer holds rw_mutex for a long time.', correct: false, why: 'A long write holds readers up, but the writer does finish eventually. That\'s waiting, not starvation.' },
        { text: 'Readers starve because every reader has to wait on rw_mutex.', correct: false, why: 'Only the first reader waits on rw_mutex, and the rest skip it. That\'s why readers are the ones being favored.' },
        { text: 'Starvation can\'t happen because semaphores are fair.', correct: false, why: 'Even with a FIFO semaphore queue, the protocol lets new readers jump ahead of a writer that\'s waiting.' },
      ],
    },
    {
      id: 'ch07-q9',
      question: `In the ordered dining-philosophers solution (lower-numbered chopstick first), which philosopher picks up its chopsticks in a <i>different</i> order from everybody else?`,
      choices: [
        { text: 'Philosopher 0', correct: false, why: 'P0 needs chopsticks 0 and 1 and takes 0 (its left) first, same as P1 to P3.' },
        { text: 'Philosopher 2', correct: false, why: 'P2 needs 2 and 3 and takes 2 (its left) first.' },
        { text: 'Philosopher 4', correct: true, why: 'Right. P4 needs 4 and (4 + 1) mod 5 = 0. The lower one is 0, which is on its right, so it takes the right one first. That one reversal breaks the cycle.' },
        { text: 'Nobody. They all pick up left first', correct: false, why: 'If they all did, the circular wait would still be possible.' },
      ],
    },
    {
      id: 'ch07-q10',
      question: `A low-priority thread L holds a mutex. High-priority H blocks on it. Then medium-priority M, which doesn't need the mutex, becomes ready. With plain priority scheduling, what happens, and what fixes it?`,
      choices: [
        { text: 'H runs right away because it has the highest priority, so nothing needs fixing.', correct: false, why: 'H is blocked on the mutex, so it can\'t run no matter how high its priority is.' },
        { text: 'L and H deadlock. Fix: resource ordering.', correct: false, why: 'There\'s no cycle: L isn\'t waiting for anything H holds. This is an inversion, not a deadlock.' },
        { text: 'M gets blocked by the mutex too. Fix: use a spinlock.', correct: false, why: 'M never touches the mutex. And a spinlock for H would make things worse by burning CPU.' },
        { text: 'M preempts L, so L can\'t release the mutex and H ends up waiting behind M (priority inversion). Fix: priority inheritance, so L temporarily runs at H\'s priority.', correct: true, why: 'Right. Bumping L up lets it outrank M, finish the critical section and release the lock, and then H runs.' },
      ],
    },
    {
      id: 'ch07-q11',
      question: `Which properties does a simple <code>test_and_set</code> spinlock give you?`,
      choices: [
        { text: 'Mutual exclusion, progress and bounded waiting', correct: false, why: 'Bounded waiting is missing: nothing puts the spinners in order, so one of them can lose every time.' },
        { text: 'Only mutual exclusion', correct: false, why: 'Progress holds too: if the lock is free, some spinner\'s test_and_set will succeed.' },
        { text: 'Mutual exclusion and progress, but not bounded waiting', correct: true, why: 'Right. Atomicity gives you exclusion, and somebody always grabs a free lock. You need a waiting[] array to get bounded waiting.' },
        { text: 'Bounded waiting only', correct: false, why: 'Mutual exclusion is the one thing it definitely guarantees, and bounded waiting is the one thing it doesn\'t.' },
      ],
    },
  ],
};
