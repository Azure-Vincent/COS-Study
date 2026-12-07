// Chapter 12 — I/O, protection and security
export default {
  id: 'ch12',
  number: 12,
  slug: 'io-protection-security',
  title: 'I/O, protection and security',
  unit: 'Storage & I/O',
  summary: 'Polling, interrupts and DMA; the kernel I/O subsystem; protection domains and the access matrix (ACLs vs capabilities); and the basics of security threats and defenses.',
  bigIdea: `I/O devices are slow and varied, and the OS must move data between them and memory without wasting the CPU's time. It is like waiting for a pizza delivery: you can stand at the window watching the street (<b>polling</b>), go about your business until the doorbell rings (<b>interrupts</b>), or have a building concierge receive the whole order and only tell you when everything is in your apartment (<b>DMA</b>). Protection and security answer a different question: <b>who is allowed to touch what?</b>`,
  objectives: [
    'Compare polling, interrupt-driven I/O and DMA, and pick the right one for a device by estimating CPU overhead.',
    'Explain the kernel I/O services: buffering, double buffering, caching, spooling, device drivers, and blocking vs non-blocking vs asynchronous calls.',
    'Read an access matrix and derive ACLs (columns) and capability lists (rows); explain domains and least privilege.',
    'Describe the CIA goals, authentication, common threats such as buffer overflows, and their defenses.',
  ],
  sections: [
    {
      id: 'ch12-io-hw',
      number: '12.1',
      title: 'I/O hardware and techniques',
      blocks: [
        {
          type: 'p',
          html: `A device is controlled through a <b>device controller</b> that exposes a few registers: typically a <b>status</b> register (is the device busy or ready?), a <b>command</b> register, and <b>data</b> registers. The question is how the CPU learns that the device is ready and who copies the data.`,
        },
        {
          type: 'definitions',
          title: 'Three ways to do I/O',
          items: [
            { term: 'Programmed I/O with polling', html: 'Busy-waiting: the CPU repeatedly reads the device\'s status register until a "ready" bit is set, then moves the data itself. It is simple and fast if the device is almost always ready, but it wastes CPU cycles otherwise.' },
            { term: 'Interrupt-driven I/O', html: 'The CPU starts the operation and goes off to do other work. The device raises an <b>interrupt</b> when it is done, and the handler moves the data. That is efficient for slow devices, but each interrupt has overhead (saving state, running the handler).' },
            { term: 'DMA (direct memory access)', html: 'The CPU gives a DMA controller the <b>source</b>, the <b>destination</b> and the <b>byte count</b>. The controller moves the whole block between the device and memory on its own and raises <b>one interrupt at the end</b>. It is best for bulk transfers such as disk or network data. The controller briefly competes with the CPU for the memory bus ("<b>cycle stealing</b>").' },
            { term: 'Port-mapped I/O', html: 'Device registers are reached with special instructions such as <code>in</code> / <code>out</code>, in a separate I/O address space.' },
            { term: 'Memory-mapped I/O', html: 'Device registers appear at ordinary memory addresses, so normal load and store instructions access them.' },
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">CPU: read status</div><div class="arrow">not ready → repeat</div><div class="cell warn">busy-wait loop</div><div class="arrow">ready →</div><div class="cell">CPU copies data</div></div>
<div class="diagram flow"><div class="cell">CPU: start I/O</div><div class="arrow">→</div><div class="cell good">CPU runs other work</div><div class="arrow">interrupt →</div><div class="cell">handler copies data</div></div>
<div class="diagram flow"><div class="cell">CPU: program DMA (src, dst, count)</div><div class="arrow">→</div><div class="cell good">CPU runs other work; controller copies the block</div><div class="arrow">1 interrupt →</div><div class="cell">CPU handles completion</div></div>`,
          caption: 'Polling (top), interrupt-driven I/O (middle) and DMA (bottom): who waits, and who copies the data.',
        },
        {
          type: 'note',
          title: 'Why polling is sometimes the best choice',
          html: `An interrupt is not free: the CPU must save the running context, jump to the handler, run it, and restore the context, which costs microseconds and pollutes caches. If the device will be ready within a few CPU cycles, spinning on the status bit for those cycles is cheaper than paying that overhead. High-speed network and storage drivers switch to polling under heavy load for exactly this reason.`,
        },
        {
          type: 'example',
          title: 'Worked example 12.1 — Why DMA wins for bulk data',
          intro: 'Read a 4 KB disk block. Suppose each interrupt costs 2 μs of CPU time, and each byte moved by the CPU costs 0.01 μs.',
          steps: [
            '<b>Interrupt per byte</b> (character device style): 4096 interrupts × 2 μs = 8,192 μs, plus 4096 × 0.01 = 41 μs to move the data. That is about <b>8.2 ms</b> of CPU time.',
            '<b>Interrupt per block, CPU copies</b>: 1 interrupt (2 μs) plus 41 μs to copy = <b>43 μs</b>.',
            '<b>DMA</b>: the CPU spends a few μs setting up the transfer, then 1 interrupt (2 μs). The controller copies the data, so CPU time ≈ <b>a few μs</b>, and the CPU is free during the transfer.',
          ],
          conclusion: 'Interrupts beat polling for slow devices, and DMA beats interrupts-per-byte for block devices.',
        },
        {
          type: 'check',
          question: 'A DMA transfer is running. What is the CPU doing?',
          choices: [
            { text: 'Running other work, except that it occasionally waits for the memory bus while the controller steals cycles; it handles one interrupt at the end.', correct: true, why: 'Correct. The CPU set up the transfer and will handle its completion, but it does not copy the bytes.' },
            { text: 'Nothing related to I/O at all: DMA needs no CPU involvement.', correct: false, why: 'A common mistake. The CPU still programs the controller (source, destination, count) and services the completion interrupt.' },
            { text: 'Copying each byte between the controller and memory.', correct: false, why: 'That is programmed I/O. Removing that copying from the CPU is the whole point of DMA.' },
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
            { term: 'Buffering', html: 'Memory that holds data in transit. It handles <b>speed mismatches</b> (modem vs disk), <b>size mismatches</b> (network packets vs files) and <b>copy semantics</b> (the data written is the data as it was when write was called, even if the application changes its buffer afterwards).' },
            { term: 'Double buffering', html: 'Two buffers: the device fills one buffer while the application empties the other, then they swap, so neither side waits for the other.' },
            { term: 'Caching', html: 'Keeping copies of disk data in RAM (the <b>page cache</b>) so repeated reads avoid the device. A buffer may hold the only copy of data in transit; a cache always holds a copy of data that lives elsewhere.' },
            { term: 'Spooling', html: 'Queuing output for a device that cannot interleave requests, such as a printer: each job is written to a spool file and printed whole, one at a time.' },
            { term: 'Device driver', html: 'Kernel code that hides device differences behind a uniform interface: <b>block devices</b> (disks: read/write/seek blocks), <b>character devices</b> (keyboards: get/put characters) and <b>network sockets</b>.' },
            { term: 'Blocking I/O', html: 'The call returns only when the operation is done; the process sleeps meanwhile.' },
            { term: 'Non-blocking I/O', html: 'The call returns immediately with whatever is available, possibly nothing.' },
            { term: 'Asynchronous I/O', html: 'The call starts the operation and returns immediately; the process is notified later when the whole transfer completes.' },
          ],
        },
        {
          type: 'reveal',
          prompt: 'Non-blocking and asynchronous calls both "return immediately". What is the real difference?',
          answer: 'A non-blocking read returns whatever data is ready <i>now</i> (maybe none), and the program must ask again later. An asynchronous read hands the whole request to the kernel, which completes it in the background and notifies the program when all of it is done. Non-blocking says "do what you can right now"; asynchronous says "do all of it and tell me when you are finished".',
        },
        {
          type: 'check',
          question: 'A GUI program must keep redrawing its window while also reacting to keyboard input. Which kind of read on the keyboard fits?',
          choices: [
            { text: 'Blocking read', correct: false, why: 'A blocking read would put the process to sleep until a key is pressed, freezing the window.' },
            { text: 'Non-blocking read (or select/poll)', correct: true, why: 'Correct. It checks for input and returns immediately if there is none, so the program keeps drawing.' },
            { text: 'Spooling', correct: false, why: 'Spooling queues output for devices like printers; it does not apply to reading input.' },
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
            { term: 'Protection', html: 'Internal mechanisms that control which processes or users may access which resources.' },
            { term: 'Security', html: 'Defending the system against external and internal attacks. Protection is the <b>mechanism</b>, and security is the broader <b>goal</b>.' },
            { term: 'Principle of least privilege', html: 'Give each program, user and process only the rights it needs to do its job, and no more. If it is compromised, the damage is limited to those rights.' },
            { term: 'Protection domain', html: 'A set of (object, rights) pairs. A process runs in one domain at a time (on UNIX, the domain is the user ID; <b>setuid</b> programs switch domains).' },
            { term: 'Access matrix', html: 'Rows = domains, columns = objects, and entry (D, O) = the set of rights.' },
            { term: 'Access-control list (ACL)', html: 'The access matrix stored <b>by column</b>: each object keeps the list of domains and their rights.' },
            { term: 'Capability list', html: 'The access matrix stored <b>by row</b>: each domain holds a list of (object, rights) entries, unforgeable tickets the domain presents to use an object.' },
          ],
        },
        {
          type: 'table',
          caption: 'Access matrix for Worked example 12.2 (empty cell = no rights)',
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
          title: 'Worked example 12.2 — Reading an access matrix',
          intro: 'Use the matrix above. A row is a domain; a column is an object.',
          steps: [
            'Can a process in D3 write F2? The entry (D3, F2) = {read}, so <b>no</b>.',
            'ACL for F3 (the F3 column): D1: read; D3: execute; D4: read, write.',
            'Capability list for D4 (the D4 row): F1: read, write; F3: read, write.',
            'Trade-off: ACLs make "who can access this file?" easy to answer and revoke. Capabilities make "what can this process access?" easy, but revoking them is hard.',
          ],
        },
        {
          type: 'note',
          title: 'Why revoking capabilities is hard',
          html: `With an ACL, the object holds the list, so removing one entry from the object instantly revokes that domain's access. Capabilities are held by the domains themselves, possibly copied and passed on, so the system must somehow find every copy (or invalidate them indirectly, for example by changing the object's identity) to revoke access.`,
        },
        {
          type: 'p',
          html: `<b>UNIX file permissions</b> are a compressed ACL: three classes (owner, group, other) × three rights (r, w, x). Example: <code>-rw-r-----</code> (640) means the owner can read and write, the group can read, and others have no access. Instead of listing every user, the ACL stores only three entries, which is compact but cannot express "Ana and Ben but not Carl" unless they share a group.`,
        },
        {
          type: 'check',
          question: 'An administrator asks: "Which users can read payroll.xlsx?" Which representation of the access matrix answers this most directly?',
          choices: [
            { text: 'The ACL of payroll.xlsx', correct: true, why: 'Correct. The ACL is the file\'s column of the matrix: every domain and its rights on that one object.' },
            { text: 'The capability lists of all domains', correct: false, why: 'Capability lists are rows. To answer a per-object question you would have to scan every domain\'s list.' },
            { text: 'The protection domain of the administrator', correct: false, why: 'That shows only what the administrator can access, not who can access the file.' },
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
            { term: 'CIA goals', html: '<b>Confidentiality</b> (no unauthorized reading), <b>integrity</b> (no unauthorized modification) and <b>availability</b> (no denial of service).' },
            { term: 'Authentication', html: 'Proving identity with something you <b>know</b> (a password), <b>have</b> (a token) or <b>are</b> (a biometric). Passwords should be stored as <b>salted hashes</b>, never as plain text.' },
            { term: 'Trojan horse', html: 'Useful-looking code that does harm.' },
            { term: 'Trap door', html: 'A hidden entry point that bypasses normal authentication.' },
            { term: 'Buffer overflow', html: 'Writing past the end of an array to overwrite the return address and run injected code (the danger of unchecked copies such as <code>strcpy</code> into a fixed-size buffer).' },
            { term: 'Virus', html: 'Code that attaches itself to other programs and spreads when they run.' },
            { term: 'Worm', html: 'A program that spreads by itself over the network.' },
            { term: 'Denial of service', html: 'An attack on availability: overwhelming a system so legitimate users cannot use it.' },
            { term: 'Privilege escalation', html: 'Gaining rights beyond those granted, for example getting root from an ordinary account.' },
            { term: 'Defenses', html: 'Least privilege, input validation and bounds-checked functions, <b>stack canaries</b>, <b>non-executable stacks</b>, <b>ASLR</b> (address-space layout randomization), encryption (symmetric such as AES; asymmetric/public-key such as RSA), firewalls, auditing and logging, and prompt patching.' },
          ],
        },
        {
          type: 'note',
          title: 'Why salted hashes?',
          html: `A <b>hash</b> is one-way: the system stores hash(password) and, at login, compares hash(typed password) with it, so a stolen password file does not reveal the passwords directly. A <b>salt</b> is a random value stored with each entry and mixed in, hash(salt + password). Two users with the same password get different hashes, and an attacker cannot use one precomputed table of hashes against every account.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram stack"><div class="cell">caller's frame</div><div class="cell bad">saved return address <small>overwritten → points to attacker code</small></div><div class="cell warn">canary <small>checked before return</small></div><div class="cell accent">char buf[64] <small>input copied here, overflowing upward</small></div></div>`,
          caption: 'A stack buffer overflow: an unchecked copy into buf runs past its end toward the saved return address. A stack canary placed between them is overwritten first, so the corruption is detected before the function returns.',
        },
        {
          type: 'note',
          title: 'How each defense breaks the attack',
          html: `<ul><li><b>Bounds-checked input</b> (<code>fgets</code>, <code>snprintf</code>) stops the overflow from happening at all.</li><li><b>Stack canaries</b> detect that the return address area was overwritten and abort instead of returning.</li><li><b>Non-executable stacks</b> make injected code on the stack impossible to run.</li><li><b>ASLR</b> randomizes where the stack and libraries live, so the attacker does not know what address to jump to.</li><li><b>Least privilege</b> limits what the attacker gains if everything else fails.</li></ul>`,
        },
        {
          type: 'check',
          question: 'ASLR is enabled but the stack is executable and there are no canaries. What does ASLR specifically make harder for a buffer-overflow attacker?',
          choices: [
            { text: 'Overflowing the buffer in the first place', correct: false, why: 'ASLR does nothing to prevent the overflow; only bounds checking does.' },
            { text: 'Knowing which address to write into the return address so that execution lands on the attacker\'s code', correct: true, why: 'Correct. With randomized addresses, the attacker must guess where the injected code or library functions are.' },
            { text: 'Reading the password file', correct: false, why: 'ASLR concerns memory layout of a process, not file permissions.' },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common mistakes',
          items: [
            'Saying DMA "needs no CPU at all". The CPU still sets up the transfer and handles the completion interrupt.',
            'Saying polling is always bad. For a very fast device that is almost always ready, polling can beat the interrupt overhead.',
            'Mixing up ACLs (per object, a column) and capability lists (per domain, a row).',
            'Treating protection and security as synonyms.',
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'When is polling better than interrupts?', a: 'When the device becomes ready very quickly (within a few cycles), so busy-waiting costs less than an interrupt\'s overhead.' },
    { q: 'What does a DMA controller need from the CPU to start a transfer?', a: 'The source and destination addresses and the byte count, plus the direction.' },
    { q: 'What is the principle of least privilege?', a: 'Give each subject only the rights it needs for its task.' },
    { q: 'Which view of the access matrix gives ACLs?', a: 'Storing it by column, so each object gets the list of domains and their rights.' },
  ],
  quiz: [
    {
      id: 'ch12-q1',
      question: 'A device interrupts once per byte at 20,000 bytes/s, and each interrupt costs 4 μs of CPU time. What fraction of the CPU does this use?',
      choices: [
        { text: '0.8%', correct: false, why: 'Off by a factor of 10. 20,000 × 4 μs = 80,000 μs = 0.08 s per second.' },
        { text: '8%', correct: true, why: 'Correct. 20,000 × 4 μs = 80,000 μs = 0.08 s of CPU every second, which is 8%.' },
        { text: '80%', correct: false, why: 'Off by a factor of 10 the other way; 80,000 μs is 0.08 s, not 0.8 s.' },
        { text: '5%', correct: false, why: 'That is the guide\'s practice answer for 10,000 bytes/s at 5 μs; recompute with these numbers.' },
      ],
    },
    {
      id: 'ch12-q2',
      question: 'Why does DMA reduce CPU time so dramatically for a 4 KB disk read compared with an interrupt per byte?',
      choices: [
        { text: 'DMA transfers data faster over the bus than the CPU can.', correct: false, why: 'The main gain is not bus speed but who does the work and how often the CPU is interrupted.' },
        { text: 'It replaces 4096 interrupts (and 4096 CPU copies) with one setup and one completion interrupt.', correct: true, why: 'Correct. In Worked example 12.1, 8,192 μs of interrupt overhead plus 41 μs of copying shrinks to a few μs.' },
        { text: 'DMA does not use memory at all; data goes straight to the program.', correct: false, why: 'DMA moves data into memory; that is what "direct memory access" means.' },
        { text: 'DMA disables interrupts so none of their overhead is paid.', correct: false, why: 'DMA still raises one interrupt at the end of the transfer.' },
      ],
    },
    {
      id: 'ch12-q3',
      question: 'Under what condition can polling beat interrupt-driven I/O?',
      choices: [
        { text: 'When the device is slow and rarely ready', correct: false, why: 'Then polling wastes huge amounts of CPU spinning; interrupts are the right choice.' },
        { text: 'When transfers are large blocks of data', correct: false, why: 'Large blocks call for DMA.' },
        { text: 'When the device will be ready within a few CPU cycles, so spinning costs less than saving state and running a handler', correct: true, why: 'Correct. The interrupt overhead is fixed; if the wait is shorter than that overhead, polling wins.' },
        { text: 'Never; polling is always worse', correct: false, why: 'This is a listed common mistake. For a very fast device polling can be cheaper.' },
      ],
    },
    {
      id: 'ch12-q4',
      question: 'An application calls <code>write(fd, buf, n)</code> and immediately overwrites <code>buf</code> with new data. Which kernel service guarantees the device still receives the old data?',
      choices: [
        { text: 'Buffering with copy semantics: the kernel copies buf into its own buffer during the write call.', correct: true, why: 'Correct. Copy semantics means the data written is the data as it was at the time of the call.' },
        { text: 'Spooling', correct: false, why: 'Spooling queues whole jobs for non-interleavable devices like printers; it is not about protecting the application\'s buffer.' },
        { text: 'Caching', correct: false, why: 'Caching keeps copies of disk data for faster reads; the guarantee here comes from buffering\'s copy semantics.' },
        { text: 'Nothing; the device may get the new data.', correct: false, why: 'The kernel provides copy semantics precisely so applications can reuse their buffers safely.' },
      ],
    },
    {
      id: 'ch12-q5',
      question: 'Why does a printer need spooling while a disk does not?',
      choices: [
        { text: 'Printers are faster than disks.', correct: false, why: 'Printers are much slower; speed is not the reason.' },
        { text: 'A printer cannot interleave requests: pages from two jobs mixed together would be useless, so each job is queued and printed whole.', correct: true, why: 'Correct. A disk can serve interleaved requests from many processes; a printer\'s output must stay grouped per job.' },
        { text: 'Disks have DMA and printers do not.', correct: false, why: 'Whether a device uses DMA is unrelated to whether its requests can be interleaved.' },
        { text: 'Spooling encrypts print jobs.', correct: false, why: 'Spooling is queuing, not encryption.' },
      ],
    },
    {
      id: 'ch12-q6',
      question: 'Using the access matrix from Worked example 12.2, which domains appear in the ACL of F1?',
      choices: [
        { text: 'D1 (read) and D4 (read, write)', correct: true, why: 'Correct. The F1 column has entries only in rows D1 and D4.' },
        { text: 'D1 (read) and D3 (execute)', correct: false, why: 'D3\'s execute right is on F3, not F1.' },
        { text: 'D4 only', correct: false, why: 'D1 also has read on F1.' },
        { text: 'D1, D2, D3 and D4', correct: false, why: 'An ACL lists only domains that have rights. D2 and D3 have empty entries for F1.' },
      ],
    },
    {
      id: 'ch12-q7',
      question: 'A system hands each process unforgeable tickets naming the objects and rights it may use. Which part of the access matrix is it storing, and what is its main weakness?',
      choices: [
        { text: 'Columns (ACLs); answering "who can access this object?" is hard', correct: false, why: 'Tickets held by a domain are rows, not columns.' },
        { text: 'Rows (capability lists); revoking a right is hard, because copies of the ticket may be spread among domains', correct: true, why: 'Correct. Capabilities make "what can this process access?" easy, but revocation hard.' },
        { text: 'Rows (capability lists); they cannot express read and write separately', correct: false, why: 'Each capability carries a rights set, so read and write are distinct.' },
        { text: 'The diagonal; they only cover each domain\'s own files', correct: false, why: 'The matrix has domains on one axis and objects on the other; it has no meaningful diagonal.' },
      ],
    },
    {
      id: 'ch12-q8',
      question: 'What are the permissions <code>-rwxr-x--x</code> in octal?',
      choices: [
        { text: '751', correct: true, why: 'Correct. rwx = 4+2+1 = 7, r-x = 4+1 = 5, --x = 1.' },
        { text: '754', correct: false, why: 'The last class is --x (execute only) = 1, not r-- = 4.' },
        { text: '761', correct: false, why: 'The group class is r-x = 5, not rw- = 6.' },
        { text: '571', correct: false, why: 'The order is owner, group, others: 7 first.' },
      ],
    },
    {
      id: 'ch12-q9',
      question: 'Why does a buffer overflow in a <b>setuid root</b> program matter more than one in an ordinary program?',
      choices: [
        { text: 'setuid programs have larger stacks.', correct: false, why: 'Stack size is unrelated; the problem is the privilege the code runs with.' },
        { text: 'The program runs with root\'s privileges whoever starts it, so injected code also runs as root: a privilege escalation.', correct: true, why: 'Correct. setuid switches the process into root\'s protection domain, so a hijacked return address gives the attacker root.' },
        { text: 'setuid programs disable stack canaries.', correct: false, why: 'Canaries are a compiler feature and do not depend on setuid.' },
        { text: 'Only setuid programs can be overflowed.', correct: false, why: 'Any program that copies unchecked input into a fixed buffer can overflow; setuid makes the result far more dangerous.' },
      ],
    },
    {
      id: 'ch12-q10',
      question: 'A system stores hash(password) without a salt. Two users choose the same password. What problem does this cause?',
      choices: [
        { text: 'Neither user can log in.', correct: false, why: 'Login still works: the hash of the typed password matches the stored hash.' },
        { text: 'The passwords are stored in plain text.', correct: false, why: 'They are hashed, which is one-way; the problem is that identical inputs give identical outputs.' },
        { text: 'Their stored hashes are identical, so cracking one cracks both, and one precomputed table of hashes works against every account.', correct: true, why: 'Correct. A per-user random salt makes equal passwords hash differently and defeats precomputed tables.' },
        { text: 'The hashes violate availability in the CIA triad.', correct: false, why: 'The weakness affects confidentiality of the passwords, not availability.' },
      ],
    },
    {
      id: 'ch12-q11',
      question: 'Which pairing of term and meaning is correct?',
      choices: [
        { text: 'Protection is the broad goal; security is the mechanism.', correct: false, why: 'Reversed. Protection is the internal mechanism; security is the broader goal of defending against attacks.' },
        { text: 'A worm needs to attach to another program to spread.', correct: false, why: 'That is a virus. A worm spreads by itself over the network.' },
        { text: 'Integrity means no unauthorized modification.', correct: true, why: 'Correct. Confidentiality is no unauthorized reading, and availability is no denial of service.' },
        { text: 'A Trojan horse is a hidden entry point left by a programmer.', correct: false, why: 'That is a trap door. A Trojan horse is useful-looking code that does harm.' },
      ],
    },
  ],
  practice: [
    {
      id: 'ch12-p1',
      level: 'Easy',
      prompt: 'Match each device to the best technique (polling, interrupts or DMA): (a) a keyboard, (b) an SSD reading 1 MB, (c) a status bit that becomes ready within a few CPU cycles.',
      answer: `(a) <b>Interrupts</b>: keystrokes are rare and unpredictable.<br>(b) <b>DMA</b>: a bulk block transfer.<br>(c) <b>Polling</b>: it will be ready almost immediately, so an interrupt's overhead would cost more.`,
    },
    {
      id: 'ch12-p2',
      level: 'Easy',
      prompt: 'Name three reasons for buffering in the kernel.',
      answer: `<ol><li>To cope with a <b>speed mismatch</b> between producer and consumer (network vs disk).</li><li>To cope with a <b>transfer-size mismatch</b> (packets vs blocks).</li><li>To provide <b>copy semantics</b> (the data written is the data as it was at the time of the write call, even if the application changes its buffer afterwards).</li></ol>`,
    },
    {
      id: 'ch12-p3',
      level: 'Medium',
      prompt: 'A device raises an interrupt per byte at 10,000 bytes/s, and each interrupt costs 5 μs. What fraction of the CPU does servicing it consume? What if it ran at 1,000,000 bytes/s?',
      answer: `10,000 interrupts/s × 5 μs = 50,000 μs = 0.05 s of CPU per second, which is <b>5%</b>.<br>At 1,000,000 bytes/s: 1,000,000 × 5 μs = 5 s per second, which is <b>500%</b>. That is impossible, because the CPU cannot keep up. This is exactly the case for DMA, or at least block-sized interrupts.`,
    },
    {
      id: 'ch12-p4',
      level: 'Medium',
      prompt: 'Using the access matrix in Worked example 12.2, write the ACL for F1 and the capability list for D1. Can D2 read F1?',
      answer: `ACL for F1: D1: read; D4: read, write.<br>Capability list for D1: F1: read; F3: read.<br>D2 has no entry for F1, so <b>no</b>, it cannot read F1.`,
    },
    {
      id: 'ch12-p5',
      level: 'Medium',
      prompt: 'Explain how a buffer overflow in a setuid root program could give an attacker root access. Name two defenses.',
      answer: `A setuid root program runs with root privileges whoever starts it. If it copies attacker-controlled input into a fixed-size stack buffer without checking the length, the attacker can overwrite the saved return address so that the function "returns" into injected code (or into existing library code). That code then runs as root, for example starting a root shell.<br>Defenses: bounds-checked input (<code>snprintf</code> / <code>fgets</code>), stack canaries, non-executable stacks, ASLR, and least privilege (drop root as soon as possible).`,
    },
    {
      id: 'ch12-p6',
      level: 'Medium',
      prompt: 'Distinguish blocking, non-blocking and asynchronous I/O, with one example use of each.',
      answer: `<ul><li><b>Blocking</b>: the call returns only when it is done, and the process sleeps (an ordinary read of a file in a simple program).</li><li><b>Non-blocking</b>: it returns immediately with whatever data is available, possibly none (a GUI checking for keyboard input without freezing; a server using <code>select</code> / <code>poll</code>).</li><li><b>Asynchronous</b>: it starts the operation and returns, and the process is notified later when the whole transfer is complete (a database issuing many disk reads at once with <code>aio_read</code> or <code>io_uring</code>).</li></ul>`,
    },
  ],
};
