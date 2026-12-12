// Chapter 9 — Main memory
// Source: COP 4610 study guide, Chapter 9 and its Answer Key.

const pre = (text) => `<pre>${text}</pre>`;

export default {
  id: 'ch09',
  number: 9,
  slug: 'main-memory',
  title: 'Main memory',
  unit: 'Memory',
  summary: `How the OS and the MMU turn the addresses your program uses into actual RAM locations. You'll see contiguous allocation, paging, the TLB, multilevel page tables and segmentation.`,
  bigIdea: `Every process thinks it has a nice clean range of memory all to itself, starting at address 0. In reality, physical RAM is one big shared array holding lots of processes, scattered all over. The OS and the hardware team up to <b>translate</b> every address a program uses into a real location, and to <b>keep programs out of each other's memory</b>. Think of a hotel. A guest says "my room, bed 2" (a logical address), and the front desk's register maps that to "floor 7, room 712" (a physical address). Guests never need to know the real layout, and they can't wander into anyone else's room.`,
  objectives: [
    `Tell logical and physical addresses apart, explain what the MMU does, and describe compile-time, load-time and execution-time address binding.`,
    `Place a series of requests into memory holes with first fit, best fit and worst fit, and tell internal fragmentation from external fragmentation.`,
    `Split a logical address into page number and offset (in decimal and in binary) and use a page table to translate it to a physical address.`,
    `Work out the effective access time of a paged system with a TLB, and solve for the hit ratio you'd need to hit a target EAT.`,
    `Size single-level and two-level page tables, and explain why hierarchical, hashed and inverted page tables exist.`,
    `Translate <segment, offset> addresses with a segment table, and catch illegal offsets.`,
  ],
  sections: [
    {
      id: 'ch09-addresses',
      number: '9.0',
      title: 'Logical addresses, physical addresses and the MMU',
      blocks: [
        {
          type: 'p',
          html: `A program gets compiled as if it had memory all to itself. Its code, globals, heap and stack all use addresses starting near 0. Meanwhile, RAM is holding the kernel plus dozens of other processes. So something has to sit between "the address the program uses" and "the actual byte in RAM", and that something is a mix of OS bookkeeping and dedicated hardware.`,
        },
        {
          type: 'definitions',
          title: 'Core vocabulary',
          items: [
            { term: 'Logical (virtual) address', html: `An address the CPU generates, as the program sees it.` },
            { term: 'Physical address', html: `The actual location in RAM, meaning the address that goes out on the memory bus.` },
            { term: 'MMU (memory-management unit)', html: `Hardware that translates logical addresses into physical ones on <b>every</b> memory access. Since it runs on every load, store and instruction fetch, it has to be fast, so it's built into the CPU instead of being done in software.` },
            { term: 'Address binding', html: `Deciding where in physical memory the code and data are going to live. It can happen at <b>compile time</b> (absolute code, which has to load at one fixed place), at <b>load time</b> (relocatable code, which is fixed once it's loaded), or at <b>execution time</b> (the process can move while it's running; this needs an MMU, and it's what modern systems do).` },
            { term: 'Base (relocation) and limit registers', html: `The simplest possible MMU. Physical = base + logical, and the access is legal only if logical &lt; limit. Otherwise the hardware raises a trap.` },
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell">CPU issues logical address <small>e.g. 346</small></div>
  <div class="arrow">346 &lt; limit? →</div>
  <div class="cell accent">+ base register <small>e.g. base 14000</small></div>
  <div class="arrow">14346 →</div>
  <div class="cell good">Physical memory</div>
</div>
<div class="diagram flow">
  <div class="cell">logical ≥ limit</div>
  <div class="arrow">→</div>
  <div class="cell bad">trap to the OS <small>addressing error</small></div>
</div>`,
          caption: 'Base and limit registers: the comparison gives you protection, and the addition gives you relocation. Both happen in hardware on every access. (The numbers are just for illustration.)',
        },
        {
          type: 'note',
          title: 'Why execution-time binding wins',
          html: `With compile-time binding, the program can only run at one physical spot. With load-time binding, it can go anywhere, but once it's loaded it's stuck there. With execution-time binding, translation happens on every access, so the OS can move a process around (for compaction, swapping or paging) just by changing the base register or the page table. The program never notices, because all it ever sees are logical addresses. The price is that the hardware has to do the translating, and that's exactly the MMU's job.`,
        },
        {
          type: 'check',
          question: `Why does the limit check have to happen in hardware on every access, instead of the OS doing it?`,
          choices: [
            { text: `Because the OS isn't running while the user process executes, and trapping into it on every access would be way too slow.`, correct: true, why: `Right. A user process runs directly on the CPU. The only way to check every load and store at full speed is to let the MMU do it, so only illegal accesses cause a trap into the OS.` },
            { text: `Because the OS doesn't know the process's limit.`, correct: false, why: `The OS sets the limit register itself on every context switch, so it definitely knows the value. Speed is the problem here, not knowledge.` },
            { text: 'Because the compiler already inserts the checks, so the OS has nothing to do.', correct: false, why: `Compilers don't insert a bounds check on every address, and a malicious program could just skip them anyway. Protection has to come from hardware the program can't get around.` },
          ],
        },
      ],
    },
    {
      id: 'ch09-contiguous',
      number: '9.1',
      title: 'Contiguous allocation',
      blocks: [
        {
          type: 'p',
          html: `The oldest scheme gives each process one <b>contiguous</b> chunk of memory. As processes come and go, memory turns into a patchwork of allocated blocks and free <b>holes</b>. When a new process shows up, the OS has to pick a hole that's big enough. That hole gets split: the process takes the front part, and the <b>leftover stays behind as a hole</b> that later requests can use.`,
        },
        {
          type: 'definitions',
          title: 'Placement strategies',
          items: [
            { term: 'First fit', html: `Take the first hole that's big enough (scanning from the start). It's fast, because it can stop the moment it finds a match.` },
            { term: 'Best fit', html: `Take the smallest hole that's big enough. It leaves the smallest leftover, but it has to search the whole list, and it creates tiny slivers nobody can use.` },
            { term: 'Worst fit', html: `Take the biggest hole, hoping the leftover is still useful. In simulations it usually does the worst, because it chews up the big holes that large requests need.` },
          ],
        },
        {
          type: 'example',
          title: 'Worked example 9.1: first, best and worst fit',
          intro: `The holes, in memory order, are <b>100 KB, 500 KB, 200 KB, 300 KB and 600 KB</b>. Processes show up in the order <b>212 KB, 417 KB, 112 KB and 426 KB</b>. Every allocation splits a hole, and the leftover stays a hole.`,
          steps: [
            `<b>First fit, 212 KB:</b> 100 is too small, so 212 goes into hole #2 (500 KB), the first one ≥ 212, leaving 288. Holes: 100, 288, 200, 300, 600.`,
            `<b>First fit, 417 KB:</b> it won't fit in 100, 288, 200 or 300, so it goes into hole #5 (600 KB), leaving 183. Holes: 100, 288, 200, 300, 183.`,
            `<b>First fit, 112 KB:</b> goes into the 288 leftover in hole #2 (the first one ≥ 112), leaving 176. Holes: 100, 176, 200, 300, 183.`,
            `<b>First fit, 426 KB:</b> no hole is big enough (the biggest is 300), so it has to wait. Holes stay at 100, 176, 200, 300, 183.`,
            `<b>Best fit, 212 KB:</b> the smallest hole ≥ 212 is hole #4 (300 KB), leaving 88. Holes: 100, 500, 200, 88, 600.`,
            `<b>Best fit, 417 KB:</b> goes into hole #2 (500 KB), leaving 83. Holes: 100, 83, 200, 88, 600.`,
            `<b>Best fit, 112 KB:</b> goes into hole #3 (200 KB), leaving 88. Holes: 100, 83, 88, 88, 600.`,
            `<b>Best fit, 426 KB:</b> goes into hole #5 (600 KB), leaving 174. Holes: 100, 83, 88, 88, 174. All four fit.`,
            `<b>Worst fit, 212 KB:</b> goes into the biggest, hole #5 (600 KB), leaving 388. Holes: 100, 500, 200, 300, 388.`,
            `<b>Worst fit, 417 KB:</b> goes into hole #2 (500 KB), which is now the biggest, leaving 83. Holes: 100, 83, 200, 300, 388.`,
            `<b>Worst fit, 112 KB:</b> goes into the 388 leftover in hole #5 (now the biggest), leaving 276. Holes: 100, 83, 200, 300, 276.`,
            `<b>Worst fit, 426 KB:</b> the biggest hole is 300, so it waits. Holes stay at 100, 83, 200, 300, 276.`,
          ],
          conclusion: `On this input, only <b>best fit</b> manages to place all four processes. First fit and worst fit both leave 426 KB waiting.`,
        },
        {
          type: 'table',
          caption: 'First fit',
          headers: ['Request', 'Chosen hole (original size)', 'Holes afterwards (KB)'],
          rows: [
            ['212 KB', 'hole #2 (500 KB) → leftover 288 KB', '100, 288, 200, 300, 600'],
            ['417 KB', 'hole #5 (600 KB) → leftover 183 KB', '100, 288, 200, 300, 183'],
            ['112 KB', 'hole #2 (288 KB) → leftover 176 KB', '100, 176, 200, 300, 183'],
            ['426 KB', 'none fits → must wait', '100, 176, 200, 300, 183'],
          ],
        },
        {
          type: 'table',
          caption: 'Best fit',
          headers: ['Request', 'Chosen hole (original size)', 'Holes afterwards (KB)'],
          rows: [
            ['212 KB', 'hole #4 (300 KB) → leftover 88 KB', '100, 500, 200, 88, 600'],
            ['417 KB', 'hole #2 (500 KB) → leftover 83 KB', '100, 83, 200, 88, 600'],
            ['112 KB', 'hole #3 (200 KB) → leftover 88 KB', '100, 83, 88, 88, 600'],
            ['426 KB', 'hole #5 (600 KB) → leftover 174 KB', '100, 83, 88, 88, 174'],
          ],
        },
        {
          type: 'table',
          caption: 'Worst fit',
          headers: ['Request', 'Chosen hole (original size)', 'Holes afterwards (KB)'],
          rows: [
            ['212 KB', 'hole #5 (600 KB) → leftover 388 KB', '100, 500, 200, 300, 388'],
            ['417 KB', 'hole #2 (500 KB) → leftover 83 KB', '100, 83, 200, 300, 388'],
            ['112 KB', 'hole #5 (388 KB) → leftover 276 KB', '100, 83, 200, 300, 276'],
            ['426 KB', 'none fits → must wait', '100, 83, 200, 300, 276'],
          ],
        },
        {
          type: 'widget',
          name: 'memoryAllocation',
          props: { holes: [100, 500, 200, 300, 600], requests: [212, 417, 112, 426], strategy: 'first' },
          caption: 'This is worked example 9.1. Step through first fit and watch 426 KB fail. Then switch the strategy to best fit and worst fit, and compare the leftovers with the three tables above.',
        },
        {
          type: 'heading',
          text: 'Fragmentation',
        },
        {
          type: 'definitions',
          title: 'Two kinds of waste',
          items: [
            { term: 'External fragmentation', html: `There's enough free memory in total, but it's chopped into holes that are each too small. (In the first-fit run above, 100 + 176 + 200 + 300 + 183 = 959 KB is free, and 426 KB still can't be placed.) You fix it with <b>compaction</b> (slide the processes together, which needs execution-time binding and is slow) or with <b>non-contiguous allocation</b>, which is paging.` },
            { term: 'Internal fragmentation', html: `Wasted space <i>inside</i> an allocated block, because the allocation unit is bigger than what was asked for. Say pages are 2 KB: a 5 KB process gets 3 pages = 6 KB, and 1 KB is wasted.` },
          ],
        },
        {
          type: 'note',
          title: 'How to tell them apart',
          html: `Ask yourself <i>where</i> the wasted byte is. If it belongs to nobody and sits between allocations, that's <b>external</b> fragmentation. If it was handed to a process that isn't using it, that's <b>internal</b> fragmentation. Contiguous variable-size allocation mostly suffers from external fragmentation; fixed-size units (pages) only suffer from internal fragmentation.`,
        },
        {
          type: 'check',
          question: 'Why does compaction need execution-time address binding?',
          choices: [
            { text: 'Because compaction moves processes that are already running, and their addresses must keep working after the move.', correct: true, why: `Right. If addresses were fixed at compile or load time, the program would keep using its old physical addresses after the move. With execution-time binding, the OS just updates the base register.` },
            { text: 'Because compaction must happen while the program is being compiled.', correct: false, why: `Compaction happens at run time, on processes already sitting in memory. That's exactly why binding has to happen at run time too.` },
            { text: 'Because compaction only works with paging.', correct: false, why: `Compaction is a fix for contiguous allocation. Paging is the alternative that makes compaction unnecessary.` },
          ],
        },
        {
          type: 'check',
          question: `Best fit leaves the smallest leftover every time. Why isn't that always a good thing?`,
          choices: [
            { text: 'It is slower than first fit, so it wastes more memory.', correct: false, why: `Search time and wasted memory are two different things. Best fit is slower, sure, but that doesn't waste memory.` },
            { text: 'The tiny leftovers it creates are often too small for any future request, so they become useless slivers.', correct: true, why: `Right. An 8 KB leftover is technically "free", but nobody can use it, so it just adds to external fragmentation.` },
            { text: 'It never places as many processes as worst fit.', correct: false, why: `In worked example 9.1, best fit placed all four processes and worst fit left one waiting. Worst fit usually does the worst in simulations.` },
          ],
        },
      ],
    },
    {
      id: 'ch09-paging',
      number: '9.2',
      title: 'Paging',
      blocks: [
        {
          type: 'p',
          html: `Paging gets rid of external fragmentation by cutting memory into fixed-size pieces. Physical memory is split into <b>frames</b>, and logical memory into <b>pages</b> of the same size, which is a power of 2 like 4 KB. Any page can go in any free frame, and each process has a <b>page table</b> recording which frame holds each page. Since every hole is exactly one frame and every request is exactly one page, a free frame always fits. So there's no external fragmentation.`,
        },
        {
          type: 'figure',
          html: `<svg viewBox="0 0 560 300" role="img" aria-label="Paging: pages 0 to 3 mapped by a page table into frames 1, 4, 3 and 7">
  <defs><marker id="ch09-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <text x="70" y="20" text-anchor="middle" fill="currentColor" font-size="13" font-weight="bold">Logical memory</text>
  <g fill="none" stroke="currentColor">
    <rect x="20" y="40" width="100" height="34"/><rect x="20" y="74" width="100" height="34"/><rect x="20" y="108" width="100" height="34"/><rect x="20" y="142" width="100" height="34"/>
  </g>
  <g fill="currentColor" font-size="13" text-anchor="middle">
    <text x="70" y="62">page 0</text><text x="70" y="96">page 1</text><text x="70" y="130">page 2</text><text x="70" y="164">page 3</text>
  </g>
  <text x="265" y="20" text-anchor="middle" fill="currentColor" font-size="13" font-weight="bold">Page table</text>
  <g fill="none" stroke="currentColor">
    <rect x="230" y="40" width="70" height="34"/><rect x="230" y="74" width="70" height="34"/><rect x="230" y="108" width="70" height="34"/><rect x="230" y="142" width="70" height="34"/>
  </g>
  <g fill="currentColor" font-size="13" text-anchor="middle">
    <text x="215" y="62">0</text><text x="215" y="96">1</text><text x="215" y="130">2</text><text x="215" y="164">3</text>
    <text x="265" y="62">1</text><text x="265" y="96">4</text><text x="265" y="130">3</text><text x="265" y="164">7</text>
    <text x="265" y="200">page # → frame #</text>
  </g>
  <text x="470" y="20" text-anchor="middle" fill="currentColor" font-size="13" font-weight="bold">Physical memory</text>
  <g fill="none" stroke="currentColor">
    <rect x="420" y="30" width="100" height="32"/><rect x="420" y="62" width="100" height="32"/><rect x="420" y="94" width="100" height="32"/><rect x="420" y="126" width="100" height="32"/>
    <rect x="420" y="158" width="100" height="32"/><rect x="420" y="190" width="100" height="32"/><rect x="420" y="222" width="100" height="32"/><rect x="420" y="254" width="100" height="32"/>
  </g>
  <g fill="currentColor" font-size="12" text-anchor="end">
    <text x="414" y="51">0</text><text x="414" y="83">1</text><text x="414" y="115">2</text><text x="414" y="147">3</text>
    <text x="414" y="179">4</text><text x="414" y="211">5</text><text x="414" y="243">6</text><text x="414" y="275">7</text>
  </g>
  <g fill="currentColor" font-size="13" text-anchor="middle">
    <text x="470" y="83">page 0</text><text x="470" y="147">page 2</text><text x="470" y="179">page 1</text><text x="470" y="275">page 3</text>
  </g>
  <g stroke="currentColor" marker-end="url(#ch09-arr)">
    <line x1="300" y1="57" x2="418" y2="78"/><line x1="300" y1="91" x2="418" y2="174"/><line x1="300" y1="125" x2="418" y2="142"/><line x1="300" y1="159" x2="418" y2="268"/>
  </g>
</svg>`,
          caption: 'Figure 9.1: Paging. A process\'s pages get scattered into whatever frames are free, and the page table keeps track of where each one went (page 0 → frame 1, page 1 → frame 4, page 2 → frame 3, page 3 → frame 7).',
        },
        {
          type: 'keyIdea',
          title: 'Splitting an address',
          html: `If the page size is 2<sup>n</sup> bytes and logical addresses are m bits long, then the <b>low n bits are the offset</b> (where you are inside the page) and the <b>high m − n bits are the page number p</b>.<br><br>
<code>p = address div page_size</code> &nbsp; <code>d = address mod page_size</code><br>
<code>physical address = frame(p) × page_size + d</code><br><br>
The offset gets copied over untouched. Only the page number is swapped for a frame number.`,
        },
        {
          type: 'note',
          title: 'Why the page size is a power of 2',
          html: `Dividing by 4096 and taking the remainder sounds expensive, but when the page size is 2<sup>n</sup> it's free. The quotient is just the high bits, and the remainder is just the low n bits. The MMU never actually divides. It routes the low wires straight through as the offset and sends the high wires off to the page-table lookup. That's why nobody would ever use a page size like 4000 bytes.`,
        },
        {
          type: 'example',
          title: 'Worked example 9.2 (a): translating an address in decimal',
          intro: `The page size is 4 KB = 4096 bytes. Translate logical address <b>20000</b>, given that page 4 lives in frame 9.`,
          steps: [
            `p = 20000 div 4096 = <b>4</b>, since 4 × 4096 = 16384 ≤ 20000 &lt; 5 × 4096 = 20480.`,
            `d = 20000 − 16384 = <b>3616</b>.`,
            `Check the page table: page 4 → frame 9.`,
            `Physical = 9 × 4096 + 3616 = 36864 + 3616 = <b>40480</b>.`,
          ],
        },
        {
          type: 'widget',
          name: 'addressTranslation',
          props: { pageSize: 4096, pageTable: [1, 4, 3, 7, 9, null, null, null], address: 20000 },
          caption: 'Preset to example 9.2 (a): page 4 → frame 9, so 20000 → 40480. Try address 5000 (page 1, frame 4), then try an address in page 5, like 21000, to see what an invalid entry does.',
        },
        {
          type: 'example',
          title: 'Worked example 9.2 (b): translating an address in binary',
          intro: `Addresses are 16 bits and the page size is 1 KB = 2<sup>10</sup> bytes, so you get a 10-bit offset and a 16 − 10 = 6-bit page number. Translate <b>0x1A3F</b>, given that page 6 lives in frame 3.`,
          steps: [
            `Write it out in binary: 0x1A3F = <code>0001 1010 0011 1111</code>.`,
            `Split it as 6 bits | 10 bits: <code>000110 | 1000111111</code>.`,
            `Page = 000110<sub>2</sub> = <b>6</b>. Offset = 10 0011 1111<sub>2</sub> = 0x23F = 512 + 63 = <b>575</b>.`,
            `Swap the page bits for frame 3 (6 bits: 000011): <code>000011 | 1000111111</code> = <code>0000 1110 0011 1111</code> = <b>0x0E3F = 3647</b>.`,
            `Double-check in decimal: 0x1A3F = 6719 = 6 × 1024 + 575 ✓, and 3 × 1024 + 575 = 3647 ✓.`,
          ],
          conclusion: `In binary, translation is literally "swap the top bits". Notice the offset bits 1000111111 are identical before and after.`,
        },
        {
          type: 'widget',
          name: 'addressTranslation',
          props: { pageSize: 1024, pageTable: [null, null, null, null, null, null, 3, null], address: 6719, addressBits: 16 },
          caption: 'Preset to example 9.2 (b): 6719 = 0x1A3F, and page 6 → frame 3. Watch the binary split and check that you get 3647 (0x0E3F).',
        },
        {
          type: 'heading',
          text: 'What else is in a page-table entry',
        },
        {
          type: 'list',
          ordered: false,
          items: [
            `<b>Frame number</b>, which is the translation itself.`,
            `<b>Valid/invalid bit</b>: is this page actually part of the process? Touching an invalid page traps to the OS.`,
            `<b>Protection bits</b> (read/write/execute): code pages, for example, are read-only and execute-only, so a stray write traps.`,
            `With virtual memory, there's also a <b>dirty bit</b> (the page has been written) and a <b>reference bit</b> (the page was accessed recently). Chapter 10 uses both.`,
          ],
        },
        {
          type: 'p',
          html: `The <b>page-table base register (PTBR)</b> points at the current process's page table, and it gets changed on every context switch. That one register change is what gives every process its own private address space. Paging has no external fragmentation, but you do get <b>internal fragmentation in the last page</b>, around half a page per process on average.`,
        },
        {
          type: 'check',
          question: 'A system moves from 4 KB pages to 64 KB pages. What happens to internal fragmentation and to page-table size?',
          choices: [
            { text: 'Both go down.', correct: false, why: `Bigger pages mean fewer entries, so the table shrinks. But the average waste in the last page (about half a page) gets bigger.` },
            { text: 'Internal fragmentation goes up (about half of a bigger page is wasted per process), while the page table gets smaller (fewer pages).', correct: true, why: `Right. This is the classic page-size trade-off.` },
            { text: 'External fragmentation appears because pages are now larger.', correct: false, why: `Paging never has external fragmentation, whatever the page size, because every frame fits every page.` },
          ],
        },
        {
          type: 'reveal',
          prompt: `Why does the PTBR have to change on a context switch, while the offset logic never does?`,
          answer: `The PTBR picks <i>whose</i> mapping is in effect. Process A's page 4 and process B's page 4 are different pages sitting in different frames, so switching processes means switching tables. The offset just means "how far into the page", and that's the same for everybody, so it never needs translating.`,
        },
      ],
    },
    {
      id: 'ch09-tlb',
      number: '9.3',
      title: 'The TLB and effective access time',
      blocks: [
        {
          type: 'p',
          html: `If the page table lives in memory, every memory access turns into <b>two</b> memory accesses: one for the page-table entry and one for the data. That would cut the speed of every program in half. The fix is the <b>translation look-aside buffer (TLB)</b>, a small, very fast, associative cache of recent page → frame translations (usually somewhere from 32 to a few thousand entries). "Associative" means every entry gets compared with the page number at the same time, in parallel, so a lookup takes about one cycle. Some TLBs keep an <b>ASID (address-space ID)</b> in each entry so they don't have to be flushed on every context switch.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell">CPU <small>logical address p | d</small></div>
  <div class="arrow">p →</div>
  <div class="cell accent">TLB <small>(page, frame) pairs searched in parallel</small></div>
  <div class="arrow">TLB hit: f →</div>
  <div class="cell">f | d <small>physical address</small></div>
  <div class="arrow">→</div>
  <div class="cell good">Physical memory</div>
</div>
<div class="diagram flow">
  <div class="cell accent">TLB</div>
  <div class="arrow">TLB miss →</div>
  <div class="cell warn">Page table in main memory <small>costs 1 extra access</small></div>
  <div class="arrow">f (and load it into the TLB) →</div>
  <div class="cell">f | d</div>
</div>`,
          caption: 'Figure 9.2: The address-translation path. CPU → TLB (on a hit, go straight to memory) → otherwise the page table → physical memory.',
        },
        {
          type: 'keyIdea',
          title: 'Effective access time (EAT)',
          html: `With hit ratio α, TLB lookup time ε and memory access time m:<br><br>
<code>EAT = α(ε + m) + (1 − α)(ε + 2m)</code><br><br>
On a hit, you pay for the TLB lookup plus one memory access. On a miss, you pay for the TLB lookup, the page-table access and the data access. Newer editions of Silberschatz often treat the TLB time as negligible: <code>EAT = α·m + (1 − α)·2m</code>. Go with whichever form the problem's numbers point to.`,
        },
        {
          type: 'example',
          title: 'Worked example 9.3: EAT',
          intro: 'TLB lookup = 20 ns, memory access = 100 ns, hit ratio = 80%.',
          steps: [
            `Hit cost = 20 + 100 = 120 ns. Miss cost = 20 + 100 (page table) + 100 (data) = 220 ns.`,
            `EAT = 0.80 × 120 + 0.20 × 220 = 96 + 44 = <b>140 ns</b>, which is a 40% slowdown compared with raw memory.`,
            `With a 99% hit ratio: 0.99 × 120 + 0.01 × 220 = 118.8 + 2.2 = <b>121 ns</b>.`,
            `If you ignore the TLB time, with m = 10 ns and α = 80%: 0.8 × 10 + 0.2 × 20 = <b>12 ns</b>.`,
          ],
          conclusion: `Bumping the hit ratio from 80% to 99% cuts the overhead from 40% down to 21%. Programs reuse the same pages over and over (locality), so real TLB hit ratios are very high.`,
        },
        {
          type: 'widget',
          name: 'eat',
          props: { memoryTime: 100, tlbTime: 20, hitRatio: 0.8, levels: 1 },
          caption: 'Preset to example 9.3 (140 ns). Push the hit ratio up to 0.99 to get 121 ns, then set levels to 2 to see how a two-level page table makes every miss more expensive.',
        },
        {
          type: 'check',
          question: 'In the formula that counts ε, why is the miss term ε + 2m and not just 2m?',
          choices: [
            { text: 'Because the TLB is searched twice on a miss.', correct: false, why: `It's only searched once. The extra m is the page-table access in memory.` },
            { text: 'Because a miss is only discovered after the TLB lookup, so its time is spent anyway, then the page table and the data each cost one memory access.', correct: true, why: `Right. Forgetting the ε on the miss path is one of the listed common mistakes.` },
            { text: 'Because the data must be written back to the TLB, which costs one memory access.', correct: false, why: `Loading the translation into the TLB happens in hardware, and this model doesn't count it as a memory access.` },
          ],
        },
        {
          type: 'reveal',
          prompt: 'What would happen on a context switch if the TLB had no ASIDs?',
          answer: `The TLB would still be full of the old process's page → frame pairs. The new process's page 4 could get translated to the old process's frame, which is both wrong and a security hole. So without ASIDs, the OS has to <b>flush</b> the TLB on every switch, and the new process starts off with a run of misses. ASIDs let entries from several processes live side by side safely.`,
        },
      ],
    },
    {
      id: 'ch09-multilevel',
      number: '9.4',
      title: 'Page-table size and multilevel (hierarchical) page tables',
      blocks: [
        {
          type: 'example',
          title: 'Worked example 9.4: why one flat page table is too big',
          intro: 'Say you have 32-bit logical addresses, 4 KB = 2<sup>12</sup>-byte pages, and 4-byte page-table entries.',
          steps: [
            'Offset = 12 bits, so the page number is 32 − 12 = 20 bits, which gives you 2<sup>20</sup> ≈ 1 million pages.',
            `Page-table size = 2<sup>20</sup> entries × 4 bytes = <b>4 MB per process</b>, and it has to be contiguous, even though most processes only use a tiny slice of their address space.`,
            'The two-level fix: page the page table itself. Split the 20-bit page number into p1 = 10 bits (the index into an outer page table) and p2 = 10 bits (the index into one page of the inner table). One inner-table page holds 2<sup>10</sup> entries × 4 bytes = 4 KB, which is exactly one page. Address layout: <code>p1 (10) | p2 (10) | d (12)</code>.',
            `Now only the outer table (4 KB) and the inner pages actually in use need to exist. The catch is that a TLB miss costs one more memory access per level.`,
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram grid" data-cols="3">
  <div class="cell accent">p1 — 10 bits <small>index into the outer page table</small></div>
  <div class="cell warn">p2 — 10 bits <small>index into one inner page-table page</small></div>
  <div class="cell good">d — 12 bits <small>offset within the 4 KB page</small></div>
</div>`,
          caption: 'Two-level split of a 32-bit address with 4 KB pages. The outer entry picked by p1 points to an inner table page; the entry picked by p2 in that page gives you the frame; d is copied straight through.',
        },
        {
          type: 'note',
          title: 'Why the two-level table saves memory',
          html: `A flat table needs an entry for every possible page, used or not, because the hardware indexes straight into it. With two levels, an outer entry can just be marked invalid when the whole 4 MB region it covers (1024 pages × 4 KB) is unused, and then no inner page gets allocated for it. A typical process has a bit of code and data at the bottom, a stack at the top, and a huge empty gap in between, so almost none of the inner pages ever get created. Practice problem 9 runs the numbers: 20 KB instead of 4 MB.`,
        },
        {
          type: 'p',
          html: `For 64-bit address spaces, even two levels isn't enough. <b>x86-64 uses four levels</b> (48-bit virtual addresses: 9 + 9 + 9 + 9 bits of index + 12 bits of offset), and newer CPUs use five. Each 9-bit index picks one of 512 eight-byte entries, which once again fills exactly one 4 KB page.`,
        },
        {
          type: 'definitions',
          title: 'Alternatives to a deep hierarchy',
          items: [
            { term: 'Hashed page table', html: `Hash the page number into a table of chains, where each chain element holds (page, frame, next). It works well for sparse 64-bit address spaces.` },
            { term: 'Inverted page table', html: `One entry per <b>physical frame</b>, holding (pid, page). It saves memory (its size depends on RAM, not on the address space, and there's just one table for the whole system), but lookups are slower, since you have to search the table for the matching (pid, page). A hash usually helps with that.` },
          ],
        },
        {
          type: 'check',
          question: `With a two-level page table and the TLB time not counted, how many memory accesses does one load instruction cost on a TLB miss?`,
          choices: [
            { text: '2', correct: false, why: `That's the single-level case: one page-table access plus the data.` },
            { text: '4', correct: false, why: `That would be three levels of page table plus the data.` },
            { text: '3', correct: true, why: `Right: the outer table, the inner table, then the data. Each extra level adds one memory access on a miss.` },
          ],
        },
      ],
    },
    {
      id: 'ch09-segmentation',
      number: '9.5',
      title: 'Segmentation (brief)',
      blocks: [
        {
          type: 'p',
          html: `Segmentation matches how a programmer thinks about memory: a set of variable-size <b>segments</b> (code, data, stack, heap), with a logical address written as <code>&lt;segment number, offset&gt;</code>. A <b>segment table</b> stores a base and a limit for every segment. To translate: if offset &lt; limit, physical = base + offset; otherwise, trap. It's really just a separate base/limit register pair for each logical piece of the program.`,
        },
        {
          type: 'example',
          title: 'Segment-table translation',
          intro: 'Segment 2 has base 4300 and limit 400.',
          steps: [
            `<code>&lt;2, 53&gt;</code>: 53 &lt; 400, so it's legal. Physical = 4300 + 53 = <b>4353</b>.`,
            `<code>&lt;2, 500&gt;</code>: 500 ≥ 400, so that's a <b>trap</b> (addressing error).`,
          ],
        },
        {
          type: 'p',
          html: `Segments come in different sizes, so segmentation runs into <b>external fragmentation</b>, same as contiguous allocation. Intel x86 used to combine segmentation with paging, but 64-bit mode basically uses paging only.`,
        },
        {
          type: 'check',
          question: 'Why does segmentation bring back external fragmentation, when paging had gotten rid of it?',
          choices: [
            { text: 'Because segments are variable-size, so each one needs a contiguous hole of the right size, exactly like contiguous allocation.', correct: true, why: `Right. Paging only avoids external fragmentation because every unit is the same size.` },
            { text: 'Because the segment table itself is too large.', correct: false, why: `Table size is a separate issue. Fragmentation is about free memory getting split into holes you can't use.` },
            { text: 'Because offsets are not copied unchanged.', correct: false, why: `The offset gets added to the base. That has nothing to do with fragmentation.` },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common memory mistakes',
          items: [
            `Mixing up the offset bits and the page-number bits. The offset is always the <b>low</b> bits, and its width = log<sub>2</sub>(page size).`,
            `Thinking paging causes external fragmentation. It only causes internal fragmentation, in the last page.`,
            `Forgetting that a TLB miss still pays the TLB lookup time (when the problem counts it).`,
            `Mixing up logical-address bits with physical-address bits. The number of pages sets the logical page-number bits, and the number of frames sets the physical frame-number bits. The offset width is the same in both.`,
            `In best fit and worst fit, forgetting that leftovers turn into new holes that later requests can use.`,
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'What does the MMU do?', a: `It translates every logical address into a physical address at run time, and it enforces protection by trapping on illegal accesses.` },
    { q: `Define internal and external fragmentation, and say which one paging has.`, a: `Internal: wasted space inside an allocated unit. External: free space that's split into holes too small to use. Paging only has internal fragmentation.` },
    { q: 'With a 4 KB page size, how many offset bits do you get?', a: '12 bits, since 2<sup>12</sup> = 4096.' },
    { q: 'Why do TLBs make paging practical?', a: `Most translations hit in the TLB, so you usually skip the extra page-table memory access, and the EAT stays close to the raw memory access time.` },
  ],
  quiz: [
    {
      id: 'ch09-q1',
      question: 'The page size is 8 KB. How many bits of a logical address make up the offset?',
      choices: [
        { text: '8', correct: false, why: `8 bits could only address 256 bytes. The offset width is log<sub>2</sub>(page size in bytes), not the size in KB.` },
        { text: '13', correct: true, why: `Right: 8 KB = 8192 = 2<sup>13</sup> bytes, so you need 13 offset bits.` },
        { text: '12', correct: false, why: `12 bits is right for 4 KB pages. 8 KB is twice as big, so it takes one more bit.` },
        { text: '19', correct: false, why: `That would be the page-number width of a 32-bit address with 8 KB pages (32 − 13), not the offset.` },
      ],
    },
    {
      id: 'ch09-q2',
      question: 'Base register = 3000 and limit register = 500. The process issues logical address 520. What happens?',
      choices: [
        { text: 'It accesses physical address 3520.', correct: false, why: `The addition only happens for legal addresses. 520 ≥ 500, so the hardware traps first.` },
        { text: 'It accesses physical address 520.', correct: false, why: `When there's a base register in use, logical addresses never go to memory without being relocated.` },
        { text: 'The hardware traps to the OS because 520 ≥ limit.', correct: true, why: `Right. The rule is "legal only if logical &lt; limit", and 520 isn't less than 500.` },
        { text: 'The OS extends the limit and retries.', correct: false, why: `With simple base/limit protection, an out-of-range access is an addressing error, and the process normally gets terminated.` },
      ],
    },
    {
      id: 'ch09-q3',
      question: 'TLB lookup = 10 ns, memory access = 100 ns, hit ratio = 90%. What is the EAT?',
      choices: [
        { text: '120 ns', correct: true, why: `Right: hit = 10 + 100 = 110, miss = 10 + 200 = 210. 0.9 × 110 + 0.1 × 210 = 99 + 21 = 120 ns.` },
        { text: '110 ns', correct: false, why: `That's only the hit cost. It ignores the 10% of accesses that miss.` },
        { text: '119 ns', correct: false, why: `This one forgets that the miss path pays the 10 ns TLB lookup too (0.9 × 110 + 0.1 × 200 = 119).` },
        { text: '210 ns', correct: false, why: `That's only the miss cost.` },
      ],
    },
    {
      id: 'ch09-q4',
      question: `Why doesn't paging have external fragmentation?`,
      choices: [
        { text: 'Because pages are always smaller than any process.', correct: false, why: `How big pages are compared with processes doesn't matter. What matters is that every frame and every page is the same size.` },
        { text: 'Because the OS compacts memory after every allocation.', correct: false, why: `Paging doesn't need compaction at all. That's one of its big advantages.` },
        { text: 'Because the TLB caches the free frames.', correct: false, why: `The TLB caches translations. It doesn't track free space.` },
        { text: 'Because every free frame is exactly the size of any page, so any free frame can hold any page and no free space is ever too small.', correct: true, why: `Right. External fragmentation needs holes that are too small for a request, and with fixed-size units that can't happen.` },
      ],
    },
    {
      id: 'ch09-q5',
      question: 'A logical address space has 32 pages of 2 KB, and physical memory has 16 frames. How many bits are in a physical address?',
      choices: [
        { text: '15', correct: true, why: `Right: 16 frames = 4 bits, 2 KB = 11 offset bits, and 4 + 11 = 15. (The logical address would be 5 + 11 = 16 bits.)` },
        { text: '16', correct: false, why: `That's the logical address width, which depends on the number of pages, not frames.` },
        { text: '11', correct: false, why: `That's just the offset. You still have to add the frame-number bits.` },
        { text: '9', correct: false, why: `That adds up the page and frame bits (5 + 4) and forgets the offset.` },
      ],
    },
    {
      id: 'ch09-q6',
      question: 'A 10 KB process gets loaded with 4 KB pages. How much internal fragmentation do you end up with?',
      choices: [
        { text: '0 KB', correct: false, why: `Paging rounds up to whole pages, so a 10 KB process can't fit exactly into 4 KB pages.` },
        { text: '2 KB', correct: true, why: `Right: it needs 3 pages = 12 KB, and 12 − 10 = 2 KB is wasted in the last page.` },
        { text: '4 KB', correct: false, why: `That would be a whole unused page, but 3 pages are enough and the third one is half used.` },
        { text: '6 KB', correct: false, why: `6 KB would be half of the 12 KB allocation. Only the unused tail of the last page, 12 − 10 = 2 KB, is wasted.` },
      ],
    },
    {
      id: 'ch09-q7',
      question: `What's the main problem a two-level page table solves?`,
      choices: [
        { text: 'It makes every TLB miss faster.', correct: false, why: `It's the other way around: every extra level adds a memory access on a miss.` },
        { text: 'It eliminates internal fragmentation.', correct: false, why: `Internal fragmentation in the last page stays exactly the same.` },
        { text: 'It avoids allocating a huge, contiguous table for address-space regions the process never uses.', correct: true, why: `Right. Unused regions just get an invalid outer entry and no inner page.` },
        { text: 'It allows pages of different sizes.', correct: false, why: `Two-level tables are about table size. They have nothing to do with variable page sizes.` },
      ],
    },
    {
      id: 'ch09-q8',
      question: 'Segment 1 has base 1000 and limit 200. What does <code>&lt;1, 150&gt;</code> translate to?',
      choices: [
        { text: '1150', correct: true, why: `Right: 150 &lt; 200, so physical = 1000 + 150.` },
        { text: 'Trap', correct: false, why: `Only offsets ≥ 200 trap, and 150 is inside the segment.` },
        { text: '1200', correct: false, why: `That's base + limit, the first address past the end of the segment.` },
        { text: '350', correct: false, why: `That adds the limit to the offset when it should add the base.` },
      ],
    },
    {
      id: 'ch09-q9',
      question: 'Why does an inverted page table save memory but slow down lookups?',
      choices: [
        { text: 'It stores translations on disk.', correct: false, why: `It's in memory. What changes is its size and how it's organized.` },
        { text: 'It has one entry per physical frame for the whole system, so it cannot be indexed by page number and must be searched for (pid, page).', correct: true, why: `Right. Its size depends on RAM, not on each process's address space, but a lookup becomes a search (usually hashed) instead of a direct index.` },
        { text: 'It has one entry per page of every process, so it is larger but sorted.', correct: false, why: `That describes per-process page tables, not an inverted table.` },
        { text: 'It disables the TLB.', correct: false, why: `Systems with inverted tables still use a TLB, and it matters even more for them.` },
      ],
    },
    {
      id: 'ch09-q10',
      question: 'Not counting TLB time, with memory access m = 100 ns, what hit ratio gets you an EAT of 110 ns?',
      choices: [
        { text: '80%', correct: false, why: `0.8 × 100 + 0.2 × 200 = 120 ns, not 110.` },
        { text: '95%', correct: false, why: `0.95 × 100 + 0.05 × 200 = 105 ns.` },
        { text: '99%', correct: false, why: `0.99 × 100 + 0.01 × 200 = 101 ns.` },
        { text: '90%', correct: true, why: `Right: EAT = α·100 + (1 − α)·200 = 200 − 100α = 110, so α = 0.9.` },
      ],
    },
    {
      id: 'ch09-q11',
      question: 'The holes, in order, are 50, 300, 120 KB. A 100 KB request comes in. Which hole does each strategy pick?',
      choices: [
        { text: 'First: 300; best: 120; worst: 300', correct: true, why: `Right. First fit skips 50 (too small) and takes 300; best fit takes the smallest one that fits, 120; worst fit takes the biggest, 300.` },
        { text: 'First: 50; best: 120; worst: 300', correct: false, why: `First fit only takes holes that are big enough, and 50 &lt; 100.` },
        { text: 'First: 120; best: 120; worst: 300', correct: false, why: `First fit scans from the start and stops at the first hole that fits, which is 300.` },
        { text: 'First: 300; best: 300; worst: 120', correct: false, why: `Best and worst got swapped: best wants the smallest fit, worst wants the biggest.` },
      ],
    },
    {
      id: 'ch09-q12',
      question: 'Which binding time lets the OS move a process to a different physical spot while it runs?',
      choices: [
        { text: 'Compile time', correct: false, why: `Compile-time (absolute) code has to load at one fixed place.` },
        { text: 'Load time', correct: false, why: `Relocatable code can be placed anywhere at load time, but it's stuck once it's loaded.` },
        { text: 'Execution time', correct: true, why: `Right. Translation happens on every access through the MMU, so changing the base or the page table moves the process without it noticing.` },
        { text: 'Link time', correct: false, why: `Linking resolves symbols between object files. Addresses are still fixed after that, unless an MMU translates them at run time.` },
      ],
    },
  ],
  practice: [
    {
      id: 'ch09-p1',
      level: 'Easy',
      prompt: 'A system has 32-bit logical addresses and 4 KB pages. How many bits go to the page number, and how many to the offset? How many entries does a single-level page table have, and how big is it with 4-byte entries?',
      answer: `Offset = log<sub>2</sub> 4096 = <b>12 bits</b>, so the page number gets 32 − 12 = <b>20 bits</b>. That's 2<sup>20</sup> = <b>1,048,576 entries</b>, and 2<sup>20</sup> × 4 B = <b>4 MB</b>.`,
    },
    {
      id: 'ch09-p2',
      level: 'Easy',
      prompt: 'The page size is 1 KB. Give the page number and offset for logical addresses (a) 2375 and (b) 19366.',
      answer: `(a) 2375 div 1024 = 2 (2048), so the offset is 2375 − 2048 = 327: <b>page 2, offset 327</b>.<br>(b) 19366 div 1024 = 18 (18 × 1024 = 18432), so the offset is 19366 − 18432 = 934: <b>page 18, offset 934</b>.`,
    },
    {
      id: 'ch09-p3',
      level: 'Medium',
      prompt: 'Addresses are 16 bits and pages are 256 bytes. Logical address 0x3A7F sits in a page mapped to frame 5. Give the page number, the offset and the physical address, in both hex and decimal.',
      answer: `256 = 2<sup>8</sup>, so the offset is the low 8 bits (the last 2 hex digits) and the page number is the high 8 bits. 0x3A7F gives you <b>page 0x3A = 58</b> and <b>offset 0x7F = 127</b>. Physical = frame 5 with the offset tacked on = <b>0x057F = 5 × 256 + 127 = 1407</b>.`,
    },
    {
      id: 'ch09-p4',
      level: 'Medium',
      prompt: 'The memory holes, in order, are 300, 600, 350, 200, 750 and 125 KB. Place processes of 115, 500, 358, 200 and 375 KB (in that order) with first fit, best fit and worst fit. Which algorithm manages to place everything?',
      answer: `<b>First fit:</b>
${pre(`Request  Chosen hole (original size)          Holes afterwards (KB)
115 KB   hole #1 (300 KB) → leftover 185 KB   185, 600, 350, 200, 750, 125
500 KB   hole #2 (600 KB) → leftover 100 KB   185, 100, 350, 200, 750, 125
358 KB   hole #5 (750 KB) → leftover 392 KB   185, 100, 350, 200, 392, 125
200 KB   hole #3 (350 KB) → leftover 150 KB   185, 100, 150, 200, 392, 125
375 KB   hole #5 (392 KB) → leftover 17 KB    185, 100, 150, 200, 17, 125`)}
<b>Best fit:</b>
${pre(`Request  Chosen hole (original size)          Holes afterwards (KB)
115 KB   hole #6 (125 KB) → leftover 10 KB    300, 600, 350, 200, 750, 10
500 KB   hole #2 (600 KB) → leftover 100 KB   300, 100, 350, 200, 750, 10
358 KB   hole #5 (750 KB) → leftover 392 KB   300, 100, 350, 200, 392, 10
200 KB   hole #4 (200 KB) → leftover 0 KB     300, 100, 350, 0, 392, 10
375 KB   hole #5 (392 KB) → leftover 17 KB    300, 100, 350, 0, 17, 10`)}
<b>Worst fit:</b>
${pre(`Request  Chosen hole (original size)          Holes afterwards (KB)
115 KB   hole #5 (750 KB) → leftover 635 KB   300, 600, 350, 200, 635, 125
500 KB   hole #5 (635 KB) → leftover 135 KB   300, 600, 350, 200, 135, 125
358 KB   hole #2 (600 KB) → leftover 242 KB   300, 242, 350, 200, 135, 125
200 KB   hole #3 (350 KB) → leftover 150 KB   300, 242, 150, 200, 135, 125
375 KB   none fits → must wait              300, 242, 150, 200, 135, 125`)}
<b>First fit and best fit both place all five processes.</b> Worst fit can't place 375 KB, because it burned through the big 750 KB hole early on.`,
    },
    {
      id: 'ch09-p5',
      level: 'Medium',
      prompt: 'The page size is 2,048 bytes and a process is 72,766 bytes. How many frames does it need, and how much internal fragmentation do you get?',
      answer: `72,766 / 2,048 = 35 full pages with 1,086 bytes left over, so it needs <b>36 frames</b>. Internal fragmentation = 2,048 − 1,086 = <b>962 bytes</b>.`,
    },
    {
      id: 'ch09-p6',
      level: 'Medium',
      prompt: `TLB lookup = 20 ns, memory access = 100 ns. (a) What's the EAT with a 90% hit ratio? (b) What hit ratio do you need for an EAT of 125 ns?`,
      answer: `Hit = 20 + 100 = 120 ns; miss = 20 + 100 + 100 = 220 ns.<br>(a) 0.9 × 120 + 0.1 × 220 = 108 + 22 = <b>130 ns</b>.<br>(b) Solve 125 = α·120 + (1 − α)·220 = 220 − 100α, which gives <b>α = 0.95 (95%)</b>.`,
    },
    {
      id: 'ch09-p7',
      level: 'Medium',
      prompt: 'A logical address space has 64 pages of 1,024 bytes each, mapped onto a physical memory of 32 frames. How many bits are in the logical address? In the physical address?',
      answer: `Offset = log<sub>2</sub> 1024 = 10 bits. Logical: 64 pages = 6 bits, so 6 + 10 = <b>16 bits</b>. Physical: 32 frames = 5 bits, so 5 + 10 = <b>15 bits</b>.`,
    },
    {
      id: 'ch09-p8',
      level: 'Medium',
      prompt: 'Segment 0 has base 219 and limit 600, and segment 1 has base 2300 and limit 14. Translate &lt;0, 430&gt;, &lt;1, 10&gt; and &lt;1, 15&gt;.',
      answer: `&lt;0, 430&gt;: 430 &lt; 600, so 219 + 430 = <b>649</b>.<br>&lt;1, 10&gt;: 10 &lt; 14, so 2300 + 10 = <b>2310</b>.<br>&lt;1, 15&gt;: 15 ≥ 14, so that's an <b>illegal address, and it traps</b>.`,
    },
    {
      id: 'ch09-p9',
      level: 'Exam',
      prompt: 'Take a 32-bit system with 4 KB pages, 4-byte page-table entries and a two-level page table, and give the bit split of an address. A process only uses 8 MB of code and data at the bottom of its address space and 8 MB of stack at the top. How much memory do its page tables take with (a) a single-level table and (b) the two-level scheme?',
      answer: `The split is <b>10 | 10 | 12</b> (outer index | inner index | offset). One inner table page has 1024 entries × 4 KB pages, so it maps 4 MB.<br>(a) A single-level table always takes 2<sup>20</sup> × 4 B = <b>4 MB</b>.<br>(b) Two-level: 8 MB of code/data needs 2 inner pages, and 8 MB of stack needs 2 inner pages. Add 1 outer page, and you get 5 pages × 4 KB = <b>20 KB</b>, roughly 200 times less.`,
    },
  ],
};
