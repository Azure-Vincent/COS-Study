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
  summary: 'How Linux, Windows, Android and macOS actually implement the textbook ideas, and a step-by-step method for an OS research project with a small real experiment.',
  bigIdea: `<p>Everything so far has been the theory of operating systems. Real OSes such as Linux and Windows make specific, sometimes surprising choices, and the course's case studies ask you to connect the textbook ideas to them. The research project asks you to do what OS researchers do: <b>ask a precise question, find what's already known, maybe measure something, and explain it clearly</b>.</p>
<p>This chapter gives you a short tour of real systems (Linux's fair-share scheduler, Windows's 32-level priorities, Android's sandboxing) and a step-by-step method for the project, including a complete small experiment.</p>`,
  objectives: [
    'Describe Linux\'s structure, task model (clone), CFS/EEVDF scheduling, memory management and synchronization primitives.',
    'Compute CPU shares and vruntime growth from nice-value weights, and explain why CFS needs no aging.',
    'Describe Windows\'s 32-level preemptive priority scheduling, priority boosts and working-set memory management, and contrast them with Linux and the textbook.',
    'Turn a broad topic into a focused research question, find appropriate sources and read papers with the three-pass method.',
    'Design and interpret a small OS experiment (repeated runs, median, stated machine, limitations).',
  ],
  sections: [
    {
      id: 'ch15-linux',
      number: '15.1',
      title: 'Case study: Linux',
      blocks: [
        { type: 'definitions', title: 'Linux at a glance', items: [
          { term: 'Monolithic kernel with loadable modules', html: 'File systems, drivers, scheduler and networking all run in kernel mode in one address space. The kernel can load <b>kernel modules</b> at run time, such as a driver for a new device, without rebooting.' },
          { term: 'Task (Linux)', html: 'The kernel calls both processes and threads <b>tasks</b>. <code>fork</code> and <code>pthread_create</code> both use the <code>clone()</code> system call. The flags decide what\'s shared: a thread shares the address space, open files and signal handlers, while a forked process gets copies (copy-on-write).' },
          { term: 'CFS (Completely Fair Scheduler)', html: 'Linux 2.6.23, 2007. Aimed to give each task a fair share of the CPU. It tracked each task\'s <b>virtual runtime</b> (vruntime: CPU time used, weighted by priority) and always ran the task with the <b>smallest vruntime</b>, kept in a red-black tree (a balanced search tree, so finding the minimum and reinserting are O(log n)).' },
          { term: 'EEVDF', html: 'Earliest Eligible Virtual Deadline First: the default since Linux 6.6 (2023). It keeps the same weighted fairness idea but also gives each task a <b>virtual deadline</b>, which improves latency for short, interactive tasks.' },
          { term: 'Nice value', html: 'Linux priority for normal tasks, from <b>−20 (highest)</b> to <b>+19 (lowest)</b>. Lower nice = higher priority = larger weight.' },
          { term: 'SCHED_FIFO / SCHED_RR', html: 'Separate real-time scheduling classes that always beat normal tasks: the FCFS and Round Robin policies, applied to real-time priorities.' },
          { term: 'Linux memory management', html: 'Demand paging with 4-level (or 5-level) page tables; a <b>page cache</b> that keeps file data in otherwise-free RAM; LRU approximation using <b>active/inactive page lists</b> (plus the multi-generational LRU added in 6.1). When memory truly runs out, the <b>OOM killer</b> picks a process to kill.' },
          { term: 'RCU (read-copy-update)', html: 'A kernel synchronization technique that lets readers proceed with <b>no locks at all</b>: writers make a new copy, publish it with one pointer update, and free the old version only after all pre-existing readers are done. The kernel also uses spinlocks and mutexes.' },
          { term: 'Futex', html: '"Fast userspace mutex": the base of user-level locks. Acquiring an uncontended lock is a single atomic instruction in user space; a system call is made <b>only when there\'s actually contention</b> (to sleep or to wake a waiter).' },
          { term: 'VFS (virtual file system)', html: 'A layer that gives one interface (<code>open</code>, <code>read</code>, …) over many file systems: ext4 (the common default, with journaling), XFS, Btrfs and others.' },
        ] },
        { type: 'note', title: 'How CFS is still "priority" scheduling', html: 'CFS does not pick the highest-priority task. It picks the task that is most <em>behind</em> its fair share. Priority enters only through the <b>weight</b>: a heavy (high-priority) task\'s vruntime grows slowly, so it stays "behind" longer and is picked more often. The result is that CPU time is divided in proportion to weight.' },
        { type: 'example', title: 'Worked example 15.1 — How CFS shares the CPU by weight', intro: 'Linux turns each nice value into a weight: nice 0 → 1024, nice 5 → 335, nice −5 → 3121. Virtual runtime grows more slowly for heavier (higher-priority) tasks:<br><b>vruntime increase = actual run time × (1024 / weight)</b>', steps: [
          'Task A (nice 0) runs 10 ms: its vruntime grows by 10 × 1024/1024 = <b>10 ms</b>.',
          'Task B (nice 5) runs 10 ms: its vruntime grows by 10 × 1024/335 ≈ <b>30.6 ms</b>.',
          'Because the scheduler always picks the smallest vruntime, B falls behind and gets picked less often. Over time, each task\'s CPU share is its weight divided by the total weight: A gets 1024 / (1024 + 335) ≈ <b>75.3%</b> and B gets ≈ <b>24.7%</b>.',
        ], conclusion: 'This is <b>proportional-share</b> scheduling, not strict priority. A low-priority task still runs and never starves, which is how CFS avoids the starvation problem without aging.' },
        { type: 'reveal', prompt: 'Why does a task that has been waiting a long time eventually get picked by CFS, even if it has a low weight?', answer: 'While it waits, its vruntime does not grow, but the running tasks\' vruntimes do. Sooner or later every running task\'s vruntime passes the waiting task\'s, making it the smallest in the tree, so it is picked. A small weight only makes its vruntime grow faster once it runs, so it gets shorter turns; it never gets zero.' },
        { type: 'check', question: 'Task A has nice 0 (weight 1024) and task B has nice −5 (weight 3121). Each runs for 10 ms. Whose vruntime grows more?', choices: [
          { text: 'A\'s: it grows by 10 ms, while B\'s grows by about 3.3 ms.', correct: true, why: 'Growth = run time × 1024 / weight. A: 10 × 1024/1024 = 10 ms. B: 10 × 1024/3121 ≈ 3.28 ms. B\'s virtual clock runs slower, so it is picked more often.' },
          { text: 'B\'s: higher priority tasks accumulate vruntime faster.', correct: false, why: 'The opposite: a larger weight divides the increase, so high-priority tasks accumulate vruntime more slowly.' },
          { text: 'Both grow by 10 ms; weights only affect real-time tasks.', correct: false, why: 'Weights are exactly how nice values affect normal (CFS/EEVDF) tasks. Real-time classes use fixed priorities instead.' },
          { text: 'Neither: vruntime only grows while a task is waiting.', correct: false, why: 'vruntime grows while a task <em>runs</em>; that is what makes running tasks fall behind waiting ones.' },
        ] },
      ],
    },
    {
      id: 'ch15-windows',
      number: '15.2',
      title: 'Case study: Windows',
      blocks: [
        { type: 'definitions', title: 'Windows at a glance', items: [
          { term: 'Hybrid kernel (Windows NT)', html: 'The Windows NT family uses a layered, hybrid design: a microkernel-like core plus an "executive" of services (memory manager, I/O manager, object manager), most of which run in kernel mode for speed.' },
          { term: 'Windows scheduling', html: 'The <b>thread</b> is the unit of scheduling. It\'s preemptive priority scheduling with <b>32 levels</b>: <b>16–31 are real-time</b> (fixed) priorities and <b>1–15 are variable</b> priorities (0 is reserved for a system thread that zeroes free pages). Within a level, threads take turns in round-robin with a quantum.' },
          { term: 'Priority boost', html: 'Variable-priority threads get temporary priority boosts, for example after an I/O completes or when their window is in the foreground, so interactive programs feel responsive. The boost decays by one level each time the thread uses a full quantum, back down to its base priority.' },
          { term: 'Windows memory management', html: 'Demand paging with <b>clustering</b> (on a fault, it also loads nearby pages) and a <b>working set</b> per process. The memory manager trims working sets when free memory runs low.' },
          { term: 'NTFS', html: 'The Windows file system, with journaling, access-control lists and compression.' },
        ] },
        { type: 'keyIdea', title: 'Watch the priority direction', html: 'In Windows, <b>higher numbers mean higher priority</b>: the opposite of the textbook convention used in this guide (lower number = higher priority). A thread at 24 beats one at 8.' },
        { type: 'note', title: 'Why boost after I/O?', html: 'A thread that just finished waiting for the keyboard or disk is probably interactive or I/O-bound: it will run briefly and block again. Running it right away makes the program feel responsive and keeps the I/O device busy, at little cost to CPU-bound threads. This is the same reasoning MLFQ uses to favor jobs that give up the CPU early. The real-time range is never boosted, because real-time priorities must stay predictable.' },
        { type: 'check', question: 'A Windows thread at priority 10 and another at priority 6 are both ready. Which runs?', choices: [
          { text: 'The priority-6 thread, because lower numbers mean higher priority.', correct: false, why: 'That is the textbook (and this guide\'s) convention, but Windows runs the other way.' },
          { text: 'The priority-10 thread, because in Windows higher numbers mean higher priority.', correct: true, why: 'Windows uses 0–31 with 31 the highest. The scheduler always runs the highest-numbered ready thread.' },
          { text: 'They alternate in round-robin.', correct: false, why: 'Round-robin applies only among threads at the <em>same</em> level.' },
          { text: 'Whichever has the smaller virtual runtime.', correct: false, why: 'That is Linux CFS. Windows uses strict preemptive priority.' },
        ] },
      ],
    },
    {
      id: 'ch15-other',
      number: '15.3',
      title: 'Mobile and other systems (brief)',
      blocks: [
        { type: 'list', ordered: false, items: [
          '<b>Android</b> runs on a modified Linux kernel. Each app runs in its own process under its <b>own user ID</b>, which reuses UNIX protection for sandboxing: one app cannot read another app\'s files, because they belong to a different user. Memory is tight, so a <b>low-memory killer</b> ends background apps by importance. Phones also use <b>energy-aware scheduling</b>, which places tasks on big or small (fast or power-saving) cores.',
          '<b>macOS and iOS</b> use the <b>XNU</b> kernel: a hybrid of the Mach microkernel and BSD UNIX.',
        ] },
        { type: 'table', caption: 'The textbook vs Linux vs Windows', headers: ['Concept', 'Textbook', 'Linux', 'Windows'], rows: [
          ['Unit of scheduling', 'Process or thread', 'Task (both processes and threads)', 'Thread'],
          ['Scheduling policy', 'Priority, RR, MLFQ…', 'Weighted fair share (CFS, now EEVDF) plus real-time FIFO/RR', 'Preemptive priority, 32 levels, RR within a level, boosts'],
          ['Priority direction', 'Lower number = higher priority (this guide)', 'Lower nice = higher priority', 'Higher number = higher priority'],
          ['Page replacement', 'LRU approximation (clock)', 'Active/inactive lists, multi-generational LRU', 'Working-set trimming'],
          ['Kernel structure', 'Monolithic, layered, microkernel', 'Monolithic plus loadable modules', 'Hybrid'],
        ] },
        { type: 'check', question: 'How does Android stop one app from reading another app\'s private files?', choices: [
          { text: 'Each app runs in a separate virtual machine with its own kernel.', correct: false, why: 'Android apps share one (modified Linux) kernel; there is no per-app guest kernel.' },
          { text: 'The low-memory killer ends any app that tries.', correct: false, why: 'The low-memory killer reclaims memory by ending background apps; it is not a protection mechanism.' },
          { text: 'Each app runs under its own UNIX user ID, so ordinary file permissions keep them apart.', correct: true, why: 'Android reuses classic UNIX protection: files owned by one app\'s user ID are not readable by another\'s.' },
          { text: 'Energy-aware scheduling puts them on different cores.', correct: false, why: 'Core placement is about performance and battery, not about who may read which file.' },
        ] },
      ],
    },
    {
      id: 'ch15-research',
      number: '15.4',
      title: 'How to do an OS research project',
      blocks: [
        { type: 'keyIdea', title: 'The research-project method, step by step', html: `<ol>
<li><b>Pick a narrow topic.</b> "Operating systems in the cloud" is too broad. "How memory ballooning affects application performance in KVM" is a project.</li>
<li><b>Turn it into a question you can answer:</b> "How does X compare with Y on Z?" or "Why does system S choose design D, and what does it cost?"</li>
<li><b>Find sources.</b> Use Google Scholar, the ACM Digital Library and IEEE Xplore (FAU's library gives you access). The top OS conferences are <b>SOSP, OSDI, USENIX ATC and EuroSys</b>. USENIX papers are free to read. Official documentation (the Linux kernel docs, Microsoft Learn) counts for how real systems work.</li>
<li><b>Read papers efficiently with the three-pass method</b> (S. Keshav, "How to Read a Paper"): (1) 5–10 minutes on the title, abstract, headings and conclusion to decide whether it's relevant; (2) about an hour on the figures and main ideas, skipping proofs; (3) only for your 2–3 key papers, a deep read in which you could re-derive the work.</li>
<li><b>Take source notes as you read:</b> the citation, the main claim, the evidence, and one sentence on how it relates to your question.</li>
<li><b>Measure something if you can.</b> Even a small experiment makes a project stand out (Worked example 15.2).</li>
<li><b>Write with a standard structure:</b> abstract, introduction (question and why it matters), background, approach or experiments, results, discussion (limitations), conclusion, references.</li>
<li><b>Cite everything</b> in the style your instructor requires (IEEE style is common in computing). Follow the syllabus policy on AI tools. Write in your own words and quote directly only when the exact wording matters.</li>
<li><b>Check the rubric item by item</b> before you submit.</li>
</ol>` },
        { type: 'reveal', prompt: 'Turn the broad topic "file systems and SSDs" into a question you could actually answer.', answer: 'For example: "How much does enabling TRIM change sustained write throughput on ext4 after the SSD is filled once, and why?" It names a system (ext4), a mechanism (TRIM), a metric (sustained write throughput) and a condition (after the drive has been filled), so you know what to read and what to measure.' },
        { type: 'example', title: 'Worked example 15.2 — A small experiment: how much cheaper is a thread than a process?', intro: '<b>Question.</b> Threads are said to be cheaper to create than processes. By how much, on a real Linux machine?<br><b>Method.</b> Create and finish 2,000 processes (<code>fork</code> + <code>waitpid</code>), then 2,000 threads (<code>pthread_create</code> + <code>pthread_join</code>), and time each loop with a monotonic clock (one that never jumps backwards when the system clock is adjusted).', steps: [
          'Write the timing program (listing below). Each loop creates and finishes one process or thread per iteration, so the per-iteration time measures creation plus teardown.',
          'Compile with <code>gcc -Wall -O2 -pthread create_cost.c -o create_cost</code>.',
          'Run it five times on a Linux cloud virtual machine and record each run (table below). Your numbers will differ by machine.',
          '<b>Analysis.</b> Using the medians, creating a process cost about 3× as much as creating a thread (123.0 / 40.0 ≈ 3.1).',
          '<b>Why?</b> <code>fork</code> must build a new address space: copy the parent\'s page tables and mark every page copy-on-write, create a new PCB, and later tear it all down. A thread shares the existing address space and needs only a new stack and a small task structure.',
        ], conclusion: 'Good research habits shown: repeat the runs and report the <b>median</b>, which resists outliers; state the machine; explain the result with OS concepts. A good limitation to mention: on a VM, hypervisor overhead may inflate both numbers.' },
        { type: 'code', language: 'c', code: createCostCode, output: createCostOutput, caption: 'create_cost.c. The output shown is run 2 from the table below.' },
        { type: 'table', caption: 'Results from five runs on a Linux cloud virtual machine', headers: ['Run', '1', '2', '3', '4', '5', 'Median'], rows: [
          ['fork + wait (μs)', '117.8', '123.2', '132.6', '120.2', '123.0', '<b>123.0</b>'],
          ['thread create + join (μs)', '36.6', '40.0', '39.3', '41.0', '40.9', '<b>40.0</b>'],
        ] },
        { type: 'check', question: 'In the table, run 3 of <code>fork</code> took 132.6 μs. Why report the median (123.0) rather than the mean?', choices: [
          { text: 'The median is always larger, so it is the safer estimate.', correct: false, why: 'Here the median (123.0) is actually smaller than the mean (123.36). Being "larger" is not the point.' },
          { text: 'The median ignores a single outlier such as 132.6, giving a more typical value.', correct: true, why: 'One slow run (caused by other activity, caching or interrupts) pulls the mean up but barely moves the median.' },
          { text: 'The mean cannot be computed for timing data.', correct: false, why: 'It can; it is just more sensitive to outliers.' },
          { text: 'Because only the median removes hypervisor overhead.', correct: false, why: 'No statistic removes a systematic overhead that affects every run; that remains a limitation of the experiment.' },
        ] },
        { type: 'heading', text: 'Topic ideas for a COP 4610 research project' },
        { type: 'list', ordered: true, items: [
          'Linux\'s switch from CFS to EEVDF: what problem did it solve?',
          'Containers vs virtual machines: start-up time, memory use and isolation, measured with Docker and a VM.',
          'Page-replacement policies on real workloads: compare FIFO, LRU and clock with a simulator and a recorded memory trace.',
          'How SSDs changed file systems and I/O scheduling (wear leveling, TRIM, the end of seek optimization).',
          'Rust in the Linux kernel: memory-safety goals and the trade-offs.',
          'Serverless cold starts: why they happen and how providers reduce them.',
          'Real-time operating systems (such as FreeRTOS) vs general-purpose ones: how their scheduling guarantees differ.',
          'Meltdown and Spectre (2018): how CPU speculation broke the user/kernel boundary, and what OSes changed (kernel page-table isolation).',
          'Energy-aware scheduling on phones with big and small cores.',
          'Deadlock handling in real databases versus the textbook strategies.',
        ] },
        { type: 'widget', name: 'pageReplacement', props: { algorithm: 'FIFO', frames: 3, refs: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5] }, caption: 'A miniature version of topic 3. With FIFO and 3 frames this string gives 9 faults; switch to 4 frames and FIFO gives 10 (Belady\'s anomaly). Then switch to LRU and CLOCK and vary the frame count: that is the "what you vary / what you measure" table of a real experiment.' },
        { type: 'mistakes', title: 'Common mistakes in case studies and research projects', items: [
          'Choosing a topic too broad to cover well. Narrow it until you can state one clear question.',
          'Summarizing sources one after another ("Paper A says…, Paper B says…") instead of organizing by idea and comparing them.',
          'Reporting a single measurement. Repeat runs and report a median or mean with the spread.',
          'Applying textbook conventions blindly. Windows priority numbers run the opposite way from the textbook, and Linux\'s normal scheduler is fair-share, not strict priority.',
          'Citing outdated facts. Linux\'s default scheduler changed in 2023, so check the date of your sources.',
        ] },
      ],
    },
  ],
  checkYourself: [
    { q: 'What does Linux\'s CFS/EEVDF use to decide which task runs next, and how do nice values affect it?', a: 'Weighted virtual runtime: the scheduler favors the task that has had the least weighted CPU time (CFS: smallest vruntime; EEVDF adds a virtual deadline). A lower nice value means a larger weight, so vruntime grows more slowly and the task gets a bigger share.' },
    { q: 'How many priority levels does Windows have, and which range is real-time?', a: '32 levels (0–31). 16–31 are real-time; 1–15 are variable; 0 is reserved for the zero-page thread.' },
    { q: 'Which system call underlies both <code>fork</code> and <code>pthread_create</code> on Linux?', a: '<code>clone()</code>.' },
    { q: 'Describe the three passes of the three-pass reading method.', a: 'Pass 1: a quick skim of the title, abstract, headings and conclusion (5–10 minutes) to decide whether it\'s relevant. Pass 2: read the main ideas and figures carefully, skipping proofs (about an hour). Pass 3: a deep read to fully understand and be able to re-derive the work, only for your key papers.' },
  ],
  quiz: [
    { id: 'ch15-q1', question: 'Two nice-0 tasks (weight 1024 each) and one nice-5 task (weight 335) are always runnable under CFS. Roughly what share of the CPU does the nice-5 task get?', choices: [
      { text: 'About 33%', correct: false, why: 'That would be an equal three-way split, ignoring weights.' },
      { text: 'About 14%', correct: true, why: 'Share = weight / total weight = 335 / (1024 + 1024 + 335) = 335 / 2383 ≈ 14.1%.' },
      { text: 'About 25%', correct: false, why: 'That is roughly B\'s share against a <em>single</em> nice-0 task (24.7%). With two heavy tasks it is smaller.' },
      { text: '0%: it starves while nice-0 tasks are runnable', correct: false, why: 'CFS is proportional-share, not strict priority. Low-weight tasks get a smaller share, never zero.' },
    ] },
    { id: 'ch15-q2', question: 'Why does CFS not need aging to prevent starvation?', choices: [
      { text: 'Because it runs real-time tasks first.', correct: false, why: 'Real-time classes beating normal tasks is a source of possible starvation, not a cure.' },
      { text: 'Because nice values are reset to 0 every second.', correct: false, why: 'Nice values are not reset. Fairness comes from vruntime, not from changing priorities.' },
      { text: 'Because a waiting task\'s vruntime stays put while others\' grow, so it eventually becomes the smallest and is picked.', correct: true, why: 'Picking the smallest vruntime guarantees every runnable task is reached. Weights change only how large each task\'s share is.' },
      { text: 'Because it uses a red-black tree.', correct: false, why: 'The tree is just an efficient way to find the minimum vruntime; the no-starvation property comes from the "pick the smallest vruntime" rule.' },
    ] },
    { id: 'ch15-q3', question: 'A Linux program calls <code>clone()</code> with <code>CLONE_VM</code>, <code>CLONE_FILES</code>, <code>CLONE_SIGHAND</code> and <code>CLONE_THREAD</code>. What has it created?', choices: [
      { text: 'A new thread in the same process', correct: true, why: 'Sharing the address space, open-file table and signal handlers, in the same thread group, is exactly what <code>pthread_create</code> asks for.' },
      { text: 'A new process with a copy-on-write address space', correct: false, why: 'That is <code>fork</code>, which passes none of the sharing flags.' },
      { text: 'A container', correct: false, why: 'Containers come from namespace flags (new PID, mount, network namespaces) and cgroups, not from sharing the address space.' },
      { text: 'A kernel module', correct: false, why: 'Modules are loaded into the kernel with a different mechanism; <code>clone()</code> creates tasks.' },
    ] },
    { id: 'ch15-q4', question: 'Why are futex-based locks fast when there is no contention?', choices: [
      { text: 'They disable interrupts while the lock is held.', correct: false, why: 'User programs cannot disable interrupts, and futexes do not need to.' },
      { text: 'They spin forever in the kernel.', correct: false, why: 'Futexes avoid the kernel in the common case; when contended they sleep, not spin forever.' },
      { text: 'They let readers proceed with no locks at all.', correct: false, why: 'That describes RCU, a different kernel technique.' },
      { text: 'Acquiring a free lock is an atomic instruction in user space; a system call happens only to sleep or wake under contention.', correct: true, why: 'Avoiding the user/kernel crossing in the uncontended case is the whole point of a futex.' },
    ] },
    { id: 'ch15-q5', question: 'A Windows thread at real-time priority 24 finishes an I/O. What happens to its priority?', choices: [
      { text: 'It is boosted to 31 for one quantum.', correct: false, why: 'Boosts apply only to variable priorities (1–15). Real-time priorities are fixed.' },
      { text: 'Nothing: real-time priorities (16–31) are fixed and never boosted.', correct: true, why: 'Real-time threads must behave predictably, so Windows does not change their priority.' },
      { text: 'It drops to 15.', correct: false, why: 'Nothing lowers a real-time thread\'s priority on I/O completion.' },
      { text: 'It is demoted one level each quantum until it reaches 1.', correct: false, why: 'Decay applies to boosted variable-priority threads and stops at their base priority, not at 1.' },
    ] },
    { id: 'ch15-q6', question: 'Windows uses strict preemptive priority. How does it keep low-priority ready threads from starving?', choices: [
      { text: 'It gives every thread a share proportional to its weight.', correct: false, why: 'That is Linux\'s fair-share approach, not Windows.' },
      { text: 'It lowers the priority of the highest thread every quantum.', correct: false, why: 'Boost decay returns boosted threads to their base; it does not push threads below base.' },
      { text: 'A balance set manager finds ready threads that have not run for about 4 seconds and boosts them to priority 15 for a quantum.', correct: true, why: 'That is aging, applied periodically: waiting long enough raises priority temporarily.' },
      { text: 'It uses the OOM killer to end CPU hogs.', correct: false, why: 'The OOM killer is a Linux memory mechanism and has nothing to do with scheduling.' },
    ] },
    { id: 'ch15-q7', question: 'What is the main purpose of Linux\'s page cache?', choices: [
      { text: 'To keep file data in otherwise-free RAM so repeated reads avoid the disk.', correct: true, why: 'Free memory would be wasted; caching file data there turns many disk reads into memory reads, and the cache shrinks when processes need the RAM.' },
      { text: 'To store page tables for every process.', correct: false, why: 'Page tables are kernel memory structures, not the page cache.' },
      { text: 'To hold pages of killed processes.', correct: false, why: 'A killed process\'s private memory is simply freed.' },
      { text: 'To cache TLB entries in RAM.', correct: false, why: 'The TLB is a hardware cache of translations; the page cache holds file contents.' },
    ] },
    { id: 'ch15-q8', question: 'In Worked example 15.2, why is <code>fork</code> + <code>waitpid</code> about 3× slower than <code>pthread_create</code> + <code>pthread_join</code>?', choices: [
      { text: 'Because <code>fork</code> copies all of the parent\'s memory immediately.', correct: false, why: 'Linux uses copy-on-write: page contents are not copied at fork time. The cost is in copying page tables and marking pages read-only.' },
      { text: 'Because threads do not need a stack.', correct: false, why: 'Every thread needs its own stack; that is part of its (small) creation cost.' },
      { text: 'Because <code>pthread_create</code> does not make a system call.', correct: false, why: 'It does: it calls <code>clone()</code>. The difference is how much state the kernel must build.' },
      { text: 'Because <code>fork</code> builds a new address space (copies page tables, marks pages copy-on-write, new PCB) and later tears it down.', correct: true, why: 'A thread shares the existing address space and needs only a new stack and a small task structure.' },
    ] },
    { id: 'ch15-q9', question: 'What does EEVDF add to CFS\'s weighted-fairness idea?', choices: [
      { text: 'Strict priority levels like Windows.', correct: false, why: 'EEVDF keeps proportional-share fairness; it does not switch to strict priorities.' },
      { text: 'A virtual deadline per task, improving latency for short, interactive tasks.', correct: true, why: 'Among eligible tasks it runs the one with the earliest virtual deadline, so short tasks get the CPU sooner while long-run shares remain weight-proportional.' },
      { text: 'Aging that boosts tasks after 4 seconds.', correct: false, why: 'That is Windows\'s balance set manager.' },
      { text: 'A second red-black tree for real-time tasks.', correct: false, why: 'Real-time tasks are handled by the separate SCHED_FIFO/SCHED_RR classes, unchanged.' },
    ] },
    { id: 'ch15-q10', question: 'Task A (nice −5, weight 3121) runs for 9 ms. How much does its vruntime grow?', choices: [
      { text: 'About 2.95 ms', correct: true, why: '9 × 1024 / 3121 ≈ 2.95 ms. A heavy task\'s virtual clock runs about 3× slower than real time.' },
      { text: '9 ms', correct: false, why: 'That would be a nice-0 task (weight 1024).' },
      { text: 'About 27.4 ms', correct: false, why: 'That multiplies by 3121/1024 instead of dividing: higher weight must make vruntime grow <em>more slowly</em>.' },
      { text: 'About 27.5 ms', correct: false, why: 'That is 9 × 1024/335, the growth for a nice-5 task.' },
    ] },
    { id: 'ch15-q11', question: 'Which is the best research question for an OS project?', choices: [
      { text: '"Operating systems in the cloud."', correct: false, why: 'That is a broad topic, not a question; you could not tell when you had answered it.' },
      { text: '"Is Linux better than Windows?"', correct: false, why: '"Better" at what, measured how? Without a metric and a mechanism it cannot be answered.' },
      { text: '"How does memory ballooning in KVM affect the throughput of a database VM as the balloon grows?"', correct: true, why: 'It names a system, a mechanism, a workload and a metric, so it says what to read and what to measure.' },
      { text: '"A history of every scheduler ever written."', correct: false, why: 'Far too broad to cover well, and it is a summary, not a question.' },
    ] },
    { id: 'ch15-q12', question: 'Android runs each app under its own Linux user ID. Which classic OS concept is being reused?', choices: [
      { text: 'Demand paging', correct: false, why: 'Paging is about memory, not who may access which files.' },
      { text: 'UNIX protection (file ownership and permissions) as a sandbox', correct: true, why: 'Each app\'s files belong to its own user, so ordinary permission checks keep apps from reading each other\'s data.' },
      { text: 'Round-robin scheduling', correct: false, why: 'Scheduling decides who runs, not who can read files.' },
      { text: 'Copy-on-write', correct: false, why: 'COW is a memory-sharing optimization, not an access-control mechanism.' },
    ] },
  ],
  practice: [
    { id: 'ch15-p1', level: 'Easy', prompt: 'Three CFS tasks have vruntimes of 10 ms, 25 ms and 14 ms. Which runs next, and why?', answer: 'The task with vruntime <b>10 ms</b>. CFS always picks the smallest vruntime: the task that has received the least weighted CPU time so far, and so is "furthest behind" its fair share.' },
    { id: 'ch15-p2', level: 'Medium', prompt: 'Task A has nice −5 (weight 3121) and task B has nice 0 (weight 1024). Both are always runnable. What share of the CPU does each get? If each runs 6 ms, how much does each one\'s vruntime grow?', answer: 'Shares: A = 3121 / (3121 + 1024) = 3121 / 4145 ≈ <b>75.3%</b>; B ≈ <b>24.7%</b>.<br>Vruntime growth for 6 ms of running: A: 6 × 1024 / 3121 ≈ <b>1.97 ms</b>; B: 6 × 1024 / 1024 = <b>6 ms</b>. A\'s virtual clock runs about 3× slower, so it gets picked about 3× as often.' },
    { id: 'ch15-p3', level: 'Medium', prompt: 'A Windows thread in the normal class has base priority 8. It finishes waiting for keyboard input. What usually happens to its priority, and why does Windows do this? Would a thread at priority 24 get the same treatment?', answer: 'It gets a <b>temporary priority boost above 8</b> when the I/O completes. The boost then decays by one level each time the thread uses a full quantum, back down to its base of 8. Windows does this so interactive threads, which mostly wait for input, respond quickly when input arrives, much as MLFQ favors I/O-bound jobs. A thread at 24 is in the real-time range, and real-time priorities are fixed: <b>no boost</b>.' },
    { id: 'ch15-p4', level: 'Medium', prompt: 'Explain why Linux can use one system call for both processes and threads. What differs between the two calls?', answer: 'Inside the kernel, a process and a thread are the same kind of object (a <b>task</b>). The only question is how much the new task shares with its creator, which <code>clone()</code>\'s flags control. <code>pthread_create</code> passes flags such as <code>CLONE_VM</code> (share the address space), <code>CLONE_FILES</code> (share the open-file table), <code>CLONE_SIGHAND</code> and <code>CLONE_THREAD</code>. <code>fork</code> passes none of the sharing flags, so the child gets its own (copy-on-write) address space and a copy of the file table.' },
    { id: 'ch15-p5', level: 'Medium', prompt: 'Turn the broad topic "virtual memory in modern systems" into a focused research question, and list three kinds of sources you\'d use.', answer: 'Example question: "How much does Linux\'s transparent huge pages feature reduce TLB misses and run time for a memory-intensive workload, and what does it cost in memory waste?" (Other good ones: "How does memory ballooning in KVM affect the performance of a database VM?" or "How do Linux and Windows differ in choosing pages to evict?")<br>Sources: (1) peer-reviewed papers from SOSP, OSDI, USENIX ATC or EuroSys via Google Scholar or the ACM Digital Library; (2) official documentation such as the Linux kernel\'s admin guide or Microsoft Learn; (3) your own measurements (<code>perf</code> counters for TLB misses, <code>/usr/bin/time -v</code> for page faults), and the textbook for background.' },
    { id: 'ch15-p6', level: 'Medium', prompt: 'In Worked example 15.2, give two reasons the experiment reports the median of five runs rather than a single run. Name one more limitation of the experiment.', answer: 'Reasons for the median of several runs: (1) timings vary from run to run because of other activity on the machine, caching and interrupts, so one run might be unrepresentative; (2) the median ignores a single outlier (such as run 3\'s 132.6 μs), giving a more typical value than the mean.<br>Other limitations: it ran on a cloud VM, so hypervisor overhead may change the numbers; the child process and the thread did no work, so the result measures only creation and teardown cost; it was only one machine and one kernel version; and timer overhead is included in each iteration.' },
    { id: 'ch15-p7', level: 'Medium', prompt: 'Design a small experiment comparing FIFO and LRU page replacement. State the question, what you\'d vary, what you\'d measure, and what result you\'d expect.', answer: '<b>Question:</b> how much does LRU reduce page faults compared with FIFO, and does the gap depend on memory size?<br><b>Vary:</b> the number of frames (for example 2, 4, 8, 16, 32) and the workload (a random reference string vs one with strong locality, such as a recorded trace or a loop over an array).<br><b>Measure:</b> the page-fault count or rate for each policy at each frame count (with a page-replacement simulator, such as OSTEP\'s <code>paging-policy.py</code> or your own).<br><b>Expect:</b> LRU has fewer faults on workloads with locality; the gap shrinks as frames grow (eventually everything fits and both see only compulsory faults); on a random workload the two are similar; FIFO may show Belady\'s anomaly on some strings, but LRU never will (it\'s a stack algorithm).' },
    { id: 'ch15-p8', level: 'Exam', prompt: 'Compare how Linux and Windows avoid starvation of low-priority work, and relate each to the textbook scheduling techniques.', answer: '<b>Linux</b> (CFS/EEVDF) avoids starvation by design with proportional-share scheduling. Every runnable task\'s virtual runtime falls behind while it waits, so it inevitably becomes the smallest and gets picked. Low-priority tasks get a smaller share, never zero. (The real-time classes can starve normal tasks, so Linux by default caps real-time tasks at 95% of each second.)<br><b>Windows</b> uses strict preemptive priority, which by itself can starve low-priority threads. To prevent that, a background "balance set manager" looks for ready threads that haven\'t run for about 4 seconds and boosts them to priority 15 for a quantum. That is <b>aging</b>, applied periodically.<br>In textbook terms: Linux resembles fair-share/stride scheduling, while Windows is priority scheduling with aging plus MLFQ-like boosts for I/O-bound threads.' },
  ],
};
