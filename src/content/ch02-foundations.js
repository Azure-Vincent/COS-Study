export default {
  id: 'ch02',
  number: 2,
  slug: 'foundations',
  title: 'Foundations from zero',
  unit: 'Foundations',
  summary: `What a computer's made of, the fetch-execute cycle, what an OS actually is, kernel mode vs user mode, system calls, interrupts and traps, and the different kinds of OS.`,
  bigIdea: `<p>A computer is a pile of hardware parts that can only do very simple things, but they do them very fast. The <b>operating system (OS)</b> is the program that manages those parts and gives every other program a simpler, safer view of the machine.</p>
<p>Think of a restaurant. The <b>hardware</b> is the kitchen (stoves, fridges, knives), the <b>application programs</b> are the customers' orders, and the <b>OS</b> is the head chef and manager. It decides who gets which stove and when, keeps the cooks from crashing into each other, and hides all the messy details behind a simple menu.</p>`,
  objectives: [
    `Name the main hardware parts of a computer (CPU, registers, cache, RAM, disk, I/O devices and controllers, bus) and say what each one does.`,
    `Trace the fetch-decode-execute cycle through a short program while keeping track of the PC, the registers and memory.`,
    `Explain the two jobs an OS does (resource manager and abstraction provider) and what the kernel is.`,
    `Explain kernel mode vs user mode, and walk through exactly what happens during a system call.`,
    `Tell interrupts apart from traps, and explain how the timer interrupt lets the OS get control back.`,
    `Describe the main types of OS (batch, multiprogramming, time-sharing, real-time, ...) and the kernel structures (monolithic, layered, microkernel, modules).`,
  ],
  sections: [
    {
      id: 'ch02-hardware',
      number: '2.1',
      title: 'What a computer is made of',
      blocks: [
        {
          type: 'p',
          html: `Before we talk about what an operating system manages, you need a picture of the thing it's managing. Every computer, from your phone to a big server, has the same basic parts: a processor that runs instructions, memory that holds the programs that are running, persistent storage, and input/output devices. They're all hooked together by a shared set of wires called a bus.`,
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
          caption: 'Figure 2.1: The basic parts of a computer, all connected by a bus.',
        },
        {
          type: 'definitions',
          title: 'Hardware terms you need',
          items: [
            { term: 'CPU (central processing unit)', html: `The chip that runs instructions. A <b>core</b> is one independent unit that executes instructions, and a modern CPU has several of them. Inside, the <b>ALU</b> (arithmetic logic unit) does the arithmetic and comparisons, and the <b>control unit</b> fetches and decodes instructions and tells everything else what to do.` },
            { term: 'Register', html: `A tiny, extremely fast storage slot inside the CPU. Each one holds a single value, like a 64-bit number. Two special ones: the <b>program counter (PC)</b>, which holds the address of the next instruction, and the <b>stack pointer (SP)</b>, which holds the address of the top of the current stack.` },
            { term: 'Program counter (PC)', html: `The register that holds the address of the next instruction to fetch. Jumps, function calls and returns all work by changing the PC.` },
            { term: 'Stack pointer (SP)', html: `The register that holds the address of the top of the current stack (where your local variables and return addresses live).` },
            { term: 'Main memory (RAM)', html: `A big array of bytes, where each byte has a numeric address. It's <b>volatile</b>, which means everything in it vanishes when the power goes off. A program has to be in memory to run.` },
            { term: 'Cache', html: `Small, fast memory sitting between the CPU and RAM that keeps copies of data you used recently. You'll see caching over and over in this course: keep a fast copy of stuff you'll probably need again.` },
            { term: 'Disk / SSD (secondary storage)', html: `Big and <b>persistent</b> (it survives a power-off), but thousands to millions of times slower than RAM.` },
            { term: 'I/O device', html: `Anything that takes data in or sends data out. Every device has a <b>device controller</b> (a small processor with its own registers and buffer), and the OS talks to that controller through a <b>device driver</b> (OS code written for that particular device).` },
            { term: 'Device driver', html: `OS code written for one kind of device controller. It knows that controller's registers and commands, and it gives the rest of the kernel a uniform interface so the kernel doesn't have to care about the details.` },
            { term: 'Bus', html: `The shared set of wires that carries addresses, data and control signals between all the parts.` },
          ],
        },
        {
          type: 'note',
          title: 'Why the speed gaps matter',
          html: `These parts form a <b>memory hierarchy</b>. Registers are the fastest and smallest, then cache, then RAM, then disk, which is the biggest and slowest. Disk is thousands to millions of times slower than RAM, so a program sitting around waiting on the disk would leave the CPU idle for a huge number of instruction-times. A lot of the OS (switching to another program during I/O, caching file data in RAM, paging) exists just to hide these gaps.`,
        },
        {
          type: 'check',
          question: `The program's already sitting on the disk. So why does it have to be copied into RAM before it can run?`,
          choices: [
            { text: `The CPU fetches instructions by memory address, and it can't execute straight from the disk.`, correct: true, why: `Yep. The PC holds a memory address, and the fetch step reads from memory. The disk is a device you reach through a controller, and it's way too slow to feed the CPU one instruction at a time anyway.` },
            { text: 'Because the disk is volatile and the program could be lost.', correct: false, why: `You've got it backwards: the disk is persistent, and RAM is the volatile one.` },
            { text: 'Because the cache only copies data from the disk.', correct: false, why: `The cache sits between the CPU and RAM. It keeps copies of memory contents you used recently, not disk contents.` },
          ],
        },
      ],
    },
    {
      id: 'ch02-fetch-execute',
      number: '2.2',
      title: 'The fetch–execute cycle',
      blocks: [
        { type: 'p', html: `A CPU does exactly one thing, forever: the <b>fetch-decode-execute cycle</b>.` },
        {
          type: 'list',
          ordered: true,
          items: [
            `<b>Fetch:</b> read the instruction sitting at the address in the PC.`,
            `<b>Decode:</b> work out what the instruction means (say, "add register 1 to register 2").`,
            `<b>Execute:</b> do it. That might read or write memory, or change registers.`,
            `<b>Advance:</b> point the PC at the next instruction (or at a jump target), then go again.`,
            `<b>Check for interrupts:</b> between instructions, the CPU checks whether some device has signaled it (Section 2.5).`,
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
          caption: `The cycle repeats forever, and interrupts only get checked between instructions.`,
        },
        {
          type: 'example',
          title: 'Worked example 2.1: Tracing three instructions',
          intro: `Say memory holds this tiny program starting at address 100, and the variable <code>x</code> (value 7) lives at address 500.<br><code>100: LOAD R1, [500]&nbsp;&nbsp;; R1 = memory[500]</code><br><code>104: ADD R1, R1, 1&nbsp;&nbsp;&nbsp;; R1 = R1 + 1</code><br><code>108: STORE [500], R1&nbsp;; memory[500] = R1</code>`,
          steps: [
            `<b>Start:</b> PC = 100, R1 = ?, memory[500] = 7. (R1 holds whatever garbage happened to be left in it.)`,
            `<b>Cycle 1:</b> fetch the instruction at 100 (LOAD) and run it: R1 = memory[500] = 7. The PC becomes 104 (each instruction is 4 bytes here).<br>State: PC = 104, R1 = 7, memory[500] = 7.`,
            `<b>Cycle 2:</b> fetch at 104 (ADD), so R1 = 7 + 1 = 8. The PC becomes 108.<br>State: PC = 108, R1 = 8, memory[500] = 7 (memory hasn't changed yet: the new value only lives in the register).`,
            `<b>Cycle 3:</b> fetch at 108 (STORE), so memory[500] = 8. The PC becomes 112.<br>State: PC = 112, R1 = 8, memory[500] = 8.`,
          ],
          conclusion: `Those three instructions are exactly what the C statement <code>x++</code> turns into. Hang on to this one. In Chapter 7 you'll see that if two threads run these steps interleaved, an update can get lost.`,
        },
        {
          type: 'table',
          caption: 'What the machine state looks like after each cycle of Worked example 2.1',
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
          prompt: `Between cycle 2 and cycle 3 above, the value 8 only exists in R1. Now suppose the CPU gets taken away from this program right at that moment, and another thread runs the same three instructions on the same <code>x</code>. What could go wrong?`,
          answer: `The other thread loads the old value 7 from memory[500], adds 1, and stores 8. When our program picks back up, its R1 still holds 8 (registers get saved and restored), so it stores 8 again. Two increments happened, but <code>x</code> only went from 7 to 8, so one update got lost. That's the race condition you'll study in Chapter 7, and it comes straight from the fact that <code>x++</code> is three separate instructions.`,
        },
        {
          type: 'check',
          question: `Why does the CPU check for interrupts <em>between</em> instructions instead of in the middle of one?`,
          choices: [
            { text: `Because the interrupted program has to be resumable exactly where it left off, and that's easy when each instruction has either fully happened or not happened at all.`, correct: true, why: `Right. After a complete instruction, the saved PC and registers describe the program's state exactly, so a return-from-interrupt can pick it back up cleanly.` },
            { text: 'Because devices can only send signals between instructions.', correct: false, why: `Devices can signal at any moment (interrupts are asynchronous). The CPU just holds off on noticing the signal until the current instruction finishes.` },
            { text: 'Because interrupts are only checked when the program makes a system call.', correct: false, why: `If that were true, a program that never made a system call could never be interrupted. The check happens after every instruction.` },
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
          caption: 'Figure 2.2: The layered picture. Applications sit on the OS, and the OS sits on the hardware.',
        },
        {
          type: 'keyIdea',
          title: 'Definition: operating system',
          html: `An <b>operating system</b> is software that sits between application programs and the hardware. It has two jobs:
<ul>
<li><b>Resource manager (referee).</b> It decides who gets the CPU (scheduling), memory (allocation), disk space and devices, so that everybody's use is fair, efficient and safe.</li>
<li><b>Abstraction provider (illusionist).</b> It takes ugly hardware and turns it into clean concepts. The CPU becomes <b>processes</b> and <b>threads</b>, memory becomes a private <b>address space</b>, and disk blocks become <b>files</b> and <b>directories</b>.</li>
</ul>`,
        },
        {
          type: 'definitions',
          title: 'The kernel',
          items: [
            { term: 'Kernel', html: `The core part of the OS. It's always in memory and runs with full hardware privilege. Programs like the shell or the compiler aren't the kernel, even though they ship with the OS.` },
            { term: 'Abstraction', html: `A clean, simplified interface that hides the messy details. A "file" is an abstraction over disk blocks: you can read byte 1,000 of <code>notes.txt</code> without knowing which sector of which disk it's actually on.` },
          ],
        },
        {
          type: 'note',
          title: 'The two jobs, restaurant version',
          html: `As the <b>referee</b>, the head chef decides which cook gets the one big oven and for how long, so nobody hogs it and nobody's dish gets wrecked by another cook. As the <b>illusionist</b>, the menu hides the kitchen: a customer orders "pasta" with no idea which burner or pot gets used. Each program works the same way. It sees "my own CPU, my own memory, my files", even though it's sharing all of them.`,
        },
        {
          type: 'check',
          question: `Two programs each think they own memory starting at address 0, and neither one can see the other's data. Which OS job does this show most directly?`,
          choices: [
            { text: 'Resource manager only, because memory is being allocated.', correct: false, why: `Allocation is part of it, but the thing that stands out here is the illusion of a private address space. That's the abstraction job.` },
            { text: 'Abstraction provider: memory is presented as a private address space for each program.', correct: true, why: `Right. The OS (with help from the hardware) turns shared physical RAM into a clean private view for each process.` },
            { text: 'Neither; this is done by the compiler.', correct: false, why: `The compiler produces the addresses, but keeping two running programs' memory apart is enforced at run time by the OS and the memory-management hardware.` },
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
          html: `If any program could do anything (say, overwrite another program's memory, or turn off interrupts and hog the CPU forever), one buggy program could take everything down. So the CPU has a <b>mode bit</b>:`,
        },
        {
          type: 'definitions',
          title: 'The two CPU modes',
          items: [
            { term: 'Kernel mode', html: `Also called supervisor or privileged mode (mode bit = 0). Every instruction is allowed here, including the <b>privileged instructions</b>: I/O instructions, changing the memory-management registers, disabling interrupts, setting the timer, and halting.` },
            { term: 'User mode', html: `Mode bit = 1. Privileged instructions are off-limits. If a program tries one anyway, the hardware raises a <b>trap</b> and the OS takes over (and usually kills the program).` },
            { term: 'Privileged instruction', html: `An instruction the CPU will only run in kernel mode, because misusing it could hurt other programs or the system: I/O, memory-management registers, disabling interrupts, setting the timer, halting.` },
            { term: 'System call', html: `A controlled way into the kernel. It's how a user program asks the kernel to do something privileged for it.` },
          ],
        },
        {
          type: 'note',
          title: 'Why the hardware has to enforce this',
          html: `This protection can't just be a software rule, because the program you're trying to restrict is the very one running on the CPU. Only the hardware sees every instruction, so only the hardware can refuse a privileged instruction in user mode. And the only ways <em>into</em> kernel mode (traps, interrupts, system calls) jump to addresses the OS picked, so a program can't raise its own privilege and then run its own code.`,
        },
        { type: 'p', html: `So how does a user program read a file? It asks the kernel to do it, using a <b>system call</b>.` },
        {
          type: 'example',
          title: 'Worked example 2.2: What happens during read(fd, buf, 100)',
          steps: [
            `Your C code calls the library function <code>read()</code> (part of the C library, <b>libc</b>). So far it's just an ordinary function call in user mode.`,
            `The library puts the system-call number for <code>read</code> in a register, puts the arguments (<code>fd</code>, <code>buf</code>, <code>100</code>) in other registers, and runs a special trap instruction (<code>syscall</code> on x86-64).`,
            `The hardware switches to kernel mode and jumps to the kernel's system-call handler at a fixed address the OS picked at boot. The program doesn't get to choose where it jumps.`,
            `The kernel looks the number up in its <b>system-call table</b>, checks that the arguments make sense (is <code>buf</code> really your memory? is <code>fd</code> an open file?), and does the read. If the data isn't ready yet, it might block your process and run a different one in the meantime.`,
            `The kernel puts the return value (how many bytes were read, or −1 if there was an error) in a register and runs a <b>return-from-trap</b> instruction, which switches back to user mode.`,
            `<code>read()</code> returns to your code with the result.`,
          ],
          conclusion: `Notice there are two mode switches: user → kernel on the trap instruction, and kernel → user on return-from-trap. The hardware does both, at points the OS controls.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell">Your code<small>calls read(fd, buf, 100)</small></div><div class="arrow">→</div>
  <div class="cell">libc wrapper<small>number + args in registers; syscall</small></div><div class="arrow">trap →</div>
  <div class="cell accent">Kernel handler<small>table lookup, validate args, do the read</small></div><div class="arrow">return-from-trap →</div>
  <div class="cell">libc → your code<small>bytes read, or −1</small></div>
</div>`,
          caption: 'A system call crosses from user mode into kernel mode, then comes back.',
        },
        {
          type: 'table',
          caption: 'The main categories of system calls',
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
          question: `Before doing a <code>read</code>, why does the kernel bother checking that <code>buf</code> really points into the calling process's memory?`,
          choices: [
            { text: `Because the kernel runs with full privilege. Without the check, a program could trick the kernel into writing over memory it isn't allowed to touch (another process, or the kernel itself).`, correct: true, why: `Right. The kernel can write anywhere, so it can't trust addresses handed to it by user code.` },
            { text: 'Because otherwise the read would be slower.', correct: false, why: `The check is about safety, not speed. If anything, it costs a little time.` },
            { text: `It doesn't need to; the hardware blocks the kernel from writing to bad addresses.`, correct: false, why: `In kernel mode, the hardware lets you do nearly everything. That's exactly why the kernel has to validate user-supplied pointers itself.` },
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
            { term: 'Interrupt', html: `An <b>asynchronous</b> signal from hardware ("I finished the disk read", "someone pressed a key", "the timer went off"). It can show up at any moment, no matter which instruction is running.` },
            { term: 'Trap (exception)', html: `A <b>synchronous</b> event caused by the running instruction itself: a system call, a division by zero, an illegal memory access or a page fault.` },
            { term: 'Interrupt vector table', html: `An array the OS sets up that maps each interrupt or trap number to the address of its handler (the <b>interrupt service routine</b>).` },
            { term: 'Timer', html: `A hardware device that interrupts the CPU periodically. It's how the OS gets control back from a program that never makes a system call, and it's what preemptive scheduling is built on (Chapter 6).` },
          ],
        },
        {
          type: 'note',
          title: 'Synchronous vs asynchronous',
          html: `"Synchronous" means tied to the instruction stream. Run the same program with the same input and the trap happens at the same instruction every time (the divide by zero is always on the same line). "Asynchronous" means it has nothing to do with what the CPU is doing right now: a packet can show up in the middle of any instruction sequence.`,
        },
        {
          type: 'example',
          title: 'What happens on an interrupt',
          steps: [
            `The device raises a signal.`,
            `The CPU finishes whatever instruction it's on.`,
            `The hardware saves the PC and status, switches to kernel mode, and uses the vector table to jump to the handler.`,
            `The handler saves any registers it's going to use, services the device, and then restores them.`,
            `A return-from-interrupt instruction resumes the interrupted program exactly where it left off. Or the OS's scheduler might decide to run a different program instead.`,
          ],
        },
        {
          type: 'table',
          caption: 'Worked example 2.3: Classify each event',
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
          answer: `The hardware timer. Every few milliseconds it raises an interrupt, which forces the CPU into kernel mode and runs the timer handler. Then the scheduler can save the looping program's state and run somebody else. The program can't stop this from happening, because setting the timer and disabling interrupts are both privileged instructions.`,
        },
        {
          type: 'check',
          question: `A page fault happens when a program touches a page that isn't in memory right now. Interrupt or trap?`,
          choices: [
            { text: 'An interrupt, because the disk will be involved.', correct: false, why: `The disk might raise an interrupt later when the page arrives, but the page fault itself is caused by the running instruction.` },
            { text: 'A trap, because it is caused synchronously by the instruction that accessed memory.', correct: true, why: `Right. Run the same instruction again with the same memory state and it faults again. That's what synchronous means.` },
            { text: 'Neither; page faults are handled entirely by the program.', correct: false, why: `The program doesn't even know it happened. The kernel's trap handler brings the page in and restarts the instruction.` },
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
            { term: 'Batch system', html: `1950s to 60s: jobs got collected and run one after another, with no interaction at all. The CPU just sat idle while a job waited for I/O.` },
            { term: 'Multiprogramming', html: `Several jobs are kept in memory, and when one has to wait for I/O, the CPU switches to another. The goal is keeping the CPU busy (high <b>CPU utilization</b>).` },
            { term: 'Time-sharing (multitasking)', html: `The CPU switches among users' programs so fast (using timer interrupts) that each user feels like they've got the machine to themselves. The goal is short <b>response time</b>. UNIX (1970s) grew out of this.` },
            { term: 'Personal and mobile OS', html: `Personal computers (Windows, macOS, Linux desktops), plus mobile OSes (Android, which is built on Linux, and iOS).` },
            { term: 'Multiprocessor / multicore system', html: `Several CPUs sharing memory.` },
            { term: 'Distributed system', html: `Lots of computers on a network working together.` },
            { term: 'Real-time system', html: `Has to meet deadlines (car brakes, pacemakers). A <b>hard</b> real-time system must never miss a deadline, while a <b>soft</b> real-time system meets them most of the time.` },
            { term: 'Virtual machine / hypervisor', html: `A hypervisor lets several OSes run at the same time on one machine, which is how cloud computing works.` },
          ],
        },
        {
          type: 'note',
          title: 'Multiprogramming vs time-sharing',
          html: `Multiprogramming only switches when a job <em>has to wait</em> (for I/O). A job that computes for an hour keeps the CPU for that whole hour. Time-sharing adds switching on a <em>timer</em>, even when the running program could keep going, so every interactive user gets the CPU often. Multiprogramming is after utilization; time-sharing is after response time.`,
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
        { type: 'p', html: `In practice, most real systems are <b>hybrids</b> that mix these structures.` },
        {
          type: 'check',
          question: `Why is a microkernel more robust than a monolithic kernel, but slower?`,
          choices: [
            { text: `Services like drivers run as separate user-level servers. A crash in one of them doesn't take down the kernel, but every request needs message passing, with extra mode switches and copies.`, correct: true, why: `Right. You get robustness from the isolation, and you pay time every time you cross the isolation boundary.` },
            { text: 'Microkernels are written in a slower language.', correct: false, why: `The language has nothing to do with it. The structure (message passing between separate servers) is what makes the difference.` },
            { text: 'Microkernels have no scheduler, so programs wait longer.', correct: false, why: `Scheduling is one of the essentials a microkernel keeps inside the kernel.` },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common mistakes',
          items: [
            `Thinking the OS is "always running" in the background. It isn't. At any instant, the CPU is running some program, and the kernel only runs when something enters it: a system call, an interrupt or a trap.`,
            `Mixing up interrupts and traps. An interrupt is asynchronous and comes from hardware. A trap is synchronous and comes from the current instruction.`,
            `Assuming every library call is a system call. <code>printf</code> is a library function. It formats text into a buffer and only sometimes calls <code>write</code>, which is the actual system call.`,
            `Calling the shell "the OS." The shell is just an ordinary user program that makes system calls.`,
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: `What's in the program counter?`, a: `The address of the next instruction to fetch.` },
    { q: 'Name the two big jobs of an OS.', a: 'Resource manager and abstraction provider.' },
    { q: 'Why do we need a timer interrupt?', a: `So the OS gets control back even if a program never makes a system call. That's what makes preemptive time-sharing possible.` },
    { q: `What's the difference between kernel mode and user mode, and how does a program get from one to the other?`, a: `Kernel mode allows privileged instructions and user mode doesn't. The only way a program gets into kernel mode is through a trap, an interrupt or a system call. The kernel goes back to user mode with a return-from-trap instruction.` },
  ],
  quiz: [
    {
      id: 'ch02-q1',
      question: `In Worked example 2.1, what's in memory[500] right after the ADD instruction runs (before STORE)?`,
      choices: [
        { text: '8', correct: false, why: `ADD only changes register R1. Memory doesn't get updated until STORE runs.` },
        { text: '7', correct: true, why: `Correct. After ADD, R1 = 8, but memory[500] still holds 7. The new value only gets written back by STORE in cycle 3.` },
        { text: '1', correct: false, why: `1 is the immediate operand added to R1. It's never stored in memory[500].` },
        { text: 'Undefined', correct: false, why: `memory[500] started at 7 and nothing has written to it yet, so it's still 7.` },
      ],
    },
    {
      id: 'ch02-q2',
      question: `A program made of 4-byte instructions starts at address 200. After the CPU runs five straight-line instructions (no jumps), what's the PC?`,
      choices: [
        { text: '205', correct: false, why: `The PC moves forward by the instruction size (4 bytes), not by 1 per instruction.` },
        { text: '216', correct: false, why: `That's the address of the fifth instruction (200, 204, 208, 212, 216), and it's already been executed. The PC is now pointing at the next one.` },
        { text: '220', correct: true, why: `Correct. 200 + 5 × 4 = 220, the address of the sixth instruction, which is the next one to fetch.` },
        { text: '200', correct: false, why: `The PC moves forward after every instruction, so there's no way it's still 200.` },
      ],
    },
    {
      id: 'ch02-q3',
      question: `A user program runs an instruction that disables interrupts. What happens?`,
      choices: [
        { text: 'Interrupts are disabled until the program re-enables them.', correct: false, why: `That would let any program hog the CPU forever. Disabling interrupts is privileged.` },
        { text: 'The hardware raises a trap and the OS takes over, usually killing the program.', correct: true, why: `Correct. In user mode (mode bit = 1), privileged instructions are forbidden, and trying one causes a trap into the kernel.` },
        { text: 'The CPU automatically switches to kernel mode and executes it.', correct: false, why: `The CPU never hands out privilege just because you asked. If it did, the mode bit would be pointless.` },
        { text: 'The instruction is silently ignored.', correct: false, why: `The hardware reports the violation with a trap so the OS can deal with the program that tried it.` },
      ],
    },
    {
      id: 'ch02-q4',
      question: `Why does a system call jump to a handler address the OS chose at boot, and not to an address the program supplies?`,
      choices: [
        { text: 'So the program cannot run its own code in kernel mode.', correct: true, why: `Correct. If the caller could pick the target, it could jump to its own code with full privilege and skip all the protection.` },
        { text: 'Because programs do not know any addresses.', correct: false, why: `Programs use addresses all the time. The problem is that letting them pick the kernel entry point would be unsafe.` },
        { text: 'Because it is faster than a normal function call.', correct: false, why: `A trap actually costs more than an ordinary call. The fixed entry point is there for safety.` },
        { text: 'So that the C library does not need to be loaded.', correct: false, why: `The libc wrapper is still the thing that runs the trap instruction. The fixed entry point is a protection mechanism.` },
      ],
    },
    {
      id: 'ch02-q5',
      question: `Which of these is an <b>interrupt</b> and not a trap?`,
      choices: [
        { text: 'The program executes <code>int z = x / 0;</code>', correct: false, why: `Divide-by-zero is caused by the instruction itself, so it's a synchronous trap (exception).` },
        { text: 'The program calls <code>fork()</code>', correct: false, why: `A system call is a trap the running program makes on purpose.` },
        { text: 'The program dereferences a NULL pointer', correct: false, why: `An illegal memory access is a trap (exception), and the OS then sends SIGSEGV.` },
        { text: 'A key is pressed on the keyboard', correct: true, why: `Correct. It comes from a hardware device at a time that has nothing to do with whatever instruction is running, so it's asynchronous.` },
      ],
    },
    {
      id: 'ch02-q6',
      question: `A C program calls <code>printf("hi\\n")</code> ten times in a loop. Which statement is the most accurate?`,
      choices: [
        { text: 'Exactly ten system calls are made, one per printf.', correct: false, why: `printf is a library function. It formats into a buffer and only calls write some of the time.` },
        { text: 'printf runs in kernel mode because it writes to the screen.', correct: false, why: `printf runs in user mode as part of libc. Only the write system call it might make goes into the kernel.` },
        { text: 'printf fills a user-space buffer and calls the write system call only when the buffer is flushed, so there may be fewer than ten system calls.', correct: true, why: `Correct. Library calls and system calls aren't the same thing, and buffering cuts down on the number of expensive traps.` },
        { text: 'No system calls are made at all.', correct: false, why: `The output has to reach a device eventually, and only the kernel can touch devices, so you need at least one write.` },
      ],
    },
    {
      id: 'ch02-q7',
      question: `At a moment when a user program is just computing (no system call, interrupt or trap going on), where's the kernel?`,
      choices: [
        { text: 'Running in parallel on the same core, watching the program.', correct: false, why: `A core runs one instruction stream at a time. The OS isn't "always running".` },
        { text: 'In memory but not executing; it runs again only when entered through a system call, interrupt or trap.', correct: true, why: `Correct. The kernel always stays in memory, but it only executes when something hands control to it.` },
        { text: 'Swapped out to disk until the program finishes.', correct: false, why: `The kernel is always in memory, because it has to be ready to handle the next interrupt instantly.` },
        { text: 'Running inside the shell.', correct: false, why: `The shell is an ordinary user program, not the kernel.` },
      ],
    },
    {
      id: 'ch02-q8',
      question: `Without a timer interrupt, which of these would be impossible?`,
      choices: [
        { text: 'Reading a file', correct: false, why: `Reading a file uses a system call. It doesn't depend on the timer at all.` },
        { text: 'Handling a divide-by-zero', correct: false, why: `That's a trap caused by the instruction itself.` },
        { text: 'Running more than one program over time', correct: false, why: `A multiprogramming system can still switch when a program blocks for I/O. What you lose is the ability to take the CPU away from a program that never blocks or yields.` },
        { text: 'Preempting a program stuck in an infinite loop that makes no system calls', correct: true, why: `Correct. A program like that never goes into the kernel on its own, so only a timer interrupt can force control back to the OS.` },
      ],
    },
    {
      id: 'ch02-q9',
      question: `A system's main design goal is that interactive users see short response times. What type of OS is it?`,
      choices: [
        { text: 'Time-sharing', correct: true, why: `Correct. Time-sharing switches among programs on timer interrupts so each user feels like they've got the machine. The goal is response time.` },
        { text: 'Batch', correct: false, why: `Batch systems didn't have any interaction at all.` },
        { text: 'Multiprogramming (without time-sharing)', correct: false, why: `Plain multiprogramming only switches when a job waits for I/O. What it's after is CPU utilization.` },
        { text: 'Hard real-time', correct: false, why: `Real-time systems are about hitting deadlines, not general interactive response time.` },
      ],
    },
    {
      id: 'ch02-q10',
      question: `In a monolithic kernel, a bug in a network driver dereferences a bad pointer. What's the likely result, compared with a microkernel?`,
      choices: [
        { text: 'Same result in both: only the driver process dies.', correct: false, why: `In a monolithic kernel the driver isn't a separate process. It runs inside the kernel.` },
        { text: 'Monolithic: the whole system can crash; microkernel: the driver server (in user space) dies and can be restarted.', correct: true, why: `Correct. That's the robustness advantage of a microkernel, and you pay for it with message-passing overhead.` },
        { text: 'Monolithic: nothing happens because the kernel is privileged.', correct: false, why: `Privilege means the hardware won't stop the bad access, so the kernel itself crashes.` },
        { text: 'Microkernel: the whole system crashes because drivers are privileged.', correct: false, why: `In a microkernel, drivers run as user-level servers, not inside the kernel.` },
      ],
    },
    {
      id: 'ch02-q11',
      question: `When an interrupt arrives, what does the hardware save automatically before it jumps to the handler?`,
      choices: [
        { text: 'All of RAM', correct: false, why: `Memory stays right where it is. Only the CPU state needed to resume gets saved.` },
        { text: 'Nothing; the handler must save the PC itself.', correct: false, why: `By the time the handler runs, the PC is already pointing at the handler, so the hardware has to save the old PC.` },
        { text: 'The PC and status, then it switches to kernel mode', correct: true, why: `Correct. Then the handler saves any other registers it'll use, and return-from-interrupt restores the PC and status.` },
        { text: 'The contents of the disk controller buffer', correct: false, why: `Servicing the device is the handler's job. It's not part of the automatic hardware save.` },
      ],
    },
  ],
  practice: [
    {
      id: 'ch02-p1',
      level: 'Easy',
      prompt: `List four pieces of hardware a computer needs in order to run a program and save a file, and say what each one does.`,
      answer: `<ul><li>The <b>CPU</b> runs the instructions.</li><li><b>Memory (RAM)</b> holds the running program and its data.</li><li>The <b>disk/SSD</b> stores the file persistently.</li><li>The <b>bus</b> (along with the device controllers) moves data between them.</li><li><b>I/O devices</b> like the keyboard and screen let the user interact.</li></ul>`,
    },
    {
      id: 'ch02-p2',
      level: 'Easy',
      prompt: `Which of these should be privileged instructions? (a) set the value of the timer, (b) read the clock, (c) clear memory, (d) turn off interrupts, (e) switch from user to kernel mode, (f) access an I/O device, (g) add two registers.`,
      answer: `Privileged: <b>(a)</b> set the timer, <b>(c)</b> clear memory (meaning any memory, including other programs' memory), <b>(d)</b> turn off interrupts, <b>(f)</b> access I/O devices.<br><b>(e)</b> is a bit of a trick: the switch to kernel mode only happens through a trap instruction. There's no privileged "set kernel mode" instruction a user program could run.<br><b>(b)</b> Reading the clock and <b>(g)</b> adding two registers are safe to do in user mode.`,
    },
    {
      id: 'ch02-p3',
      level: 'Easy',
      prompt: `Is each of these an interrupt or a trap? (a) the mouse moves, (b) the <code>fork()</code> system call, (c) a page fault, (d) the disk finishes a read.`,
      answer: `(a) Interrupt. (b) Trap (system call). (c) Trap (an exception caused by the instruction). (d) Interrupt.`,
    },
    {
      id: 'ch02-p4',
      level: 'Medium',
      prompt: `Walk through, step by step, how control moves when a user program calls <code>open("notes.txt", O_RDONLY)</code>.`,
      answer: `<ol><li>The program calls the libc wrapper <code>open</code>.</li><li>The wrapper puts the system-call number and the arguments in registers and runs the trap instruction.</li><li>The hardware switches to kernel mode and jumps to the system-call handler.</li><li>The kernel indexes into its system-call table, validates the pathname pointer, walks the directory structure to find the file, checks permissions, creates an open-file entry, and returns a small integer (a file descriptor), or −1 with <code>errno</code> set.</li><li>Return-from-trap switches back to user mode, and the wrapper hands the descriptor back to the program.</li></ol>`,
    },
    {
      id: 'ch02-p5',
      level: 'Medium',
      prompt: `On a time-sharing system, why can't a user program just disable interrupts to protect its critical section?`,
      answer: `Disabling interrupts is a privileged instruction, so you're not allowed to do it in user mode. If you were, a buggy or malicious program could disable interrupts and never give the CPU back, since the timer couldn't preempt it anymore. And it wouldn't even protect anything on a multicore machine, because the other cores keep running.`,
    },
    {
      id: 'ch02-p6',
      level: 'Medium',
      prompt: `Compare multiprogramming and time-sharing. Which goal (CPU utilization or response time) is each one mainly going for?`,
      answer: `Multiprogramming keeps several jobs in memory and switches when one has to wait for I/O. It's going for high <b>CPU utilization</b>. Time-sharing adds frequent, timer-driven switching among interactive users. It's going for short <b>response time</b>.`,
    },
    {
      id: 'ch02-p7',
      level: 'Medium',
      prompt: `Give one advantage and one disadvantage of a microkernel compared with a monolithic kernel.`,
      answer: `<b>Advantage:</b> reliability and security. A driver or file server runs in user space, so if it crashes you can restart it without taking down the kernel. It's also easier to extend.<br><b>Disadvantage:</b> performance overhead. Services talk to each other by message passing, and that needs extra mode switches and copies.`,
    },
    {
      id: 'ch02-p8',
      level: 'Exam',
      prompt: `A program runs <code>while(1);</code> (an infinite loop with no system calls). Explain precisely how the OS still manages to run other programs. Which hardware feature makes that possible?`,
      answer: `The <b>hardware timer</b> raises an interrupt periodically, every few milliseconds. That interrupt forces the CPU into kernel mode and runs the timer handler. The scheduler sees the looping program has used up its time slice, saves its state (a <b>context switch</b>), and dispatches another process. The loop picks up later right where it left off. The program can't stop any of this, because setting the timer and disabling interrupts are privileged.`,
    },
  ],
};
