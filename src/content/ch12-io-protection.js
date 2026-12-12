// Chapter 12 — I/O, protection and security
export default {
  id: 'ch12',
  number: 12,
  slug: 'io-protection-security',
  title: 'I/O, protection and security',
  unit: 'Storage & I/O',
  summary: `How the CPU talks to devices (polling, interrupts and DMA), what the kernel I/O subsystem does for you, how protection works with domains and the access matrix (ACLs vs capabilities), and the basics of security threats and how you defend against them.`,
  bigIdea: `I/O devices are slow and they're all different, and the OS has to move data between them and memory without wasting the CPU's time. Think of waiting for a pizza delivery. You can stand at the window watching the street (<b>polling</b>), get on with your evening until the doorbell rings (<b>interrupts</b>), or have the building concierge take the whole order and only ping you once everything is sitting in your apartment (<b>DMA</b>). Protection and security deal with a totally different question: <b>who is allowed to touch what?</b>`,
  objectives: [
    `Compare polling, interrupt-driven I/O and DMA, and pick the right one for a device by estimating how much CPU it costs.`,
    `Explain what the kernel I/O subsystem gives you: buffering, double buffering, caching, spooling, device drivers, and blocking vs non-blocking vs asynchronous calls.`,
    `Read an access matrix and pull out the ACLs (columns) and capability lists (rows); explain domains and least privilege.`,
    `Describe the CIA goals, authentication, common threats like buffer overflows, and the defenses against them.`,
  ],
  sections: [
    {
      id: 'ch12-io-hw',
      number: '12.1',
      title: 'I/O hardware and techniques',
      blocks: [
        {
          type: 'p',
          html: `You control a device through its <b>device controller</b>, which exposes a handful of registers. Usually there's a <b>status</b> register (is the device busy or ready?), a <b>command</b> register, and some <b>data</b> registers. So the whole question comes down to two things: how does the CPU find out the device is ready, and who copies the data?`,
        },
        {
          type: 'definitions',
          title: 'Three ways to do I/O',
          items: [
            { term: 'Programmed I/O with polling', html: `This is busy-waiting. The CPU keeps reading the device's status register over and over until a "ready" bit is set, then moves the data itself. It's simple, and it's fast if the device is almost always ready, but otherwise it just burns CPU cycles.` },
            { term: 'Interrupt-driven I/O', html: `The CPU kicks off the operation and goes off to do other work. When the device is done it raises an <b>interrupt</b>, and the handler moves the data. That's efficient for slow devices, but every interrupt has some overhead (saving state, running the handler).` },
            { term: 'DMA (direct memory access)', html: `The CPU hands a DMA controller the <b>source</b>, the <b>destination</b> and the <b>byte count</b>. The controller then moves the whole block between the device and memory by itself and raises just <b>one interrupt at the end</b>. It's the best fit for bulk transfers like disk or network data. One catch: the controller briefly fights the CPU for the memory bus (that's called "<b>cycle stealing</b>").` },
            { term: 'Port-mapped I/O', html: `You reach device registers with special instructions like <code>in</code> / <code>out</code>, and they live in their own separate I/O address space.` },
            { term: 'Memory-mapped I/O', html: `Device registers show up at ordinary memory addresses, so plain load and store instructions can access them.` },
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">CPU: read status</div><div class="arrow">not ready → repeat</div><div class="cell warn">busy-wait loop</div><div class="arrow">ready →</div><div class="cell">CPU copies data</div></div>
<div class="diagram flow"><div class="cell">CPU: start I/O</div><div class="arrow">→</div><div class="cell good">CPU runs other work</div><div class="arrow">interrupt →</div><div class="cell">handler copies data</div></div>
<div class="diagram flow"><div class="cell">CPU: program DMA (src, dst, count)</div><div class="arrow">→</div><div class="cell good">CPU runs other work; controller copies the block</div><div class="arrow">1 interrupt →</div><div class="cell">CPU handles completion</div></div>`,
          caption: `Polling (top), interrupt-driven I/O (middle) and DMA (bottom): who's doing the waiting, and who's copying the data.`,
        },
        {
          type: 'note',
          title: 'Why polling is sometimes the best choice',
          html: `Interrupts aren't free. The CPU has to save the running context, jump to the handler, run it, and restore the context, which costs microseconds and messes up the caches. So if the device is going to be ready within a few CPU cycles, just spinning on the status bit for those cycles is cheaper than paying all that overhead. That's exactly why high-speed network and storage drivers switch over to polling when the load gets heavy.`,
        },
        {
          type: 'example',
          title: 'Worked example 12.1: Why DMA wins for bulk data',
          intro: `Say you're reading a 4 KB disk block. Assume each interrupt costs 2 μs of CPU time, and each byte the CPU moves costs 0.01 μs.`,
          steps: [
            `<b>Interrupt per byte</b> (character device style): 4096 interrupts × 2 μs = 8,192 μs, plus 4096 × 0.01 = 41 μs to move the data. That's about <b>8.2 ms</b> of CPU time.`,
            `<b>Interrupt per block, CPU copies</b>: 1 interrupt (2 μs) plus 41 μs to copy, so <b>43 μs</b>.`,
            `<b>DMA</b>: the CPU spends a few μs setting up the transfer, then handles 1 interrupt (2 μs). The controller does the copying, so CPU time ≈ <b>a few μs</b>, and the CPU is free the whole time the transfer runs.`,
          ],
          conclusion: `So interrupts beat polling for slow devices, and DMA beats an interrupt per byte for block devices.`,
        },
        {
          type: 'check',
          question: `A DMA transfer is running. What's the CPU doing?`,
          choices: [
            { text: `Running other work, except that now and then it waits for the memory bus while the controller steals cycles; it handles one interrupt at the end.`, correct: true, why: `Right. The CPU set up the transfer and it'll handle the completion, but it doesn't copy the bytes.` },
            { text: `Nothing I/O-related at all: DMA needs no CPU involvement.`, correct: false, why: `This one catches a lot of people. The CPU still programs the controller (source, destination, count) and services the completion interrupt.` },
            { text: `Copying each byte between the controller and memory.`, correct: false, why: `That's programmed I/O. Getting the CPU out of that copying is the whole point of DMA.` },
          ],
        },
        {
          type: 'heading',
          text: 'The kernel I/O subsystem',
        },
        {
          type: 'definitions',
          title: 'Kernel I/O subsystem services',
          items: [
            { term: 'Buffering', html: `Memory that holds data while it's in transit. It handles <b>speed mismatches</b> (modem vs disk), <b>size mismatches</b> (network packets vs files) and <b>copy semantics</b> (what gets written is the data as it was when you called write, even if the application changes its buffer afterwards).` },
            { term: 'Double buffering', html: `Two buffers. The device fills one while the application empties the other, then they swap, so neither side has to wait on the other.` },
            { term: 'Caching', html: `Keeping copies of disk data in RAM (the <b>page cache</b>) so repeated reads don't have to hit the device. Here's the difference from a buffer: a buffer might hold the only copy of data in transit, while a cache always holds a copy of data that lives somewhere else.` },
            { term: 'Spooling', html: `Queuing up output for a device that can't interleave requests, like a printer. Each job gets written to a spool file and printed whole, one at a time.` },
            { term: 'Device driver', html: `Kernel code that hides how devices differ behind one uniform interface: <b>block devices</b> (disks: read/write/seek blocks), <b>character devices</b> (keyboards: get/put characters) and <b>network sockets</b>.` },
            { term: 'Blocking I/O', html: `The call doesn't return until the operation is done, and the process sleeps in the meantime.` },
            { term: 'Non-blocking I/O', html: `The call returns right away with whatever's available, which might be nothing.` },
            { term: 'Asynchronous I/O', html: `The call starts the operation and returns right away; the process gets notified later once the whole transfer is complete.` },
          ],
        },
        {
          type: 'reveal',
          prompt: `Non-blocking and asynchronous calls both "return immediately". So what's actually different?`,
          answer: `A non-blocking read gives you whatever data is ready <i>now</i> (maybe none), and your program has to come back and ask again later. An asynchronous read hands the whole request to the kernel, which finishes it in the background and tells your program when all of it is done. Non-blocking means "do what you can right now"; asynchronous means "do all of it and let me know when you're finished".`,
        },
        {
          type: 'check',
          question: `A GUI program has to keep redrawing its window and also react to keyboard input. What kind of read on the keyboard fits?`,
          choices: [
            { text: 'Blocking read', correct: false, why: `A blocking read puts the process to sleep until someone presses a key, so the window freezes.` },
            { text: 'Non-blocking read (or select/poll)', correct: true, why: `Right. It checks for input and comes straight back if there isn't any, so the program keeps drawing.` },
            { text: 'Spooling', correct: false, why: `Spooling queues output for devices like printers; it has nothing to do with reading input.` },
          ],
        },
      ],
    },
    {
      id: 'ch12-protection',
      number: '12.2',
      title: 'Protection',
      blocks: [
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Protection', html: `The internal mechanisms that control which processes or users can access which resources.` },
            { term: 'Security', html: `Defending the system against attacks from outside and inside. Protection is the <b>mechanism</b>; security is the bigger <b>goal</b>.` },
            { term: 'Principle of least privilege', html: `Give every program, user and process only the rights it needs to do its job, and nothing extra. That way, if it gets compromised, the damage stays limited to those rights.` },
            { term: 'Protection domain', html: `A set of (object, rights) pairs. A process runs in one domain at a time (on UNIX the domain is the user ID, and <b>setuid</b> programs switch domains).` },
            { term: 'Access matrix', html: `Rows are domains, columns are objects, and entry (D, O) is the set of rights.` },
            { term: 'Access-control list (ACL)', html: `The access matrix stored <b>by column</b>: each object keeps its own list of domains and their rights.` },
            { term: 'Capability list', html: `The access matrix stored <b>by row</b>: each domain holds a list of (object, rights) entries. Think of them as unforgeable tickets the domain shows when it wants to use an object.` },
          ],
        },
        {
          type: 'table',
          caption: `Access matrix for Worked example 12.2 (an empty cell means no rights)`,
          headers: ['Domain', 'F1', 'F2', 'F3', 'Printer'],
          rows: [
            ['D1', 'read', '', 'read', ''],
            ['D2', '', '', '', 'print'],
            ['D3', '', 'read', 'execute', ''],
            ['D4', 'read, write', '', 'read, write', ''],
          ],
        },
        {
          type: 'example',
          title: 'Worked example 12.2: Reading an access matrix',
          intro: `Use the matrix above. Each row is a domain and each column is an object.`,
          steps: [
            `Can a process in D3 write F2? Entry (D3, F2) = {read}, so <b>no</b>.`,
            `ACL for F3 (just read down the F3 column): D1: read; D3: execute; D4: read, write.`,
            `Capability list for D4 (read across the D4 row): F1: read, write; F3: read, write.`,
            `The trade-off: ACLs make "who can access this file?" easy to answer and easy to revoke. Capabilities make "what can this process access?" easy, but revoking them is a pain.`,
          ],
        },
        {
          type: 'note',
          title: 'Why revoking capabilities is hard',
          html: `With an ACL, the object holds the list, so you just delete one entry on the object and that domain's access is gone instantly. Capabilities live with the domains themselves, and they might have been copied and passed around, so to revoke access the system has to track down every copy somehow (or invalidate them indirectly, say by changing the object's identity).`,
        },
        {
          type: 'p',
          html: `<b>UNIX file permissions</b> are basically a compressed ACL: three classes (owner, group, other) × three rights (r, w, x). For example, <code>-rw-r-----</code> (640) means the owner can read and write, the group can read, and everyone else gets nothing. Instead of listing every user, the ACL only stores three entries. That's compact, but it can't say "Ana and Ben but not Carl" unless those people share a group.`,
        },
        {
          type: 'check',
          question: `An admin asks: "Which users can read payroll.xlsx?" Which form of the access matrix answers that most directly?`,
          choices: [
            { text: 'The ACL of payroll.xlsx', correct: true, why: `Right. The ACL is the file's column of the matrix: every domain and its rights on that one object.` },
            { text: 'The capability lists of all domains', correct: false, why: `Capability lists are rows. To answer a per-object question you'd have to scan every single domain's list.` },
            { text: 'The protection domain of the administrator', correct: false, why: `That only tells you what the admin can access, not who can access the file.` },
          ],
        },
      ],
    },
    {
      id: 'ch12-security',
      number: '12.3',
      title: 'Security basics',
      blocks: [
        {
          type: 'definitions',
          title: 'Goals, authentication, threats and defenses',
          items: [
            { term: 'CIA goals', html: `<b>Confidentiality</b> (nobody reads what they're not authorized to), <b>integrity</b> (nobody modifies what they're not authorized to) and <b>availability</b> (no denial of service).` },
            { term: 'Authentication', html: `Proving who you are with something you <b>know</b> (a password), something you <b>have</b> (a token) or something you <b>are</b> (a biometric). Passwords should be stored as <b>salted hashes</b>, never as plain text.` },
            { term: 'Trojan horse', html: `Code that looks useful but does harm.` },
            { term: 'Trap door', html: `A hidden way in that skips normal authentication.` },
            { term: 'Buffer overflow', html: `Writing past the end of an array to overwrite the return address and run injected code (this is why unchecked copies like <code>strcpy</code> into a fixed-size buffer are dangerous).` },
            { term: 'Virus', html: `Code that attaches itself to other programs and spreads when they run.` },
            { term: 'Worm', html: `A program that spreads on its own over the network.` },
            { term: 'Denial of service', html: `An attack on availability: flooding a system so legitimate users can't use it.` },
            { term: 'Privilege escalation', html: `Getting more rights than you were granted, like going from an ordinary account to root.` },
            { term: 'Defenses', html: `Least privilege, input validation and bounds-checked functions, <b>stack canaries</b>, <b>non-executable stacks</b>, <b>ASLR</b> (address-space layout randomization), encryption (symmetric like AES; asymmetric/public-key like RSA), firewalls, auditing and logging, and patching promptly.` },
          ],
        },
        {
          type: 'note',
          title: 'Why salted hashes?',
          html: `A <b>hash</b> is one-way. The system stores hash(password), and at login it compares hash(typed password) against that, so someone who steals the password file doesn't get the passwords directly. A <b>salt</b> is a random value stored with each entry and mixed in: hash(salt + password). Now two users with the same password end up with different hashes, and an attacker can't run one precomputed table of hashes against every account.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram stack"><div class="cell">caller's frame</div><div class="cell bad">saved return address <small>overwritten → points to attacker code</small></div><div class="cell warn">canary <small>checked before return</small></div><div class="cell accent">char buf[64] <small>input copied here, overflowing upward</small></div></div>`,
          caption: `A stack buffer overflow: an unchecked copy into buf runs past the end and heads for the saved return address. A stack canary sitting between them gets overwritten first, so the corruption is caught before the function returns.`,
        },
        {
          type: 'note',
          title: 'How each defense breaks the attack',
          html: `<ul><li><b>Bounds-checked input</b> (<code>fgets</code>, <code>snprintf</code>) keeps the overflow from happening at all.</li><li><b>Stack canaries</b> notice that the return address area got overwritten and abort instead of returning.</li><li><b>Non-executable stacks</b> mean injected code on the stack simply can't run.</li><li><b>ASLR</b> randomizes where the stack and libraries live, so the attacker doesn't know what address to jump to.</li><li><b>Least privilege</b> limits what the attacker gets if everything else fails.</li></ul>`,
        },
        {
          type: 'check',
          question: `ASLR is on, but the stack is executable and there are no canaries. What exactly does ASLR make harder for a buffer-overflow attacker?`,
          choices: [
            { text: 'Overflowing the buffer in the first place', correct: false, why: `ASLR doesn't stop the overflow at all; only bounds checking does that.` },
            { text: `Knowing which address to write into the return address so execution lands on the attacker's code`, correct: true, why: `Right. With randomized addresses, the attacker has to guess where the injected code or the library functions are.` },
            { text: 'Reading the password file', correct: false, why: `ASLR is about a process's memory layout, not file permissions.` },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common mistakes',
          items: [
            `Saying DMA "needs no CPU at all". The CPU still sets up the transfer and handles the completion interrupt.`,
            `Saying polling is always bad. For a really fast device that's almost always ready, polling can beat the interrupt overhead.`,
            `Mixing up ACLs (per object, a column) and capability lists (per domain, a row).`,
            `Treating protection and security as if they mean the same thing.`,
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: `When is polling better than interrupts?`, a: `When the device gets ready really quickly (within a few cycles), so busy-waiting costs less than an interrupt's overhead.` },
    { q: `What does a DMA controller need from the CPU to start a transfer?`, a: `The source and destination addresses and the byte count, plus which direction to go.` },
    { q: `What's the principle of least privilege?`, a: `Give each subject only the rights it needs for its task.` },
    { q: `Which view of the access matrix gives you ACLs?`, a: `Storing it by column, so each object gets its list of domains and their rights.` },
  ],
  quiz: [
    {
      id: 'ch12-q1',
      question: `A device interrupts once per byte at 20,000 bytes/s, and each interrupt costs 4 μs of CPU time. What fraction of the CPU does that eat?`,
      choices: [
        { text: '0.8%', correct: false, why: `You're off by a factor of 10. 20,000 × 4 μs = 80,000 μs = 0.08 s per second.` },
        { text: '8%', correct: true, why: `Right. 20,000 × 4 μs = 80,000 μs = 0.08 s of CPU every second, which is 8%.` },
        { text: '80%', correct: false, why: `Off by a factor of 10 the other way; 80,000 μs is 0.08 s, not 0.8 s.` },
        { text: '5%', correct: false, why: `That's the guide's practice answer for 10,000 bytes/s at 5 μs. Redo it with these numbers.` },
      ],
    },
    {
      id: 'ch12-q2',
      question: `Why does DMA cut CPU time so dramatically for a 4 KB disk read compared with an interrupt per byte?`,
      choices: [
        { text: 'DMA transfers data faster over the bus than the CPU can.', correct: false, why: `Bus speed isn't the main win. It's about who does the work and how often the CPU gets interrupted.` },
        { text: 'It replaces 4096 interrupts (and 4096 CPU copies) with one setup and one completion interrupt.', correct: true, why: `Right. In Worked example 12.1, 8,192 μs of interrupt overhead plus 41 μs of copying shrinks to a few μs.` },
        { text: 'DMA does not use memory at all; data goes straight to the program.', correct: false, why: `DMA moves data into memory. That's literally what "direct memory access" means.` },
        { text: 'DMA disables interrupts so none of their overhead is paid.', correct: false, why: `DMA still raises one interrupt when the transfer finishes.` },
      ],
    },
    {
      id: 'ch12-q3',
      question: `When can polling beat interrupt-driven I/O?`,
      choices: [
        { text: 'When the device is slow and rarely ready', correct: false, why: `Then polling wastes a ton of CPU just spinning; interrupts are the right call here.` },
        { text: 'When transfers are large blocks of data', correct: false, why: `Large blocks are a job for DMA.` },
        { text: 'When the device will be ready within a few CPU cycles, so spinning costs less than saving state and running a handler', correct: true, why: `Right. The interrupt overhead is fixed, so if the wait is shorter than that overhead, polling wins.` },
        { text: 'Never; polling is always worse', correct: false, why: `That's one of the listed common mistakes. For a very fast device, polling can be cheaper.` },
      ],
    },
    {
      id: 'ch12-q4',
      question: `An application calls <code>write(fd, buf, n)</code> and right away overwrites <code>buf</code> with new data. Which kernel service guarantees the device still gets the old data?`,
      choices: [
        { text: 'Buffering with copy semantics: the kernel copies buf into its own buffer during the write call.', correct: true, why: `Right. Copy semantics means what gets written is the data as it was at the moment of the call.` },
        { text: 'Spooling', correct: false, why: `Spooling queues whole jobs for devices that can't interleave, like printers. It isn't about protecting the application's buffer.` },
        { text: 'Caching', correct: false, why: `Caching keeps copies of disk data so reads are faster; the guarantee here comes from buffering's copy semantics.` },
        { text: 'Nothing; the device may get the new data.', correct: false, why: `The kernel provides copy semantics precisely so applications can safely reuse their buffers.` },
      ],
    },
    {
      id: 'ch12-q5',
      question: `Why does a printer need spooling when a disk doesn't?`,
      choices: [
        { text: 'Printers are faster than disks.', correct: false, why: `Printers are way slower, and speed isn't the reason anyway.` },
        { text: 'A printer cannot interleave requests: pages from two jobs mixed together would be useless, so each job is queued and printed whole.', correct: true, why: `Right. A disk can handle interleaved requests from lots of processes, but a printer's output has to stay grouped by job.` },
        { text: 'Disks have DMA and printers do not.', correct: false, why: `Whether a device uses DMA has nothing to do with whether its requests can be interleaved.` },
        { text: 'Spooling encrypts print jobs.', correct: false, why: `Spooling is queuing, not encryption.` },
      ],
    },
    {
      id: 'ch12-q6',
      question: `Using the access matrix from Worked example 12.2, which domains show up in the ACL of F1?`,
      choices: [
        { text: 'D1 (read) and D4 (read, write)', correct: true, why: `Right. The F1 column only has entries in rows D1 and D4.` },
        { text: 'D1 (read) and D3 (execute)', correct: false, why: `D3's execute right is on F3, not F1.` },
        { text: 'D4 only', correct: false, why: `D1 also has read on F1.` },
        { text: 'D1, D2, D3 and D4', correct: false, why: `An ACL only lists domains that actually have rights. D2 and D3 have empty entries for F1.` },
      ],
    },
    {
      id: 'ch12-q7',
      question: `A system gives each process unforgeable tickets naming the objects and rights it's allowed to use. Which part of the access matrix is it storing, and what's the main weakness?`,
      choices: [
        { text: 'Columns (ACLs); answering "who can access this object?" is hard', correct: false, why: `Tickets held by a domain are rows, not columns.` },
        { text: 'Rows (capability lists); revoking a right is hard, because copies of the ticket may be spread among domains', correct: true, why: `Right. Capabilities make "what can this process access?" easy, but revocation is hard.` },
        { text: 'Rows (capability lists); they cannot express read and write separately', correct: false, why: `Each capability carries its own set of rights, so read and write are separate.` },
        { text: `The diagonal; they only cover each domain's own files`, correct: false, why: `The matrix has domains on one axis and objects on the other, so there's no meaningful diagonal.` },
      ],
    },
    {
      id: 'ch12-q8',
      question: `What are the permissions <code>-rwxr-x--x</code> in octal?`,
      choices: [
        { text: '751', correct: true, why: `Right. rwx = 4+2+1 = 7, r-x = 4+1 = 5, --x = 1.` },
        { text: '754', correct: false, why: `The last class is --x (execute only) = 1, not r-- = 4.` },
        { text: '761', correct: false, why: `The group class is r-x = 5, not rw- = 6.` },
        { text: '571', correct: false, why: `The order is owner, group, others, so 7 comes first.` },
      ],
    },
    {
      id: 'ch12-q9',
      question: `Why is a buffer overflow in a <b>setuid root</b> program a bigger deal than one in an ordinary program?`,
      choices: [
        { text: 'setuid programs have larger stacks.', correct: false, why: `Stack size has nothing to do with it; the problem is the privilege the code runs with.` },
        { text: `The program runs with root's privileges whoever starts it, so injected code also runs as root: a privilege escalation.`, correct: true, why: `Right. setuid switches the process into root's protection domain, so a hijacked return address hands the attacker root.` },
        { text: 'setuid programs disable stack canaries.', correct: false, why: `Canaries are a compiler feature and don't depend on setuid.` },
        { text: 'Only setuid programs can be overflowed.', correct: false, why: `Any program that copies unchecked input into a fixed buffer can overflow; setuid just makes the result far more dangerous.` },
      ],
    },
    {
      id: 'ch12-q10',
      question: `A system stores hash(password) with no salt, and two users pick the same password. What's the problem?`,
      choices: [
        { text: 'Neither user can log in.', correct: false, why: `Login still works fine: the hash of the typed password matches the stored hash.` },
        { text: 'The passwords are stored in plain text.', correct: false, why: `They're hashed, which is one-way. The problem is that identical inputs give identical outputs.` },
        { text: 'Their stored hashes are identical, so cracking one cracks both, and one precomputed table of hashes works against every account.', correct: true, why: `Right. A random per-user salt makes equal passwords hash differently and kills precomputed tables.` },
        { text: 'The hashes violate availability in the CIA triad.', correct: false, why: `The weakness hurts the confidentiality of the passwords, not availability.` },
      ],
    },
    {
      id: 'ch12-q11',
      question: `Which pairing of term and meaning is correct?`,
      choices: [
        { text: 'Protection is the broad goal; security is the mechanism.', correct: false, why: `Backwards. Protection is the internal mechanism; security is the broader goal of defending against attacks.` },
        { text: 'A worm needs to attach to another program to spread.', correct: false, why: `That's a virus. A worm spreads on its own over the network.` },
        { text: 'Integrity means no unauthorized modification.', correct: true, why: `Right. Confidentiality is no unauthorized reading, and availability is no denial of service.` },
        { text: 'A Trojan horse is a hidden entry point left by a programmer.', correct: false, why: `That's a trap door. A Trojan horse is code that looks useful but does harm.` },
      ],
    },
  ],
  practice: [
    {
      id: 'ch12-p1',
      level: 'Easy',
      prompt: `Match each device to the best technique (polling, interrupts or DMA): (a) a keyboard, (b) an SSD reading 1 MB, (c) a status bit that turns ready within a few CPU cycles.`,
      answer: `(a) <b>Interrupts</b>: keystrokes are rare and you can't predict them.<br>(b) <b>DMA</b>: it's a bulk block transfer.<br>(c) <b>Polling</b>: it'll be ready almost immediately, so an interrupt's overhead would cost more.`,
    },
    {
      id: 'ch12-p2',
      level: 'Easy',
      prompt: `Give three reasons the kernel does buffering.`,
      answer: `<ol><li>To deal with a <b>speed mismatch</b> between producer and consumer (network vs disk).</li><li>To deal with a <b>transfer-size mismatch</b> (packets vs blocks).</li><li>To provide <b>copy semantics</b> (what gets written is the data as it was when the write call happened, even if the application changes its buffer afterwards).</li></ol>`,
    },
    {
      id: 'ch12-p3',
      level: 'Medium',
      prompt: `A device raises an interrupt per byte at 10,000 bytes/s, and each interrupt costs 5 μs. What fraction of the CPU goes to servicing it? What if it ran at 1,000,000 bytes/s?`,
      answer: `10,000 interrupts/s × 5 μs = 50,000 μs = 0.05 s of CPU per second, so <b>5%</b>.<br>At 1,000,000 bytes/s: 1,000,000 × 5 μs = 5 s per second, which is <b>500%</b>. That's impossible, since the CPU can't keep up. This is exactly where you want DMA, or at least block-sized interrupts.`,
    },
    {
      id: 'ch12-p4',
      level: 'Medium',
      prompt: `Using the access matrix in Worked example 12.2, write out the ACL for F1 and the capability list for D1. Can D2 read F1?`,
      answer: `ACL for F1: D1: read; D4: read, write.<br>Capability list for D1: F1: read; F3: read.<br>D2 has no entry for F1, so <b>no</b>, it can't read F1.`,
    },
    {
      id: 'ch12-p5',
      level: 'Medium',
      prompt: `Explain how a buffer overflow in a setuid root program could get an attacker root access. Name two defenses.`,
      answer: `A setuid root program runs with root privileges no matter who starts it. If it copies attacker-controlled input into a fixed-size stack buffer without checking the length, the attacker can overwrite the saved return address so the function "returns" into injected code (or into existing library code). That code now runs as root, for example to start a root shell.<br>Defenses: bounds-checked input (<code>snprintf</code> / <code>fgets</code>), stack canaries, non-executable stacks, ASLR, and least privilege (drop root as soon as you can).`,
    },
    {
      id: 'ch12-p6',
      level: 'Medium',
      prompt: `What's the difference between blocking, non-blocking and asynchronous I/O? Give one example use of each.`,
      answer: `<ul><li><b>Blocking</b>: the call doesn't return until it's done, and the process sleeps (an ordinary file read in a simple program).</li><li><b>Non-blocking</b>: it returns right away with whatever data is available, possibly none (a GUI checking for keyboard input without freezing; a server using <code>select</code> / <code>poll</code>).</li><li><b>Asynchronous</b>: it starts the operation and returns, and the process gets notified later when the whole transfer is complete (a database firing off lots of disk reads at once with <code>aio_read</code> or <code>io_uring</code>).</li></ul>`,
    },
  ],
};
