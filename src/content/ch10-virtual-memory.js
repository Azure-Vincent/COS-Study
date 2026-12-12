// Chapter 10 — Virtual memory
// Source: COP 4610 study guide, Chapter 10 and its Answer Key.

// Frame-table helpers. Each row is a space-separated string; '-' = empty frame, '.' = hit, 'F' = fault.
const split = (s) => s.trim().split(/\s+/);
const cell = (v) => (v === '-' ? '' : v === '.' ? '·' : v);

// A `table` block: columns are references, rows are frames F0.. and the Fault? row.
const frameTable = (caption, refs, frames, faults) => ({
  type: 'table',
  caption,
  headers: ['Ref', ...split(refs)],
  rows: [
    ...frames.map((r, i) => [`F${i}`, ...split(r).map(cell)]),
    ['Fault?', ...split(faults).map(cell)],
  ],
});

// The same table as preformatted text, for practice answers (which are HTML strings).
const frameText = (refs, frames, faults) => {
  const pad = (label, s) => label.padEnd(8) + split(s).map((v) => cell(v).padStart(3)).join('');
  return `<pre>${[pad('Ref', refs), ...frames.map((r, i) => pad(`F${i}`, r)), pad('Fault?', faults)].join('\n')}</pre>`;
};

const REF_A = '7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1';
const REF_B = '1 2 3 4 1 2 5 1 2 3 4 5';
const REF_C = '1 2 3 2 4 1 3 2 4 1';
const REF_D = '1 2 3 4 2 1 5 6 2 1 2 3 7 6 3 2 1 2 3 6';
const REF_E = '2 3 2 1 5 2 4 5 3 2 5 2';
const nums = (s) => split(s).map(Number);

export default {
  id: 'ch10',
  number: 10,
  slug: 'virtual-memory',
  title: 'Virtual memory',
  unit: 'Memory',
  summary: 'Demand paging, page faults, and the page-replacement algorithms (FIFO, OPT, LRU, clock) that pick which page gets kicked out, plus Belady\'s anomaly, frame allocation and thrashing.',
  bigIdea: `A program doesn't need all of its pages in RAM at the same time. Most of the time it's only using a small chunk of its code and data. <b>Virtual memory</b> keeps just the pages that are in use right now in RAM and leaves everything else on disk, loading pages <b>on demand</b>. That means programs can be bigger than physical memory, and you can fit more programs in at once. Think of a desk and a filing cabinet: you keep the few folders you're working on open on the desk (RAM), and when you need another one you go get it from the cabinet (disk), putting some folder back first if the desk is full. Deciding which folder goes back is the <b>page-replacement problem</b>, and it shows up on exams a lot.`,
  objectives: [
    'Walk through the steps the OS takes to handle a page fault, and compute effective access time for a given page-fault rate.',
    'Trace FIFO, OPT and LRU page replacement on a reference string, building the frame tables and counting faults.',
    'Explain Belady\'s anomaly, show it happening with FIFO, and explain why stack algorithms (LRU, OPT) can\'t have it.',
    'Trace the clock (second-chance) algorithm and explain how the reference and dirty bits approximate LRU.',
    'Explain thrashing, the locality and working-set models, proportional allocation, and page-fault-frequency control.',
  ],
  sections: [
    {
      id: 'ch10-demand',
      number: '10.0',
      title: 'Demand paging: the vocabulary',
      blocks: [
        {
          type: 'p',
          html: `Paging from Chapter 9 already lets any page live in any frame. Virtual memory adds one more bit of freedom: a page doesn't have to be in <i>any</i> frame at all. The valid-invalid bit in the page-table entry now means "is this page in RAM right now?" And touching a page that isn't in RAM stops being an error. It's just a normal event, and the OS handles it by loading the page.`,
        },
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Demand paging', html: 'Only load a page into memory the first time it\'s accessed. A <b>pure demand-paged</b> process starts out with zero pages in memory, so even its very first instruction fetch faults.' },
            { term: 'Valid–invalid bit', html: 'A bit in each page-table entry that says whether the page is in memory (valid) or not (invalid: either it\'s on disk or it isn\'t part of the process at all).' },
            { term: 'Page fault', html: 'The trap you get when a process touches a page that\'s marked invalid.' },
            { term: 'Backing store / swap space', html: 'The area on disk that holds the pages that aren\'t in RAM.' },
            { term: 'Dirty (modify) bit', html: 'The hardware sets this when a page gets written. A clean victim can just be thrown away (there\'s already an identical copy on disk), but a dirty one has to be written back to disk first.' },
            { term: 'Reference string', html: 'The sequence of page numbers a process accesses, which you use to evaluate replacement algorithms. Back-to-back accesses to the same page get collapsed into one, since only a change of page matters.' },
          ],
        },
        {
          type: 'check',
          question: 'Why is evicting a clean page cheaper than evicting a dirty one?',
          choices: [
            { text: 'A clean page is smaller.', correct: false, why: 'Nope, every page is the same size. The difference is whether the copy on disk is up to date.' },
            { text: 'A clean page already has an identical copy on disk, so the frame can just be reused; a dirty page has to be written out first, which costs an extra disk I/O.', correct: true, why: 'Right. That\'s exactly why the enhanced clock algorithm likes clean victims better.' },
            { text: 'A clean page has never been accessed.', correct: false, why: 'No, that\'s the reference bit. A page can be read a hundred times and still be clean.' },
          ],
        },
      ],
    },
    {
      id: 'ch10-fault',
      number: '10.1',
      title: 'Handling a page fault, step by step',
      blocks: [
        {
          type: 'list',
          ordered: true,
          items: [
            'The process references an address, the MMU finds the page-table entry marked invalid, and it raises a <b>trap</b> to the OS.',
            'The OS checks an internal table: is this reference even <b>legal</b>? If it\'s outside the address space, the process gets killed (segmentation fault).',
            'If it\'s legal but just not in memory, the OS <b>finds a free frame</b>. If there aren\'t any, it runs the page-replacement algorithm to pick a victim, and writes the victim out to disk if it\'s dirty.',
            'It schedules a <b>disk read</b> to bring the needed page into that frame. The process waits (state = Waiting), and the CPU runs other stuff in the meantime.',
            'When the read finishes, the OS <b>updates the page table</b> (frame number, valid bit = valid).',
            'The OS <b>restarts the instruction</b> that faulted. This time it finds the page in memory.',
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell">1. Trap <small>invalid PTE</small></div><div class="arrow">→</div>
  <div class="cell">2. Legal? <small>no → kill (segfault)</small></div><div class="arrow">→</div>
  <div class="cell warn">3. Free frame or victim <small>write back if dirty</small></div><div class="arrow">→</div>
  <div class="cell accent">4. Disk read <small>process waits</small></div><div class="arrow">→</div>
  <div class="cell">5. Update page table <small>frame, valid</small></div><div class="arrow">→</div>
  <div class="cell good">6. Restart instruction</div>
</div>`,
          caption: 'The six steps of handling a page fault. Step 4 is where nearly all the time goes: milliseconds of disk I/O, while the CPU runs other processes.',
        },
        {
          type: 'note',
          title: 'Why "restart the instruction" works',
          html: `The fault happens <i>before</i> the instruction finishes, so nothing it was going to do has actually happened yet. Once the page is loaded, running it again from the start gives exactly the same result as if the page had been there the whole time. The process can't even tell there was a fault, other than it took longer.`,
        },
        {
          type: 'keyIdea',
          title: 'EAT with page faults',
          html: `If p is the page-fault rate (0 ≤ p ≤ 1):<br><br><code>EAT = (1 − p) × memory access time + p × page-fault service time</code>`,
        },
        {
          type: 'example',
          title: 'Page-fault EAT',
          intro: 'Say memory access = 200 ns and fault service = 8 ms = 8,000,000 ns.',
          steps: [
            'EAT = (1 − p) × 200 + p × 8,000,000 = 200 + 7,999,800·p ns.',
            'With p = 1/1000: EAT = 8,199.8 ns ≈ 8.2 μs. That\'s about <b>40 times slower</b> than memory, from one fault in a thousand.',
            'To keep the slowdown under 10% (EAT &lt; 220 ns), you need 7,999,800·p &lt; 20, so <b>p &lt; 2.5 × 10<sup>−6</sup></b>. That\'s fewer than 1 fault per 399,990 accesses.',
          ],
          conclusion: 'A disk access is so slow next to RAM that even a tiny fault rate takes over the whole average. Virtual memory only works at all because programs have strong locality.',
        },
        {
          type: 'note',
          title: 'Copy-on-write',
          html: `After <code>fork</code>, the parent and child share pages that are marked read-only. A write causes a fault, and only then does that page get copied. This is what makes <code>fork</code> + <code>exec</code> cheap: the child usually calls <code>exec</code> before writing to most pages, so those pages never get copied at all.`,
        },
        {
          type: 'check',
          question: 'A process touches an address outside its address space. What does the page-fault handler do?',
          choices: [
            { text: 'Loads the page from swap space.', correct: false, why: 'There\'s nothing to load, because the page isn\'t part of the process. The legality check (step 2) happens before any disk I/O.' },
            { text: 'Allocates a fresh zeroed frame and keeps going.', correct: false, why: 'That happens for legal pages, like new stack or heap pages, not for addresses outside the address space.' },
            { text: 'Kills the process with a segmentation fault.', correct: true, why: 'Right. The invalid bit by itself can\'t tell "on disk" apart from "illegal," so the OS checks its own table.' },
          ],
        },
        {
          type: 'reveal',
          prompt: 'Memory access = 100 ns, fault service = 10 ms. Roughly what fault rate gets you an EAT of 200 ns (memory at half speed)?',
          answer: 'EAT ≈ 100 + 10,000,000·p (the exact coefficient is 9,999,900). Set 100 + 9,999,900·p = 200 and you get p ≈ 10<sup>−5</sup>, so one fault per 100,000 accesses. Even faults that rare cut memory speed in half.',
        },
      ],
    },
    {
      id: 'ch10-replacement',
      number: '10.2',
      title: 'Page replacement: FIFO, Optimal and LRU',
      blocks: [
        {
          type: 'p',
          html: `We'll run all three on the same reference string with <b>3 frames</b>, starting empty:<br><code>7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1</code>`,
        },
        {
          type: 'note',
          title: 'How to read the tables',
          html: `Each column is one reference. Rows F0 through F2 show what's in the frames <b>after</b> that reference, and a page stays in the same frame until it's evicted (a newly loaded page takes over the victim's frame). The bottom row marks a fault with F and a hit with ·. In the walkthroughs, positions count from 1.`,
        },
        {
          type: 'example',
          title: 'Worked example 10.1: FIFO (evict whichever page has been in memory longest)',
          intro: 'Keep a queue of pages in the order they were loaded, and evict whatever\'s at the front.',
          steps: [
            '7, 0, 1 fill the empty frames: 3 faults. The queue is [7, 0, 1].',
            '2: fault, evict 7 (the oldest). Queue [0, 1, 2]. Then 0: hit.',
            '3: fault, evict 0, giving [1, 2, 3]. Next 0: fault, evict 1, giving [2, 3, 0]. 4: fault, evict 2, giving [3, 0, 4].',
            '2: fault, evict 3, giving [0, 4, 2]. 3: fault, evict 0, giving [4, 2, 3]. 0: fault, evict 4, giving [2, 3, 0]. 3 and 2: hits.',
            '1: fault, evict 2, giving [3, 0, 1]. 2: fault, evict 3, giving [0, 1, 2]. 0 and 1: hits.',
            '7: fault, evict 0, giving [1, 2, 7]. 0: fault, evict 1, giving [2, 7, 0]. 1: fault, evict 2, giving [7, 0, 1].',
          ],
          conclusion: '<b>Total: 15 page faults.</b> FIFO is simple, but it\'ll happily evict a page that\'s used all the time (look at page 0 getting thrown out over and over) just because it\'s old.',
        },
        frameTable('FIFO, 3 frames: 15 faults', REF_A, [
          '7 7 7 2 2 2 2 4 4 4 0 0 0 0 0 0 0 7 7 7',
          '- 0 0 0 0 3 3 3 2 2 2 2 2 1 1 1 1 1 0 0',
          '- - 1 1 1 1 0 0 0 3 3 3 3 3 2 2 2 2 2 1',
        ], 'F F F F . F F F F F F . . F F . . F F F'),
        {
          type: 'widget',
          name: 'pageReplacement',
          props: { algorithm: 'FIFO', frames: 3, refs: nums(REF_A) },
          caption: 'Example 10.1 in the simulator. Step through it and watch page 0 get evicted right before it\'s needed again. Then switch to OPT and LRU and compare the totals (15, 9, 12).',
        },
        {
          type: 'example',
          title: 'Worked example 10.2: Optimal (OPT/MIN: evict the page whose next use is furthest in the future)',
          intro: 'At each fault, look <b>ahead</b> in the string. Whichever page is next used furthest away (or never used again) is the victim.',
          steps: [
            '7, 0, 1: 3 faults. 2 (position 4): the next uses are 7 at position 18, 0 at 5 and 1 at 14, so evict 7. Frames {2, 0, 1}.',
            '0: hit. 3: the next uses are 2 at 9, 0 at 7 and 1 at 14, so evict 1. Frames {2, 0, 3}.',
            '0: hit. 4: the next uses are 2 at 9, 0 at 11 and 3 at 10, so evict 0. Frames {2, 4, 3}. Then 2 and 3 hit.',
            '0 (position 11): the next uses are 2 at 13, 4 never again and 3 at 12, so evict 4. Frames {2, 0, 3}. Then 3, 2 hit.',
            '1 (position 14): the next uses are 2 at 15, 0 at 16 and 3 never again, so evict 3. Frames {2, 0, 1}. Then 2, 0, 1 hit.',
            '7 (position 18): the next uses are 2 never again, 0 at 19 and 1 at 20, so evict 2. Frames {7, 0, 1}. Then 0 and 1 hit.',
          ],
          conclusion: '<b>Total: 9 page faults</b>, which is the lowest possible for this string with 3 frames. The catch is that OPT needs to know the future, so you can\'t actually implement it. It\'s used as a benchmark instead.',
        },
        frameTable('OPT, 3 frames: 9 faults', REF_A, [
          '7 7 7 2 2 2 2 2 2 2 2 2 2 2 2 2 2 7 7 7',
          '- 0 0 0 0 0 0 4 4 4 0 0 0 0 0 0 0 0 0 0',
          '- - 1 1 1 3 3 3 3 3 3 3 3 1 1 1 1 1 1 1',
        ], 'F F F F . F . F . . F . . F . . . F . .'),
        {
          type: 'widget',
          name: 'pageReplacement',
          props: { algorithm: 'OPT', frames: 3, refs: nums(REF_A) },
          caption: 'Example 10.2. At each fault, read the explanation of when each page is next used and check it against the walkthrough above.',
        },
        {
          type: 'example',
          title: 'Worked example 10.3: LRU (evict the page that hasn\'t been used for the longest time)',
          intro: 'At each fault, look <b>back</b>: whichever page was last used the longest ago is the victim. (LRU is basically OPT pointed at the past.)',
          steps: [
            '7, 0, 1: 3 faults. 2: the last uses are 7 at position 1, 0 at 2 and 1 at 3, so evict 7. 0: hit.',
            '3: the last uses are 0 at 5, 1 at 3 and 2 at 4, so evict 1. 0: hit. 4: the last uses are 2 at 4, 0 at 7 and 3 at 6, so evict 2.',
            '2: the last uses are 4 at 8, 0 at 7 and 3 at 6, so evict 3. 3: evict 0 (last used at 7). 0: evict 4 (last used at 8). 3, 2: hits.',
            '1: the last uses are 0 at 11, 3 at 12 and 2 at 13, so evict 0. 2: hit. 0: evict 3. 1: hit.',
            '7: the last uses are 2 at 15, 0 at 16 and 1 at 17, so evict 2. 0 and 1: hits.',
          ],
          conclusion: '<b>Total: 12 page faults.</b> LRU usually lands pretty close to OPT, but doing it exactly takes hardware support: either a timestamp on every access, or a stack of pages kept in recency order.',
        },
        frameTable('LRU, 3 frames: 12 faults', REF_A, [
          '7 7 7 2 2 2 2 4 4 4 0 0 0 1 1 1 1 1 1 1',
          '- 0 0 0 0 0 0 0 0 3 3 3 3 3 3 0 0 0 0 0',
          '- - 1 1 1 3 3 3 2 2 2 2 2 2 2 2 2 7 7 7',
        ], 'F F F F . F . F F F F . . F . F . F . .'),
        {
          type: 'widget',
          name: 'pageReplacement',
          props: { algorithm: 'LRU', frames: 3, refs: nums(REF_A) },
          caption: 'Example 10.3. Notice that a hit changes LRU\'s order (that page becomes the most recent) but wouldn\'t change FIFO\'s queue at all. Try bumping up the frame count and compare with the table below.',
        },
        {
          type: 'table',
          caption: 'Fault counts on this string as you add frames (computed by simulation)',
          headers: ['Frames', '1', '2', '3', '4', '5', '6', '7'],
          rows: [
            ['FIFO', '20', '15', '15', '10', '9', '6', '6'],
            ['LRU', '20', '17', '12', '8', '7', '6', '6'],
            ['OPT', '20', '13', '9', '8', '7', '6', '6'],
          ],
        },
        {
          type: 'note',
          title: 'Reading the table',
          html: `With 1 frame, every reference faults (the string never uses the same page twice in a row). With 6 or more frames, every algorithm hits 6 faults, because the string only uses 6 distinct pages (0, 1, 2, 3, 4, 7), so all that's left are the compulsory first loads. In between, OPT is always the lowest, and LRU usually sits closer to OPT than FIFO does.`,
        },
        {
          type: 'check',
          question: 'Page 3 was loaded a long time ago but was referenced one step ago. FIFO and LRU both need a victim. Which statement is true?',
          choices: [
            { text: 'Both protect page 3, since it was just used.', correct: false, why: 'Nope. FIFO completely ignores hits; all it knows is load order.' },
            { text: 'FIFO might evict page 3 (it\'s old), but LRU won\'t (it\'s the most recently used).', correct: true, why: 'Right. A hit updates LRU\'s order but not FIFO\'s. Mixing these two up is one of the common mistakes on the list.' },
            { text: 'LRU might evict page 3, FIFO won\'t.', correct: false, why: 'That\'s backwards. LRU evicts the page whose last use is oldest, and that can\'t be the page used one step ago.' },
          ],
        },
        {
          type: 'check',
          question: 'If OPT can\'t be implemented, why do we study it?',
          choices: [
            { text: 'Real kernels use it, with a prediction of the future.', correct: false, why: 'No. No kernel can know the future reference string. Real systems use approximations of LRU.' },
            { text: 'It\'s the fastest algorithm to compute.', correct: false, why: 'Nope. It has to scan ahead through future references, and anyway it can\'t run online.' },
            { text: 'It gives the lowest possible fault count, so it\'s a benchmark: if an algorithm comes close to OPT on a trace, it\'s doing well.', correct: true, why: 'Right. Measuring against OPT tells you how much room for improvement is left.' },
          ],
        },
      ],
    },
    {
      id: 'ch10-belady',
      number: '10.3',
      title: 'Belady\'s anomaly',
      blocks: [
        {
          type: 'p',
          html: `You'd expect more frames to mean fewer faults. With FIFO, that's not always true, and this one trips up a lot of people. <b>Belady's anomaly</b>: for some reference strings, FIFO gets <b>more</b> faults when you give it more frames. The classic string is <code>1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5</code>.`,
        },
        {
          type: 'example',
          title: 'Worked example 10.4: FIFO with 3 frames vs. 4 frames',
          intro: 'Run FIFO on 1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5 twice: once with 3 frames and once with 4.',
          steps: [
            '<b>3 frames:</b> 1, 2, 3 fill the frames (3 faults). 4 evicts 1, 1 evicts 2, 2 evicts 3, 5 evicts 4 (7 faults so far). Now the frames hold {5, 1, 2}.',
            '<b>3 frames, continued:</b> 1 and 2 hit. 3 evicts 1, 4 evicts 2, and 5 hits. Total <b>9 faults</b>.',
            '<b>4 frames:</b> 1, 2, 3, 4 fill the frames (4 faults). 1 and 2 hit. 5 evicts 1 (the oldest).',
            '<b>4 frames, continued:</b> and now the chain starts: 1 evicts 2, 2 evicts 3, 3 evicts 4, 4 evicts 5, 5 evicts 1. Every single one of these faults. Total <b>10 faults</b>.',
          ],
          conclusion: 'FIFO gets <b>9 faults with 3 frames but 10 with 4 frames</b>. With 4 frames, FIFO ends up holding a different set of pages, so when 5 shows up it evicts 1, then 1 evicts 2, and so on down the chain.',
        },
        frameTable('FIFO, 3 frames: 9 faults', REF_B, [
          '1 1 1 4 4 4 5 5 5 5 5 5',
          '- 2 2 2 1 1 1 1 1 3 3 3',
          '- - 3 3 3 2 2 2 2 2 4 4',
        ], 'F F F F F F F . . F F .'),
        frameTable('FIFO, 4 frames: 10 faults', REF_B, [
          '1 1 1 1 1 1 5 5 5 5 4 4',
          '- 2 2 2 2 2 2 1 1 1 1 5',
          '- - 3 3 3 3 3 3 2 2 2 2',
          '- - - 4 4 4 4 4 4 3 3 3',
        ], 'F F F F . . F F F F F F'),
        {
          type: 'widget',
          name: 'pageReplacement',
          props: { algorithm: 'FIFO', frames: 3, refs: nums(REF_B) },
          caption: 'Belady\'s anomaly in action: run FIFO with 3 frames (9 faults), then change the frames from 3 to 4 and watch the count climb to 10. Then switch to LRU and do it again (10 faults, then 8): no anomaly.',
        },
        {
          type: 'keyIdea',
          title: 'Stack algorithms',
          html: `LRU and OPT are <b>stack algorithms</b>: the set of pages in memory with n frames is always a subset of the set with n + 1 frames, so they can never show the anomaly. (LRU on this string: 10 faults with 3 frames, 8 with 4.) For LRU the reason is pretty simple: with n frames, memory holds exactly the n most recently used pages, and those are always included in the n + 1 most recently used.`,
        },
        {
          type: 'reveal',
          prompt: 'In the Belady string, at the 8th reference (page 1), what does each FIFO setup hold, and why does that break the subset property?',
          answer: '3-frame FIFO holds {1, 2, 5}, so 1 hits. 4-frame FIFO holds {2, 3, 4, 5}, so 1 faults. The 3-frame set isn\'t a subset of the 4-frame set (page 1 is missing from the bigger memory), and that\'s exactly what a stack algorithm doesn\'t allow.',
        },
        {
          type: 'check',
          question: 'Which algorithms can show Belady\'s anomaly?',
          choices: [
            { text: 'FIFO, LRU and OPT', correct: false, why: 'No. LRU and OPT are stack algorithms, so they\'re immune.' },
            { text: 'LRU only', correct: false, why: 'Nope. LRU is a stack algorithm: its n most recent pages are always inside its n + 1 most recent.' },
            { text: 'FIFO (but not LRU or OPT)', correct: true, why: 'Right. What FIFO holds depends on load order, so a bigger memory can end up holding a different set of pages that isn\'t a superset.' },
          ],
        },
      ],
    },
    {
      id: 'ch10-clock',
      number: '10.4',
      title: 'LRU approximations: the clock (second-chance) algorithm',
      blocks: [
        {
          type: 'p',
          html: `Exact LRU would need the hardware to record a timestamp or reshuffle a list on <i>every</i> memory access, and that's way too expensive. What real hardware actually gives you is a single <b>reference bit</b> per page, which gets set to 1 any time the page is accessed. The <b>second-chance (clock)</b> algorithm lines the frames up in a circle with a "hand" pointing at the next candidate. On a fault, look at the page under the hand. If its bit is 1, clear it to 0 (that's its second chance) and move on. If its bit is 0, evict that page. If every bit is 1, the hand goes all the way around the circle and the algorithm turns into plain FIFO.`,
        },
        {
          type: 'note',
          title: 'Why it approximates LRU',
          html: `If a page's bit is still 0 when the hand comes back around, nobody has touched it since the hand last went by, so it hasn't been used "recently" (within one sweep). A page that's actively in use keeps getting its bit set back to 1, so it keeps getting skipped. You're getting one bit of recency info instead of a full timestamp.`,
        },
        {
          type: 'p',
          html: `The <b>enhanced</b> version also looks at the dirty bit. It prefers the class (ref 0, dirty 0), then (0, 1), then (1, 0), then (1, 1), because clean pages are cheaper to evict. The logic: (0, 0) hasn't been used recently or modified, so it's the perfect victim; (0, 1) isn't recent but needs a write-back; (1, 0) is recent but clean; (1, 1) is recent and dirty, the worst pick.`,
        },
        {
          type: 'example',
          title: 'Worked example 10.5: Clock with 3 frames on 0, 1, 2, 0, 3, 0, 4, 2, 3, 0',
          intro: 'The rules we\'re using: a freshly loaded page gets reference bit 1, and then the hand moves to the frame after it. The superscript is the reference bit, and ◄ shows where the hand is after each step. A hit sets the bit to 1 and doesn\'t move the hand.',
          steps: [
            '0, 1, 2 fill the frames with every bit at 1, and the hand wraps back around to F0.',
            '0 is a hit, so its bit stays at 1.',
            'For 3, every bit is 1, so the hand clears F0, F1 and F2, gets back to F0 (bit 0 now) and evicts page 0. The hand moves on to F1.',
            'Then 0 is a fault: F1 (page 1) has bit 0 after that sweep, so page 1 gets evicted.',
            'For 4, F2 (page 2) has bit 0, so page 2 gets evicted.',
            'For 2, all three bits are 1 again, so the hand sweeps the whole circle and evicts 3 from F0.',
            'Then 3 evicts 0 (F1, bit 0), and 0 evicts 4 (F2, bit 0).',
          ],
          conclusion: '<b>Total: 9 faults.</b> On this short string that\'s the same as FIFO. Clock pulls ahead when pages that get re-referenced while they\'re in memory actually get to use their second chance.',
        },
        {
          type: 'table',
          caption: 'Clock, 3 frames: 9 faults (superscript = reference bit, ◄ = where the hand is after the step)',
          headers: ['Ref', '0', '1', '2', '0', '3', '0', '4', '2', '3', '0'],
          rows: [
            ['F0', '0<sup>1</sup>', '0<sup>1</sup>', '0<sup>1</sup> ◄', '0<sup>1</sup> ◄', '3<sup>1</sup>', '3<sup>1</sup>', '3<sup>1</sup> ◄', '2<sup>1</sup>', '2<sup>1</sup>', '2<sup>1</sup> ◄'],
            ['F1', '', '1<sup>1</sup>', '1<sup>1</sup>', '1<sup>1</sup>', '1<sup>0</sup> ◄', '0<sup>1</sup>', '0<sup>1</sup>', '0<sup>0</sup> ◄', '3<sup>1</sup>', '3<sup>1</sup>'],
            ['F2', '', '', '2<sup>1</sup>', '2<sup>1</sup>', '2<sup>0</sup>', '2<sup>0</sup> ◄', '4<sup>1</sup>', '4<sup>0</sup>', '4<sup>0</sup> ◄', '0<sup>1</sup>'],
            ['Fault?', 'F', 'F', 'F', '·', 'F', 'F', 'F', 'F', 'F', 'F'],
          ],
        },
        {
          type: 'widget',
          name: 'pageReplacement',
          props: { algorithm: 'CLOCK', frames: 3, refs: [0, 1, 2, 0, 3, 0, 4, 2, 3, 0] },
          caption: 'Example 10.5 with the clock algorithm. Keep an eye on the reference bits and the hand; when 3 is referenced, the hand sweeps the whole circle. Then switch to FIFO: same 9 faults on this string.',
        },
        {
          type: 'check',
          question: 'When does the clock algorithm act exactly like FIFO?',
          choices: [
            { text: 'When every page has its reference bit set at each fault, so the hand sweeps the whole circle and evicts the page it started on.', correct: true, why: 'Right. With every bit at 1, second chances don\'t tell you anything, and the hand just evicts in circular (load) order.' },
            { text: 'When no page is ever dirty.', correct: false, why: 'No. The basic clock algorithm doesn\'t look at the dirty bit at all.' },
            { text: 'Never; clock always beats FIFO.', correct: false, why: 'Nope. Example 10.5 gives 9 faults for both. Clock is an approximation, not a guaranteed improvement.' },
          ],
        },
      ],
    },
    {
      id: 'ch10-thrashing',
      number: '10.5',
      title: 'Frame allocation and thrashing',
      blocks: [
        {
          type: 'p',
          html: `How many frames should each process get? <b>Equal allocation</b> gives everyone m/n frames (m frames, n processes). <b>Proportional allocation</b> gives a<sub>i</sub> = (s<sub>i</sub>/S) × m to a process of size s<sub>i</sub>, where S = Σ s<sub>i</sub>. For example, with 62 frames and processes of 10 and 127 pages, you get 10/137 × 62 ≈ 4 and 127/137 × 62 ≈ 57.`,
        },
        {
          type: 'definitions',
          title: 'Replacement scope',
          items: [
            { term: 'Global replacement', html: 'A process that faults can grab a frame from any process. You get better overall throughput, but one process\'s behavior changes everybody else\'s fault rate.' },
            { term: 'Local replacement', html: 'A process only replaces its own pages, so its performance depends only on itself.' },
          ],
        },
        {
          type: 'keyIdea',
          title: 'Thrashing',
          html: `A process is <b>thrashing</b> when it spends more time paging than actually executing, because it doesn't have enough frames for the pages it's actively using. It faults, evicts a page it's about to need, faults again, and around it goes. And it feeds itself: CPU utilization drops, so a naive OS thinks "hey, the CPU is idle, let's admit more processes," which takes even more frames away, which causes more faults and pushes utilization even lower.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell warn">Too few frames</div><div class="arrow">→</div>
  <div class="cell bad">More page faults</div><div class="arrow">→</div>
  <div class="cell">Processes wait on the paging disk</div><div class="arrow">→</div>
  <div class="cell muted">CPU utilization drops</div><div class="arrow">→</div>
  <div class="cell">Naive OS admits more processes</div><div class="arrow">→ back to start</div>
</div>`,
          caption: 'The thrashing feedback loop. The fix is to go in the opposite direction: lower the degree of multiprogramming.',
        },
        {
          type: 'definitions',
          title: 'Models that prevent thrashing',
          items: [
            { term: 'Locality model', html: 'A process moves from one <b>locality</b> to the next (a locality is a set of pages that get used together, like a function and its data). If it has enough frames for its current locality, it only faults when it moves on to a new one.' },
            { term: 'Working-set model', html: 'WS(t, Δ) = the set of pages referenced in the last Δ references. The total demand is D = Σ WSS<sub>i</sub>. If D &gt; the number of available frames, you\'re going to thrash, so the OS should suspend a process.' },
            { term: 'Page-fault frequency (PFF) control', html: 'If a process\'s fault rate goes above an upper bound, give it more frames; if it drops below a lower bound, take some away.' },
          ],
        },
        {
          type: 'example',
          title: 'Worked example 10.6: Working set',
          intro: 'Reference string (times 1 to 10): 1, 2, 3, 2, 1, 4, 4, 4, 3, 4, with Δ = 4.',
          steps: [
            'At t = 5, the last 4 references (times 2 to 5) are 2, 3, 2, 1, so WS = {1, 2, 3} and <b>WSS = 3</b>.',
            'At t = 10, the last 4 (times 7 to 10) are 4, 4, 3, 4, so WS = {3, 4} and <b>WSS = 2</b>. The locality got smaller, so this process could hand a frame back.',
          ],
        },
        {
          type: 'note',
          title: 'Choosing Δ',
          html: `The window size is a knob you tune. Make Δ too small and the working set misses pages from the current locality, so the process faults too often. Make Δ too big and the window stretches across several localities, so the OS holds onto frames the process doesn't need anymore.`,
        },
        {
          type: 'check',
          question: 'CPU utilization is low and the paging disk is maxed out. What should the OS do?',
          choices: [
            { text: 'Admit more processes so the idle CPU gets used.', correct: false, why: 'Nope, that\'s the naive move that feeds the thrashing loop: every new process takes frames away from the others.' },
            { text: 'Suspend or swap out a process so the rest have enough frames for their working sets.', correct: true, why: 'Right. Lowering the degree of multiprogramming breaks the cycle.' },
            { text: 'Switch from LRU to FIFO.', correct: false, why: 'No. No replacement algorithm can save you when there are fewer frames than the total working-set demand.' },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common virtual-memory mistakes',
          items: [
            'Counting the first loads into empty frames as hits. They\'re faults (compulsory misses), so always count them.',
            'In LRU, picking the page that was loaded earliest (that\'s FIFO) instead of the one used least recently. A hit updates LRU\'s order but not FIFO\'s.',
            'In OPT, looking backward when you should be looking forward.',
            'Thinking Belady\'s anomaly affects LRU or OPT. It doesn\'t.',
            'Forgetting the units in EAT: 8 ms = 8,000,000 ns.',
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'What are the main steps the OS takes on a page fault?', a: 'Trap; check that it\'s legal; find a free frame or a victim (writing it back if it\'s dirty); read the page in from disk; update the page table; restart the instruction.' },
    { q: 'Which replacement algorithm is optimal, and why can\'t you use it in practice?', a: 'OPT (evict the page whose next use is furthest in the future). It needs to know the future references.' },
    { q: 'What\'s Belady\'s anomaly, and which algorithms are immune to it?', a: 'It\'s when more frames give you more faults. It affects FIFO. LRU and OPT (the stack algorithms) are immune.' },
    { q: 'What\'s thrashing, and how does the working-set model help prevent it?', a: 'Thrashing is spending more time paging than executing. The working-set model keeps track of each process\'s active set of pages and suspends processes when the total demand goes over the available frames.' },
  ],
  quiz: [
    {
      id: 'ch10-q1',
      question: 'Memory access = 100 ns, page-fault service = 10 ms, fault rate p = 0.0001. Roughly what\'s the EAT?',
      choices: [
        { text: '100 ns', correct: false, why: 'This ignores faults completely. Even 1 fault in 10,000 accesses adds about 1,000 ns on average.' },
        { text: '1,100 ns', correct: true, why: 'Right: 0.9999 × 100 + 0.0001 × 10,000,000 = 99.99 + 1,000 ≈ 1,100 ns. That\'s an 11× slowdown.' },
        { text: '200 ns', correct: false, why: 'You\'d need p ≈ 10<sup>−5</sup> for that, ten times smaller than what\'s given.' },
        { text: '10,100 ns', correct: false, why: 'This uses p = 0.001. Double-check the decimal places (0.0001 × 10,000,000 = 1,000).' },
      ],
    },
    {
      id: 'ch10-q2',
      question: 'The frames hold pages A, B, C, loaded in that order. The next references are B, A, then D (a fault). Which page does LRU evict, and which does FIFO evict?',
      choices: [
        { text: 'LRU evicts A; FIFO evicts A', correct: false, why: 'A was just referenced, so it\'s the most recently used, and LRU would keep it.' },
        { text: 'LRU evicts C; FIFO evicts C', correct: false, why: 'FIFO evicts whichever page was loaded first, which is A, no matter what hits came after.' },
        { text: 'LRU evicts C; FIFO evicts A', correct: true, why: 'Right. After B, A the recency order is C (oldest use), B, A. FIFO ignores the hits and evicts A, the first one loaded.' },
        { text: 'LRU evicts B; FIFO evicts C', correct: false, why: 'B was used before A, but C hasn\'t been used at all since it was loaded, so C is the least recent. And FIFO evicts A.' },
      ],
    },
    {
      id: 'ch10-q3',
      question: 'Why does a pure demand-paged process page-fault on its very first instruction?',
      choices: [
        { text: 'Because the loader corrupts the first page on purpose.', correct: false, why: 'Nothing gets corrupted. The page just isn\'t loaded yet.' },
        { text: 'Because no pages are in memory at the start, so even the first instruction fetch touches an invalid page.', correct: true, why: 'Right. Those first faults are compulsory misses, and they always count as faults.' },
        { text: 'Because the TLB is empty.', correct: false, why: 'No. An empty TLB causes TLB misses (a page-table walk), not page faults.' },
        { text: 'Because the instruction is illegal.', correct: false, why: 'Nope. The reference is legal; it just isn\'t in RAM yet. An illegal one would kill the process.' },
      ],
    },
    {
      id: 'ch10-q4',
      question: 'What makes an algorithm a "stack algorithm"?',
      choices: [
        { text: 'It keeps its pages in a stack data structure.', correct: false, why: 'Not quite. You can implement LRU with a stack, but the term is about a property, not an implementation.' },
        { text: 'It never evicts the most recently loaded page.', correct: false, why: 'No, that\'s not the definition. FIFO also has that property and it isn\'t a stack algorithm.' },
        { text: 'It has fewer faults than FIFO on every string.', correct: false, why: 'Nope. LRU can do worse than FIFO on some strings (practice problem 3: LRU 9, FIFO 6) and it\'s still a stack algorithm.' },
        { text: 'For every string, the pages in memory with n frames are a subset of the pages in memory with n + 1 frames.', correct: true, why: 'Right. That inclusion property guarantees that more frames never cause more faults.' },
      ],
    },
    {
      id: 'ch10-q5',
      question: 'In the enhanced clock algorithm, which (reference, dirty) class gets evicted first?',
      choices: [
        { text: '(0, 0)', correct: true, why: 'Right. Not recently used and clean: probably not needed soon, and free to throw away.' },
        { text: '(0, 1)', correct: false, why: 'Not recently used, but it\'s dirty, so it costs a write-back. It\'s the second choice.' },
        { text: '(1, 0)', correct: false, why: 'Recently used, so it\'ll likely be needed again soon. It\'s the third choice.' },
        { text: '(1, 1)', correct: false, why: 'Recently used and dirty: the worst possible victim.' },
      ],
    },
    {
      id: 'ch10-q6',
      question: 'Reference string 1, 2, 1, 3, 2, 4, 4, 1 (times 1 to 8), Δ = 3. What\'s the working set at t = 6?',
      choices: [
        { text: '{2, 3, 4}', correct: true, why: 'Right: times 4 to 6 are 3, 2, 4.' },
        { text: '{1, 2, 3, 4}', correct: false, why: 'That uses a window bigger than Δ = 3. Page 1 was last referenced at time 3.' },
        { text: '{2, 4}', correct: false, why: 'The window is the last 3 references, times 4, 5 and 6, and that includes page 3 at time 4.' },
        { text: '{1, 3, 4}', correct: false, why: 'Page 1 is outside the window, and page 2 (time 5) is inside it.' },
      ],
    },
    {
      id: 'ch10-q7',
      question: 'A naive OS reacts to low CPU utilization by admitting more processes. Why is that a disaster when the system is thrashing?',
      choices: [
        { text: 'New processes take frames from the existing ones, which raises everyone\'s fault rate and pushes CPU utilization even lower.', correct: true, why: 'Right. That\'s the vicious cycle of thrashing.' },
        { text: 'New processes can\'t be scheduled while others are faulting.', correct: false, why: 'No, they can be scheduled. The problem is that they need frames too, and they start faulting as well.' },
        { text: 'The CPU overheats from all the extra processes.', correct: false, why: 'Nope. The CPU is mostly idle during thrashing; the bottleneck is the paging disk.' },
        { text: 'It doesn\'t matter, because thrashing is caused by the replacement algorithm.', correct: false, why: 'No. Thrashing comes from having too few frames for the total working-set demand, and more processes make that worse.' },
      ],
    },
    {
      id: 'ch10-q8',
      question: 'With proportional allocation, 60 frames are split between processes of 10 and 50 pages. How many frames does each one get?',
      choices: [
        { text: '30 and 30', correct: false, why: 'That\'s equal allocation (m/n), not proportional.' },
        { text: '6 and 54', correct: false, why: 'Check the ratio: 10/60 × 60 = 10, not 6.' },
        { text: '10 and 50', correct: true, why: 'Right: S = 60, so 10/60 × 60 = 10 and 50/60 × 60 = 50.' },
        { text: '12 and 48', correct: false, why: 'The shares have to be in the ratio 10 : 50 = 1 : 5, and 12 : 48 is 1 : 4.' },
      ],
    },
    {
      id: 'ch10-q9',
      question: 'How does copy-on-write make <code>fork()</code> cheap?',
      choices: [
        { text: 'It copies the parent\'s pages to disk instead of RAM.', correct: false, why: 'Nope. Nothing gets copied at fork time at all.' },
        { text: 'The parent and child share pages marked read-only, and a page only gets copied when one of them writes to it.', correct: true, why: 'Right. And if the child calls exec soon after, most pages never get copied.' },
        { text: 'The child gets no pages until it calls exec.', correct: false, why: 'No. The child can run and read all of the parent\'s pages; it just shares them until somebody writes.' },
        { text: 'It marks the child\'s pages dirty so they\'re written back lazily.', correct: false, why: 'No. The trick is the read-only marking, which turns the first write into a fault that kicks off the copy.' },
      ],
    },
    {
      id: 'ch10-q10',
      question: 'FIFO with 4 frames, string 1, 2, 3, 4, 5, 1. How many faults?',
      choices: [
        { text: '5', correct: false, why: 'Close, but page 5 evicts page 1 (the oldest), so that last reference to 1 faults too.' },
        { text: '4', correct: false, why: 'There are 5 distinct pages, so you get at least 5 compulsory faults.' },
        { text: '6', correct: true, why: 'Right: 1 through 4 fill the frames (4), 5 evicts 1 (5), then 1 evicts 2 (6).' },
        { text: '3', correct: false, why: 'Nope. The first loads into empty frames are faults, not hits.' },
      ],
    },
    {
      id: 'ch10-q11',
      question: 'Why does almost nobody implement exact LRU, and what do they use instead?',
      choices: [
        { text: 'It needs future knowledge; systems use OPT instead.', correct: false, why: 'No, that describes OPT, which can\'t be implemented either. LRU only needs the past.' },
        { text: 'It suffers from Belady\'s anomaly; systems use FIFO instead.', correct: false, why: 'Backwards. LRU is immune to Belady\'s anomaly; FIFO is the one that has it.' },
        { text: 'It always does worse than FIFO.', correct: false, why: 'Nope. LRU usually comes close to OPT and beats FIFO on typical workloads.' },
        { text: 'It needs a timestamp or list update on every memory access, which costs too much; hardware reference bits and the clock algorithm approximate it.', correct: true, why: 'Right. One reference bit per page is cheap, and clock uses it to give recently used pages a second chance.' },
      ],
    },
    {
      id: 'ch10-q12',
      question: 'While a page fault is being handled, why does the faulting process go into the Waiting state?',
      choices: [
        { text: 'Because the disk read takes milliseconds, and the CPU can run other processes in the meantime.', correct: true, why: 'Right. Blocking the faulting process and scheduling others keeps the CPU busy during the slow I/O.' },
        { text: 'Because it\'s being terminated.', correct: false, why: 'No. Only illegal references terminate the process. A legal fault just waits for the page.' },
        { text: 'Because the page table is locked.', correct: false, why: 'Nope. The wait is for the disk I/O, not a lock.' },
        { text: 'Because the instruction has to be recompiled.', correct: false, why: 'No. The instruction just gets re-executed once the page is loaded.' },
      ],
    },
  ],
  practice: [
    {
      id: 'ch10-p1',
      level: 'Easy',
      prompt: 'Put these page-fault steps in the right order: (a) restart the instruction, (b) trap to the OS, (c) read the page from disk, (d) update the page table, (e) find a free frame or pick a victim, (f) check that the reference is legal.',
      answer: '(b) trap → (f) check that it\'s legal → (e) find a frame or a victim → (c) read from disk → (d) update the page table → (a) restart the instruction.',
    },
    {
      id: 'ch10-p2',
      level: 'Easy',
      prompt: 'Memory access = 200 ns and page-fault service = 8 ms. What\'s the EAT if 1 access in 1,000 faults? And what fault rate keeps the slowdown under 10%?',
      answer: 'EAT = 0.999 × 200 + 0.001 × 8,000,000 = 199.8 + 8,000 = <b>8,199.8 ns ≈ 8.2 μs</b>.<br>To stay under a 10% slowdown: 200 + 7,999,800p &lt; 220, so <b>p &lt; 20/7,999,800 ≈ 2.5 × 10<sup>−6</sup></b> (fewer than 1 fault per 399,990 accesses).',
    },
    {
      id: 'ch10-p3',
      level: 'Medium',
      prompt: 'Reference string 1, 2, 3, 2, 4, 1, 3, 2, 4, 1 with 3 frames. Give the frame tables and fault counts for FIFO, OPT and LRU.',
      answer: `<b>FIFO:</b>${frameText(REF_C, [
        '1 1 1 1 4 4 4 4 4 4',
        '- 2 2 2 2 1 1 1 1 1',
        '- - 3 3 3 3 3 2 2 2',
      ], 'F F F . F F . F . .')}<b>OPT:</b>${frameText(REF_C, [
        '1 1 1 1 1 1 1 1 1 1',
        '- 2 2 2 4 4 4 4 4 4',
        '- - 3 3 3 3 3 2 2 2',
      ], 'F F F . F . . F . .')}<b>LRU:</b>${frameText(REF_C, [
        '1 1 1 1 4 4 4 2 2 2',
        '- 2 2 2 2 2 3 3 3 1',
        '- - 3 3 3 1 1 1 4 4',
      ], 'F F F . F F F F F F')}<b>FIFO = 6, OPT = 5, LRU = 9.</b> Yep, LRU does worse than FIFO here. The string cycles through 4 pages with only 3 frames, so the least recently used page is always the very one you need next. No practical algorithm wins on every string.`,
    },
    {
      id: 'ch10-p4',
      level: 'Medium',
      prompt: 'Reference string 1, 2, 3, 4, 2, 1, 5, 6, 2, 1, 2, 3, 7, 6, 3, 2, 1, 2, 3, 6 with 4 frames. Give the fault counts for FIFO, LRU and OPT, with tables.',
      answer: `<b>FIFO (4 frames):</b>${frameText(REF_D, [
        '1 1 1 1 1 1 5 5 5 5 5 3 3 3 3 3 1 1 1 1',
        '- 2 2 2 2 2 2 6 6 6 6 6 7 7 7 7 7 7 3 3',
        '- - 3 3 3 3 3 3 2 2 2 2 2 6 6 6 6 6 6 6',
        '- - - 4 4 4 4 4 4 1 1 1 1 1 1 2 2 2 2 2',
      ], 'F F F F . . F F F F . F F F . F F . F .')}<b>LRU (4 frames):</b>${frameText(REF_D, [
        '1 1 1 1 1 1 1 1 1 1 1 1 1 6 6 6 6 6 6 6',
        '- 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2',
        '- - 3 3 3 3 5 5 5 5 5 3 3 3 3 3 3 3 3 3',
        '- - - 4 4 4 4 6 6 6 6 6 7 7 7 7 1 1 1 1',
      ], 'F F F F . . F F . . . F F F . . F . . .')}<b>OPT (4 frames):</b>${frameText(REF_D, [
        '1 1 1 1 1 1 1 1 1 1 1 1 7 7 7 7 1 1 1 1',
        '- 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2',
        '- - 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3',
        '- - - 4 4 4 5 6 6 6 6 6 6 6 6 6 6 6 6 6',
      ], 'F F F F . . F F . . . . F . . . F . . .')}<b>FIFO = 14, LRU = 10, OPT = 8.</b>`,
    },
    {
      id: 'ch10-p5',
      level: 'Medium',
      prompt: 'Reference string 2, 3, 2, 1, 5, 2, 4, 5, 3, 2, 5, 2 with 3 frames: (a) give the FIFO, OPT and LRU fault counts; (b) trace the clock algorithm.',
      answer: `(a) <b>FIFO:</b>${frameText(REF_E, [
        '2 2 2 2 5 5 5 5 3 3 3 3',
        '- 3 3 3 3 2 2 2 2 2 5 5',
        '- - - 1 1 1 4 4 4 4 4 2',
      ], 'F F . F F F F . F . F F')}<b>OPT:</b>${frameText(REF_E, [
        '2 2 2 2 2 2 4 4 4 4 4 4',
        '- 3 3 3 3 3 3 3 3 2 2 2',
        '- - - 1 5 5 5 5 5 5 5 5',
      ], 'F F . F F . F . . F . .')}<b>LRU:</b>${frameText(REF_E, [
        '2 2 2 2 2 2 2 2 3 3 3 3',
        '- 3 3 3 5 5 5 5 5 5 5 5',
        '- - - 1 1 1 4 4 4 2 2 2',
      ], 'F F . F F . F . F F . .')}<b>FIFO = 9, OPT = 6, LRU = 7.</b><br>
(b) <b>Clock</b> (superscript = reference bit, ◄ = where the hand is after the step):
<pre>Ref       2     3     2     1     5     2     4     5     3     2     5     2
F0        2¹    2¹    2¹    2¹◄   5¹    5¹    5¹◄   5¹◄   3¹    3¹    3¹◄   3¹◄
F1              3¹    3¹    3¹    3⁰◄   2¹    2¹    2¹    2⁰◄   2¹◄   2⁰    2¹
F2                          1¹    1⁰    1⁰◄   4¹    4¹    4⁰    4⁰    5¹    5¹
Fault?    F     F     ·     F     F     F     F     ·     F     ·     F     ·</pre>
<b>Clock = 8 faults</b>, right between LRU (7) and FIFO (9), which is what you'd expect from an LRU approximation. The moment to watch: at the reference to 5 (position 5), pages 2 and 3 both have bit 1, but page 2's second chance doesn't save it here, because the hand clears every bit and comes back around to F0.`,
    },
    {
      id: 'ch10-p6',
      level: 'Medium',
      prompt: 'Show that LRU doesn\'t exhibit Belady\'s anomaly on 1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5 by counting its faults with 3 and with 4 frames.',
      answer: `<b>LRU with 3 frames:</b>${frameText(REF_B, [
        '1 1 1 4 4 4 5 5 5 3 3 3',
        '- 2 2 2 1 1 1 1 1 1 4 4',
        '- - 3 3 3 2 2 2 2 2 2 5',
      ], 'F F F F F F F . . F F F')}<b>LRU with 4 frames:</b>${frameText(REF_B, [
        '1 1 1 1 1 1 1 1 1 1 1 5',
        '- 2 2 2 2 2 2 2 2 2 2 2',
        '- - 3 3 3 3 5 5 5 5 4 4',
        '- - - 4 4 4 4 4 4 3 3 3',
      ], 'F F F F . . F . . F F F')}<b>10 faults with 3 frames and 8 with 4.</b> More frames, fewer faults, so no anomaly. (FIFO gave 9 and 10.)`,
    },
    {
      id: 'ch10-p7',
      level: 'Medium',
      prompt: 'Reference string (times 1 to 12): 1, 2, 1, 3, 4, 4, 3, 5, 5, 3, 4, 5, with Δ = 5. Give the WS at t = 6 and at t = 12.',
      answer: 't = 6: references 2 to 6 are 2, 1, 3, 4, 4, so <b>WS = {1, 2, 3, 4}</b> and WSS = 4.<br>t = 12: references 8 to 12 are 5, 5, 3, 4, 5, so <b>WS = {3, 4, 5}</b> and WSS = 3.',
    },
    {
      id: 'ch10-p8',
      level: 'Medium',
      prompt: 'A system is showing 20% CPU utilization and 99% paging-disk utilization. Is it thrashing? Should the degree of multiprogramming go up or down? Name two other fixes.',
      answer: '<b>Yes</b>, this is textbook thrashing: the CPU is mostly sitting idle while the paging disk is maxed out. <b>Decrease</b> the degree of multiprogramming by suspending or swapping out a process, so the others get enough frames for their working sets. Other fixes: add RAM, use local replacement or the working-set/PFF policies to contain the damage, and improve the programs\' locality.',
    },
    {
      id: 'ch10-p9',
      level: 'Exam',
      prompt: 'Using the definition of a stack algorithm, explain why LRU can never show Belady\'s anomaly but FIFO can.',
      answer: 'An algorithm is a <b>stack algorithm</b> if, for every reference string and every n, the set of pages in memory with n frames ⊆ the set with n + 1 frames.<br>For <b>LRU</b>, the pages in memory with n frames are exactly the n most recently used pages, and those are always included in the n + 1 most recently used pages. So any reference that hits with n frames also hits with n + 1 frames, and the fault count can\'t go up.<br><b>FIFO</b>\'s contents depend on load order, so with more frames you can end up with a different set of pages in memory (in the Belady string, 4-frame FIFO holds {2, 3, 4, 5} when 1 is referenced, while 3-frame FIFO holds {1, 2, 5}). The subset property breaks, so the anomaly can happen.',
    },
  ],
};
