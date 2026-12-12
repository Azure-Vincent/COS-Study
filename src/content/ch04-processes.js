// Chapter 4 — Processes
export default {
  id: 'ch04',
  number: 4,
  slug: 'processes',
  title: 'Processes',
  unit: 'Process management',
  summary: `What a process is, how it's laid out in memory, the five-state model and the PCB, context switches, fork/exec/wait, zombies and orphans, and pipes.`,
  bigIdea: `A <b>program</b> is a recipe: a file of instructions sitting on disk that doesn't do anything on its own. A <b>process</b> is that recipe actually being cooked. It's a program in execution, with its own memory, its current position (the program counter) and its open files. You can run the same program twice (say, in two terminal windows) and get two separate processes, the same way two cooks can follow one recipe in two kitchens. The OS gives every process the illusion that it has its own CPU and its own memory.`,
  objectives: [
    `Put any variable or chunk of code into the right segment of a process's memory layout (text, data/BSS, heap, stack).`,
    `Walk a process through the five-state model, naming the event behind each legal transition and explaining why the illegal ones can't happen.`,
    `Describe what a PCB holds and go through the steps of a context switch, explaining why it counts as overhead.`,
    `Predict exactly what fork/exec/wait programs print, including fork trees, conditional forks and the duplicates you get from stdio buffering.`,
    `Explain zombies and orphans, and how each one gets cleaned up.`,
    `Compare shared memory and message passing, and write a parent/child program that talks through a pipe.`,
  ],
  sections: [
    {
      id: 'ch04-intro',
      number: '4.0',
      title: 'Programs and processes',
      blocks: [
        {
          type: 'p',
          html: `The "process" is the central abstraction of an operating system. Everything the OS schedules, protects and keeps track of is organized around processes, so it pays to be precise about what one is and how it's different from the program file it came from.`,
        },
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Process', html: `A program in execution. It's the OS's unit of work and of resource ownership: memory, open files and CPU time all get charged to a process.` },
            { term: 'PID', html: `Process identifier, a unique integer the OS hands each process. Parents use it to wait for one specific child, and tools like <code>ps</code> and <code>kill</code> use it to name a process.` },
            { term: 'Address space', html: `The range of memory addresses a process can use. Every process has its own, so it can't see anyone else's. Address 1000 in one process and address 1000 in another usually point at different physical memory.` },
            { term: 'Process control block (PCB)', html: `The kernel data structure (a C struct; in Linux it's <code>task_struct</code>) that stores everything the OS knows about one process.` },
          ],
        },
        {
          type: 'note',
          title: 'Program vs process, concretely',
          html: `A program is <i>passive</i>: just bytes in an executable file like <code>/bin/ls</code>. A process is <i>active</i>. It has a program counter saying which instruction comes next, register values, a stack of function calls in progress, heap memory it's allocated, and files it's opened. Run <code>ls</code> in two terminals and you've got one program but two processes, each with its own PID, its own memory and its own progress through the code.`,
        },
        {
          type: 'check',
          question: `You open the same text editor twice. Which statement is true?`,
          choices: [
            { text: `There are two processes running one program; each has its own PID and address space.`, correct: true, why: `Correct. The executable on disk is shared, but each run of it is a separate process with its own state and memory.` },
            { text: `There is one process, because both windows came from the same program file.`, correct: false, why: `A process is an <i>execution</i>, not a file. Two executions means two processes, even if it's the same program.` },
            { text: `The two windows share one address space, so typing in one changes the other's memory.`, correct: false, why: `Each process gets its own address space, and the OS keeps them isolated. They'd only share memory if they explicitly set up shared memory (section 4.6).` },
          ],
        },
      ],
    },
    {
      id: 'ch04-layout',
      number: '4.1',
      title: 'The memory layout of a process',
      blocks: [
        {
          type: 'p',
          html: `Every process sees its memory as one range of addresses, split into segments. Each segment has its own purpose and its own lifetime.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram stack">
  <div class="cell muted"><small>high addresses</small></div>
  <div class="cell accent">Stack <small>locals, return addresses — grows down ↓</small></div>
  <div class="cell muted">free space</div>
  <div class="cell good">Heap <small>malloc'd memory — grows up ↑</small></div>
  <div class="cell">Data <small>globals, statics (uninitialized globals: BSS)</small></div>
  <div class="cell">Text <small>machine code (read-only)</small></div>
  <div class="cell muted"><small>address 0</small></div>
</div>`,
          caption: 'Figure 4.1: How a process is laid out in memory. The stack and heap grow toward each other into the free space between them.',
        },
        {
          type: 'definitions',
          title: 'The segments',
          items: [
            { term: 'Text segment', html: `The program's machine instructions (read-only). Making it read-only means a bug can't overwrite the code, and it lets several processes running the same program share one copy.` },
            { term: 'Data segment', html: `Global and static variables. (The part holding globals with no initializer is called <b>BSS</b>.) These stick around for the whole run of the program.` },
            { term: 'Heap', html: `Memory you get from <code>malloc</code>. It grows upward. It lives until you <code>free</code> it, no matter which function happens to be running.` },
            { term: 'Stack', html: `One <b>stack frame</b> per active function call, holding that call's locals, parameters and return address. It grows downward. Infinite recursion makes the stack run into its limit, and that's a <b>stack overflow</b>.` },
          ],
        },
        {
          type: 'example',
          title: 'Where does each variable live?',
          intro: `<code>int g = 5; int main(){ int x; int *p = malloc(4); }</code>`,
          steps: [
            `<code>g</code> is a global with an initializer, so it goes in the <b>data</b> segment.`,
            `<code>x</code> is a local of <code>main</code>, so it's in <code>main</code>'s stack frame, on the <b>stack</b>.`,
            `<code>p</code> is a local variable too (it's a pointer), so <code>p</code> itself is on the <b>stack</b>.`,
            `The 4 bytes <code>p</code> points to came back from <code>malloc</code>, so those are on the <b>heap</b>.`,
          ],
          conclusion: `Keep the pointer and the memory it points to separate in your head. The pointer lives wherever the variable is declared; the block it points to lives wherever it got allocated.`,
        },
        {
          type: 'note',
          title: 'Why the stack and heap grow toward each other',
          html: `You don't know the size of the stack or the heap at compile time. Putting them at opposite ends of the free region lets each one grow as much as it needs until they meet (or until the stack hits its configured limit). Text and data are different: their sizes are fixed when the program is linked.`,
        },
        {
          type: 'check',
          question: `A function declares <code>static int calls = 0;</code> inside its body. Where does <code>calls</code> live?`,
          choices: [
            { text: `On the stack, because it is declared inside a function.`, correct: false, why: `A <code>static</code> local keeps its value between calls, so it can't live in a stack frame that disappears when the function returns.` },
            { text: `On the heap, because it persists across calls.`, correct: false, why: `The heap only holds memory you got dynamically with <code>malloc</code> (and friends). Static variables get placed by the compiler/linker.` },
            { text: `In the data segment, like a global.`, correct: true, why: `Correct. Statics (local or global) live in the data segment for the whole run. The only thing that's different from a global is who can see it.` },
          ],
        },
      ],
    },
    {
      id: 'ch04-states',
      number: '4.2',
      title: 'Process states and the PCB',
      blocks: [
        {
          type: 'figure',
          html: `<svg viewBox="0 0 640 260" role="img" aria-label="Five-state process diagram">
  <defs><marker id="ch04-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <ellipse cx="70" cy="40" rx="55" ry="22"/>
    <ellipse cx="220" cy="120" rx="60" ry="24"/>
    <ellipse cx="420" cy="120" rx="60" ry="24"/>
    <ellipse cx="570" cy="40" rx="62" ry="22"/>
    <ellipse cx="320" cy="225" rx="60" ry="24"/>
    <line x1="110" y1="55" x2="170" y2="102" marker-end="url(#ch04-arr)"/>
    <path d="M270,106 Q320,80 362,106" marker-end="url(#ch04-arr)"/>
    <path d="M362,134 Q320,160 280,134" marker-end="url(#ch04-arr)"/>
    <line x1="465" y1="103" x2="525" y2="58" marker-end="url(#ch04-arr)"/>
    <line x1="440" y1="143" x2="370" y2="208" marker-end="url(#ch04-arr)"/>
    <line x1="270" y1="208" x2="205" y2="145" marker-end="url(#ch04-arr)"/>
  </g>
  <g fill="currentColor" font-size="14" text-anchor="middle">
    <text x="70" y="45">New</text>
    <text x="220" y="125">Ready</text>
    <text x="420" y="125">Running</text>
    <text x="570" y="45">Terminated</text>
    <text x="320" y="230">Waiting</text>
  </g>
  <g fill="currentColor" font-size="11" text-anchor="middle">
    <text x="115" y="95">admitted</text>
    <text x="320" y="80">scheduler dispatch</text>
    <text x="320" y="170">interrupt (preempted)</text>
    <text x="515" y="95">exit</text>
    <text x="470" y="185">I/O or event wait</text>
    <text x="175" y="185">I/O or event done</text>
  </g>
</svg>`,
          caption: 'Figure 4.2: The five-state process model. Only the Running process is on a CPU (one per core).',
        },
        {
          type: 'definitions',
          title: 'The five states',
          items: [
            { term: 'New', html: `Still being created: the OS is building the PCB and the address space.` },
            { term: 'Ready', html: `Able to run, just waiting for a CPU (it's sitting in the <b>ready queue</b>).` },
            { term: 'Running', html: `Its instructions are executing on a CPU. With one core, at most one process is Running at any time.` },
            { term: 'Waiting (blocked)', html: `Waiting on some event, like I/O finishing, a lock or a child process, so it can't run even if the CPU is free.` },
            { term: 'Terminated', html: `Done, but the OS hasn't cleaned up after it yet (see zombies, section 4.5).` },
          ],
        },
        {
          type: 'keyIdea',
          title: `Two arrows that don't exist`,
          html: `When a waiting process's event happens, it goes to <b>Ready</b>, not straight to Running. The CPU might be busy with someone else, so it has to get back in line and wait for the scheduler to dispatch it. There's also no <b>Ready → Waiting</b> arrow, because a process has to be running to ask for I/O. A process sitting in the ready queue isn't executing any instructions, so it can't request anything.`,
        },
        {
          type: 'table',
          caption: 'Each transition and the event behind it',
          headers: ['Transition', 'Caused by'],
          rows: [
            ['New → Ready', 'admitted: the OS finished creating the process'],
            ['Ready → Running', 'scheduler dispatch'],
            ['Running → Ready', 'interrupt / preemption (timer expiry, or a higher-priority process arrives)'],
            ['Running → Waiting', 'the process requests I/O, waits for a lock, or calls <code>wait()</code>'],
            ['Waiting → Ready', 'the I/O or event it was waiting for completes'],
            ['Running → Terminated', 'exit (return from <code>main</code>, <code>exit()</code>, or killed)'],
          ],
        },
        {
          type: 'widget',
          name: 'processStates',
          props: {},
          caption: `Try it: fire events and walk one process from New to Terminated. Then try the illegal moves (send "I/O done" to a Running process, or "I/O wait" to a Ready one) and read why they get rejected.`,
        },
        {
          type: 'heading',
          text: 'What the PCB holds',
        },
        {
          type: 'list',
          ordered: false,
          items: [
            `the process <b>state</b>;`,
            `the <b>PID</b> and the <b>parent PID</b>;`,
            `the <b>saved CPU registers</b> (including the PC and SP) for whenever the process isn't running;`,
            `<b>scheduling information</b> (priority, queue pointers);`,
            `<b>memory-management information</b> (the page-table pointer, Chapter 9);`,
            `<b>accounting</b> (how much CPU time it's used);`,
            `<b>I/O status</b> (the open-file table).`,
          ],
        },
        {
          type: 'note',
          title: 'Why the PCB has to hold the registers',
          html: `When a process isn't running, the only place its "current position" exists is its PCB. The CPU's registers belong to some other process now. Saving the PC, SP and general registers is what lets the OS resume the process later at exactly the instruction where it stopped, with all its in-between values still intact.`,
        },
        {
          type: 'check',
          question: `A process is Waiting on a disk read. The read finishes while another process is Running. What happens to the first process?`,
          choices: [
            { text: `It moves to Running immediately and the other process is paused.`, correct: false, why: `Waiting never jumps straight to Running. The event moves it to Ready, and whether it runs next is the scheduler's call.` },
            { text: `It moves to Ready and waits to be dispatched.`, correct: true, why: `Correct. The completion interrupt moves it into the ready queue. (A preemptive scheduler might pick it right away, but that's a separate Ready → Running dispatch.)` },
            { text: `It stays Waiting until the running process finishes.`, correct: false, why: `Its event already happened, so there's no reason for it to stay blocked. It becomes Ready right away.` },
          ],
        },
      ],
    },
    {
      id: 'ch04-context-switch',
      number: '4.3',
      title: 'Context switch',
      blocks: [
        {
          type: 'p',
          html: `A <b>context switch</b> is stopping one process and starting another. It always happens inside the kernel, which you get into through an interrupt (the timer, say) or a system call.`,
        },
        {
          type: 'list',
          ordered: true,
          items: [
            `Save the running process's registers into its PCB.`,
            `Update its state (to Ready or Waiting).`,
            `Pick the next process (that's the scheduler's job).`,
            `Load that process's saved registers and memory mappings from its PCB.`,
            `Return to user mode, and the new process carries on from where it left off.`,
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell accent">A running</div><div class="arrow">interrupt / syscall →</div>
  <div class="cell warn">save A → PCB<sub>A</sub></div><div class="arrow">→</div>
  <div class="cell warn">scheduler picks B</div><div class="arrow">→</div>
  <div class="cell warn">load PCB<sub>B</sub> → CPU</div><div class="arrow">return to user →</div>
  <div class="cell good">B running</div>
</div>`,
          caption: 'A context switch from A to B. All the orange steps are pure kernel overhead.',
        },
        {
          type: 'keyIdea',
          title: 'A context switch is pure overhead',
          html: `No user work happens while it's going on. It usually takes microseconds, and it also hurts performance indirectly, because the <b>caches and TLB are still full of the old process's data</b>. Right after the switch, B's memory accesses miss in the cache and TLB until things warm up again. That's why switching too often (a really small Round Robin quantum, for example) wastes CPU time.`,
        },
        {
          type: 'check',
          question: `Why does a context switch slow the new process down even after the kernel's done with the switch?`,
          choices: [
            { text: `The kernel must copy the new process's whole address space into RAM.`, correct: false, why: `Nothing gets copied. The kernel just loads the new process's registers and its page-table pointer.` },
            { text: `The new process must restart from the beginning of its program.`, correct: false, why: `The saved PC lets it continue exactly where it left off. That's the whole point of saving registers in the PCB.` },
            { text: `The caches and TLB still hold the old process's data, so the new process takes misses until they warm up.`, correct: true, why: `Correct. This indirect cost is often bigger than the direct cost of saving and loading registers.` },
          ],
        },
      ],
    },
    {
      id: 'ch04-fork',
      number: '4.4',
      title: 'Creating processes: fork, exec, wait',
      blocks: [
        {
          type: 'definitions',
          title: 'The UNIX process API',
          items: [
            { term: 'fork()', html: `<code>pid_t fork(void)</code> creates a child that's an almost exact copy of the parent (same code, a copy of the memory, the same open files), and both of them carry on from the line after <code>fork</code>. It returns <b>0 in the child</b>, <b>the child's PID in the parent</b>, and <b>−1 on failure</b>. That return value is the only way the two can tell which one they are.` },
            { term: 'execvp()', html: `<code>execvp(file, argv)</code> swaps the current process's program out for a new one. The PID stays the same, but the code, data, heap and stack all get replaced. If it succeeds, it never returns.` },
            { term: 'wait() / waitpid()', html: `<code>wait(&amp;status)</code> / <code>waitpid(pid, &amp;status, 0)</code>: the parent blocks until a child terminates, then picks up its exit status.` },
            { term: 'exit()', html: `<code>exit(code)</code>: terminate, and hand <code>code</code> to the parent.` },
          ],
        },
        {
          type: 'code',
          language: 'c',
          caption: 'fork with separate memory: the child changes its own copy of x',
          code: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main(void) {
    int x = 5;
    pid_t pid = fork();              /* one process goes in, two come out */
    if (pid < 0) {                   /* fork failed */
        perror("fork");
        exit(1);
    } else if (pid == 0) {           /* CHILD: fork returned 0 */
        x += 10;
        printf("child: pid=%d parent=%d x=%d\\n", getpid(), getppid(), x);
        exit(42);                    /* exit status for the parent */
    } else {                         /* PARENT: fork returned child's pid */
        int status;
        waitpid(pid, &status, 0);    /* block until that child ends */
        printf("parent: child %d exited with %d, my x=%d\\n",
               pid, WEXITSTATUS(status), x);
    }
    return 0;
}`,
          output: `child: pid=340 parent=339 x=15
parent: child 340 exited with 42, my x=5`,
        },
        {
          type: 'p',
          html: `See how the child changed its copy of <code>x</code> to 15, but the parent's <code>x</code> is still 5? After <code>fork</code>, the two processes have <b>separate memory</b>. (Linux keeps this cheap with <b>copy-on-write</b>: pages stay shared until one side writes to them, and only then do they get copied.) Your PIDs will be different on your machine. The order here is fixed because the parent waits before it prints.`,
        },
        {
          type: 'reveal',
          prompt: `If the parent did <b>not</b> call <code>waitpid</code> before its <code>printf</code>, which line would print first?`,
          answer: `Could be either. After <code>fork</code> both processes are Ready, and the scheduler decides who goes first, so without <code>waitpid</code> there's no guaranteed order. <code>waitpid</code> blocks the parent (Running → Waiting) until the child has exited, and that forces the child's line to come out first.`,
        },
        {
          type: 'code',
          language: 'c',
          caption: 'fork → exec → wait: the child turns into echo',
          code: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main(void) {
    pid_t pid = fork();
    if (pid == 0) {
        char *args[] = {"echo", "hello from echo", NULL};
        execvp(args[0], args);       /* replaces this program with echo */
        perror("execvp");            /* only runs if exec FAILED */
        exit(127);
    }
    wait(NULL);                      /* wait for any child */
    printf("parent: child finished\\n");
    return 0;
}`,
          output: `hello from echo
parent: child finished`,
        },
        {
          type: 'p',
          html: `This <b>fork → exec → wait</b> pattern is exactly how a shell runs every command you type (Chapter 13). Splitting it into two calls is on purpose: between <code>fork</code> and <code>exec</code>, the child is still running the shell's code, so it can rearrange its own open files (for redirection or pipes) before it turns into the new program.`,
        },
        {
          type: 'check',
          question: `Why does the line <code>perror("execvp");</code> only run when exec fails?`,
          choices: [
            { text: `Because <code>execvp</code> returns 0 on success and the code checks for that.`, correct: false, why: `Nothing here checks the return value. On success, <code>execvp</code> just never returns.` },
            { text: `Because a successful exec replaces the entire program image, so the code after the call no longer exists in that process.`, correct: true, why: `Correct. The process keeps its PID but now it's running echo's code. The old <code>perror</code> line is gone.` },
            { text: `Because exec creates a new process and the old one exits.`, correct: false, why: `exec doesn't create a process; <code>fork</code> does that. exec replaces the program inside the same process (same PID).` },
          ],
        },
        {
          type: 'heading',
          text: 'Counting processes in fork puzzles',
        },
        {
          type: 'example',
          title: 'Worked example 4.1: How many times does "hello" print?',
          intro: `<code>int main(void) {<br>&nbsp;&nbsp;for (int i = 0; i &lt; 3; i++)<br>&nbsp;&nbsp;&nbsp;&nbsp;fork();<br>&nbsp;&nbsp;printf("hello\\n");<br>&nbsp;&nbsp;while (wait(NULL) &gt; 0) ; /* tidy: reap children */<br>&nbsp;&nbsp;return 0;<br>}</code>`,
          steps: [
            `<b>Step 1: count the processes.</b> Every process that runs a <code>fork()</code> doubles. Before the loop there's 1 process.`,
            `After the fork in iteration <code>i=0</code>, there are 2.`,
            `After <code>i=1</code>, there are 4.`,
            `After <code>i=2</code>, there are 8. Each child picks up the loop at the iteration after the one that created it (it inherits whatever <code>i</code> currently is).`,
            `<b>Step 2: count the prints.</b> All 8 processes hit <code>printf</code> once, so "hello" prints 8 times (2<sup>3</sup>).`,
            `In general, <i>n</i> forks in a row (no conditions) give you 2<sup>n</sup> processes, and 2<sup>n</sup> − 1 of them are new.`,
          ],
          conclusion: `A real run printed exactly 8 lines of <code>hello</code>.`,
        },
        {
          type: 'figure',
          html: `<svg viewBox="0 0 640 300" role="img" aria-label="Fork tree for the three-fork loop">
  <g fill="none" stroke="currentColor" stroke-width="1.4">
    <line x1="320" y1="42" x2="120" y2="98"/>
    <line x1="320" y1="42" x2="320" y2="98"/>
    <line x1="320" y1="42" x2="520" y2="98"/>
    <line x1="120" y1="122" x2="60" y2="178"/>
    <line x1="120" y1="122" x2="180" y2="178"/>
    <line x1="320" y1="122" x2="320" y2="178"/>
    <line x1="60" y1="202" x2="60" y2="258"/>
    <rect x="285" y="18" width="70" height="24" rx="4"/>
    <rect x="80" y="98" width="80" height="24" rx="4"/>
    <rect x="280" y="98" width="80" height="24" rx="4"/>
    <rect x="480" y="98" width="80" height="24" rx="4"/>
    <rect x="20" y="178" width="80" height="24" rx="4"/>
    <rect x="140" y="178" width="80" height="24" rx="4"/>
    <rect x="280" y="178" width="80" height="24" rx="4"/>
    <rect x="20" y="258" width="80" height="24" rx="4"/>
  </g>
  <g fill="currentColor" font-size="13" text-anchor="middle">
    <text x="320" y="35">P0</text>
    <text x="120" y="115">C1 (i=0)</text>
    <text x="320" y="115">C2 (i=1)</text>
    <text x="520" y="115">C3 (i=2)</text>
    <text x="60" y="195">C4 (i=1)</text>
    <text x="180" y="195">C5 (i=2)</text>
    <text x="320" y="195">C6 (i=2)</text>
    <text x="60" y="275">C7 (i=2)</text>
  </g>
  <g fill="currentColor" font-size="12">
    <text x="410" y="200">Label = the iteration whose fork</text>
    <text x="410" y="216">created that process.</text>
    <text x="410" y="240">8 boxes = 8 processes = 8 "hello".</text>
  </g>
</svg>`,
          caption: 'Figure 4.3: The fork tree for the three-fork loop. P0 forks at i=0, 1 and 2 (C1, C2, C3); C1 forks at i=1 and 2 (C4, C5); C2 forks at i=2 (C6); C4 forks at i=2 (C7).',
        },
        {
          type: 'widget',
          name: 'forkTree',
          props: { forks: 3 },
          caption: 'Try it: with 3 forks you get the same tree as Figure 4.3. Change the number of forks anywhere from 1 to 4 and check that the count is always 2ⁿ processes (2ⁿ minus 1 of them new).',
        },
        {
          type: 'example',
          title: 'Worked example 4.2: Forks with conditions',
          intro: `<code>if (fork() == 0) { fork(); } printf("X\\n");</code>`,
          steps: [
            `The first fork creates child C. In the parent, fork returned a positive PID, so the condition is false and the parent skips the braces.`,
            `In C, fork returned 0, so the condition is true and C runs the inner <code>fork()</code>, which creates grandchild G.`,
            `Now there are three processes: the parent, C and G. Each one prints once, so X prints <b>3</b> times (checked by actually running it).`,
          ],
          conclusion: `<b>Rule:</b> keep track of which branch each process takes. A process only runs the forks that come after its own creation point, in code it actually reaches. (G was created by the inner fork, so it picks up after the braces and just prints.)`,
        },
        {
          type: 'mistakes',
          title: 'Common mistake: output buffering duplicates text',
          items: [
            `<code>printf</code> puts text in a buffer in the process's memory and writes it out later (when it sees a newline on a terminal, when the buffer fills up, or at exit). <code>fork</code> copies that buffer too. So <code>printf("start "); fork(); printf("end\\n");</code> prints <code>start end</code> <b>twice</b>, even though "start" got "printed" before the fork.`,
            `When output goes to a file or a pipe, stdout is <b>fully buffered</b>, so even lines ending in <code>\\n</code> can get duplicated. (In a test, <code>fork(); fork(); printf("A\\n"); fork();</code> printed 4 A's on a terminal but 8 A's when piped into another program.)`,
            `The fix: call <code>fflush(stdout)</code> before <code>fork()</code>. On exams, assume each <code>printf</code> runs once per process that executes it, unless the question is specifically about buffering.`,
          ],
        },
        {
          type: 'check',
          question: `How many processes exist after <code>fork(); fork();</code> (no conditions), counting the original?`,
          choices: [
            { text: `2`, correct: false, why: `That only counts the first fork. <i>Both</i> processes run the second <code>fork()</code>, so each one doubles again.` },
            { text: `3`, correct: false, why: `This assumes only the original runs the second fork. But the child carries on from the line after the first fork, so it forks too.` },
            { text: `4`, correct: true, why: `Correct. 2<sup>2</sup> = 4: the original and its first child both run the second fork.` },
          ],
        },
      ],
    },
    {
      id: 'ch04-termination',
      number: '4.5',
      title: 'Termination, zombies and orphans',
      blocks: [
        {
          type: 'p',
          html: `A process ends by returning from <code>main</code>, by calling <code>exit()</code>, or by getting killed by a signal (like <code>SIGKILL</code>, or <code>SIGSEGV</code> after a bad memory access).`,
        },
        {
          type: 'definitions',
          title: 'Zombies and orphans',
          items: [
            { term: 'Zombie', html: `A child that's terminated, but whose parent hasn't called <code>wait</code> yet. Its memory gets freed, but its PCB entry (PID and exit status) hangs around so the parent can collect it.` },
            { term: 'Orphan', html: `A child whose parent terminated first. On Linux it gets re-parented to <code>init</code> / <code>systemd</code> (PID 1, or a designated "subreaper"), which calls <code>wait</code> for it, so orphans don't stay zombies forever.` },
          ],
        },
        {
          type: 'code',
          language: 'text',
          caption: `A test program forked a child, let it exit and didn't wait. ps shows the child in state Z.`,
          code: `  PID STAT COMMAND
  374 Z    zombie`,
        },
        {
          type: 'note',
          title: 'Why zombies exist at all',
          html: `The parent might want to know how the child ended (its exit code, or which signal killed it), and it might not ask until much later. The kernel can't throw that information away at exit, so it keeps the small PCB entry around until the parent collects it with <code>wait</code>/<code>waitpid</code>. Lots of zombies waste PIDs (and PCB slots), so a long-running server has to reap its children.`,
        },
        {
          type: 'check',
          question: `A parent forks a child and then loops forever without ever calling <code>wait</code>. The child exits. What's the child's situation?`,
          choices: [
            { text: `It is an orphan and is adopted by init.`, correct: false, why: `An orphan is a child whose <i>parent</i> died first. Here the parent's still alive.` },
            { text: `It is a zombie: its memory is freed but its PID and exit status remain until the parent waits.`, correct: true, why: `Correct. It'll stay a zombie as long as this parent lives without reaping it. If the parent dies later, init adopts it and reaps it.` },
            { text: `It is completely removed, because its memory was freed at exit.`, correct: false, why: `The memory is freed, but the PCB entry stays so somebody can collect the exit status.` },
          ],
        },
      ],
    },
    {
      id: 'ch04-ipc',
      number: '4.6',
      title: 'Interprocess communication (IPC)',
      blocks: [
        {
          type: 'p',
          html: `Processes have separate memory, so they need the OS's help to work together. There are two basic models.`,
        },
        {
          type: 'table',
          headers: ['Model', 'How it works', 'Strength', 'Cost'],
          rows: [
            ['<b>Shared memory</b>', 'The OS maps the same physical memory into both address spaces (<code>shm_open</code> + <code>mmap</code>).', 'Very fast: no system calls per message.', 'The processes must synchronize themselves (Chapter 7).'],
            ['<b>Message passing</b>', 'The processes <code>send</code> / <code>receive</code> through the kernel (pipes, message queues, sockets).', 'Easier and safer.', 'Every message needs system calls and copies.'],
          ],
        },
        {
          type: 'p',
          html: `Sends and receives can be <b>blocking</b> (synchronous: <code>send</code> waits until the message gets received, and <code>receive</code> waits until one shows up) or <b>non-blocking</b> (asynchronous: the call returns right away).`,
        },
        {
          type: 'p',
          html: `A <b>pipe</b> is a one-way byte channel with a read end and a write end. The shell's <code>ls | wc -l</code> uses one. A child inherits its parent's open files across <code>fork</code>, so if you create the pipe <i>before</i> forking, both processes end up with both ends.`,
        },
        {
          type: 'code',
          language: 'c',
          caption: 'The parent writes and the child reads, through a pipe',
          code: `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

int main(void) {
    int fd[2];                       /* fd[0] = read end, fd[1] = write end */
    if (pipe(fd) == -1) { perror("pipe"); return 1; }
    pid_t pid = fork();
    if (pid == 0) {                  /* child: reader */
        close(fd[1]);                /* close the end we don't use */
        char buf[64];
        ssize_t n = read(fd[0], buf, sizeof buf - 1);
        buf[n] = '\\0';
        printf("child read: %s\\n", buf);
        close(fd[0]);
        return 0;
    }
    close(fd[0]);                    /* parent: writer */
    const char *msg = "greetings via pipe";
    write(fd[1], msg, strlen(msg));
    close(fd[1]);                    /* reader sees end-of-file after this */
    wait(NULL);
    return 0;
}`,
          output: `child read: greetings via pipe`,
        },
        {
          type: 'keyIdea',
          title: `Why close the ends you don't use?`,
          html: `A reader only gets end-of-file once <b>every</b> write end is closed. After <code>fork</code> there are two copies of <code>fd[1]</code> (the parent's and the child's). If the child forgot to close its own copy of <code>fd[1]</code>, a read loop waiting for EOF would block forever, because the child itself is still holding a write end open. This one trips up a lot of people.`,
        },
        {
          type: 'check',
          question: `Two processes swap millions of small messages per second. Which IPC model fits best, and what's the catch?`,
          choices: [
            { text: `Message passing, because it needs no synchronization and is the fastest.`, correct: false, why: `Message passing is easier, but every message costs system calls and copies, and that's slow at millions per second.` },
            { text: `Shared memory, because there are no system calls per message; but the processes must synchronize access themselves.`, correct: true, why: `Correct. Once the region's mapped, reads and writes are just plain memory accesses. The price is that you do your own synchronization (Chapter 7).` },
            { text: `A pipe, because it is shared memory with built-in locking.`, correct: false, why: `A pipe is a message-passing channel through the kernel, and every <code>read</code>/<code>write</code> on it is a system call.` },
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: `What's the difference between a program and a process?`, a: `A program is a passive file of instructions. A process is a program in execution, with its own state and resources.` },
    { q: 'What does <code>fork()</code> return in the parent, in the child, and on error?', a: `In the parent, the child's PID (&gt; 0). In the child, 0. On error, −1.` },
    { q: `Which transition happens when a running process's time slice runs out?`, a: `Running → Ready (a timer interrupt preempts it).` },
    { q: `What's a zombie, and how does it get removed?`, a: `A terminated child whose exit status nobody has collected yet. It goes away when the parent calls <code>wait</code> / <code>waitpid</code>, or when init adopts it and waits for it after the parent dies.` },
  ],
  practice: [
    {
      id: 'ch04-p1',
      level: 'Easy',
      prompt: 'Which memory segment does each of these live in: a global <code>int count;</code>, a local <code>char buf[64]</code>, memory returned by <code>malloc</code>, and the code of <code>main</code>?',
      answer: `<ul><li><code>count</code>: data (BSS, since it's uninitialized).</li><li><code>buf</code>: stack.</li><li>The malloc'd memory: heap (the pointer variable itself is on the stack if it's a local).</li><li>The code of <code>main</code>: text.</li></ul>`,
    },
    {
      id: 'ch04-p2',
      level: 'Easy',
      prompt: `For each transition, say whether it's possible and what causes it: Ready→Running, Running→Ready, Waiting→Running, Running→Waiting, Ready→Waiting.`,
      answer: `<ul><li>Ready→Running: yes, when the scheduler dispatches it.</li><li>Running→Ready: yes, on preemption (a timer interrupt, or a higher-priority process showing up).</li><li>Waiting→Running: no. It has to go Waiting→Ready first.</li><li>Running→Waiting: yes, when the process requests I/O, waits for a lock or calls <code>wait()</code>.</li><li>Ready→Waiting: no, because a process has to be running to make a request.</li></ul>`,
    },
    {
      id: 'ch04-p3',
      level: 'Easy',
      prompt: 'How many times does "A" print, and how many times does "B" print (assume output to a terminal and no buffering tricks)?',
      code: `fork();
fork();
printf("A\\n");
fork();
printf("B\\n");`,
      answer: `After two forks you've got 4 processes, so <b>A prints 4 times</b>. The third fork doubles that to 8, so <b>B prints 8 times</b>. (A test confirmed 4 A and 8 B on a terminal. When the output's piped, buffering turns it into 8 A's; see the buffering mistake box in section 4.4.)`,
    },
    {
      id: 'ch04-p4',
      level: 'Medium',
      prompt: 'How many times does "Y" print?',
      code: `for (int i = 0; i < 4; i++) {
    if (fork() == 0) break;
}
printf("Y\\n");`,
      answer: `<b>5.</b> The parent goes around the loop 4 times and creates 4 children. Each child gets 0 from fork and <code>break</code>s out right away, so the children never fork. That's 1 parent + 4 children = 5 processes, each printing Y once (verified).`,
    },
    {
      id: 'ch04-p5',
      level: 'Medium',
      prompt: 'How many processes get created in total (counting the original), and how many times does "Z" print?',
      code: `if (fork() && fork()) fork();
printf("Z\\n");`,
      answer: `<b>4 processes, so 4 Z's.</b><ul><li>Original parent: the first fork returns non-zero (true), so it evaluates the second fork (non-zero, true) and runs the third fork.</li><li>Child of fork 1: gets 0, and <code>&amp;&amp;</code> short-circuits, so it doesn't do anything else.</li><li>Child of fork 2: gets 0 from the second fork, so the condition is false.</li><li>Child of fork 3: nothing more.</li></ul>Total: parent + 3 children = 4 (verified).`,
    },
    {
      id: 'ch04-p6',
      level: 'Medium',
      prompt: 'What does this print, and in what order?',
      code: `int x = 1;
if (fork() == 0) {
    x = x + 1;
    printf("child %d\\n", x);
} else {
    wait(NULL);
    x = x * 10;
    printf("parent %d\\n", x);
}`,
      answer: '<code>child 2</code> then <code>parent 10</code>. The order is guaranteed because the parent waits for the child before it prints. The child only changed its own copy of x.',
    },
    {
      id: 'ch04-p7',
      level: 'Medium',
      prompt: `List the steps of a context switch from process A to process B. Why's a context switch considered overhead?`,
      answer: `<ol><li>An interrupt or system call gets you into the kernel.</li><li>Save A's registers (PC, SP, general registers) into A's PCB.</li><li>Set A's state to Ready or Waiting and put it in the right queue.</li><li>The scheduler picks B.</li><li>Load B's registers and memory mappings (its page-table base) from B's PCB, and set B to Running.</li><li>Return to user mode in B.</li></ol>It's overhead because no useful user work happens during it, and afterwards the caches and TLB are "cold" for B.`,
    },
    {
      id: 'ch04-p8',
      level: 'Medium',
      prompt: 'A program calls <code>execvp("ls", args)</code> and then <code>printf("done\\n")</code>. When does "done" print?',
      answer: `Only if <code>execvp</code> fails (say, the command isn't found). On success, exec replaces the whole program image, so the code with <code>printf("done")</code> in it doesn't exist in that process anymore.`,
    },
    {
      id: 'ch04-p9',
      level: 'Exam',
      prompt: 'Explain why <code>printf("start "); fork(); printf("end\\n");</code> prints "start" twice, and give the one-line fix.',
      answer: `"start " has no newline, so it stays put in the stdio buffer in the process's memory. <code>fork</code> copies the memory, buffer and all, so both the parent and the child are holding "start ", and each of them eventually flushes it along with "end\\n". Fix: <code>fflush(stdout);</code> right before <code>fork()</code>.`,
    },
    {
      id: 'ch04-p10',
      level: 'Exam',
      prompt: 'Write C code where a parent creates a child, the child sends the integer 42 to the parent through a pipe, and the parent prints it and reaps the child.',
      answer: 'Create the pipe before forking so both processes inherit it. The child closes the read end and writes the raw bytes of the int. The parent closes the write end, reads exactly <code>sizeof got</code> bytes, prints, and reaps the child with <code>waitpid</code> so there\'s no zombie left over. Tested; it prints <code>parent received 42</code>.',
      answerCode: `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main(void) {
    int fd[2];
    if (pipe(fd) == -1) { perror("pipe"); return 1; }
    pid_t pid = fork();
    if (pid < 0) { perror("fork"); return 1; }
    if (pid == 0) {                       /* child: writer */
        close(fd[0]);
        int value = 42;
        write(fd[1], &value, sizeof value);
        close(fd[1]);
        return 0;
    }
    close(fd[1]);                         /* parent: reader */
    int got;
    if (read(fd[0], &got, sizeof got) == sizeof got)
        printf("parent received %d\\n", got);
    close(fd[0]);
    waitpid(pid, NULL, 0);                /* reap: no zombie */
    return 0;
}`,
    },
  ],
  quiz: [
    {
      id: 'ch04-q1',
      question: 'A program has <code>int total = 0;</code> at file scope and, inside <code>main</code>, <code>char *s = malloc(100);</code>. Where are <code>total</code>, <code>s</code> and the 100 bytes?',
      choices: [
        { text: 'data, heap, heap', correct: false, why: `The pointer variable <code>s</code> is a local, so it's on the stack. Only the block it points to is on the heap.` },
        { text: 'data, stack, heap', correct: true, why: `Correct. Globals live in data, locals (pointer variables included) live on the stack, and malloc'd memory lives on the heap.` },
        { text: 'stack, stack, heap', correct: false, why: `A file-scope variable is a global, so it lives in the data segment for the whole run, not in any stack frame.` },
        { text: 'data, stack, stack', correct: false, why: '<code>malloc</code> always hands back heap memory, and that outlives the function that allocated it.' },
      ],
    },
    {
      id: 'ch04-q2',
      question: `Why isn't there an arrow from Ready to Waiting in the five-state model?`,
      choices: [
        { text: 'Because the OS forbids processes in the ready queue from using I/O devices.', correct: false, why: `It's not a policy rule. It's logically impossible, as the correct answer explains.` },
        { text: 'Because Waiting processes have higher priority than Ready ones.', correct: false, why: 'Priority has nothing to do with which transitions exist.' },
        { text: 'Because a process must be executing instructions to request I/O or a lock, and a Ready process is not executing.', correct: true, why: 'Correct. Requests are made by running code (a system call), so the only way into Waiting is from Running.' },
        { text: 'Because the scheduler moves Ready processes directly to Terminated if they need I/O.', correct: false, why: `That transition doesn't exist. In this model, a process only terminates from Running (by exiting).` },
      ],
    },
    {
      id: 'ch04-q3',
      question: `Which of these is <b>not</b> stored in a process's PCB?`,
      choices: [
        { text: 'The saved program counter and stack pointer', correct: false, why: 'These get stored so the process can pick up where it stopped.' },
        { text: 'A pointer to its page table', correct: false, why: 'Memory-management info is part of the PCB.' },
        { text: 'The open-file table', correct: false, why: 'I/O status, open files included, is part of the PCB.' },
        { text: `A copy of the program's machine code`, correct: true, why: `Correct. The code lives in the text segment of the process's address space. The PCB only holds metadata about the process (state, registers, IDs, scheduling, memory and I/O info, accounting).` },
      ],
    },
    {
      id: 'ch04-q4',
      question: 'After <code>pid_t p = fork();</code>, how does a process know whether it is the child?',
      choices: [
        { text: 'It checks whether <code>p == 0</code>.', correct: true, why: `Correct. fork returns 0 in the child and the child's PID (&gt; 0) in the parent. The return value is the only thing that's different between the two.` },
        { text: 'It checks whether <code>getpid() == 0</code>.', correct: false, why: `No running process has PID 0 visible this way. The child has its own positive PID.` },
        { text: 'It checks whether <code>p == -1</code>.', correct: false, why: `−1 means fork failed, so there's no child at all.` },
        { text: 'The child starts at the top of <code>main</code>, so it knows by position.', correct: false, why: `Both processes carry on from the line after fork. Neither one restarts main.` },
      ],
    },
    {
      id: 'ch04-q5',
      question: 'How many times does this print "hi"? <code>for (int i = 0; i &lt; 4; i++) fork(); printf("hi\\n");</code>',
      choices: [
        { text: '4', correct: false, why: `That's counting forks, not processes. Every process doubles at each fork.` },
        { text: '15', correct: false, why: `15 = 2<sup>4</sup> − 1 is the number of <i>new</i> processes. The original prints too.` },
        { text: '16', correct: true, why: 'Correct. 4 unconditional forks give you 2<sup>4</sup> = 16 processes, and each one prints once.' },
        { text: '8', correct: false, why: `8 = 2<sup>3</sup> would be the answer if there were three forks.` },
      ],
    },
    {
      id: 'ch04-q6',
      question: 'The parent sets <code>int x = 7;</code>, forks, and the child sets <code>x = 99</code>. The parent then prints <code>x</code> (after waiting). What does it print, and why?',
      choices: [
        { text: '99, because parent and child share the same memory after fork.', correct: false, why: `This is the big misconception. After fork, the processes have separate address spaces.` },
        { text: '7, because the child modified its own copy; copy-on-write gave it a private page when it wrote.', correct: true, why: `Correct. Pages are only shared until one side writes. Then the writer gets its own copy, and the parent's value isn't touched.` },
        { text: 'It depends on which process ran first.', correct: false, why: `Scheduling order affects the order of the output, not memory isolation. The parent's x is 7 either way.` },
        { text: `0, because the child's exit frees the variable.`, correct: false, why: `When the child exits, it only frees the child's memory.` },
      ],
    },
    {
      id: 'ch04-q7',
      question: 'A program runs <code>printf("go "); fork(); printf("\\n");</code> with output to a terminal and no <code>fflush</code>. What shows up?',
      choices: [
        { text: '"go " once, then two newlines', correct: false, why: `This assumes "go " got written out before the fork, but with no newline it was still sitting in the stdio buffer.` },
        { text: '"go " twice (each followed by a newline)', correct: true, why: 'Correct. The unflushed "go " is in the buffer in process memory. fork copies it, so both processes flush it.' },
        { text: 'Nothing, because fork discards the buffer', correct: false, why: 'fork copies all of the memory, stdio buffer included.' },
        { text: '"go " once, because the buffer belongs to the kernel', correct: false, why: `The stdio buffer lives in the process's user memory, not in the kernel. That's exactly why fork duplicates it.` },
      ],
    },
    {
      id: 'ch04-q8',
      question: 'What does a successful <code>execvp</code> keep from the calling process?',
      choices: [
        { text: 'Its heap contents', correct: false, why: 'exec replaces the code, data, heap and stack.' },
        { text: 'Its stack, so local variables survive', correct: false, why: 'The stack gets replaced too. The new program starts fresh in its own main.' },
        { text: 'Its PID', correct: true, why: `Correct. It's the same process (same PID, and its open files stay open), but the program it's running is brand new.` },
        { text: 'The code after the exec call', correct: false, why: `That code is gone, which is why exec never returns on success.` },
      ],
    },
    {
      id: 'ch04-q9',
      question: 'A web server forks a child for every request and never calls <code>wait</code>. Over a few days, what problem builds up?',
      choices: [
        { text: 'Orphans, which consume memory forever', correct: false, why: `The parent's still alive, so the children aren't orphans. And init reaps orphans anyway.` },
        { text: 'Zombies, which hold PIDs and PCB entries until the server reaps them', correct: true, why: 'Correct. Every child that exits keeps its PID and exit status. Pile up enough of them and you can run out of PIDs, so long-running servers have to reap their children.' },
        { text: 'Nothing: exited children are removed automatically', correct: false, why: 'Their memory gets freed, but their PCB entries stay until a wait collects them.' },
        { text: 'Deadlock between the children', correct: false, why: `Unreaped children don't wait on each other. The problem is leaked process-table entries.` },
      ],
    },
    {
      id: 'ch04-q10',
      question: `A child process reads from a pipe in a loop until <code>read</code> returns 0 (EOF). The parent writes its data and closes its write end, but the child hangs forever. What's the most likely bug?`,
      choices: [
        { text: 'The child never closed its own copy of the write end <code>fd[1]</code>.', correct: true, why: `Correct. EOF only shows up when every write end is closed. The child's inherited copy keeps the pipe "open for writing", so read blocks forever.` },
        { text: 'The parent should have closed the read end first.', correct: false, why: `Closing the parent's read end is good hygiene, but it has no effect on whether the child sees EOF.` },
        { text: 'Pipes cannot carry more than one message.', correct: false, why: 'A pipe is a byte stream. It can carry any amount of data.' },
        { text: 'The pipe was created after fork.', correct: false, why: `If it had been created after fork, only one process would have it, and the child couldn't read at all. It wouldn't receive data and then hang.` },
      ],
    },
    {
      id: 'ch04-q11',
      question: 'How many times does "X" print? <code>if (fork() != 0) fork(); printf("X\\n");</code>',
      choices: [
        { text: '2', correct: false, why: 'The parent also runs the second fork, so there is one more process.' },
        { text: '4', correct: false, why: `For that, both processes would have to fork again. The first child got 0, so its condition is false and it skips the inner fork.` },
        { text: '3', correct: true, why: `Correct. The parent (fork returned a PID, condition true) forks again; the first child (got 0) doesn't. Parent + 2 children = 3 processes.` },
        { text: '1', correct: false, why: 'Every process that exists reaches the printf, and there are at least two after the first fork.' },
      ],
    },
    {
      id: 'ch04-q12',
      question: 'Process A gets preempted by the timer and B is dispatched. What order do these happen in?',
      choices: [
        { text: `Load B's registers → save A's registers → scheduler picks B`, correct: false, why: `Loading B first would overwrite A's register values before anyone saved them.` },
        { text: `Scheduler picks B → return to user mode → save A's registers`, correct: false, why: `A's state has to be saved before anything else uses the CPU registers.` },
        { text: `Save A's registers into PCB<sub>A</sub> → mark A Ready → scheduler picks B → load B's registers → return to user mode`, correct: true, why: `Correct. A has to be saved before its registers get overwritten, and B's context only gets loaded after the scheduler has picked it.` },
        { text: `Mark A Waiting → load B's registers → save A's registers`, correct: false, why: `A timer preemption sends A to Ready, not Waiting. And saving has to come before loading.` },
      ],
    },
  ],
};
