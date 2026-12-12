// Chapter 15: Case studies and research projects

const createCostCode = `#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#define N 2000

static void *noop(void *arg) { return arg; }

static double now_us(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec * 1e6 + t.tv_nsec / 1e3;
}

int main(void) {
    double start = now_us();
    for (int i = 0; i < N; i++) {
        pid_t pid = fork();
        if (pid == 0) _exit(0);          /* child: exit immediately */
        waitpid(pid, NULL, 0);           /* parent: wait for it      */
    }
    double fork_us = (now_us() - start) / N;

    start = now_us();
    for (int i = 0; i < N; i++) {
        pthread_t t;
        pthread_create(&t, NULL, noop, NULL);
        pthread_join(t, NULL);
    }
    double thread_us = (now_us() - start) / N;

    printf("fork + wait:              %6.1f us each\\n", fork_us);
    printf("pthread_create + join:    %6.1f us each\\n", thread_us);
    printf("ratio:                    %6.1fx\\n", fork_us / thread_us);
    return 0;
}`;

const createCostOutput = `fork + wait:               123.2 us each
pthread_create + join:      40.0 us each
ratio:                       3.1x`;

export default {
  id: 'ch15',
  number: 15,
  slug: 'case-studies',
  title: 'Case studies and research projects',
  unit: 'Systems in practice',
  summary: 'How Linux, Windows, Android and macOS really implement the textbook ideas, plus a step-by-step way to run an OS research project, with a small real experiment you can copy.',
  bigIdea: `<p>Up to now you've mostly seen the theory of operating systems. Real OSes like Linux and Windows make specific choices, and some of them are surprising. The course's case studies ask you to connect what the textbook says to what these systems actually do. The research project asks you to work the way OS researchers work: <b>ask a precise question, find out what's already known, maybe measure something, and explain it clearly</b>.</p>
<p>This chapter takes you on a quick tour of real systems (Linux's fair-share scheduler, Windows's 32-level priorities, Android's sandboxing). Then it walks you through a step-by-step method for the project, including one complete small experiment.</p>`,
  objectives: [
    'Describe how Linux is built: its structure, its task model (clone), CFS/EEVDF scheduling, memory management and synchronization primitives.',
    'Work out CPU shares and vruntime growth from nice-value weights, and explain why CFS doesn\'t need aging.',
    'Describe Windows\'s 32-level preemptive priority scheduling, its priority boosts and its working-set memory management, and compare them with Linux and the textbook.',
    'Take a broad topic and narrow it into a focused research question, find good sources, and read papers using the three-pass method.',
    'Design a small OS experiment and make sense of the results (repeated runs, the median, which machine you used, the limitations).',
  ],
  sections: [
    {
      id: 'ch15-linux',
      number: '15.1',
      title: 'Case study: Linux',
      blocks: [
        { type: 'definitions', title: 'Linux in a nutshell', items: [
          { term: 'Monolithic kernel with loadable modules', html: 'The file systems, drivers, scheduler and networking all run in kernel mode, in one shared address space. The kernel can also load <b>kernel modules</b> while it\'s running (say, a driver for a device you just plugged in), so you don\'t have to reboot.' },
          { term: 'Task (Linux)', html: 'Inside the kernel, processes and threads are both just called <b>tasks</b>. <code>fork</code> and <code>pthread_create</code> both end up in the same <code>clone()</code> system call. The flags you pass decide what gets shared: a thread shares the address space, open files and signal handlers, while a forked process gets its own copies (copy-on-write).' },
          { term: 'CFS (Completely Fair Scheduler)', html: 'Arrived in Linux 2.6.23, in 2007. The goal was to give every task a fair share of the CPU. It kept track of each task\'s <b>virtual runtime</b> (vruntime: the CPU time it has used, weighted by its priority) and always ran whichever task had the <b>smallest vruntime</b>. Tasks were kept in a red-black tree, which is a balanced search tree, so finding the minimum and putting a task back in are both O(log n).' },
          { term: 'EEVDF', html: 'Short for Earliest Eligible Virtual Deadline First. It\'s been the default since Linux 6.6 (2023). It keeps the same weighted-fairness idea as CFS, but it also hands each task a <b>virtual deadline</b>, which cuts latency for short, interactive tasks.' },
          { term: 'Nice value', html: 'How Linux sets priority for normal tasks. It runs from <b>−20 (highest)</b> to <b>+19 (lowest)</b>. A lower nice value means higher priority, which means a bigger weight.' },
          { term: 'SCHED_FIFO / SCHED_RR', html: 'Separate real-time scheduling classes, and they always beat normal tasks. They\'re just the FCFS and Round Robin policies, applied to real-time priorities.' },
          { term: 'Linux memory management', html: 'Demand paging with 4-level (or 5-level) page tables. A <b>page cache</b> that keeps file data in RAM that would otherwise sit free. An LRU approximation built on <b>active/inactive page lists</b> (plus the multi-generational LRU that showed up in 6.1). And when memory really does run out, the <b>OOM killer</b> picks a process and kills it.' },
          { term: 'RCU (read-copy-update)', html: 'A kernel synchronization trick that lets readers go ahead with <b>no locks at all</b>. A writer makes a new copy, publishes it with a single pointer update, and only frees the old version once every reader that was already in there has finished. The kernel uses spinlocks and mutexes too.' },
          { term: 'Futex', html: '"Fast userspace mutex", the thing user-level locks are built on. Grabbing a lock nobody else wants is one atomic instruction in user space. You only make a system call <b>when there\'s actually contention</b> (to go to sleep, or to wake up a waiter).' },
          { term: 'VFS (virtual file system)', html: 'A layer that gives you one interface (<code>open</code>, <code>read</code>, …) on top of lots of file systems: ext4 (the usual default, with journaling), XFS, Btrfs and others.' },
        ] },
        { type: 'note', title: 'So how is CFS still "priority" scheduling?', html: 'CFS doesn\'t pick the highest-priority task. It picks the task that\'s furthest <em>behind</em> its fair share. Priority only sneaks in through the <b>weight</b>: a heavy (high-priority) task\'s vruntime grows slowly, so it stays "behind" for longer and gets picked more often. What you end up with is CPU time split up in proportion to weight.' },
        { type: 'example', title: 'Worked example 15.1: How CFS shares the CPU by weight', intro: 'Linux maps every nice value to a weight: nice 0 → 1024, nice 5 → 335, nice −5 → 3121. Virtual runtime grows more slowly for heavier (higher-priority) tasks:<br><b>vruntime increase = actual run time × (1024 / weight)</b>', steps: [
          'Task A (nice 0) runs for 10 ms, so its vruntime goes up by 10 × 1024/1024 = <b>10 ms</b>.',
          'Task B (nice 5) runs for 10 ms, so its vruntime goes up by 10 × 1024/335 ≈ <b>30.6 ms</b>.',
          'The scheduler always picks the smallest vruntime, so B falls behind and gets picked less often. Over time each task\'s CPU share is its weight divided by the total weight: A gets 1024 / (1024 + 335) ≈ <b>75.3%</b> and B gets ≈ <b>24.7%</b>.',
        ], conclusion: 'That\'s <b>proportional-share</b> scheduling, which is different from strict priority. The low-priority task still gets to run and never starves, and that\'s how CFS dodges starvation without any aging.' },
        { type: 'reveal', prompt: 'A task has been waiting a long time and has a low weight. Why does CFS still pick it eventually?', answer: 'While it waits, its vruntime doesn\'t grow, but the vruntimes of the tasks that are running do. Sooner or later every running task\'s vruntime passes the waiting one\'s, so the waiting task becomes the smallest in the tree and gets picked. A small weight just means its vruntime grows faster once it does run, so its turns are shorter. It never gets zero.' },
        { type: 'check', question: 'Task A has nice 0 (weight 1024) and task B has nice −5 (weight 3121). Each one runs for 10 ms. Whose vruntime grows more?', choices: [
          { text: 'A\'s. It grows by 10 ms, while B\'s only grows by about 3.3 ms.', correct: true, why: 'Yep. Growth = run time × 1024 / weight. A: 10 × 1024/1024 = 10 ms. B: 10 × 1024/3121 ≈ 3.28 ms. B\'s virtual clock ticks slower, so B gets picked more often.' },
          { text: 'B\'s, because higher-priority tasks pile up vruntime faster.', correct: false, why: 'It\'s the other way around. A bigger weight divides the increase, so high-priority tasks pile up vruntime more slowly.' },
          { text: 'Both grow by 10 ms. Weights only matter for real-time tasks.', correct: false, why: 'Nope. Weights are exactly how nice values affect normal (CFS/EEVDF) tasks. The real-time classes use fixed priorities instead.' },
          { text: 'Neither. vruntime only grows while a task is waiting.', correct: false, why: 'Flipped. vruntime grows while a task <em>runs</em>, and that\'s what makes running tasks fall behind the ones that are waiting.' },
        ] },
      ],
    },
    {
      id: 'ch15-windows',
      number: '15.2',
      title: 'Case study: Windows',
      blocks: [
        { type: 'definitions', title: 'Windows in a nutshell', items: [
          { term: 'Hybrid kernel (Windows NT)', html: 'The Windows NT family uses a layered, hybrid design. There\'s a microkernel-like core, plus an "executive" of services (memory manager, I/O manager, object manager), and most of those run in kernel mode because it\'s faster.' },
          { term: 'Windows scheduling', html: 'Windows schedules <b>threads</b>. It\'s preemptive priority scheduling with <b>32 levels</b>: <b>16 to 31 are real-time</b> (fixed) priorities and <b>1 to 15 are variable</b> priorities. Level 0 is reserved for a system thread that zeroes out free pages. Threads at the same level take turns round-robin, each with a quantum.' },
          { term: 'Priority boost', html: 'Variable-priority threads get temporary bumps in priority, for example right after an I/O finishes or when their window is in the foreground, so interactive programs feel snappy. The boost wears off by one level every time the thread burns a full quantum, until it\'s back at its base priority.' },
          { term: 'Windows memory management', html: 'Demand paging with <b>clustering</b> (on a fault it also pulls in the pages next door) and a <b>working set</b> for each process. When free memory gets low, the memory manager trims working sets.' },
          { term: 'NTFS', html: 'The Windows file system. It has journaling, access-control lists and compression.' },
        ] },
        { type: 'keyIdea', title: 'Watch which way the priority numbers go', html: 'In Windows, <b>higher numbers mean higher priority</b>. That\'s backwards from the textbook convention this guide uses (lower number = higher priority), and it trips a lot of people up. A thread at 24 beats a thread at 8.' },
        { type: 'note', title: 'Why boost a thread after I/O?', html: 'A thread that just finished waiting on the keyboard or the disk is probably interactive or I/O-bound. It\'ll run for a moment and then block again. Running it right away makes the program feel responsive and keeps the I/O device busy, and it barely costs the CPU-bound threads anything. MLFQ uses the same reasoning when it favors jobs that give up the CPU early. The real-time range never gets boosted, because real-time priorities have to stay predictable.' },
        { type: 'check', question: 'A Windows thread at priority 10 and another at priority 6 are both ready. Which one runs?', choices: [
          { text: 'The priority-6 thread, since lower numbers mean higher priority.', correct: false, why: 'That\'s the textbook (and this guide\'s) convention, but Windows goes the other way.' },
          { text: 'The priority-10 thread, since in Windows higher numbers mean higher priority.', correct: true, why: 'Right. Windows uses 0 to 31, and 31 is the highest. The scheduler always runs the ready thread with the highest number.' },
          { text: 'They take turns round-robin.', correct: false, why: 'Round-robin only happens between threads at the <em>same</em> level.' },
          { text: 'Whichever one has the smaller virtual runtime.', correct: false, why: 'That\'s Linux CFS. Windows uses strict preemptive priority.' },
        ] },
      ],
    },
    {
      id: 'ch15-other',
      number: '15.3',
      title: 'Mobile and other systems (brief)',
      blocks: [
        { type: 'list', ordered: false, items: [
          '<b>Android</b> runs on a modified Linux kernel. Every app gets its own process and its <b>own user ID</b>, which means Android is reusing plain UNIX protection as a sandbox: one app can\'t read another app\'s files because they belong to a different user. Memory is tight on a phone, so a <b>low-memory killer</b> shuts down background apps in order of importance. Phones also use <b>energy-aware scheduling</b>, which puts tasks on big or small cores (fast or power-saving).',
          '<b>macOS and iOS</b> run on the <b>XNU</b> kernel, which is a hybrid of the Mach microkernel and BSD UNIX.',
        ] },
        { type: 'table', caption: 'Textbook vs Linux vs Windows, side by side', headers: ['Concept', 'Textbook', 'Linux', 'Windows'], rows: [
          ['Unit of scheduling', 'Process or thread', 'Task (both processes and threads)', 'Thread'],
          ['Scheduling policy', 'Priority, RR, MLFQ…', 'Weighted fair share (CFS, now EEVDF) plus real-time FIFO/RR', 'Preemptive priority, 32 levels, RR within a level, boosts'],
          ['Priority direction', 'Lower number = higher priority (this guide)', 'Lower nice = higher priority', 'Higher number = higher priority'],
          ['Page replacement', 'LRU approximation (clock)', 'Active/inactive lists, multi-generational LRU', 'Working-set trimming'],
          ['Kernel structure', 'Monolithic, layered, microkernel', 'Monolithic plus loadable modules', 'Hybrid'],
        ] },
        { type: 'check', question: 'How does Android keep one app from reading another app\'s private files?', choices: [
          { text: 'Every app runs in its own virtual machine with its own kernel.', correct: false, why: 'Nope. Android apps all share one (modified Linux) kernel. There\'s no guest kernel per app.' },
          { text: 'The low-memory killer shuts down any app that tries.', correct: false, why: 'The low-memory killer frees up memory by ending background apps. It isn\'t a protection mechanism.' },
          { text: 'Every app runs under its own UNIX user ID, so normal file permissions keep them apart.', correct: true, why: 'Right. Android reuses classic UNIX protection: files owned by one app\'s user ID can\'t be read by another app\'s user ID.' },
          { text: 'Energy-aware scheduling puts them on different cores.', correct: false, why: 'Which core you land on is about speed and battery, and has nothing to do with who can read which file.' },
        ] },
      ],
    },
    {
      id: 'ch15-research',
      number: '15.4',
      title: 'How to do an OS research project',
      blocks: [
        { type: 'keyIdea', title: 'Doing the research project, step by step', html: `<ol>
<li><b>Pick a narrow topic.</b> "Operating systems in the cloud" is way too broad. "How memory ballooning affects application performance in KVM" is an actual project.</li>
<li><b>Turn it into a question you can answer,</b> something like "How does X compare with Y on Z?" or "Why does system S go with design D, and what does that cost?"</li>
<li><b>Find sources.</b> Try Google Scholar, the ACM Digital Library and IEEE Xplore (you get access through FAU's library). The top OS conferences are <b>SOSP, OSDI, USENIX ATC and EuroSys</b>, and USENIX papers are free to read. Official documentation (the Linux kernel docs, Microsoft Learn) counts too, for how real systems work.</li>
<li><b>Read papers efficiently with the three-pass method</b> (S. Keshav, "How to Read a Paper"). Pass 1: spend 5 to 10 minutes on the title, abstract, headings and conclusion to decide if it's even relevant. Pass 2: about an hour on the figures and main ideas, skipping the proofs. Pass 3, only for your 2 or 3 most important papers: a deep read where you could re-derive the work yourself.</li>
<li><b>Take source notes while you read:</b> the citation, the main claim, the evidence, and one sentence on how it connects to your question.</li>
<li><b>Measure something if you can.</b> Even a small experiment makes a project stand out (see Worked example 15.2).</li>
<li><b>Write it up with a standard structure:</b> abstract, introduction (your question and why it matters), background, approach or experiments, results, discussion (limitations), conclusion, references.</li>
<li><b>Cite everything</b> in whatever style your instructor wants (IEEE style is common in computing). Follow the syllabus policy on AI tools. Write in your own words, and only quote directly when the exact wording matters.</li>
<li><b>Go through the rubric item by item</b> before you hand it in.</li>
</ol>` },
        { type: 'reveal', prompt: 'Take the broad topic "file systems and SSDs" and turn it into a question you could really answer.', answer: 'Something like: "How much does turning on TRIM change sustained write throughput on ext4 once the SSD has been filled once, and why?" It names a system (ext4), a mechanism (TRIM), a metric (sustained write throughput) and a condition (after the drive has been filled), so you know what to read and what to measure.' },
        { type: 'example', title: 'Worked example 15.2: A small experiment. How much cheaper is a thread than a process?', intro: '<b>Question.</b> Everyone says threads are cheaper to create than processes. By how much, on a real Linux machine?<br><b>Method.</b> Create and finish 2,000 processes (<code>fork</code> + <code>waitpid</code>), then 2,000 threads (<code>pthread_create</code> + <code>pthread_join</code>), and time each loop with a monotonic clock (a clock that never jumps backwards when someone adjusts the system time).', steps: [
          'Write the timing program (listing below). Each pass through a loop creates and finishes one process or thread, so the time per iteration covers creation plus teardown.',
          'Compile it with <code>gcc -Wall -O2 -pthread create_cost.c -o create_cost</code>.',
          'Run it five times on a Linux cloud virtual machine and write down each run (table below). Your numbers will be different on a different machine.',
          '<b>Analysis.</b> Going by the medians, creating a process cost about 3× as much as creating a thread (123.0 / 40.0 ≈ 3.1).',
          '<b>Why?</b> <code>fork</code> has to build a whole new address space: copy the parent\'s page tables and mark every page copy-on-write, make a new PCB, and later tear all of that down. A thread just shares the address space that\'s already there, so it only needs a new stack and a small task structure.',
        ], conclusion: 'Good research habits on display here: run it several times and report the <b>median</b>, which doesn\'t get thrown off by outliers; say what machine you used; and explain the result using OS concepts. One limitation worth mentioning: on a VM, hypervisor overhead might inflate both numbers.' },
        { type: 'code', language: 'c', code: createCostCode, output: createCostOutput, caption: 'create_cost.c. The output shown here is run 2 from the table below.' },
        { type: 'table', caption: 'Results from five runs on a Linux cloud virtual machine', headers: ['Run', '1', '2', '3', '4', '5', 'Median'], rows: [
          ['fork + wait (μs)', '117.8', '123.2', '132.6', '120.2', '123.0', '<b>123.0</b>'],
          ['thread create + join (μs)', '36.6', '40.0', '39.3', '41.0', '40.9', '<b>40.0</b>'],
        ] },
        { type: 'check', question: 'In the table, run 3 of <code>fork</code> took 132.6 μs. Why report the median (123.0) instead of the mean?', choices: [
          { text: 'The median is always bigger, so it\'s the safer estimate.', correct: false, why: 'Here the median (123.0) is actually smaller than the mean (123.36). Being "bigger" isn\'t the point anyway.' },
          { text: 'The median shrugs off a single outlier like 132.6, so you get a more typical value.', correct: true, why: 'Exactly. One slow run (from other activity, caching or interrupts) drags the mean up but hardly moves the median.' },
          { text: 'You can\'t compute a mean for timing data.', correct: false, why: 'Sure you can. It\'s just more sensitive to outliers.' },
          { text: 'Only the median removes hypervisor overhead.', correct: false, why: 'No statistic removes a systematic overhead that hits every run. That stays a limitation of the experiment.' },
        ] },
        { type: 'heading', text: 'Topic ideas for a COP 4610 research project' },
        { type: 'list', ordered: true, items: [
          'Linux\'s move from CFS to EEVDF: what problem was it fixing?',
          'Containers vs virtual machines: start-up time, memory use and isolation, measured with Docker and a VM.',
          'Page-replacement policies on real workloads: compare FIFO, LRU and clock using a simulator and a recorded memory trace.',
          'How SSDs changed file systems and I/O scheduling (wear leveling, TRIM, and seek optimization no longer mattering).',
          'Rust in the Linux kernel: the memory-safety goals and the trade-offs.',
          'Serverless cold starts: why they happen and what providers do to cut them down.',
          'Real-time operating systems (like FreeRTOS) vs general-purpose ones: how their scheduling guarantees differ.',
          'Meltdown and Spectre (2018): how CPU speculation broke the user/kernel boundary, and what OSes changed in response (kernel page-table isolation).',
          'Energy-aware scheduling on phones that have big and small cores.',
          'How real databases handle deadlock compared with the textbook strategies.',
        ] },
        { type: 'widget', name: 'pageReplacement', props: { algorithm: 'FIFO', frames: 3, refs: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5] }, caption: 'A tiny version of topic 3. With FIFO and 3 frames this string gives 9 faults. Switch to 4 frames and FIFO gives 10 (that\'s Belady\'s anomaly). Then try LRU and CLOCK and change the frame count: that\'s basically the "what you vary / what you measure" table of a real experiment.' },
        { type: 'mistakes', title: 'Common mistakes in case studies and research projects', items: [
          'Picking a topic too broad to cover well. Keep narrowing it until you can state one clear question.',
          'Summarizing sources one after another ("Paper A says…, Paper B says…"). Organize by idea instead and compare the sources.',
          'Reporting just one measurement. Repeat your runs and report a median or mean along with the spread.',
          'Applying textbook conventions without thinking. Windows priority numbers go the opposite way from the textbook, and Linux\'s normal scheduler is fair-share, which isn\'t strict priority.',
          'Citing facts that are out of date. Linux\'s default scheduler changed in 2023, so check how old your sources are.',
        ] },
      ],
    },
  ],
  checkYourself: [
    { q: 'What does Linux\'s CFS/EEVDF look at to decide which task runs next, and how do nice values come into it?', a: 'Weighted virtual runtime. The scheduler favors whichever task has had the least weighted CPU time (CFS: smallest vruntime; EEVDF adds a virtual deadline on top). A lower nice value means a bigger weight, so that task\'s vruntime grows more slowly and it gets a bigger share.' },
    { q: 'How many priority levels does Windows have, and which ones are real-time?', a: '32 levels (0 to 31). 16 to 31 are real-time, 1 to 15 are variable, and 0 is reserved for the zero-page thread.' },
    { q: 'Which system call sits underneath both <code>fork</code> and <code>pthread_create</code> on Linux?', a: '<code>clone()</code>. Both of them go through it.' },
    { q: 'Walk through the three passes of the three-pass reading method.', a: 'Pass 1: a quick skim of the title, abstract, headings and conclusion (5 to 10 minutes) to decide if it\'s relevant. Pass 2: read the main ideas and figures carefully, skipping proofs (about an hour). Pass 3: a deep read where you fully understand it and could re-derive the work, and you only do this for your most important papers.' },
  ],
  quiz: [
    { id: 'ch15-q1', question: 'Under CFS you have two nice-0 tasks (weight 1024 each) and one nice-5 task (weight 335), all always runnable. Roughly what share of the CPU does the nice-5 task get?', choices: [
      { text: 'About 33%', correct: false, why: 'That\'s an even three-way split, which ignores the weights.' },
      { text: 'About 14%', correct: true, why: 'Share = weight / total weight = 335 / (1024 + 1024 + 335) = 335 / 2383 ≈ 14.1%.' },
      { text: 'About 25%', correct: false, why: 'That\'s about what B got against a <em>single</em> nice-0 task (24.7%). With two heavy tasks around, it\'s smaller.' },
      { text: '0%: it starves while any nice-0 task is runnable', correct: false, why: 'CFS is proportional-share, not strict priority. Low-weight tasks get a smaller share, but never zero.' },
    ] },
    { id: 'ch15-q2', question: 'Why doesn\'t CFS need aging to prevent starvation?', choices: [
      { text: 'Because it runs real-time tasks first.', correct: false, why: 'Real-time classes beating normal tasks is actually a way starvation can happen, so it can\'t be the fix.' },
      { text: 'Because nice values get reset to 0 every second.', correct: false, why: 'Nice values don\'t get reset. The fairness comes from vruntime, without any priority changes.' },
      { text: 'Because a waiting task\'s vruntime stays put while everyone else\'s grows, so it eventually becomes the smallest and gets picked.', correct: true, why: 'Right. "Pick the smallest vruntime" guarantees every runnable task gets reached. The weights only change how big each task\'s share is.' },
      { text: 'Because it uses a red-black tree.', correct: false, why: 'The tree is just a fast way to find the minimum vruntime. The no-starvation property comes from the "pick the smallest vruntime" rule.' },
    ] },
    { id: 'ch15-q3', question: 'A Linux program calls <code>clone()</code> with <code>CLONE_VM</code>, <code>CLONE_FILES</code>, <code>CLONE_SIGHAND</code> and <code>CLONE_THREAD</code>. What did it just create?', choices: [
      { text: 'A new thread in the same process', correct: true, why: 'Yep. Sharing the address space, the open-file table and the signal handlers, in the same thread group, is exactly what <code>pthread_create</code> asks for.' },
      { text: 'A new process with a copy-on-write address space', correct: false, why: 'That\'s <code>fork</code>, and it passes none of the sharing flags.' },
      { text: 'A container', correct: false, why: 'Containers come from namespace flags (new PID, mount and network namespaces) and cgroups. Sharing the address space has nothing to do with it.' },
      { text: 'A kernel module', correct: false, why: 'Modules get loaded into the kernel by a different mechanism. <code>clone()</code> creates tasks.' },
    ] },
    { id: 'ch15-q4', question: 'Why are futex-based locks fast when nobody else wants the lock?', choices: [
      { text: 'They turn off interrupts while the lock is held.', correct: false, why: 'User programs can\'t turn off interrupts, and futexes don\'t need to.' },
      { text: 'They spin forever in the kernel.', correct: false, why: 'Futexes stay out of the kernel in the common case, and when there\'s contention they sleep. They don\'t spin forever.' },
      { text: 'They let readers go ahead with no locks at all.', correct: false, why: 'That\'s RCU, which is a different kernel technique.' },
      { text: 'Grabbing a free lock is one atomic instruction in user space; a system call only happens to sleep or wake when there\'s contention.', correct: true, why: 'Right. Skipping the user/kernel crossing when there\'s no contention is the whole point of a futex.' },
    ] },
    { id: 'ch15-q5', question: 'A Windows thread at real-time priority 24 finishes an I/O. What happens to its priority?', choices: [
      { text: 'It gets boosted to 31 for one quantum.', correct: false, why: 'Boosts only apply to variable priorities (1 to 15). Real-time priorities are fixed.' },
      { text: 'Nothing. Real-time priorities (16 to 31) are fixed and never get boosted.', correct: true, why: 'Right. Real-time threads have to behave predictably, so Windows leaves their priority alone.' },
      { text: 'It drops to 15.', correct: false, why: 'Nothing lowers a real-time thread\'s priority when an I/O completes.' },
      { text: 'It drops one level every quantum until it hits 1.', correct: false, why: 'Decay is for boosted variable-priority threads, and it stops at their base priority, not at 1.' },
    ] },
    { id: 'ch15-q6', question: 'Windows uses strict preemptive priority. So how does it stop low-priority ready threads from starving?', choices: [
      { text: 'It gives every thread a share proportional to its weight.', correct: false, why: 'That\'s Linux\'s fair-share approach, not what Windows does.' },
      { text: 'It lowers the top thread\'s priority every quantum.', correct: false, why: 'Boost decay brings boosted threads back down to their base. It doesn\'t push anything below base.' },
      { text: 'A balance set manager looks for ready threads that haven\'t run for about 4 seconds and boosts them to priority 15 for a quantum.', correct: true, why: 'Right, that\'s aging done periodically: wait long enough and your priority goes up for a bit.' },
      { text: 'It uses the OOM killer to take out CPU hogs.', correct: false, why: 'The OOM killer is a Linux memory mechanism and has nothing to do with scheduling.' },
    ] },
    { id: 'ch15-q7', question: 'What\'s Linux\'s page cache mainly for?', choices: [
      { text: 'Keeping file data in RAM that would otherwise sit free, so repeated reads don\'t hit the disk.', correct: true, why: 'Right. Free memory is wasted memory. Caching file data there turns lots of disk reads into memory reads, and the cache shrinks when processes need the RAM back.' },
      { text: 'Storing page tables for every process.', correct: false, why: 'Page tables are kernel memory structures. They aren\'t the page cache.' },
      { text: 'Holding pages from processes that were killed.', correct: false, why: 'A killed process\'s private memory just gets freed.' },
      { text: 'Caching TLB entries in RAM.', correct: false, why: 'The TLB is a hardware cache of translations. The page cache holds file contents.' },
    ] },
    { id: 'ch15-q8', question: 'In Worked example 15.2, why is <code>fork</code> + <code>waitpid</code> about 3× slower than <code>pthread_create</code> + <code>pthread_join</code>?', choices: [
      { text: 'Because <code>fork</code> copies all of the parent\'s memory right away.', correct: false, why: 'Linux uses copy-on-write, so page contents aren\'t copied at fork time. The cost is in copying the page tables and marking pages read-only.' },
      { text: 'Because threads don\'t need a stack.', correct: false, why: 'Every thread needs its own stack. That\'s part of its (small) creation cost.' },
      { text: 'Because <code>pthread_create</code> doesn\'t make a system call.', correct: false, why: 'It does: it calls <code>clone()</code>. The difference is how much state the kernel has to build.' },
      { text: 'Because <code>fork</code> builds a new address space (copies page tables, marks pages copy-on-write, makes a new PCB) and later tears it down.', correct: true, why: 'Right. A thread shares the address space that already exists and only needs a new stack and a small task structure.' },
    ] },
    { id: 'ch15-q9', question: 'What does EEVDF add on top of CFS\'s weighted-fairness idea?', choices: [
      { text: 'Strict priority levels, like Windows.', correct: false, why: 'EEVDF keeps proportional-share fairness. It doesn\'t switch over to strict priorities.' },
      { text: 'A virtual deadline for each task, which improves latency for short, interactive tasks.', correct: true, why: 'Right. Out of the eligible tasks it runs the one with the earliest virtual deadline, so short tasks get the CPU sooner, while long-run shares still follow the weights.' },
      { text: 'Aging that boosts tasks after 4 seconds.', correct: false, why: 'That\'s Windows\'s balance set manager.' },
      { text: 'A second red-black tree just for real-time tasks.', correct: false, why: 'Real-time tasks are handled by the separate SCHED_FIFO/SCHED_RR classes, and those didn\'t change.' },
    ] },
    { id: 'ch15-q10', question: 'Task A (nice −5, weight 3121) runs for 9 ms. How much does its vruntime grow?', choices: [
      { text: 'About 2.95 ms', correct: true, why: '9 × 1024 / 3121 ≈ 2.95 ms. A heavy task\'s virtual clock runs about 3× slower than real time.' },
      { text: '9 ms', correct: false, why: 'That\'s what a nice-0 task (weight 1024) would get.' },
      { text: 'About 27.4 ms', correct: false, why: 'That multiplies by 3121/1024 when you should divide. A higher weight has to make vruntime grow <em>more slowly</em>.' },
      { text: 'About 27.5 ms', correct: false, why: 'That\'s 9 × 1024/335, which is the growth for a nice-5 task.' },
    ] },
    { id: 'ch15-q11', question: 'Which of these is the best research question for an OS project?', choices: [
      { text: '"Operating systems in the cloud."', correct: false, why: 'That\'s a broad topic, not a question. You\'d never know when you\'d answered it.' },
      { text: '"Is Linux better than Windows?"', correct: false, why: '"Better" at what, and measured how? With no metric and no mechanism, there\'s no way to answer it.' },
      { text: '"How does memory ballooning in KVM affect the throughput of a database VM as the balloon grows?"', correct: true, why: 'Right. It names a system, a mechanism, a workload and a metric, so it tells you what to read and what to measure.' },
      { text: '"A history of every scheduler ever written."', correct: false, why: 'Way too broad to cover well, and it\'s a summary, not a question.' },
    ] },
    { id: 'ch15-q12', question: 'Android runs each app under its own Linux user ID. Which classic OS idea is it reusing?', choices: [
      { text: 'Demand paging', correct: false, why: 'Paging is about memory. It doesn\'t decide who can access which files.' },
      { text: 'UNIX protection (file ownership and permissions) used as a sandbox', correct: true, why: 'Right. Each app\'s files belong to its own user, so ordinary permission checks stop apps from reading each other\'s data.' },
      { text: 'Round-robin scheduling', correct: false, why: 'Scheduling decides who runs. It doesn\'t decide who can read files.' },
      { text: 'Copy-on-write', correct: false, why: 'COW is a memory-sharing optimization. It isn\'t access control.' },
    ] },
  ],
  practice: [
    { id: 'ch15-p1', level: 'Easy', prompt: 'Three CFS tasks have vruntimes of 10 ms, 25 ms and 14 ms. Which one runs next, and why?', answer: 'The one at <b>10 ms</b>. CFS always picks the smallest vruntime, meaning the task that\'s gotten the least weighted CPU time so far and is "furthest behind" its fair share.' },
    { id: 'ch15-p2', level: 'Medium', prompt: 'Task A has nice −5 (weight 3121) and task B has nice 0 (weight 1024). Both are always runnable. What share of the CPU does each one get? And if each runs for 6 ms, how much does each one\'s vruntime grow?', answer: 'Shares: A = 3121 / (3121 + 1024) = 3121 / 4145 ≈ <b>75.3%</b>; B ≈ <b>24.7%</b>.<br>Vruntime growth for 6 ms of running: A: 6 × 1024 / 3121 ≈ <b>1.97 ms</b>; B: 6 × 1024 / 1024 = <b>6 ms</b>. A\'s virtual clock runs about 3× slower, so it gets picked about 3× as often.' },
    { id: 'ch15-p3', level: 'Medium', prompt: 'A Windows thread in the normal class has base priority 8. It just finished waiting for keyboard input. What usually happens to its priority, and why does Windows bother? Would a thread at priority 24 get the same treatment?', answer: 'When the I/O completes it gets a <b>temporary priority boost above 8</b>. The boost then wears off by one level every time the thread uses a full quantum, until it\'s back at its base of 8. Windows does this so interactive threads, which spend most of their time waiting for input, respond quickly when the input shows up. It\'s a lot like how MLFQ favors I/O-bound jobs. A thread at 24 is in the real-time range, and real-time priorities are fixed, so it gets <b>no boost</b>.' },
    { id: 'ch15-p4', level: 'Medium', prompt: 'Explain why Linux can get away with one system call for both processes and threads. What\'s different between the two calls?', answer: 'Inside the kernel, a process and a thread are the same kind of object (a <b>task</b>). The only question is how much the new task shares with whoever created it, and that\'s what <code>clone()</code>\'s flags control. <code>pthread_create</code> passes flags like <code>CLONE_VM</code> (share the address space), <code>CLONE_FILES</code> (share the open-file table), <code>CLONE_SIGHAND</code> and <code>CLONE_THREAD</code>. <code>fork</code> passes none of the sharing flags, so the child gets its own (copy-on-write) address space and a copy of the file table.' },
    { id: 'ch15-p5', level: 'Medium', prompt: 'Take the broad topic "virtual memory in modern systems", narrow it into a focused research question, and list three kinds of sources you\'d use.', answer: 'One possible question: "How much does Linux\'s transparent huge pages feature cut TLB misses and run time for a memory-heavy workload, and how much memory does it waste in exchange?" (Other good ones: "How does memory ballooning in KVM affect the performance of a database VM?" or "How do Linux and Windows differ in how they choose pages to evict?")<br>Sources: (1) peer-reviewed papers from SOSP, OSDI, USENIX ATC or EuroSys, found through Google Scholar or the ACM Digital Library; (2) official documentation like the Linux kernel\'s admin guide or Microsoft Learn; (3) your own measurements (<code>perf</code> counters for TLB misses, <code>/usr/bin/time -v</code> for page faults), with the textbook for background.' },
    { id: 'ch15-p6', level: 'Medium', prompt: 'In Worked example 15.2, give two reasons the experiment reports the median of five runs instead of just one run. Then name one more limitation of the experiment.', answer: 'Why use the median of several runs: (1) timings bounce around from run to run because of other activity on the machine, caching and interrupts, so any one run might not be representative; (2) the median ignores a single outlier (like run 3\'s 132.6 μs), so you get a more typical value than the mean would give you.<br>Other limitations: it ran on a cloud VM, so hypervisor overhead could shift the numbers; the child process and the thread didn\'t do any work, so this only measures the cost of creating and tearing down; it was just one machine and one kernel version; and the timer overhead is included in every iteration.' },
    { id: 'ch15-p7', level: 'Medium', prompt: 'Design a small experiment comparing FIFO and LRU page replacement. State the question, what you\'d vary, what you\'d measure, and what you\'d expect to see.', answer: '<b>Question:</b> how many fewer page faults does LRU get compared with FIFO, and does the gap depend on how much memory there is?<br><b>Vary:</b> the number of frames (say 2, 4, 8, 16, 32) and the workload (a random reference string vs one with strong locality, like a recorded trace or a loop over an array).<br><b>Measure:</b> the page-fault count or rate for each policy at each frame count (using a page-replacement simulator, like OSTEP\'s <code>paging-policy.py</code> or one you write).<br><b>Expect:</b> LRU gets fewer faults on workloads with locality; the gap shrinks as you add frames (eventually everything fits and both only see compulsory faults); on a random workload the two come out about the same; FIFO might show Belady\'s anomaly on some strings, but LRU never will (it\'s a stack algorithm).' },
    { id: 'ch15-p8', level: 'Exam', prompt: 'Compare how Linux and Windows keep low-priority work from starving, and connect each one to the textbook scheduling techniques.', answer: '<b>Linux</b> (CFS/EEVDF) avoids starvation by design, because it uses proportional-share scheduling. Any runnable task\'s virtual runtime falls behind while it waits, so it\'s bound to become the smallest and get picked. Low-priority tasks get a smaller share, but never zero. (The real-time classes <em>can</em> starve normal tasks, so by default Linux caps real-time tasks at 95% of each second.)<br><b>Windows</b> uses strict preemptive priority, and on its own that can starve low-priority threads. To stop that, a background "balance set manager" looks for ready threads that haven\'t run in about 4 seconds and boosts them to priority 15 for a quantum. That\'s <b>aging</b>, done periodically.<br>In textbook terms: Linux looks like fair-share/stride scheduling, and Windows is priority scheduling with aging, plus MLFQ-style boosts for I/O-bound threads.' },
  ],
};
