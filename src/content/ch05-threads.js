// Chapter 5 — Threads and concurrency basics
export default {
  id: 'ch05',
  number: 5,
  slug: 'threads',
  title: 'Threads and concurrency basics',
  unit: 'Process management',
  summary: `What a thread shares with its process and what it keeps to itself, why threads are cheaper than processes, the multithreading models, pthreads in C, Amdahl's law, and the classic ways threading goes wrong.`,
  bigIdea: `Picture a process as a kitchen and a <b>thread</b> as a cook working in it. One kitchen can have several cooks, and they all share the same fridge and counters (memory and open files), but each one tracks their own spot in the recipe (program counter) and has their own cutting board (stack). Hiring another cook is way cheaper than building a whole new kitchen, and cooks can hand each other ingredients instantly. The downside is they can also bump into each other, and that's why Chapter 7 (synchronization) exists.`,
  objectives: [
    `List what the threads of one process share and what each thread keeps privately, and explain why it's split that way.`,
    `Tell concurrency apart from parallelism and give an example of each.`,
    `Compare the many-to-one, one-to-one and many-to-many models, including what happens when a thread blocks.`,
    `Write and reason about a pthreads program using pthread_create / pthread_join, and spot the loop-variable-address bug.`,
    `Use Amdahl's law forwards (speedup for N cores) and backwards (how many cores you need for a target speedup).`,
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
            { term: 'Thread', html: `The basic unit of CPU scheduling. Each thread gets its own <b>thread ID, program counter, register set and stack</b>, and it shares the process's <b>code, data (globals), heap and open files</b> with the other threads in that same process.` },
            { term: 'Single-threaded process', html: `A process with just one flow of control.` },
            { term: 'Multithreaded process', html: `A process with several flows of control running concurrently inside one address space.` },
            { term: 'Concurrency', html: `Several tasks make progress over the same stretch of time. You can get this on one core just by switching between them quickly.` },
            { term: 'Parallelism', html: `Several tasks run at the exact same instant, so you need several cores. Parallelism implies concurrency, but it doesn't work the other way around.` },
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
          caption: `Wavy lines are threads of execution. Each thread has its own private stack and registers; everything in the top box is shared by all the threads of the process.`,
        },
        {
          type: 'note',
          title: 'Why each thread needs its own stack and registers',
          html: `The stack keeps track of which functions a flow of control is in the middle of (their locals and return addresses), and the PC and registers say exactly where that flow is right now. Two threads can be in totally different functions at the same moment, so each one needs its own copy of that "where am I" state. Everything else (code, globals, heap, open files) can safely be one shared copy, and that sharing is exactly what makes threads cheap and lets them work together.`,
        },
        {
          type: 'check',
          question: `A laptop with a single core is playing music and running a download at the same time, and both are making progress. What's this an example of?`,
          choices: [
            { text: `Parallelism, because both tasks are running.`, correct: false, why: `Parallelism means tasks executing at the same instant, and that takes several cores. With one core, only one of them is running at any given instant.` },
            { text: `Concurrency without parallelism.`, correct: true, why: `Right. The core switches back and forth quickly, so both make progress over the same period, but never at the same instant.` },
            { text: `Neither, because one core can only run one task.`, correct: false, why: `One core runs one task <i>at a time</i>, sure, but by switching it still gets both moving forward over the same period. That's concurrency.` },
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
            `<b>Responsiveness:</b> a GUI thread stays snappy while a worker thread grinds through a long computation.`,
            `<b>Resource sharing:</b> threads share memory automatically, so there's no IPC to set up.`,
            `<b>Economy:</b> creating a thread and switching between threads is much cheaper than doing the same for processes, since there's no new address space to build and no page-table switch.`,
            `<b>Scalability:</b> the threads of one process can run in parallel on several cores.`,
          ],
        },
        {
          type: 'note',
          title: 'Where the savings come from',
          html: `Think back to Chapter 4. When you create a process with <code>fork</code>, the OS builds a new address space and page tables and sets up copy-on-write for the parent's memory and file table. Creating a thread just allocates a stack and a small thread control block inside the process you already have. Same story for switching: going between two threads of the same process keeps the same page tables, so the TLB doesn't need a flush, while a process switch changes the memory mappings.`,
        },
        {
          type: 'check',
          question: `Why is switching between two threads of the same process cheaper than switching between two processes?`,
          choices: [
            { text: `Threads don't have registers, so there's nothing to save.`, correct: false, why: `Each thread has its own registers and PC, and those do get saved and restored on a switch.` },
            { text: `The two threads share an address space, so there's no page-table switch and the TLB stays valid.`, correct: true, why: `Right. Only the per-thread state (registers, stack pointer) changes; the memory mappings stay put.` },
            { text: `Thread switches happen in hardware without the kernel.`, correct: false, why: `With kernel threads (like on Linux), the kernel scheduler does the thread switches. They're cheaper, not kernel-free.` },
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
            { term: 'User-level threads', html: `Managed by a library in user space; the kernel has no idea they exist.` },
            { term: 'Kernel-level threads', html: `The OS knows about these and schedules them itself.` },
          ],
        },
        {
          type: 'p',
          html: `The <b>multithreading model</b> is how user threads get mapped onto kernel threads. The kernel can only schedule (and block) what it actually knows about, so this mapping decides whether your threads can run in parallel and what happens when one of them blocks.`,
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
          caption: `U = user thread, K = kernel thread. Only kernel threads can be put on cores or blocked independently.`,
        },
        {
          type: 'p',
          html: `A <b>two-level model</b> is many-to-many, plus the option of binding a user thread to its own kernel thread. The libraries you'll see: <b>POSIX threads (pthreads)</b> on UNIX/Linux, <b>Windows threads</b>, and <b>Java threads</b>. With <b>implicit threading</b> (thread pools, OpenMP, fork-join), the runtime manages the threads for you.`,
        },
        {
          type: 'check',
          question: `Under the many-to-one model on a 4-core machine, how many threads of one process can run at the same instant?`,
          choices: [
            { text: `4, one per core.`, correct: false, why: `The kernel only sees one schedulable thing (the single kernel thread), so it can only put the process on one core.` },
            { text: `1.`, correct: true, why: `Right. All the user threads are multiplexed onto one kernel thread, so you get no parallelism on multicore.` },
            { text: `As many as there are user threads.`, correct: false, why: `User threads only run when the library schedules them onto that one kernel thread.` },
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
          caption: `threads.c: four threads, each computing one square`,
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
          html: `The output order changes from run to run. Across repeated runs the "done" lines came out as 0 2 1 3, 0 3 1 2, 0 1 3 2, and so on, because the scheduler picks which thread runs when. The <code>squares</code> lines always come last and in order, though, because <code>main</code> only prints them after it has joined every thread.`,
        },
        {
          type: 'definitions',
          title: 'Key calls',
          items: [
            { term: 'pthread_create', html: `<code>pthread_create(&amp;tid, attr, function, arg)</code> starts a thread running <code>function(arg)</code>. The function takes and returns a <code>void *</code>, so you pass arguments as a pointer and unpack them inside.` },
            { term: 'pthread_join', html: `<code>pthread_join(tid, &amp;ret)</code> waits for the thread to finish, kind of like <code>wait</code> does for processes.` },
          ],
        },
        {
          type: 'p',
          html: `Compile it with <code>gcc -pthread</code>.`,
        },
        {
          type: 'note',
          title: 'Why this program needs no lock',
          html: `All four threads write into the shared global array, but each one writes a <b>different slot</b> (<code>squares[id]</code>), and no thread reads anyone else's slot. Sharing only gets dangerous when two threads touch the same data and at least one of them writes, and that's what Chapter 7 is about.`,
        },
        {
          type: 'mistakes',
          title: `Common mistake: passing the loop variable's address`,
          items: [
            `<code>for (int i = 0; i &lt; 4; i++) pthread_create(&amp;tid[i], NULL, worker, &amp;i); /* BUG: all share &amp;i */</code>`,
            `Every thread gets the same address <code>&amp;i</code>, and they read it later, after the loop has already changed it (or even after the loop has ended, which is undefined behavior). Six real runs printed stuff like "4 4 4 4" and "1 2 2 4". There's never a thread 0, and 4 isn't even a valid ID!`,
            `<b>Fix:</b> give each thread its own storage (like the <code>ids[]</code> array above), or <code>malloc</code> an int for each thread.`,
          ],
        },
        {
          type: 'code',
          language: 'c',
          caption: `The buggy version`,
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
          prompt: `In the buggy version, how can a thread see the value 4, when the loop never passes 4 to <code>pthread_create</code>?`,
          answer: `The thread gets a pointer, not a value, and it dereferences that pointer whenever it happens to run. If it runs after the loop's final <code>i++</code> has bumped <code>i</code> to 4 (the value that ends the loop), it reads 4. Creating a thread doesn't make it run right away; the scheduler decides when.`,
        },
        {
          type: 'check',
          question: `What could go wrong if <code>main</code> in threads.c printed <code>squares</code> without calling <code>pthread_join</code> first?`,
          choices: [
            { text: `Nothing different: threads always finish before <code>main</code> continues.`, correct: false, why: `<code>pthread_create</code> returns as soon as the thread exists, and the new thread might not have run yet.` },
            { text: `Some slots could print 0 because their threads hadn't run yet, and returning from <code>main</code> could kill unfinished threads.`, correct: true, why: `Right. Slots nobody wrote yet still hold the global's initial 0, and returning from main ends the whole process, threads and all.` },
            { text: `The program wouldn't compile.`, correct: false, why: `The compiler doesn't require joining. Leaving it out is a logic bug, not a syntax error.` },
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
          html: `More cores only speed up the part of a program that can actually run in parallel. The serial part (setup, a single-threaded phase, combining the results) doesn't get any faster.`,
        },
        {
          type: 'keyIdea',
          title: 'Amdahl\'s law',
          html: `Say a fraction <b>P</b> of the work can be parallelized (so <b>S = 1 − P</b> is serial) and you've got <b>N</b> cores:<br><br><b>speedup ≤ 1 / ( S + P / N ) = 1 / ( (1 − P) + P / N )</b><br><br>As N → ∞, the speedup heads toward <b>1 / S</b>. The serial part puts a hard ceiling on what you can get.`,
        },
        {
          type: 'note',
          title: 'Where the formula comes from',
          html: `Set the time on one core to 1 = S + P. With N cores, the serial part still takes S, and the parallel part, split perfectly across N cores, takes P / N. Speedup is old time / new time = 1 / (S + P/N). It's a "≤" because real programs also pay for thread creation, communication and imbalance, and those only slow things down.`,
        },
        {
          type: 'example',
          title: `Worked example 5.1: Amdahl's law`,
          intro: `A program is 75% parallel (P = 0.75, S = 0.25). What's the speedup on 4 cores, and what's the most you could get on any number of cores?`,
          steps: [
            `Normalize the time on 1 core to 1 = 0.25 (serial) + 0.75 (parallel).`,
            `On 4 cores the parallel part takes 0.75 / 4 = 0.1875. The serial part still takes 0.25.`,
            `New time = 0.25 + 0.1875 = 0.4375.`,
            `Speedup = old time / new time = 1 / 0.4375 ≈ <b>2.29</b>. Not 4!`,
            `Maximum: as N → ∞, P/N → 0, so the speedup → 1 / 0.25 = <b>4</b>. Even a million cores can't beat 4×.`,
          ],
        },
        {
          type: 'widget',
          name: 'amdahl',
          props: { parallel: 0.75, cores: 4 },
          caption: `Preset to Worked example 5.1 (P = 0.75, 4 cores → ≈ 2.29×). Play with it: crank up the core count and watch the curve flatten out toward 4×, then bump P to 0.9 and 0.95 and see how far the ceiling 1/S moves.`,
        },
        {
          type: 'example',
          title: `Worked example 5.2: Solving Amdahl's law backwards`,
          intro: `A program is 60% parallel. How many cores do you need for a 2× speedup?`,
          steps: [
            `Set it up: 2 = 1 / (0.4 + 0.6/N).`,
            `Flip both sides: 0.4 + 0.6/N = 1/2 = 0.5.`,
            `Subtract 0.4: 0.6/N = 0.1.`,
            `Solve: N = 0.6 / 0.1 = <b>6 cores</b>.`,
          ],
          conclusion: `Quick sanity check: the max for this program is 1 / 0.4 = 2.5×, so 2× is reachable. A target of 3× would have no solution at all.`,
        },
        {
          type: 'check',
          question: `A program is 90% parallel. What's the biggest speedup any number of cores can give you?`,
          choices: [
            { text: `9×`, correct: false, why: `That's 0.9 / 0.1. The limit is 1 / S, not P / S.` },
            { text: `10×`, correct: true, why: `Right. S = 0.1, so as N → ∞ the speedup → 1 / 0.1 = 10.` },
            { text: `Unlimited, given enough cores`, correct: false, why: `The serial 10% never speeds up, so the total time can never drop below 0.1 of the original.` },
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
            { term: 'Data parallelism', html: `Split the <b>data</b> across cores, and every core does the same operation on its piece (for example, summing different quarters of an array).` },
            { term: 'Task parallelism', html: `Split different <b>operations</b> across cores.` },
          ],
        },
        {
          type: 'p',
          html: `<b>What makes multicore programming hard:</b> dividing up the work, balancing it, splitting the data, handling dependencies between tasks, and testing and debugging, since the bugs depend on timing.`,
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
            `<b><code>fork()</code> in a multithreaded program:</b> on Linux the child only gets a copy of the thread that called fork. If <code>exec</code> comes right after, it doesn't matter, because exec replaces the whole program anyway.`,
            `<b>Signals:</b> a signal gets delivered to one thread, and which one depends on the signal type and the thread masks.`,
            `<b>Thread cancellation:</b> asynchronous (kill it right now, which is dangerous if it's holding locks) vs deferred (the thread checks for cancellation at safe points, and this is the default).`,
            `<b>Thread-local storage:</b> each thread gets its own copy of a variable (<code>__thread int x;</code>).`,
          ],
        },
        {
          type: 'note',
          title: 'Why asynchronous cancellation is dangerous',
          html: `If a thread gets killed while it's holding a lock or halfway through updating a shared data structure, the lock never gets released and the structure is left inconsistent. Then every other thread that needs that lock waits forever. Deferred cancellation avoids this by only letting the target stop at points where that's safe.`,
        },
        {
          type: 'check',
          question: `A thread keeps a counter in <code>__thread int hits;</code>. Two threads each bump <code>hits</code> 100 times. What does each one see at the end?`,
          choices: [
            { text: `Each sees 100, because each thread has its own copy.`, correct: true, why: `Right. Thread-local storage gives every thread its own private instance of the variable, even though it's declared like a global.` },
            { text: `Both see 200, because it's a global.`, correct: false, why: `<code>__thread</code> makes it per-thread. A plain global would be shared.` },
            { text: `Some value between 100 and 200, because of a race.`, correct: false, why: `Nothing's shared here, so there's no race on this variable.` },
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: `What do the threads of a process share, and what does each keep to itself?`, a: `Shared: code, globals, heap, open files. Private to each thread: thread ID, registers, PC, stack.` },
    { q: `Which multithreading model does Linux use?`, a: `One-to-one.` },
    { q: `Can you have concurrency without parallelism? Give an example.`, a: `Yep. On a single core, a browser can download a file and redraw the screen by flipping between the two tasks quickly. They make progress together, but never at the same instant.` },
    { q: `What limits the speedup in Amdahl's law?`, a: `The serial fraction. The speedup can never go past 1/S.` },
  ],
  practice: [
    {
      id: 'ch05-p1',
      level: 'Easy',
      prompt: `Which of these do the threads of one process share: heap memory, global variables, stack, program counter, open files, registers?`,
      answer: `<b>Shared:</b> heap memory, global variables, open files.<br><b>Private to each thread:</b> stack, program counter, registers.`,
    },
    {
      id: 'ch05-p2',
      level: 'Easy',
      prompt: `A program is 90% parallel. Work out the speedup on 8 cores, and the maximum speedup you could ever get.`,
      answer: `S = 0.1, P = 0.9, N = 8:<br>speedup = 1 / (0.1 + 0.9/8) = 1 / (0.1 + 0.1125) = 1 / 0.2125 ≈ <b>4.71</b>.<br>Maximum = 1 / 0.1 = <b>10</b>.`,
    },
    {
      id: 'ch05-p3',
      level: 'Easy',
      prompt: `A program is 95% parallel. Work out the speedup on 16 cores.`,
      answer: `1 / (0.05 + 0.95/16) = 1 / (0.05 + 0.059375) = 1 / 0.109375 ≈ <b>9.14</b>.`,
    },
    {
      id: 'ch05-p4',
      level: 'Medium',
      prompt: `Under the many-to-one model, a thread calls <code>read()</code> on the keyboard and blocks. What happens to the other threads in that process? What about under the one-to-one model?`,
      answer: `<b>Many-to-one:</b> the single kernel thread blocks, so every thread in the process stops, because the kernel only sees one schedulable entity.<br><b>One-to-one:</b> only the calling thread's kernel thread blocks, and the rest keep running.`,
    },
    {
      id: 'ch05-p5',
      level: 'Medium',
      prompt: `Explain why creating a thread is cheaper than creating a process.`,
      answer: `A thread reuses the process's existing address space, page tables and open files, so the OS only has to allocate a stack and a small thread control block. A new process needs its own address space and page tables, and it copies the parent's memory and file table (or sets up copy-on-write for them). On top of that, switching between threads in one process skips changing page tables and flushing the TLB.`,
    },
    {
      id: 'ch05-p6',
      level: 'Medium',
      prompt: `Give one task that gains from data parallelism and one that gains from task parallelism.`,
      answer: `<b>Data parallelism:</b> brightening every pixel of a big image, with each core taking a horizontal strip.<br><b>Task parallelism:</b> a web server where one thread parses requests, another compresses responses and another writes the logs, or a compiler running different passes on different files.`,
    },
    {
      id: 'ch05-p7',
      level: 'Medium',
      prompt: `In <code>threads.c</code>, why does <code>main</code> have to call <code>pthread_join</code> before printing <code>squares</code>? What could happen without it?`,
      answer: `<code>pthread_join</code> waits until each worker has finished writing its slot. Without it, <code>main</code> might print before some threads have run, so unfinished slots show 0 (the global's initial value). Even worse, <code>main</code> could return, which ends the whole process and takes the threads down with it.`,
    },
    {
      id: 'ch05-p8',
      level: 'Exam',
      prompt: `A program takes 20 seconds on one core: 4 s of serial setup, then 16 s of perfectly parallel work. How long does it take on 4 cores? On 16 cores? What's the speedup each time? Double-check your answers with Amdahl's formula.`,
      answer: `<ul><li><b>4 cores:</b> 4 + 16/4 = 8 s, speedup 20/8 = <b>2.5</b>.</li><li><b>16 cores:</b> 4 + 16/16 = 5 s, speedup 20/5 = <b>4</b>.</li></ul><b>Checking with Amdahl:</b> P = 16/20 = 0.8, S = 0.2.<br>For 4 cores, 1 / (0.2 + 0.8/4) = 1 / 0.4 = 2.5 ✓.<br>For 16 cores, 1 / (0.2 + 0.05) = 4 ✓.<br>The most you'll ever get is 1/0.2 = 5.`,
    },
  ],
  quiz: [
    {
      id: 'ch05-q1',
      question: `Thread T1 stores a pointer to one of its local variables in a global, and thread T2 reads through that pointer. Why is that risky?`,
      choices: [
        { text: `T2 can't access T1's stack at all, because stacks are in separate address spaces.`, correct: false, why: `Threads share one address space, so T2 <i>can</i> reach T1's stack memory. Stacks are private by convention, not by protection.` },
        { text: `Pointers can't be stored in globals.`, correct: false, why: `Storing a pointer in a global is totally legal C.` },
        { text: `The local lives in T1's stack frame and disappears when that function returns, so T2 may read a stale or reused slot.`, correct: true, why: `Right. Each thread's stack holds its own call frames, and once T1 returns, that memory gets reused and the pointer dangles.` },
        { text: `The OS copies T1's stack when T2 reads it, so T2 sees an old value.`, correct: false, why: `Nothing gets copied between threads; they see the same memory directly.` },
      ],
    },
    {
      id: 'ch05-q2',
      question: `A program is 80% parallel. What's its speedup on 4 cores?`,
      choices: [
        { text: '2.5', correct: true, why: `Right. 1 / (0.2 + 0.8/4) = 1 / (0.2 + 0.2) = 1 / 0.4 = 2.5.` },
        { text: '3.2', correct: false, why: `That's 4 × 0.8, which forgets that the serial part doesn't shrink.` },
        { text: '4', correct: false, why: `4 cores would only give 4× if the program were 100% parallel.` },
        { text: '5', correct: false, why: `5 = 1/0.2 is the <i>maximum</i> speedup, with infinitely many cores.` },
      ],
    },
    {
      id: 'ch05-q3',
      question: `You double the cores from 8 to 16 for a 50%-parallel program. The speedup goes from about 1.78 to about:`,
      choices: [
        { text: '3.56', correct: false, why: `Speedup doesn't double when cores do; the serial half isn't affected at all.` },
        { text: '1.88', correct: true, why: `Right. 1 / (0.5 + 0.5/16) = 1 / 0.53125 ≈ 1.88. The ceiling is 1/0.5 = 2, so extra cores barely help.` },
        { text: '2.00', correct: false, why: `2 is the limit as N → ∞, and 16 cores don't quite get there.` },
        { text: '1.78 (no change)', correct: false, why: `The parallel part still shrinks from 0.0625 to 0.03125, so there's a small gain.` },
      ],
    },
    {
      id: 'ch05-q4',
      question: `Which model gives true parallelism and lets the other threads keep running when one blocks, at the cost of one kernel thread per user thread?`,
      choices: [
        { text: 'Many-to-one', correct: false, why: `Many-to-one has a single kernel thread: no parallelism, and one blocking call stops every thread.` },
        { text: 'Many-to-many', correct: false, why: `Many-to-many multiplexes m user threads onto n ≤ m kernel threads, so it doesn't cost one kernel thread per user thread.` },
        { text: 'One-to-one', correct: true, why: `Right. Each user thread gets its own kernel thread, and that's what Linux and Windows use.` },
        { text: 'Pure user-level threads', correct: false, why: `The kernel can't see user-level threads, so it can't run them in parallel or block them separately.` },
      ],
    },
    {
      id: 'ch05-q5',
      question: `Why are thread creation and switching fast in the many-to-one model?`,
      choices: [
        { text: `Because the kernel caches thread stacks.`, correct: false, why: `In many-to-one the kernel doesn't even know the user threads exist.` },
        { text: `Because all thread operations happen in the user-space library, with no system calls.`, correct: true, why: `Right. You never have to enter the kernel, which is fast, but it's also why the kernel can't schedule the threads separately.` },
        { text: `Because the threads run on separate cores.`, correct: false, why: `Many-to-one gives you no parallelism on multicore.` },
        { text: `Because each thread gets its own address space.`, correct: false, why: `Threads of a process always share one address space. A new address space would make them slower, not faster.` },
      ],
    },
    {
      id: 'ch05-q6',
      question: `A program calls <code>pthread_create(&amp;t, NULL, worker, &amp;i)</code> in a loop over <code>i</code>, and several threads print the same ID. What's going on?`,
      choices: [
        { text: `All threads got the same address and read <code>i</code> after the loop had already changed it.`, correct: true, why: `Right. They all share one variable, so the value each one sees depends on when it runs. Give each thread its own storage.` },
        { text: `<code>pthread_create</code> runs threads in random order, which changes their IDs.`, correct: false, why: `The run order really is unpredictable, but the duplicate IDs come from sharing one variable, not from ordering by itself.` },
        { text: `Threads can't receive arguments; they all read a global instead.`, correct: false, why: `The fourth argument of <code>pthread_create</code> gets passed to the thread function.` },
        { text: `The compiler optimized <code>i</code> into a register shared by all threads.`, correct: false, why: `Registers are per-thread. Taking <code>&amp;i</code> forces <code>i</code> into memory, and that's exactly the shared location.` },
      ],
    },
    {
      id: 'ch05-q7',
      question: `A program is 60% parallel. Which target speedup can you never hit, no matter how many cores you throw at it?`,
      choices: [
        { text: '1.5×', correct: false, why: `Reachable: 1/(0.4 + 0.6/N) = 1.5 gives 0.6/N ≈ 0.267, so N = 2.25, and 3 cores already give 1/(0.4 + 0.2) ≈ 1.67×.` },
        { text: '2×', correct: false, why: `Reachable with 6 cores (Worked example 5.2).` },
        { text: '2.4×', correct: false, why: `Reachable: 0.6/N = 1/2.4 − 0.4 ≈ 0.0167, so N = 36.` },
        { text: '3×', correct: true, why: `Right. The ceiling is 1 / S = 1 / 0.4 = 2.5×, so 3× is out of reach.` },
      ],
    },
    {
      id: 'ch05-q8',
      question: `A multithreaded program calls <code>fork()</code> from one of its 5 threads. On Linux, how many threads does the child get?`,
      choices: [
        { text: `5, copies of all the parent's threads`, correct: false, why: `Linux only copies the calling thread into the child.` },
        { text: `1, a copy of the thread that called fork`, correct: true, why: `Right. That's harmless when the child calls exec right away, since exec replaces the program anyway.` },
        { text: `0, the child must create its own thread first`, correct: false, why: `A process always has at least one thread; the child carries on in a copy of the caller.` },
        { text: `4, every thread except the caller`, correct: false, why: `It's the other way around: only the caller gets copied.` },
      ],
    },
    {
      id: 'ch05-q9',
      question: `Why is <b>deferred</b> cancellation the default instead of asynchronous cancellation?`,
      choices: [
        { text: `It's faster to kill a thread later than immediately.`, correct: false, why: `Speed isn't the reason. Safety is.` },
        { text: `Asynchronous cancellation isn't supported on Linux.`, correct: false, why: `It does exist; it's just dangerous to use.` },
        { text: `A thread killed asynchronously might hold a lock or be mid-update, leaving shared data inconsistent and locks never released.`, correct: true, why: `Right. Deferred cancellation lets the thread stop only at safe points that it checks itself.` },
        { text: `Deferred cancellation also cancels the whole process.`, correct: false, why: `Cancellation targets one thread, not the whole process.` },
      ],
    },
    {
      id: 'ch05-q10',
      question: `Summing a huge array by handing each of 4 cores one quarter of it is an example of:`,
      choices: [
        { text: 'Data parallelism', correct: true, why: `Right. The same operation (summing) runs on different pieces of the data on each core.` },
        { text: 'Task parallelism', correct: false, why: `Task parallelism splits <i>different</i> operations across cores, but here every core is doing the same thing.` },
        { text: 'Concurrency without parallelism', correct: false, why: `Four cores are running at the same instant, so this really is parallel.` },
        { text: 'The many-to-one model', correct: false, why: `That's a thread-mapping model, not a way of dividing up work, and it would actually stop you from running on 4 cores.` },
      ],
    },
    {
      id: 'ch05-q11',
      question: `In threads.c, the four "thread N done" lines show up in a different order every run, but the <code>squares</code> lines are always in order 0..3. Why?`,
      choices: [
        { text: `printf from threads is buffered differently from printf in main.`, correct: false, why: `All the threads share the same stdout; buffering isn't what puts these lines in order.` },
        { text: `The scheduler decides when each worker runs, but main prints squares only after joining every thread, in a simple loop.`, correct: true, why: `Right. How the threads interleave is up to the scheduler, but the join loop acts as a barrier, and after it main prints everything in sequence.` },
        { text: `Thread IDs are assigned randomly.`, correct: false, why: `Each thread gets <code>ids[i] = i</code> deterministically; only the timing changes.` },
        { text: `The squares array is sorted by pthread_join.`, correct: false, why: `pthread_join just waits. Each thread already wrote its own slot, <code>squares[id]</code>.` },
      ],
    },
  ],
};
