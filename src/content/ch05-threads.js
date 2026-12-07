// Chapter 5 — Threads and concurrency basics
export default {
  id: 'ch05',
  number: 5,
  slug: 'threads',
  title: 'Threads and concurrency basics',
  unit: 'Process management',
  summary: 'What a thread shares and owns, why threads are cheaper than processes, the multithreading models, pthreads in C, Amdahl\'s law and the classic threading pitfalls.',
  bigIdea: `A process is like a kitchen, and a <b>thread</b> is a cook working in it. One kitchen can have several cooks who share the same fridge and counters (memory and open files) while each follows their own place in the recipe (program counter) with their own cutting board (stack). Adding cooks is much cheaper than building a new kitchen, and they can share ingredients instantly. But they can also bump into each other, which is why Chapter 7 (synchronization) exists.`,
  objectives: [
    'List what the threads of one process share and what each thread has privately, and explain why.',
    'Distinguish concurrency from parallelism and give an example of each.',
    'Compare the many-to-one, one-to-one and many-to-many models, including what happens when a thread blocks.',
    'Write and reason about a pthreads program with pthread_create / pthread_join, and spot the loop-variable-address bug.',
    'Apply Amdahl\'s law forwards (speedup for N cores) and backwards (cores needed for a target speedup).',
  ],
  sections: [
    {
      id: 'ch05-intro',
      number: '5.0',
      title: 'Threads, concurrency and parallelism',
      blocks: [
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Thread', html: `The basic unit of CPU scheduling. It has its own <b>thread ID, program counter, register set and stack</b>, and it shares the process's <b>code, data (globals), heap and open files</b> with the other threads of the same process.` },
            { term: 'Single-threaded process', html: `A process with one flow of control.` },
            { term: 'Multithreaded process', html: `A process with several flows of control running concurrently inside one address space.` },
            { term: 'Concurrency', html: `Several tasks make progress over the same period. This is possible on one core by switching quickly.` },
            { term: 'Parallelism', html: `Several tasks run at the same instant, which needs several cores. Parallelism implies concurrency, but not the other way around.` },
          ],
        },
        {
          type: 'figure',
          html: `<svg viewBox="0 0 640 230" role="img" aria-label="Single-threaded versus multithreaded process">
  <g fill="none" stroke="currentColor" stroke-width="1.4">
    <rect x="20" y="20" width="240" height="190" rx="8"/>
    <rect x="35" y="35" width="210" height="34" rx="4"/>
    <rect x="80" y="82" width="120" height="44" rx="4"/>
    <path d="M140,135 q8,10 0,20 q-8,10 0,20 q8,10 0,20"/>
    <rect x="320" y="20" width="300" height="190" rx="8"/>
    <rect x="335" y="35" width="270" height="34" rx="4"/>
    <rect x="335" y="82" width="80" height="44" rx="4"/>
    <rect x="430" y="82" width="80" height="44" rx="4"/>
    <rect x="525" y="82" width="80" height="44" rx="4"/>
    <path d="M375,135 q8,10 0,20 q-8,10 0,20 q8,10 0,20"/>
    <path d="M470,135 q8,10 0,20 q-8,10 0,20 q8,10 0,20"/>
    <path d="M565,135 q8,10 0,20 q-8,10 0,20 q8,10 0,20"/>
  </g>
  <g fill="currentColor" font-size="12" text-anchor="middle">
    <text x="140" y="14">Single-threaded process</text>
    <text x="470" y="14">Multithreaded process (3 threads)</text>
    <text x="140" y="57">code · data · heap · files</text>
    <text x="470" y="57">code · data · heap · files (SHARED)</text>
    <text x="140" y="100">registers, PC</text>
    <text x="140" y="118">stack</text>
    <text x="375" y="100">regs, PC</text>
    <text x="375" y="118">stack</text>
    <text x="470" y="100">regs, PC</text>
    <text x="470" y="118">stack</text>
    <text x="565" y="100">regs, PC</text>
    <text x="565" y="118">stack</text>
  </g>
</svg>`,
          caption: 'Wavy lines = threads of execution. Each thread has a private stack and registers; everything in the top box is shared by all threads of the process.',
        },
        {
          type: 'note',
          title: 'Why each thread needs its own stack and registers',
          html: `The stack records which functions a flow of control is in the middle of (their locals and return addresses), and the PC and registers record exactly where that flow is right now. Two threads can be in completely different functions at the same moment, so each needs its own copy of that "where am I" state. Everything else (code, globals, heap, open files) can safely be one shared copy, and sharing it is precisely what makes threads cheap and lets them cooperate.`,
        },
        {
          type: 'check',
          question: `A laptop with a single core runs a music player and a download at the same time, and both make progress. This is an example of:`,
          choices: [
            { text: `Parallelism, because both tasks are running.`, correct: false, why: `Parallelism needs tasks executing at the same instant, which needs several cores. With one core only one runs at any instant.` },
            { text: `Concurrency without parallelism.`, correct: true, why: `Correct. The core switches quickly between the tasks, so both progress over the same period, but never at the same instant.` },
            { text: `Neither, because one core can only run one task.`, correct: false, why: `One core runs one task <i>at a time</i>, but by switching it still makes both progress over the same period: that is concurrency.` },
          ],
        },
      ],
    },
    {
      id: 'ch05-why',
      number: '5.1',
      title: 'Why use threads?',
      blocks: [
        {
          type: 'list',
          ordered: false,
          items: [
            `<b>Responsiveness:</b> a GUI thread stays responsive while a worker thread does a long computation.`,
            `<b>Resource sharing:</b> threads share memory automatically, with no IPC setup.`,
            `<b>Economy:</b> creating a thread and switching between threads is much cheaper than for processes, because there is no new address space to set up and no page-table switch.`,
            `<b>Scalability:</b> the threads of one process can run in parallel on several cores.`,
          ],
        },
        {
          type: 'note',
          title: 'Where the savings come from',
          html: `Compare with Chapter 4. Creating a process with <code>fork</code> builds a new address space and page tables and sets up copy-on-write for the parent's memory and file table. Creating a thread only allocates a stack and a small thread control block inside the existing process. Likewise, switching between two threads of the same process keeps the same page tables, so the TLB does not have to be flushed; a process switch changes the memory mappings.`,
        },
        {
          type: 'check',
          question: `Why is switching between two threads of the same process cheaper than switching between two processes?`,
          choices: [
            { text: `Threads do not have registers, so there is nothing to save.`, correct: false, why: `Each thread has its own registers and PC, which must be saved and restored on a switch.` },
            { text: `The two threads share an address space, so there is no page-table switch and the TLB stays valid.`, correct: true, why: `Correct. Only the per-thread state (registers, stack pointer) changes; the memory mappings stay the same.` },
            { text: `Thread switches happen in hardware without the kernel.`, correct: false, why: `With kernel threads (as on Linux), the kernel scheduler performs thread switches; they are cheaper, not kernel-free.` },
          ],
        },
      ],
    },
    {
      id: 'ch05-models',
      number: '5.2',
      title: 'User threads, kernel threads and the multithreading models',
      blocks: [
        {
          type: 'definitions',
          title: 'Two kinds of threads',
          items: [
            { term: 'User-level threads', html: `Managed by a library in user space; the kernel does not know they exist.` },
            { term: 'Kernel-level threads', html: `Known to and scheduled by the OS.` },
          ],
        },
        {
          type: 'p',
          html: `The <b>multithreading model</b> describes how user threads map onto kernel threads. The kernel can only schedule (and block) what it knows about, so this mapping decides whether threads can run in parallel and what happens when one of them blocks.`,
        },
        {
          type: 'table',
          headers: ['Model', 'Mapping', 'Pros', 'Cons'],
          rows: [
            ['<b>Many-to-one</b>', 'many user threads → 1 kernel thread', 'fast thread operations, all in user space', 'one blocking system call blocks all threads; no parallelism on multicore'],
            ['<b>One-to-one</b>', 'each user thread → its own kernel thread', 'true parallelism; one thread blocking does not stop the others', 'each thread costs a kernel thread. Linux and Windows use this model.'],
            ['<b>Many-to-many</b>', 'm user threads → n ≤ m kernel threads', 'flexible', 'complex to implement; rarely used today'],
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram grid" data-cols="3">
  <div class="cell accent">Many-to-one</div><div class="cell accent">One-to-one</div><div class="cell accent">Many-to-many</div>
  <div class="cell">U U U U</div><div class="cell">U U U U</div><div class="cell">U U U U</div>
  <div class="cell muted">↓ ↓ ↓ ↓ all into one</div><div class="cell muted">↓ ↓ ↓ ↓ one each</div><div class="cell muted">↓ multiplexed ↓</div>
  <div class="cell bad">K</div><div class="cell good">K K K K</div><div class="cell warn">K K</div>
</div>`,
          caption: 'U = user thread, K = kernel thread. Only kernel threads can be placed on cores or blocked independently.',
        },
        {
          type: 'p',
          html: `A <b>two-level model</b> is many-to-many that also allows binding a user thread to a kernel thread. Libraries: <b>POSIX threads (pthreads)</b> on UNIX/Linux, <b>Windows threads</b>, and <b>Java threads</b>. <b>Implicit threading</b> (thread pools, OpenMP, fork-join) lets the runtime manage the threads for you.`,
        },
        {
          type: 'check',
          question: `In the many-to-one model on a 4-core machine, how many threads of one process can run at the same instant?`,
          choices: [
            { text: `4, one per core.`, correct: false, why: `The kernel sees only one schedulable entity (the single kernel thread), so it can put the process on only one core.` },
            { text: `1.`, correct: true, why: `Correct. All user threads are multiplexed onto one kernel thread, so there is no parallelism on multicore.` },
            { text: `As many as there are user threads.`, correct: false, why: `User threads only run when the library schedules them on the one kernel thread.` },
          ],
        },
      ],
    },
    {
      id: 'ch05-pthreads',
      number: '5.3',
      title: 'Pthreads in C',
      blocks: [
        {
          type: 'code',
          language: 'c',
          caption: 'threads.c — four threads each compute one square',
          code: `#include <stdio.h>
#include <pthread.h>

#define N 4
int squares[N];                        /* shared: all threads see this array */

void *worker(void *arg) {
    int id = *(int *)arg;              /* unpack the argument */
    squares[id] = id * id;             /* each thread writes its own slot */
    printf("thread %d done\\n", id);
    return NULL;
}

int main(void) {
    pthread_t tid[N];
    int ids[N];                      /* one argument per thread (not shared!) */
    for (int i = 0; i < N; i++) {
        ids[i] = i;
        pthread_create(&tid[i], NULL, worker, &ids[i]);
    }
    for (int i = 0; i < N; i++)
        pthread_join(tid[i], NULL); /* wait for each thread */
    for (int i = 0; i < N; i++)
        printf("squares[%d] = %d\\n", i, squares[i]);
    return 0;
}`,
          output: `thread 1 done
thread 2 done
thread 3 done
thread 0 done
squares[0] = 0
squares[1] = 1
squares[2] = 4
squares[3] = 9`,
        },
        {
          type: 'p',
          html: `Output order varies. In repeated runs the "done" lines came out as 0 2 1 3, 0 3 1 2, 0 1 3 2, and so on, because the scheduler decides which thread runs when. The <code>squares</code> lines always come last and in order, because <code>main</code> prints them only after joining every thread.`,
        },
        {
          type: 'definitions',
          title: 'Key calls',
          items: [
            { term: 'pthread_create', html: `<code>pthread_create(&amp;tid, attr, function, arg)</code> starts a thread running <code>function(arg)</code>. The function takes and returns a <code>void *</code>, so arguments are passed as a pointer and unpacked inside.` },
            { term: 'pthread_join', html: `<code>pthread_join(tid, &amp;ret)</code> waits for the thread to finish, like <code>wait</code> for processes.` },
          ],
        },
        {
          type: 'p',
          html: `Compile with <code>gcc -pthread</code>.`,
        },
        {
          type: 'note',
          title: 'Why this program needs no lock',
          html: `All four threads write to the shared global array, but each writes a <b>different slot</b> (<code>squares[id]</code>), and no thread reads another's slot. Sharing becomes dangerous only when two threads access the same data and at least one writes; that is the topic of Chapter 7.`,
        },
        {
          type: 'mistakes',
          title: 'Common mistake — passing the loop variable\'s address',
          items: [
            `<code>for (int i = 0; i &lt; 4; i++) pthread_create(&amp;tid[i], NULL, worker, &amp;i); /* BUG: all share &amp;i */</code>`,
            `All threads receive the same address <code>&amp;i</code>, and they read it later, after the loop has changed it (or even after the loop is over, which is undefined behavior). Six real runs printed things like "4 4 4 4" and "1 2 2 4". There is never a thread 0, and 4 is not even a valid ID!`,
            `<b>Fix:</b> give each thread its own storage (the <code>ids[]</code> array above), or <code>malloc</code> an int per thread.`,
          ],
        },
        {
          type: 'code',
          language: 'c',
          caption: 'The buggy version',
          code: `int main(void) {
    pthread_t tid[4];
    for (int i = 0; i < 4; i++)
        pthread_create(&tid[i], NULL, worker, &i);   /* BUG: all share &i */
    for (int i = 0; i < 4; i++)
        pthread_join(tid[i], NULL);
    return 0;
}`,
        },
        {
          type: 'reveal',
          prompt: `In the buggy version, why can a thread see the value 4, which the loop never passes to <code>pthread_create</code>?`,
          answer: `The thread receives a pointer, not a value, and dereferences it whenever it happens to run. If it runs after the loop's final <code>i++</code> has made <code>i</code> equal to 4 (the value that ends the loop), it reads 4. Creating a thread does not make it run immediately; the scheduler decides.`,
        },
        {
          type: 'check',
          question: `What could happen if <code>main</code> in threads.c printed <code>squares</code> without calling <code>pthread_join</code> first?`,
          choices: [
            { text: `Nothing different: threads always finish before <code>main</code> continues.`, correct: false, why: `<code>pthread_create</code> returns as soon as the thread is created; the new thread may not have run yet.` },
            { text: `Some slots could print 0 because their threads had not run yet, and returning from <code>main</code> could kill unfinished threads.`, correct: true, why: `Correct. Unwritten slots still hold the global's initial 0, and returning from main ends the whole process, threads included.` },
            { text: `The program would not compile.`, correct: false, why: `Joining is not required by the compiler; leaving it out is a logic bug, not a syntax error.` },
          ],
        },
      ],
    },
    {
      id: 'ch05-amdahl',
      number: '5.4',
      title: 'Multicore programming and Amdahl\'s law',
      blocks: [
        {
          type: 'p',
          html: `Adding cores speeds up only the part of a program that can run in parallel. The serial part (setup, a single-threaded phase, combining the results) does not get faster.`,
        },
        {
          type: 'keyIdea',
          title: 'Amdahl\'s law',
          html: `If a fraction <b>P</b> of the work can be parallelized (so <b>S = 1 − P</b> is serial) and you have <b>N</b> cores:<br><br><b>speedup ≤ 1 / ( S + P / N ) = 1 / ( (1 − P) + P / N )</b><br><br>As N → ∞, the speedup approaches <b>1 / S</b>. The serial part sets a hard ceiling.`,
        },
        {
          type: 'note',
          title: 'Where the formula comes from',
          html: `Normalize the time on one core to 1 = S + P. With N cores, the serial part still takes S, and the parallel part, split perfectly across N cores, takes P / N. Speedup is old time / new time = 1 / (S + P/N). It is a "≤" because real programs also pay for thread creation, communication and imbalance, which only make things slower.`,
        },
        {
          type: 'example',
          title: 'Worked example 5.1 — Amdahl\'s law',
          intro: `A program is 75% parallel (P = 0.75, S = 0.25). What is the speedup on 4 cores, and what is the maximum on any number of cores?`,
          steps: [
            `Time on 1 core is normalized to 1 = 0.25 (serial) + 0.75 (parallel).`,
            `On 4 cores the parallel part takes 0.75 / 4 = 0.1875. The serial part still takes 0.25.`,
            `New time = 0.25 + 0.1875 = 0.4375.`,
            `Speedup = old time / new time = 1 / 0.4375 ≈ <b>2.29</b>, not 4!`,
            `Maximum: as N → ∞, P/N → 0, so the speedup → 1 / 0.25 = <b>4</b>. Even a million cores cannot beat 4×.`,
          ],
        },
        {
          type: 'widget',
          name: 'amdahl',
          props: { parallel: 0.75, cores: 4 },
          caption: 'Preset to Worked example 5.1 (P = 0.75, 4 cores → ≈ 2.29×). Try it: raise the core count and watch the curve flatten toward 4×; then raise P to 0.9 and 0.95 and see how much the ceiling 1/S moves.',
        },
        {
          type: 'example',
          title: 'Worked example 5.2 — Solving Amdahl\'s law backwards',
          intro: `A program is 60% parallel. How many cores are needed for a 2× speedup?`,
          steps: [
            `Set up: 2 = 1 / (0.4 + 0.6/N).`,
            `Flip both sides: 0.4 + 0.6/N = 1/2 = 0.5.`,
            `Subtract 0.4: 0.6/N = 0.1.`,
            `Solve: N = 0.6 / 0.1 = <b>6 cores</b>.`,
          ],
          conclusion: `Sanity check: the maximum for this program is 1 / 0.4 = 2.5×, so a target of 2× is reachable; a target of 3× would have no solution.`,
        },
        {
          type: 'check',
          question: `A program is 90% parallel. What is the largest speedup any number of cores can give?`,
          choices: [
            { text: `9×`, correct: false, why: `That is 0.9 / 0.1. The limit is 1 / S, not P / S.` },
            { text: `10×`, correct: true, why: `Correct. S = 0.1, so as N → ∞ the speedup → 1 / 0.1 = 10.` },
            { text: `Unlimited, given enough cores`, correct: false, why: `The serial 10% never gets faster, so the total time can never fall below 0.1 of the original.` },
          ],
        },
        {
          type: 'heading',
          text: 'Types of parallelism and challenges',
        },
        {
          type: 'definitions',
          title: 'Types of parallelism',
          items: [
            { term: 'Data parallelism', html: `Splits the <b>data</b> across cores, with each core doing the same operation (for example, summing different quarters of an array).` },
            { term: 'Task parallelism', html: `Splits different <b>operations</b> across cores.` },
          ],
        },
        {
          type: 'p',
          html: `<b>Challenges of multicore programming:</b> dividing the work, balancing it, splitting the data, handling dependencies between tasks, and testing and debugging, since bugs depend on timing.`,
        },
      ],
    },
    {
      id: 'ch05-issues',
      number: '5.5',
      title: 'Threading issues worth knowing',
      blocks: [
        {
          type: 'list',
          ordered: false,
          items: [
            `<b><code>fork()</code> in a multithreaded program:</b> on Linux the child gets a copy of only the thread that called fork. If <code>exec</code> follows immediately, that does not matter, because exec replaces the whole program anyway.`,
            `<b>Signals:</b> a signal is delivered to one thread, and which one depends on the signal type and the thread masks.`,
            `<b>Thread cancellation:</b> asynchronous (kill it immediately, which is dangerous if it holds locks) vs deferred (the thread checks for cancellation at safe points, which is the default).`,
            `<b>Thread-local storage:</b> per-thread copies of a variable (<code>__thread int x;</code>).`,
          ],
        },
        {
          type: 'note',
          title: 'Why asynchronous cancellation is dangerous',
          html: `If a thread is killed while it holds a lock or is halfway through updating a shared data structure, the lock is never released and the structure is left inconsistent. Every other thread that needs that lock then waits forever. Deferred cancellation avoids this by letting the target stop only at points where it is safe.`,
        },
        {
          type: 'check',
          question: `A thread keeps a counter in <code>__thread int hits;</code>. Two threads each increment <code>hits</code> 100 times. What does each see at the end?`,
          choices: [
            { text: `Each sees 100, because each thread has its own copy.`, correct: true, why: `Correct. Thread-local storage gives every thread a private instance of the variable, even though it is declared like a global.` },
            { text: `Both see 200, because it is a global.`, correct: false, why: `<code>__thread</code> makes it per-thread; an ordinary global would be shared.` },
            { text: `Some value between 100 and 200, because of a race.`, correct: false, why: `There is no sharing, so there is no race on this variable.` },
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'What do the threads of a process share, and what does each have privately?', a: 'Shared: code, globals, heap, open files. Private: thread ID, registers, PC, stack.' },
    { q: 'Which multithreading model does Linux use?', a: 'One-to-one.' },
    { q: 'Can you have concurrency without parallelism? Give an example.', a: 'Yes. On a single core, a browser can download a file and redraw the screen by switching between the two tasks quickly; they progress together, but never at the same instant.' },
    { q: 'What limits the speedup in Amdahl\'s law?', a: 'The serial fraction: the speedup can never exceed 1/S.' },
  ],
  practice: [
    {
      id: 'ch05-p1',
      level: 'Easy',
      prompt: 'Which of these are shared among the threads of one process: heap memory, global variables, stack, program counter, open files, registers?',
      answer: '<b>Shared:</b> heap memory, global variables, open files.<br><b>Private to each thread:</b> stack, program counter, registers.',
    },
    {
      id: 'ch05-p2',
      level: 'Easy',
      prompt: 'A program is 90% parallel. Compute the speedup on 8 cores, and the maximum possible speedup.',
      answer: 'S = 0.1, P = 0.9, N = 8:<br>speedup = 1 / (0.1 + 0.9/8) = 1 / (0.1 + 0.1125) = 1 / 0.2125 ≈ <b>4.71</b>.<br>Maximum = 1 / 0.1 = <b>10</b>.',
    },
    {
      id: 'ch05-p3',
      level: 'Easy',
      prompt: 'A program is 95% parallel. Compute the speedup on 16 cores.',
      answer: '1 / (0.05 + 0.95/16) = 1 / (0.05 + 0.059375) = 1 / 0.109375 ≈ <b>9.14</b>.',
    },
    {
      id: 'ch05-p4',
      level: 'Medium',
      prompt: 'In the many-to-one model, a thread calls <code>read()</code> on the keyboard and blocks. What happens to the other threads of that process? What happens in the one-to-one model?',
      answer: '<b>Many-to-one:</b> the single kernel thread blocks, so every thread of the process stops, because the kernel sees only one schedulable entity.<br><b>One-to-one:</b> only the calling thread\'s kernel thread blocks, and the others keep running.',
    },
    {
      id: 'ch05-p5',
      level: 'Medium',
      prompt: 'Explain why creating a thread is cheaper than creating a process.',
      answer: 'A thread reuses the process\'s existing address space, page tables and open files. The OS only allocates a stack and a small thread control block. A new process needs a new address space and page tables, and copies (or copy-on-write sets up) the parent\'s memory and file table. Switching threads within one process also avoids changing page tables and flushing the TLB.',
    },
    {
      id: 'ch05-p6',
      level: 'Medium',
      prompt: 'Give one task that benefits from data parallelism and one that benefits from task parallelism.',
      answer: '<b>Data parallelism:</b> brightening every pixel of a large image, where each core takes a horizontal strip.<br><b>Task parallelism:</b> a web server where one thread parses requests, another compresses responses and another writes the logs, or a compiler running different passes on different files.',
    },
    {
      id: 'ch05-p7',
      level: 'Medium',
      prompt: 'In <code>threads.c</code>, why must <code>main</code> call <code>pthread_join</code> before printing <code>squares</code>? What could happen without it?',
      answer: '<code>pthread_join</code> waits until each worker has finished writing its slot. Without it, <code>main</code> might print before some threads ran, showing 0 (the initial global value) for unfinished slots. Worse, <code>main</code> could return, which ends the whole process and kills the threads.',
    },
    {
      id: 'ch05-p8',
      level: 'Exam',
      prompt: 'A program spends 20 seconds on one core: 4 s of serial setup, then 16 s of perfectly parallel work. How long does it take on 4 cores? On 16 cores? What is the speedup in each case? Check your answers with Amdahl\'s formula.',
      answer: '<ul><li><b>4 cores:</b> 4 + 16/4 = 8 s, speedup 20/8 = <b>2.5</b>.</li><li><b>16 cores:</b> 4 + 16/16 = 5 s, speedup 20/5 = <b>4</b>.</li></ul><b>Check with Amdahl:</b> P = 16/20 = 0.8, S = 0.2.<br>For 4 cores, 1 / (0.2 + 0.8/4) = 1 / 0.4 = 2.5 ✓.<br>For 16 cores, 1 / (0.2 + 0.05) = 4 ✓.<br>The maximum ever is 1/0.2 = 5.',
    },
  ],
  quiz: [
    {
      id: 'ch05-q1',
      question: 'Thread T1 stores a pointer to one of its local variables in a global, and thread T2 reads through that pointer. Why is this risky?',
      choices: [
        { text: 'T2 cannot access T1\'s stack at all, because stacks are in separate address spaces.', correct: false, why: 'Threads share one address space, so T2 <i>can</i> reach T1\'s stack memory. Stacks are private by convention, not by protection.' },
        { text: 'Pointers cannot be stored in globals.', correct: false, why: 'Storing a pointer in a global is perfectly legal C.' },
        { text: 'The local lives in T1\'s stack frame and disappears when that function returns, so T2 may read a stale or reused slot.', correct: true, why: 'Correct. Each thread\'s stack holds its own call frames; once T1 returns, that memory is reused and the pointer dangles.' },
        { text: 'The OS copies T1\'s stack when T2 reads it, so T2 sees an old value.', correct: false, why: 'Nothing is copied between threads; they see the same memory directly.' },
      ],
    },
    {
      id: 'ch05-q2',
      question: 'A program is 80% parallel. What is its speedup on 4 cores?',
      choices: [
        { text: '2.5', correct: true, why: 'Correct. 1 / (0.2 + 0.8/4) = 1 / (0.2 + 0.2) = 1 / 0.4 = 2.5.' },
        { text: '3.2', correct: false, why: 'That is 4 × 0.8, which ignores that the serial part does not shrink.' },
        { text: '4', correct: false, why: '4 cores would give 4× only if the program were 100% parallel.' },
        { text: '5', correct: false, why: '5 = 1/0.2 is the <i>maximum</i> speedup with infinitely many cores.' },
      ],
    },
    {
      id: 'ch05-q3',
      question: 'Doubling the number of cores from 8 to 16 for a 50%-parallel program changes the speedup from about 1.78 to about:',
      choices: [
        { text: '3.56', correct: false, why: 'Speedup does not double with cores; the serial half is unaffected.' },
        { text: '1.88', correct: true, why: 'Correct. 1 / (0.5 + 0.5/16) = 1 / 0.53125 ≈ 1.88. The ceiling is 1/0.5 = 2, so extra cores help very little.' },
        { text: '2.00', correct: false, why: '2 is the limit as N → ∞; 16 cores do not quite reach it.' },
        { text: '1.78 (no change)', correct: false, why: 'The parallel part still shrinks from 0.0625 to 0.03125, so there is a small gain.' },
      ],
    },
    {
      id: 'ch05-q4',
      question: 'Which model gives true parallelism and lets other threads keep running when one blocks, at the cost of one kernel thread per user thread?',
      choices: [
        { text: 'Many-to-one', correct: false, why: 'Many-to-one has a single kernel thread: no parallelism, and one blocking call stops all threads.' },
        { text: 'Many-to-many', correct: false, why: 'Many-to-many multiplexes m user threads onto n ≤ m kernel threads; it does not cost one kernel thread per user thread.' },
        { text: 'One-to-one', correct: true, why: 'Correct. Each user thread has its own kernel thread, which is what Linux and Windows use.' },
        { text: 'Pure user-level threads', correct: false, why: 'User-level threads are invisible to the kernel, so the kernel cannot run them in parallel or block them separately.' },
      ],
    },
    {
      id: 'ch05-q5',
      question: 'Why does the many-to-one model make thread creation and switching fast?',
      choices: [
        { text: 'Because the kernel caches thread stacks.', correct: false, why: 'In many-to-one the kernel does not even know the user threads exist.' },
        { text: 'Because all thread operations happen in the user-space library, with no system calls.', correct: true, why: 'Correct. No kernel entry is needed, which is fast, but it is also why the kernel cannot schedule the threads separately.' },
        { text: 'Because the threads run on separate cores.', correct: false, why: 'Many-to-one gives no parallelism on multicore.' },
        { text: 'Because each thread gets its own address space.', correct: false, why: 'Threads of a process always share one address space; a new address space would make them slower, not faster.' },
      ],
    },
    {
      id: 'ch05-q6',
      question: 'A program calls <code>pthread_create(&amp;t, NULL, worker, &amp;i)</code> in a loop over <code>i</code>. Several threads print the same ID. What is the cause?',
      choices: [
        { text: 'All threads got the same address and read <code>i</code> after the loop had already changed it.', correct: true, why: 'Correct. They share one variable; the value each sees depends on when it runs. Give each thread its own storage.' },
        { text: '<code>pthread_create</code> runs threads in random order, which changes their IDs.', correct: false, why: 'Run order is indeed unpredictable, but the duplicate IDs come from sharing one variable, not from ordering alone.' },
        { text: 'Threads cannot receive arguments; they all read a global instead.', correct: false, why: 'The fourth argument of <code>pthread_create</code> is passed to the thread function.' },
        { text: 'The compiler optimized <code>i</code> into a register shared by all threads.', correct: false, why: 'Registers are per-thread; taking <code>&amp;i</code> forces <code>i</code> into memory, which is exactly the shared location.' },
      ],
    },
    {
      id: 'ch05-q7',
      question: 'A program is 60% parallel. Which target speedup is impossible no matter how many cores you add?',
      choices: [
        { text: '1.5×', correct: false, why: 'Reachable: 1/(0.4 + 0.6/N) = 1.5 gives 0.6/N ≈ 0.267, so N = 2.25; 3 cores already give 1/(0.4 + 0.2) ≈ 1.67×.' },
        { text: '2×', correct: false, why: 'Reachable with 6 cores (Worked example 5.2).' },
        { text: '2.4×', correct: false, why: 'Reachable: 0.6/N = 1/2.4 − 0.4 ≈ 0.0167, so N = 36.' },
        { text: '3×', correct: true, why: 'Correct. The ceiling is 1 / S = 1 / 0.4 = 2.5×, so 3× can never be reached.' },
      ],
    },
    {
      id: 'ch05-q8',
      question: 'A multithreaded program calls <code>fork()</code> from one of its 5 threads. On Linux, how many threads does the child have?',
      choices: [
        { text: '5, copies of all the parent\'s threads', correct: false, why: 'Linux copies only the calling thread into the child.' },
        { text: '1, a copy of the thread that called fork', correct: true, why: 'Correct. This is harmless when the child calls exec immediately, since exec replaces the program anyway.' },
        { text: '0, the child must create its own thread first', correct: false, why: 'A process always has at least one thread; the child continues in a copy of the caller.' },
        { text: '4, every thread except the caller', correct: false, why: 'It is the other way around: only the caller is copied.' },
      ],
    },
    {
      id: 'ch05-q9',
      question: 'Why is <b>deferred</b> cancellation the default rather than asynchronous cancellation?',
      choices: [
        { text: 'It is faster to kill a thread later than immediately.', correct: false, why: 'Speed is not the reason; safety is.' },
        { text: 'Asynchronous cancellation is not supported on Linux.', correct: false, why: 'It exists, but it is dangerous to use.' },
        { text: 'A thread killed asynchronously might hold a lock or be mid-update, leaving shared data inconsistent and locks never released.', correct: true, why: 'Correct. Deferred cancellation lets the thread stop only at safe points it checks itself.' },
        { text: 'Deferred cancellation also cancels the whole process.', correct: false, why: 'Cancellation targets one thread, not the process.' },
      ],
    },
    {
      id: 'ch05-q10',
      question: 'Summing a huge array by giving each of 4 cores one quarter of it is an example of:',
      choices: [
        { text: 'Data parallelism', correct: true, why: 'Correct. The same operation (summing) is applied to different pieces of the data on each core.' },
        { text: 'Task parallelism', correct: false, why: 'Task parallelism splits <i>different</i> operations across cores; here every core does the same thing.' },
        { text: 'Concurrency without parallelism', correct: false, why: 'Four cores run at the same instant, so this is genuinely parallel.' },
        { text: 'The many-to-one model', correct: false, why: 'That is a thread-mapping model, not a way of dividing work; it would actually prevent running on 4 cores.' },
      ],
    },
    {
      id: 'ch05-q11',
      question: 'In threads.c, the four "thread N done" lines appear in a different order on each run, yet the <code>squares</code> lines are always in order 0..3. Why?',
      choices: [
        { text: 'printf from threads is buffered differently from printf in main.', correct: false, why: 'All threads share the same stdout; buffering is not what orders these lines.' },
        { text: 'The scheduler decides when each worker runs, but main prints squares only after joining every thread, in a simple loop.', correct: true, why: 'Correct. Thread interleaving is up to the scheduler; the join loop is a barrier after which main prints sequentially.' },
        { text: 'Thread IDs are assigned randomly.', correct: false, why: 'Each thread gets <code>ids[i] = i</code> deterministically; only the timing varies.' },
        { text: 'The squares array is sorted by pthread_join.', correct: false, why: 'pthread_join just waits; each thread already wrote its own slot <code>squares[id]</code>.' },
      ],
    },
  ],
};
