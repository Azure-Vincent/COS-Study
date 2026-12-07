export default {
  id: 'ch02',
  number: 2,
  slug: 'foundations',
  title: 'Foundations from zero',
  unit: 'Foundations',
  summary: 'The parts of a computer, the fetch–execute cycle, what an OS is, kernel vs user mode, system calls, interrupts and traps, and the kinds of OS.',
  bigIdea: `<p>A computer is a collection of hardware parts that can only do very simple things very fast. An <b>operating system (OS)</b> is the program that manages those parts and gives every other program a simpler, safer view of the machine.</p>
<p>A good analogy is a restaurant: the <b>hardware</b> is the kitchen (stoves, fridges, knives), <b>application programs</b> are the customers' orders, and the <b>OS</b> is the head chef and manager. It decides who gets which stove and when, keeps cooks from colliding, and hides the messy details behind a simple menu.</p>`,
  objectives: [
    'Name the main hardware parts of a computer (CPU, registers, cache, RAM, disk, I/O devices and controllers, bus) and say what each does.',
    'Trace the fetch–decode–execute cycle through a short program, tracking the PC, registers and memory.',
    'Explain the two roles of an OS (resource manager and abstraction provider) and what the kernel is.',
    'Explain kernel mode vs user mode and walk through exactly what happens during a system call.',
    'Distinguish interrupts from traps, and explain how the timer interrupt lets the OS regain control.',
    'Describe the main types of OS (batch, multiprogramming, time-sharing, real-time, ...) and kernel structures (monolithic, layered, microkernel, modules).',
  ],
  sections: [
    {
      id: 'ch02-hardware',
      number: '2.1',
      title: 'What a computer is made of',
      blocks: [
        {
          type: 'p',
          html: `Before we can talk about what an operating system manages, we need a picture of what it is managing. Every computer, from a phone to a server, has the same basic parts: a processor that executes instructions, memory that holds the running programs, persistent storage, and input/output devices. They are all connected by a shared set of wires called a bus.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram grid" data-cols="4">
  <div class="cell accent">CPU<small>ALU + control unit; registers: PC, SP, R0…Rn; cache (L1/L2/L3)</small></div>
  <div class="cell">Main memory<small>RAM: fast, volatile; byte-addressed (address 0, 1, 2, …); holds programs + data</small></div>
  <div class="cell">Disk / SSD<small>slow, persistent storage</small></div>
  <div class="cell">I/O devices<small>keyboard, screen, network; each behind a device controller</small></div>
</div>
<div class="diagram stack">
  <div class="cell muted">System bus (address, data and control lines) connects all four</div>
</div>`,
          caption: 'Figure 2.1 — The basic parts of a computer, connected by a bus.',
        },
        {
          type: 'definitions',
          title: 'Key hardware terms',
          items: [
            { term: 'CPU (central processing unit)', html: `The chip that executes instructions. A <b>core</b> is one independent instruction-executing unit, and a modern CPU has several cores. Inside, the <b>ALU</b> (arithmetic logic unit) does the arithmetic and comparisons, and the <b>control unit</b> fetches and decodes instructions and directs the rest.` },
            { term: 'Register', html: `A tiny, extremely fast storage slot inside the CPU, each holding one value such as a 64-bit number. Two special ones are the <b>program counter (PC)</b>, which holds the address of the next instruction, and the <b>stack pointer (SP)</b>, which holds the address of the top of the current stack.` },
            { term: 'Program counter (PC)', html: `The register holding the address of the next instruction to fetch. Changing the PC is how jumps, function calls and returns work.` },
            { term: 'Stack pointer (SP)', html: `The register holding the address of the top of the current stack (where local variables and return addresses live).` },
            { term: 'Main memory (RAM)', html: `A large array of bytes, each with a numeric address. It is <b>volatile</b>, meaning its contents vanish when the power goes off. A program must be in memory to run.` },
            { term: 'Cache', html: `Small, fast memory between the CPU and RAM that keeps copies of recently used data. Caching is a recurring OS theme: keep a fast copy of things you will probably need again.` },
            { term: 'Disk / SSD (secondary storage)', html: `Large and <b>persistent</b> (it survives power-off) but thousands to millions of times slower than RAM.` },
            { term: 'I/O device', html: `Anything that inputs or outputs data. Each device has a <b>device controller</b> (a small processor with its own registers and buffer), and the OS talks to the controller through a <b>device driver</b> (OS code written for that device).` },
            { term: 'Device driver', html: `OS code written for one kind of device controller. It knows that controller's registers and commands, and presents a uniform interface to the rest of the kernel.` },
            { term: 'Bus', html: `The shared set of wires that carries addresses, data and control signals between the parts.` },
          ],
        },
        {
          type: 'note',
          title: 'Why the speed differences matter',
          html: `The parts form a <b>memory hierarchy</b>: registers are fastest and smallest, then cache, then RAM, then disk, which is the largest and slowest. Because disk is thousands to millions of times slower than RAM, a program that waits for the disk would leave the CPU idle for an enormous number of instruction-times. Much of the OS (switching to another program during I/O, caching file data in RAM, paging) exists to hide these gaps.`,
        },
        {
          type: 'check',
          question: `Why must a program be copied into RAM before it can run, even though it is already stored on the disk?`,
          choices: [
            { text: 'The CPU fetches instructions by memory address; it cannot execute directly from disk.', correct: true, why: `Right. The PC holds a memory address and the fetch step reads from memory. The disk is a device reached through a controller, and it is far too slow to feed the CPU one instruction at a time.` },
            { text: 'Because the disk is volatile and the program could be lost.', correct: false, why: `It is the other way round: the disk is persistent and RAM is volatile.` },
            { text: 'Because the cache only copies data from the disk.', correct: false, why: `The cache sits between the CPU and RAM; it keeps copies of recently used memory contents, not disk contents.` },
          ],
        },
      ],
    },
    {
      id: 'ch02-fetch-execute',
      number: '2.2',
      title: 'The fetch–execute cycle',
      blocks: [
        { type: 'p', html: `A CPU does one thing forever: the <b>fetch–decode–execute cycle</b>.` },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Fetch:</b> read the instruction stored at the address in the PC.`,
            `<b>Decode:</b> figure out what the instruction means (for example, "add register 1 to register 2").`,
            `<b>Execute:</b> do it. This may read or write memory or change registers.`,
            `<b>Advance:</b> set PC to the next instruction (or to a jump target), then repeat.`,
            `<b>Check for interrupts:</b> between instructions, the CPU checks whether a device has signaled it (Section 2.5).`,
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell accent">Fetch<small>instruction at PC</small></div><div class="arrow">→</div>
  <div class="cell">Decode<small>what does it mean?</small></div><div class="arrow">→</div>
  <div class="cell">Execute<small>registers / memory</small></div><div class="arrow">→</div>
  <div class="cell">Advance<small>PC = next or jump target</small></div><div class="arrow">→</div>
  <div class="cell warn">Interrupt pending?<small>if so, jump to handler; then repeat</small></div>
</div>`,
          caption: 'The cycle repeats forever; interrupts are only checked between instructions.',
        },
        {
          type: 'example',
          title: 'Worked example 2.1 — Tracing three instructions',
          intro: `Suppose memory holds this tiny program starting at address 100, and the variable <code>x</code> (value 7) is at address 500.<br><code>100: LOAD R1, [500]&nbsp;&nbsp;; R1 = memory[500]</code><br><code>104: ADD R1, R1, 1&nbsp;&nbsp;&nbsp;; R1 = R1 + 1</code><br><code>108: STORE [500], R1&nbsp;; memory[500] = R1</code>`,
          steps: [
            `<b>Start:</b> PC = 100, R1 = ?, memory[500] = 7. (R1 holds whatever garbage was left in it.)`,
            `<b>Cycle 1:</b> fetch the instruction at 100 (LOAD) and execute it: R1 = memory[500] = 7. PC becomes 104 (each instruction is 4 bytes here).<br>State: PC = 104, R1 = 7, memory[500] = 7.`,
            `<b>Cycle 2:</b> fetch at 104 (ADD), so R1 = 7 + 1 = 8. PC becomes 108.<br>State: PC = 108, R1 = 8, memory[500] = 7 (memory is not changed yet: the new value lives only in the register).`,
            `<b>Cycle 3:</b> fetch at 108 (STORE), so memory[500] = 8. PC becomes 112.<br>State: PC = 112, R1 = 8, memory[500] = 8.`,
          ],
          conclusion: `These three instructions are exactly what the C statement <code>x++</code> turns into. Remember this. In Chapter 7 you will see that if two threads run these steps interleaved, an update can be lost.`,
        },
        {
          type: 'table',
          caption: 'Machine state after each cycle of Worked example 2.1',
          headers: ['After', 'Instruction executed', 'PC', 'R1', 'memory[500]'],
          rows: [
            ['Start', '—', '100', '?', '7'],
            ['Cycle 1', '<code>LOAD R1, [500]</code>', '104', '7', '7'],
            ['Cycle 2', '<code>ADD R1, R1, 1</code>', '108', '8', '7'],
            ['Cycle 3', '<code>STORE [500], R1</code>', '112', '8', '8'],
          ],
        },
        {
          type: 'reveal',
          prompt: `Between cycle 2 and cycle 3 above, the value 8 exists only in R1. Suppose the CPU is taken away from this program right there, and another thread runs the same three instructions on the same <code>x</code>. What could go wrong?`,
          answer: `The other thread loads the old value 7 from memory[500], adds 1 and stores 8. When our program resumes, its R1 still holds 8 (registers are saved and restored), so it stores 8 again. Two increments happened, but <code>x</code> went from 7 to 8: one update was lost. This is the race condition studied in Chapter 7, and it comes straight from the fact that <code>x++</code> is three separate instructions.`,
        },
        {
          type: 'check',
          question: `Why does the CPU check for interrupts <em>between</em> instructions rather than in the middle of one?`,
          choices: [
            { text: 'Because the interrupted program must be resumable exactly where it was, which is easy when each instruction has either fully happened or not happened at all.', correct: true, why: `Right. After a complete instruction, the saved PC and registers describe the program's state exactly, so a return-from-interrupt can resume it cleanly.` },
            { text: 'Because devices can only send signals between instructions.', correct: false, why: `Devices signal at any moment (interrupts are asynchronous). The CPU simply defers noticing the signal until the current instruction finishes.` },
            { text: 'Because interrupts are only checked when the program makes a system call.', correct: false, why: `Then a program that never makes a system call could never be interrupted. The check happens after every instruction.` },
          ],
        },
      ],
    },
    {
      id: 'ch02-what-is-os',
      number: '2.3',
      title: 'What an operating system is and does',
      blocks: [
        {
          type: 'figure',
          html: `<div class="diagram stack">
  <div class="cell">Applications: Web browser · Editor · Shell · Your program</div>
  <div class="cell warn">System-call interface (fork, read, write, open, …) <small>user mode above, kernel mode below</small></div>
  <div class="cell accent">Operating system kernel <small>process &amp; thread mgmt · scheduler · memory mgmt · file systems · device drivers · protection</small></div>
  <div class="cell muted">Hardware: CPU cores, memory, disks, network, devices</div>
</div>`,
          caption: 'Figure 2.2 — The layered picture: applications sit on the OS, which sits on the hardware.',
        },
        {
          type: 'keyIdea',
          title: 'Definition: operating system',
          html: `An <b>operating system</b> is software that sits between application programs and the hardware. It plays two roles:
<ul>
<li><b>Resource manager (referee).</b> It decides who gets the CPU (scheduling), memory (allocation), disk space and devices, so that use is fair, efficient and safe.</li>
<li><b>Abstraction provider (illusionist).</b> It turns ugly hardware into clean concepts. The CPU becomes <b>processes</b> and <b>threads</b>, memory becomes a private <b>address space</b>, and disk blocks become <b>files</b> and <b>directories</b>.</li>
</ul>`,
        },
        {
          type: 'definitions',
          title: 'The kernel',
          items: [
            { term: 'Kernel', html: `The core part of the OS that is always in memory and runs with full hardware privilege. Programs such as the shell or the compiler are not the kernel, even though they ship with the OS.` },
            { term: 'Abstraction', html: `A clean, simplified interface that hides messy details. A "file" is an abstraction over disk blocks: you read byte 1,000 of <code>notes.txt</code> without knowing which sector of which disk holds it.` },
          ],
        },
        {
          type: 'note',
          title: 'The two roles in the restaurant analogy',
          html: `As <b>referee</b>, the head chef decides which cook gets the single big oven and for how long, so no one hogs it and no one's dish is ruined by another cook. As <b>illusionist</b>, the menu hides the kitchen: a customer orders "pasta" without knowing which burner or pot is used. Each program similarly sees "my own CPU, my own memory, my files", even though it is sharing all of them.`,
        },
        {
          type: 'check',
          question: `Two programs each believe they own memory starting at address 0, and neither can see the other's data. Which OS role does this illustrate most directly?`,
          choices: [
            { text: 'Resource manager only, because memory is being allocated.', correct: false, why: `Allocation is involved, but the striking part here is the illusion of a private address space, which is the abstraction role.` },
            { text: 'Abstraction provider: memory is presented as a private address space for each program.', correct: true, why: `Right. The OS (with hardware help) turns shared physical RAM into a clean private view per process.` },
            { text: 'Neither; this is done by the compiler.', correct: false, why: `The compiler produces addresses, but keeping two running programs' memory separate is enforced at run time by the OS and the memory-management hardware.` },
          ],
        },
      ],
    },
    {
      id: 'ch02-modes-syscalls',
      number: '2.4',
      title: 'Kernel mode vs user mode, and system calls',
      blocks: [
        {
          type: 'p',
          html: `If any program could do anything (for example, overwrite another program's memory, or turn off interrupts and hog the CPU forever), one buggy program could crash everything. So the CPU has a <b>mode bit</b>:`,
        },
        {
          type: 'definitions',
          title: 'The two CPU modes',
          items: [
            { term: 'Kernel mode', html: `Also called supervisor or privileged mode (mode bit = 0). All instructions are allowed, including <b>privileged instructions</b> such as I/O instructions, changing the memory-management registers, disabling interrupts, setting the timer, and halting.` },
            { term: 'User mode', html: `Mode bit = 1. Privileged instructions are forbidden. If a program tries one, the hardware raises a <b>trap</b> and the OS takes over (usually killing the program).` },
            { term: 'Privileged instruction', html: `An instruction the CPU will only execute in kernel mode, because misuse could harm other programs or the system: I/O, memory-management registers, disabling interrupts, setting the timer, halting.` },
            { term: 'System call', html: `A controlled entry point into the kernel: the way a user program asks the kernel to do something privileged on its behalf.` },
          ],
        },
        {
          type: 'note',
          title: 'Why the hardware must enforce this',
          html: `The protection cannot be a software rule, because the program being restricted is the one running on the CPU. Only the hardware sees every instruction, so only the hardware can refuse a privileged instruction in user mode. And the only ways <em>into</em> kernel mode (traps, interrupts, system calls) jump to addresses the OS chose, so a program cannot raise its own privilege and then run its own code.`,
        },
        { type: 'p', html: `So how does a user program read a file? It asks the kernel through a <b>system call</b>.` },
        {
          type: 'example',
          title: 'Worked example 2.2 — What happens during read(fd, buf, 100)',
          steps: [
            `Your C code calls the library function <code>read()</code> (part of the C library, <b>libc</b>). So far this is an ordinary function call in user mode.`,
            `The library puts the system-call number for <code>read</code> in a register, puts the arguments (<code>fd</code>, <code>buf</code>, <code>100</code>) in other registers, and executes a special trap instruction (<code>syscall</code> on x86-64).`,
            `The hardware switches to kernel mode and jumps to the kernel's system-call handler at a fixed address that the OS chose at boot, so the program cannot pick where to jump.`,
            `The kernel looks up the number in its <b>system-call table</b>, checks that the arguments are valid (is <code>buf</code> really your memory? is <code>fd</code> an open file?), and performs the read. If the data is not ready, it may block your process and run another one meanwhile.`,
            `The kernel puts the return value (the number of bytes read, or −1 for an error) in a register and executes a <b>return-from-trap</b> instruction, which switches back to user mode.`,
            `<code>read()</code> returns to your code with the result.`,
          ],
          conclusion: `Notice the two mode switches: user → kernel on the trap instruction, kernel → user on return-from-trap. Both are done by the hardware, at points the OS controls.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell">Your code<small>calls read(fd, buf, 100)</small></div><div class="arrow">→</div>
  <div class="cell">libc wrapper<small>number + args in registers; syscall</small></div><div class="arrow">trap →</div>
  <div class="cell accent">Kernel handler<small>table lookup, validate args, do the read</small></div><div class="arrow">return-from-trap →</div>
  <div class="cell">libc → your code<small>bytes read, or −1</small></div>
</div>`,
          caption: 'A system call crosses from user mode into kernel mode and back.',
        },
        {
          type: 'table',
          caption: 'Main categories of system calls',
          headers: ['Category', 'Examples'],
          rows: [
            ['Process control', '<code>fork</code>, <code>exec</code>, <code>exit</code>, <code>wait</code>'],
            ['File management', '<code>open</code>, <code>read</code>, <code>write</code>, <code>close</code>'],
            ['Device management', '<code>ioctl</code>'],
            ['Information', '<code>getpid</code>, <code>time</code>'],
            ['Communication', '<code>pipe</code>, shared memory, sockets'],
            ['Protection', '<code>chmod</code>, <code>chown</code>'],
          ],
        },
        {
          type: 'check',
          question: `Why does the kernel check that <code>buf</code> really points into the calling process's memory before performing a <code>read</code>?`,
          choices: [
            { text: 'Because the kernel runs with full privilege: without the check, a program could trick the kernel into writing over memory it is not allowed to touch (another process or the kernel itself).', correct: true, why: `Right. The kernel can write anywhere, so it must not trust addresses supplied by user code.` },
            { text: 'Because otherwise the read would be slower.', correct: false, why: `Validation is about safety, not speed; it actually costs a little time.` },
            { text: 'It does not need to; the hardware blocks the kernel from writing to bad addresses.', correct: false, why: `In kernel mode, the hardware allows nearly everything. That is exactly why the kernel must validate user-supplied pointers itself.` },
          ],
        },
      ],
    },
    {
      id: 'ch02-interrupts',
      number: '2.5',
      title: 'Interrupts and traps',
      blocks: [
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Interrupt', html: `An <b>asynchronous</b> signal from hardware ("I finished the disk read", "a key was pressed", "the timer went off"). It can arrive at any moment, regardless of which instruction is running.` },
            { term: 'Trap (exception)', html: `A <b>synchronous</b> event caused by the running instruction itself, such as a system call, division by zero, an illegal memory access or a page fault.` },
            { term: 'Interrupt vector table', html: `An array, set up by the OS, that maps each interrupt or trap number to the address of its handler (<b>interrupt service routine</b>).` },
            { term: 'Timer', html: `A hardware device that interrupts the CPU periodically. This is how the OS gets control back from a program that never makes a system call, and it is the basis of preemptive scheduling (Chapter 6).` },
          ],
        },
        {
          type: 'note',
          title: 'Synchronous vs asynchronous',
          html: `"Synchronous" means tied to the instruction stream: run the same program with the same input and the trap happens at the same instruction every time (the divide by zero is always at the same line). "Asynchronous" means unrelated to what the CPU is doing: a packet can arrive in the middle of any instruction sequence.`,
        },
        {
          type: 'example',
          title: 'What happens on an interrupt',
          steps: [
            `The device raises a signal.`,
            `The CPU finishes the current instruction.`,
            `The hardware saves the PC and status, switches to kernel mode, and uses the vector table to jump to the handler.`,
            `The handler saves any registers it will use, services the device, and restores them.`,
            `A return-from-interrupt instruction resumes the interrupted program exactly where it was, or the OS's scheduler may decide to run a different program.`,
          ],
        },
        {
          type: 'table',
          caption: 'Worked example 2.3 — Classify each event',
          headers: ['Event', 'Type', 'Reason'],
          rows: [
            ['A program calls <code>write()</code>', 'Trap (system call)', 'Caused deliberately by the running instruction'],
            ['The network card receives a packet', 'Interrupt', 'Comes from hardware at an unpredictable time'],
            ['<code>int z = x / 0;</code>', 'Trap (exception)', 'Caused by the instruction: divide-by-zero'],
            ['The 10 ms timer fires', 'Interrupt', 'Hardware timer, asynchronous'],
            ['Dereferencing a NULL pointer', 'Trap (exception)', 'Illegal memory access, so the OS sends the signal SIGSEGV'],
          ],
        },
        {
          type: 'reveal',
          prompt: `A program runs <code>while(1);</code> and never makes a system call. How does the OS ever get the CPU back?`,
          answer: `The hardware timer. Every few milliseconds it raises an interrupt, which forces the CPU into kernel mode and runs the timer handler. The scheduler can then save the looping program's state and run someone else. The program cannot prevent this, because setting the timer and disabling interrupts are privileged instructions.`,
        },
        {
          type: 'check',
          question: `A page fault occurs when a program touches a page that is not currently in memory. Is it an interrupt or a trap?`,
          choices: [
            { text: 'An interrupt, because the disk will be involved.', correct: false, why: `The disk may later raise an interrupt when the page arrives, but the page fault itself is caused by the running instruction.` },
            { text: 'A trap, because it is caused synchronously by the instruction that accessed memory.', correct: true, why: `Right. Re-run the same instruction with the same memory state and it faults again: that is synchronous.` },
            { text: 'Neither; page faults are handled entirely by the program.', correct: false, why: `The program does not even know it happened; the kernel's trap handler brings the page in and restarts the instruction.` },
          ],
        },
      ],
    },
    {
      id: 'ch02-history-types',
      number: '2.6',
      title: 'A brief history and the types of OS',
      blocks: [
        {
          type: 'definitions',
          title: 'Types of operating system',
          items: [
            { term: 'Batch system', html: `1950s–60s: jobs were collected and run one after another with no interaction. The CPU sat idle while a job waited for I/O.` },
            { term: 'Multiprogramming', html: `Several jobs are kept in memory, and when one waits for I/O the CPU switches to another. The goal is to keep the CPU busy (high <b>CPU utilization</b>).` },
            { term: 'Time-sharing (multitasking)', html: `The CPU switches among users' programs so fast (using timer interrupts) that each user feels they have the machine to themselves. The goal is short <b>response time</b>. UNIX (1970s) grew from this.` },
            { term: 'Personal and mobile OS', html: `Personal computers (Windows, macOS, Linux desktops); mobile OSes (Android, which is built on Linux, and iOS).` },
            { term: 'Multiprocessor / multicore system', html: `Several CPUs share memory.` },
            { term: 'Distributed system', html: `Many computers on a network cooperate.` },
            { term: 'Real-time system', html: `Must meet deadlines (car brakes, pacemakers). A <b>hard</b> real-time system must never miss a deadline, and a <b>soft</b> real-time system usually meets them.` },
            { term: 'Virtual machine / hypervisor', html: `A hypervisor lets several OSes run at once on one machine, as in cloud computing.` },
          ],
        },
        {
          type: 'note',
          title: 'Multiprogramming vs time-sharing',
          html: `Multiprogramming switches only when a job <em>has to wait</em> (for I/O); a job that computes for an hour keeps the CPU for an hour. Time-sharing adds switching on a <em>timer</em>, even when the running program could continue, so every interactive user gets the CPU frequently. The first targets utilization; the second targets response time.`,
        },
        { type: 'heading', text: 'Kernel structures' },
        {
          type: 'table',
          caption: 'Kernel structures you should be able to name',
          headers: ['Structure', 'Idea', 'Trade-off / examples'],
          rows: [
            ['Monolithic', 'The whole OS runs in one big kernel.', 'Traditional UNIX and Linux. Fast, but a bug anywhere can crash everything.'],
            ['Layered', 'The OS is built as layers, each using only the services of the layer below.', 'Clean to design and verify; hard to choose the layers, and calls pass through several layers.'],
            ['Microkernel', 'Only the essentials run in the kernel; other services such as file systems and drivers run as user-level servers that communicate by message passing.', 'Mach and QNX. More robust, but more overhead.'],
            ['Loadable kernel modules', 'Code (for example drivers) can be added to the kernel at run time.', 'Linux. Flexible without rebuilding the kernel.'],
          ],
        },
        { type: 'p', html: `Most real systems are <b>hybrids</b> of these structures.` },
        {
          type: 'check',
          question: `Why is a microkernel more robust but slower than a monolithic kernel?`,
          choices: [
            { text: 'Services such as drivers run as separate user-level servers: a crash in one does not bring down the kernel, but every request needs message passing with extra mode switches and copies.', correct: true, why: `Right. Isolation buys robustness; crossing the isolation boundary costs time.` },
            { text: 'Microkernels are written in a slower language.', correct: false, why: `The language is not the difference; the structure (message passing between separate servers) is.` },
            { text: 'Microkernels have no scheduler, so programs wait longer.', correct: false, why: `Scheduling is one of the essentials a microkernel keeps in the kernel.` },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common mistakes',
          items: [
            `Thinking the OS is "always running" in the background. It is not: the CPU is running some program at each instant. The kernel runs only when it is entered through a system call, an interrupt or a trap.`,
            `Mixing up interrupts and traps. An interrupt is asynchronous and comes from hardware. A trap is synchronous and comes from the current instruction.`,
            `Thinking a library call is always a system call. <code>printf</code> is a library function. It formats text into a buffer and only sometimes calls <code>write</code>, which is the system call.`,
            `Calling the shell "the OS." The shell is an ordinary user program that makes system calls.`,
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'What does the program counter hold?', a: 'The address of the next instruction to fetch.' },
    { q: 'Name the two big roles of an OS.', a: 'Resource manager and abstraction provider.' },
    { q: 'Why do we need a timer interrupt?', a: 'So the OS regains control even if a program never makes a system call. This enables preemptive time-sharing.' },
    { q: 'What is the difference between kernel mode and user mode, and how does a program move from one to the other?', a: 'Kernel mode allows privileged instructions and user mode does not. A program moves to kernel mode only through a trap, interrupt or system call. The kernel returns to user mode with a return-from-trap instruction.' },
  ],
  quiz: [
    {
      id: 'ch02-q1',
      question: `In Worked example 2.1, what is in memory[500] immediately after the ADD instruction has executed (before STORE)?`,
      choices: [
        { text: '8', correct: false, why: `The ADD changes only register R1. Memory is not updated until STORE executes.` },
        { text: '7', correct: true, why: `Correct. After ADD, R1 = 8 but memory[500] still holds 7; the new value is written back only by STORE in cycle 3.` },
        { text: '1', correct: false, why: `1 is the immediate operand added to R1, not a value ever stored in memory[500].` },
        { text: 'Undefined', correct: false, why: `memory[500] started at 7 and nothing has written it yet, so it is still 7.` },
      ],
    },
    {
      id: 'ch02-q2',
      question: `A program of 4-byte instructions starts at address 200. After the CPU has executed five straight-line instructions (no jumps), what is the PC?`,
      choices: [
        { text: '205', correct: false, why: `The PC advances by the instruction size (4 bytes), not by 1 per instruction.` },
        { text: '216', correct: false, why: `That is the address of the fifth instruction (200, 204, 208, 212, 216), which has already been executed; the PC now points to the next one.` },
        { text: '220', correct: true, why: `Correct. 200 + 5 × 4 = 220, the address of the sixth instruction, which is the next to fetch.` },
        { text: '200', correct: false, why: `The PC is advanced after each instruction, so it cannot still be 200.` },
      ],
    },
    {
      id: 'ch02-q3',
      question: `A user program executes an instruction that disables interrupts. What happens?`,
      choices: [
        { text: 'Interrupts are disabled until the program re-enables them.', correct: false, why: `That would let any program hog the CPU forever. Disabling interrupts is privileged.` },
        { text: 'The hardware raises a trap and the OS takes over, usually killing the program.', correct: true, why: `Correct. In user mode (mode bit = 1) privileged instructions are forbidden, and attempting one causes a trap into the kernel.` },
        { text: 'The CPU automatically switches to kernel mode and executes it.', correct: false, why: `The CPU never grants privilege on request; that would make the mode bit pointless.` },
        { text: 'The instruction is silently ignored.', correct: false, why: `The hardware reports the violation with a trap so the OS can deal with the offending program.` },
      ],
    },
    {
      id: 'ch02-q4',
      question: `Why does a system call jump to a handler address chosen by the OS at boot, rather than to an address supplied by the program?`,
      choices: [
        { text: 'So the program cannot run its own code in kernel mode.', correct: true, why: `Correct. If the caller could choose the target, it could jump to its own code with full privilege and bypass all protection.` },
        { text: 'Because programs do not know any addresses.', correct: false, why: `Programs use addresses all the time; the issue is that letting them pick the kernel entry point would be unsafe.` },
        { text: 'Because it is faster than a normal function call.', correct: false, why: `A trap is actually more expensive than an ordinary call; the fixed entry point is for safety.` },
        { text: 'So that the C library does not need to be loaded.', correct: false, why: `The libc wrapper is still what executes the trap instruction; the fixed entry point is a protection mechanism.` },
      ],
    },
    {
      id: 'ch02-q5',
      question: `Which event is an <b>interrupt</b> rather than a trap?`,
      choices: [
        { text: 'The program executes <code>int z = x / 0;</code>', correct: false, why: `Divide-by-zero is caused by the instruction itself: a synchronous trap (exception).` },
        { text: 'The program calls <code>fork()</code>', correct: false, why: `A system call is a deliberate trap made by the running program.` },
        { text: 'The program dereferences a NULL pointer', correct: false, why: `An illegal memory access is a trap (exception); the OS then sends SIGSEGV.` },
        { text: 'A key is pressed on the keyboard', correct: true, why: `Correct. It comes from a hardware device at a time unrelated to the instruction currently running: asynchronous.` },
      ],
    },
    {
      id: 'ch02-q6',
      question: `A C program calls <code>printf("hi\\n")</code> ten times in a loop. Which statement is most accurate?`,
      choices: [
        { text: 'Exactly ten system calls are made, one per printf.', correct: false, why: `printf is a library function. It formats into a buffer and only sometimes calls write.` },
        { text: 'printf runs in kernel mode because it writes to the screen.', correct: false, why: `printf runs in user mode as part of libc; only the write system call it may make enters the kernel.` },
        { text: 'printf fills a user-space buffer and calls the write system call only when the buffer is flushed, so there may be fewer than ten system calls.', correct: true, why: `Correct. Library calls and system calls are different things; buffering reduces the number of expensive traps.` },
        { text: 'No system calls are made at all.', correct: false, why: `Output must eventually reach a device, which only the kernel can access, so at least one write is needed.` },
      ],
    },
    {
      id: 'ch02-q7',
      question: `At a moment when a user program is computing (no system call, interrupt or trap in progress), where is the kernel?`,
      choices: [
        { text: 'Running in parallel on the same core, watching the program.', correct: false, why: `A core runs one instruction stream at a time. The OS is not "always running".` },
        { text: 'In memory but not executing; it runs again only when entered through a system call, interrupt or trap.', correct: true, why: `Correct. The kernel is always resident in memory, but it executes only when something transfers control to it.` },
        { text: 'Swapped out to disk until the program finishes.', correct: false, why: `The kernel is always in memory; it must be ready to handle the next interrupt instantly.` },
        { text: 'Running inside the shell.', correct: false, why: `The shell is an ordinary user program, not the kernel.` },
      ],
    },
    {
      id: 'ch02-q8',
      question: `Without a timer interrupt, which of these would be impossible?`,
      choices: [
        { text: 'Reading a file', correct: false, why: `Reading a file uses a system call; it does not depend on the timer.` },
        { text: 'Handling a divide-by-zero', correct: false, why: `That is a trap caused by the instruction itself.` },
        { text: 'Running more than one program over time', correct: false, why: `A multiprogramming system can still switch when a program blocks for I/O. What becomes impossible is taking the CPU away from a program that never blocks or yields.` },
        { text: 'Preempting a program stuck in an infinite loop that makes no system calls', correct: true, why: `Correct. Such a program never enters the kernel on its own, so only a timer interrupt can force control back to the OS.` },
      ],
    },
    {
      id: 'ch02-q9',
      question: `A system's main design goal is that interactive users see short response times. Which type of OS is this?`,
      choices: [
        { text: 'Time-sharing', correct: true, why: `Correct. Time-sharing switches among programs on timer interrupts so each user feels they have the machine; the goal is response time.` },
        { text: 'Batch', correct: false, why: `Batch systems had no interaction at all.` },
        { text: 'Multiprogramming (without time-sharing)', correct: false, why: `Plain multiprogramming switches only when a job waits for I/O; its goal is CPU utilization.` },
        { text: 'Hard real-time', correct: false, why: `Real-time systems are about meeting deadlines, not general interactive response time.` },
      ],
    },
    {
      id: 'ch02-q10',
      question: `In a monolithic kernel, a bug in a network driver dereferences a bad pointer. What is the likely result compared to a microkernel?`,
      choices: [
        { text: 'Same result in both: only the driver process dies.', correct: false, why: `In a monolithic kernel the driver is not a separate process; it runs inside the kernel.` },
        { text: 'Monolithic: the whole system can crash; microkernel: the driver server (in user space) dies and can be restarted.', correct: true, why: `Correct. This is the robustness advantage of a microkernel, paid for with message-passing overhead.` },
        { text: 'Monolithic: nothing happens because the kernel is privileged.', correct: false, why: `Privilege means the hardware will not stop the bad access; the kernel itself crashes.` },
        { text: 'Microkernel: the whole system crashes because drivers are privileged.', correct: false, why: `In a microkernel, drivers run as user-level servers, not in the kernel.` },
      ],
    },
    {
      id: 'ch02-q11',
      question: `What does the hardware save automatically when an interrupt arrives, before jumping to the handler?`,
      choices: [
        { text: 'All of RAM', correct: false, why: `Memory stays where it is; only the CPU state needed to resume is saved.` },
        { text: 'Nothing; the handler must save the PC itself.', correct: false, why: `By the time the handler runs, the PC already points at the handler, so the hardware must save the old PC.` },
        { text: 'The PC and status, then it switches to kernel mode', correct: true, why: `Correct. The handler then saves any other registers it will use, and return-from-interrupt restores the PC and status.` },
        { text: 'The contents of the disk controller buffer', correct: false, why: `Servicing the device is the handler's job, not part of the automatic hardware save.` },
      ],
    },
  ],
  practice: [
    {
      id: 'ch02-p1',
      level: 'Easy',
      prompt: `List four pieces of hardware a computer needs to run a program and save a file, and say what each does.`,
      answer: `<ul><li>The <b>CPU</b> executes the instructions.</li><li><b>Memory (RAM)</b> holds the running program and its data.</li><li><b>Disk/SSD</b> stores the file persistently.</li><li>The <b>bus</b> (with device controllers) carries data between them.</li><li><b>I/O devices</b> such as the keyboard and screen let the user interact.</li></ul>`,
    },
    {
      id: 'ch02-p2',
      level: 'Easy',
      prompt: `Which of these should be privileged instructions? (a) set the value of the timer, (b) read the clock, (c) clear memory, (d) turn off interrupts, (e) switch from user to kernel mode, (f) access an I/O device, (g) add two registers.`,
      answer: `Privileged: <b>(a)</b> set the timer, <b>(c)</b> clear memory (meaning arbitrary memory, including other programs' memory), <b>(d)</b> turn off interrupts, <b>(f)</b> access I/O devices.<br><b>(e)</b> The switch to kernel mode happens only through a trap instruction; there is no privileged "set kernel mode" instruction that a user program could run.<br><b>(b)</b> Reading the clock and <b>(g)</b> adding two registers are safe in user mode.`,
    },
    {
      id: 'ch02-p3',
      level: 'Easy',
      prompt: `Classify each as an interrupt or a trap: (a) the mouse moves, (b) the <code>fork()</code> system call, (c) a page fault, (d) the disk finishes a read.`,
      answer: `(a) Interrupt. (b) Trap (system call). (c) Trap (exception caused by the instruction). (d) Interrupt.`,
    },
    {
      id: 'ch02-p4',
      level: 'Medium',
      prompt: `Explain, step by step, how control moves when a user program calls <code>open("notes.txt", O_RDONLY)</code>.`,
      answer: `<ol><li>The program calls the libc wrapper <code>open</code>.</li><li>The wrapper places the system-call number and arguments in registers and executes the trap instruction.</li><li>The hardware switches to kernel mode and jumps to the system-call handler.</li><li>The kernel indexes its system-call table, validates the pathname pointer, walks the directory structure to find the file, checks permissions, creates an open-file entry, and returns a small integer (a file descriptor), or −1 with <code>errno</code> set.</li><li>Return-from-trap switches back to user mode, and the wrapper returns the descriptor to the program.</li></ol>`,
    },
    {
      id: 'ch02-p5',
      level: 'Medium',
      prompt: `Why can't a user program simply disable interrupts to protect its critical section on a time-sharing system?`,
      answer: `Disabling interrupts is a privileged instruction, so it is not allowed in user mode. If it were allowed, a buggy or malicious program could disable interrupts and never give the CPU back, because the timer could no longer preempt it. It would also not protect anything on a multicore machine, since other cores keep running.`,
    },
    {
      id: 'ch02-p6',
      level: 'Medium',
      prompt: `Compare multiprogramming and time-sharing. Which goal (CPU utilization or response time) does each mainly target?`,
      answer: `Multiprogramming keeps several jobs in memory and switches when one waits for I/O. Its goal is high <b>CPU utilization</b>. Time-sharing adds frequent timer-driven switching among interactive users. Its goal is short <b>response time</b>.`,
    },
    {
      id: 'ch02-p7',
      level: 'Medium',
      prompt: `Give one advantage and one disadvantage of a microkernel compared with a monolithic kernel.`,
      answer: `<b>Advantage:</b> reliability and security, since a crashed driver or file server runs in user space and can be restarted without taking down the kernel; it is also easier to extend.<br><b>Disadvantage:</b> performance overhead, because services communicate by message passing, which needs extra mode switches and copies.`,
    },
    {
      id: 'ch02-p8',
      level: 'Exam',
      prompt: `A program runs <code>while(1);</code> (an infinite loop with no system calls). Explain precisely how the OS still manages to run other programs. Which hardware feature makes this possible?`,
      answer: `The <b>hardware timer</b> raises an interrupt periodically, every few milliseconds. The interrupt forces the CPU into kernel mode and runs the timer handler. The scheduler then sees that the looping program has used up its time slice, saves its state (a <b>context switch</b>), and dispatches another process. The loop resumes later where it left off. The program cannot stop this, because setting the timer and disabling interrupts are privileged.`,
    },
  ],
};
