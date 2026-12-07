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
  summary: 'Demand paging, page faults, and the page-replacement algorithms (FIFO, OPT, LRU, clock) that decide which page to evict, plus Belady\'s anomaly, frame allocation and thrashing.',
  bigIdea: `A program does not need all of its pages in RAM at once. Most of the time it uses a small part of its code and data. <b>Virtual memory</b> keeps only the pages currently in use in RAM and leaves the rest on disk, loading pages <b>on demand</b>. Programs can then be larger than physical memory, and more programs fit at once. The analogy is a desk and a filing cabinet: you keep the few folders you are working on open on the desk (RAM), and when you need another folder you fetch it from the cabinet (disk), first putting some folder back if the desk is full. Which folder to put back is the <b>page-replacement problem</b>, and it is a favorite exam topic.`,
  objectives: [
    'Describe the steps the OS takes to handle a page fault and compute effective access time with a given page-fault rate.',
    'Trace FIFO, OPT and LRU page replacement on a reference string, producing frame tables and fault counts.',
    'Explain Belady\'s anomaly, demonstrate it with FIFO, and explain why stack algorithms (LRU, OPT) are immune.',
    'Trace the clock (second-chance) algorithm and explain how reference and dirty bits approximate LRU.',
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
          html: `Chapter 9's paging already lets any page live in any frame. Virtual memory adds one more freedom: a page does not have to be in <i>any</i> frame. The valid–invalid bit in the page-table entry now means "is this page in RAM right now?", and touching a page that is not in RAM is no longer an error but a normal event that the OS handles by loading the page.`,
        },
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'Demand paging', html: 'Load a page into memory only when it is first accessed. A <b>pure demand-paged</b> process starts with no pages in memory, so its very first instruction fetch faults.' },
            { term: 'Valid–invalid bit', html: 'In each page-table entry, it marks whether the page is in memory (valid) or not (invalid: on disk or not part of the process).' },
            { term: 'Page fault', html: 'A trap raised when a process touches a page marked invalid.' },
            { term: 'Backing store / swap space', html: 'The disk area that holds pages that are not in RAM.' },
            { term: 'Dirty (modify) bit', html: 'Set by hardware when a page is written. A clean victim can simply be discarded (an identical copy is already on disk), but a dirty one must be written back to disk first.' },
            { term: 'Reference string', html: 'The sequence of page numbers a process accesses, used to evaluate replacement algorithms. Consecutive accesses to the same page are collapsed, because only the change of page matters.' },
          ],
        },
        {
          type: 'check',
          question: 'Why is evicting a clean page cheaper than evicting a dirty one?',
          choices: [
            { text: 'A clean page is smaller.', correct: false, why: 'All pages are the same size. The difference is whether the disk copy is up to date.' },
            { text: 'A clean page has an identical copy on disk already, so the frame can just be reused; a dirty page must first be written out, which costs an extra disk I/O.', correct: true, why: 'Correct. This is why the enhanced clock algorithm prefers clean victims.' },
            { text: 'A clean page has never been accessed.', correct: false, why: 'That is the reference bit. A page can be read many times and still be clean.' },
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
            'The process references an address, and the MMU finds the page-table entry marked invalid, so it raises a <b>trap</b> to the OS.',
            'The OS checks an internal table: is the reference <b>legal</b>? If it is outside the address space, the process is killed (segmentation fault).',
            'If it is legal but not in memory, the OS <b>finds a free frame</b>. If there is none, it runs the page-replacement algorithm to choose a victim, and writes the victim to disk if it is dirty.',
            'It schedules a <b>disk read</b> of the needed page into the frame. The process waits (state = Waiting), and the CPU runs others.',
            'When the read completes, the OS <b>updates the page table</b> (frame number, valid bit = valid).',
            'The OS <b>restarts the instruction</b> that faulted. It now finds the page in memory.',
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
          caption: 'The six steps of page-fault handling. Step 4 is where almost all the time goes: milliseconds of disk I/O, during which the CPU runs other processes.',
        },
        {
          type: 'note',
          title: 'Why "restart the instruction" works',
          html: `The fault happens <i>before</i> the instruction completes, so nothing it was going to do has happened yet. Once the page is loaded, re-executing it from the start gives exactly the same result as if the page had been there all along. The process cannot tell a fault occurred, except that it took longer.`,
        },
        {
          type: 'keyIdea',
          title: 'EAT with page faults',
          html: `If p is the page-fault rate (0 ≤ p ≤ 1):<br><br><code>EAT = (1 − p) × memory access time + p × page-fault service time</code>`,
        },
        {
          type: 'example',
          title: 'Page-fault EAT',
          intro: 'Memory access = 200 ns and fault service = 8 ms = 8,000,000 ns.',
          steps: [
            'EAT = (1 − p) × 200 + p × 8,000,000 = 200 + 7,999,800·p ns.',
            'With p = 1/1000: EAT = 8,199.8 ns ≈ 8.2 μs, about <b>40 times slower</b> than memory!',
            'To keep the slowdown under 10% (EAT &lt; 220 ns), you need 7,999,800·p &lt; 20, so <b>p &lt; 2.5 × 10<sup>−6</sup></b>, which is fewer than 1 fault per 399,990 accesses.',
          ],
          conclusion: 'A disk access is so slow compared with RAM that even a tiny fault rate dominates. Virtual memory only works because programs have strong locality.',
        },
        {
          type: 'note',
          title: 'Copy-on-write',
          html: `After <code>fork</code>, parent and child share pages marked read-only. A write causes a fault, and only then is that page copied. This makes <code>fork</code> + <code>exec</code> cheap: the child usually calls <code>exec</code> before writing to most pages, so those pages are never copied at all.`,
        },
        {
          type: 'check',
          question: 'A process touches an address that is outside its address space. What does the page-fault handler do?',
          choices: [
            { text: 'Loads the page from swap space.', correct: false, why: 'There is nothing to load: the page is not part of the process. The legality check (step 2) comes before any disk I/O.' },
            { text: 'Allocates a new zeroed frame and continues.', correct: false, why: 'That happens for legal pages such as new stack or heap pages, not for addresses outside the address space.' },
            { text: 'Kills the process with a segmentation fault.', correct: true, why: 'Correct. The invalid bit alone does not distinguish "on disk" from "illegal", so the OS checks its own table.' },
          ],
        },
        {
          type: 'reveal',
          prompt: 'Memory access = 100 ns, fault service = 10 ms. Roughly what fault rate gives an EAT of 200 ns (twice memory speed)?',
          answer: 'EAT ≈ 100 + 10,000,000·p (the exact coefficient is 9,999,900). Setting 100 + 9,999,900·p = 200 gives p ≈ 10<sup>−5</sup>, one fault per 100,000 accesses. Even that rare a fault halves the speed of memory.',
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
          html: `All three are worked on the same reference string with <b>3 frames</b>, starting empty:<br><code>7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1</code>`,
        },
        {
          type: 'note',
          title: 'How to read the tables',
          html: `Each column is one reference. Rows F0–F2 show the frame contents <b>after</b> that reference, with each page staying in the same frame until it is evicted (a newly loaded page takes the victim's frame). The bottom row marks a fault with F and a hit with ·. Positions in the walkthroughs count from 1.`,
        },
        {
          type: 'example',
          title: 'Worked example 10.1 — FIFO (evict the page that has been in memory longest)',
          intro: 'Keep a queue of pages in load order and evict its front.',
          steps: [
            '7, 0, 1 fill the empty frames: 3 faults. The queue is [7, 0, 1].',
            '2: fault, evict 7 (the oldest). Queue [0, 1, 2]. Then 0: hit.',
            '3: fault, evict 0, giving [1, 2, 3]. Next 0: fault, evict 1, giving [2, 3, 0]. 4: fault, evict 2, giving [3, 0, 4].',
            '2: fault, evict 3, giving [0, 4, 2]. 3: fault, evict 0, giving [4, 2, 3]. 0: fault, evict 4, giving [2, 3, 0]. 3 and 2: hits.',
            '1: fault, evict 2, giving [3, 0, 1]. 2: fault, evict 3, giving [0, 1, 2]. 0 and 1: hits.',
            '7: fault, evict 0, giving [1, 2, 7]. 0: fault, evict 1, giving [2, 7, 0]. 1: fault, evict 2, giving [7, 0, 1].',
          ],
          conclusion: '<b>Total: 15 page faults.</b> FIFO is simple, but it may evict a heavily used page (here page 0 is thrown out repeatedly) just because it is old.',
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
          caption: 'Example 10.1 in the simulator. Step through and watch page 0 get evicted just before it is needed again. Then switch to OPT and LRU and compare the totals (15, 9, 12).',
        },
        {
          type: 'example',
          title: 'Worked example 10.2 — Optimal (OPT/MIN: evict the page used furthest in the future)',
          intro: 'At each fault, look <b>ahead</b> in the string. The page whose next use is furthest away (or that is never used again) is the victim.',
          steps: [
            '7, 0, 1: 3 faults. 2 (position 4): the next uses are 7 at position 18, 0 at 5 and 1 at 14, so evict 7. Frames {2, 0, 1}.',
            '0: hit. 3: the next uses are 2 at 9, 0 at 7 and 1 at 14, so evict 1. Frames {2, 0, 3}.',
            '0: hit. 4: the next uses are 2 at 9, 0 at 11 and 3 at 10, so evict 0. Frames {2, 4, 3}. Then 2 and 3 hit.',
            '0 (position 11): the next uses are 2 at 13, 4 never again and 3 at 12, so evict 4. Frames {2, 0, 3}. Then 3, 2 hit.',
            '1 (position 14): the next uses are 2 at 15, 0 at 16 and 3 never again, so evict 3. Frames {2, 0, 1}. Then 2, 0, 1 hit.',
            '7 (position 18): the next uses are 2 never again, 0 at 19 and 1 at 20, so evict 2. Frames {7, 0, 1}. Then 0 and 1 hit.',
          ],
          conclusion: '<b>Total: 9 page faults</b>, the minimum possible for this string with 3 frames. OPT needs knowledge of the future, so it cannot be implemented. It is used as a benchmark.',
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
          caption: 'Example 10.2. At each fault, read the explanation of each page\'s next use and check it against the walkthrough above.',
        },
        {
          type: 'example',
          title: 'Worked example 10.3 — LRU (evict the page not used for the longest time)',
          intro: 'At each fault, look <b>back</b>: the page whose most recent use is oldest is the victim. (LRU is OPT applied to the past.)',
          steps: [
            '7, 0, 1: 3 faults. 2: the last uses are 7 at position 1, 0 at 2 and 1 at 3, so evict 7. 0: hit.',
            '3: the last uses are 0 at 5, 1 at 3 and 2 at 4, so evict 1. 0: hit. 4: the last uses are 2 at 4, 0 at 7 and 3 at 6, so evict 2.',
            '2: the last uses are 4 at 8, 0 at 7 and 3 at 6, so evict 3. 3: evict 0 (last used at 7). 0: evict 4 (last used at 8). 3, 2: hits.',
            '1: the last uses are 0 at 11, 3 at 12 and 2 at 13, so evict 0. 2: hit. 0: evict 3. 1: hit.',
            '7: the last uses are 2 at 15, 0 at 16 and 1 at 17, so evict 2. 0 and 1: hits.',
          ],
          conclusion: '<b>Total: 12 page faults.</b> LRU is usually close to OPT, but an exact implementation needs hardware support: a timestamp on every access, or a stack of pages ordered by recency.',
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
          caption: 'Example 10.3. Notice that a hit changes LRU\'s order (the page becomes most recent) but would not change FIFO\'s queue. Try raising the frame count and compare with the table below.',
        },
        {
          type: 'table',
          caption: 'Fault counts on this string as the number of frames grows (computed by simulation)',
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
          html: `With 1 frame every reference faults (the string never repeats a page twice in a row). With 6 or more frames every algorithm reaches 6 faults, because the string uses only 6 distinct pages (0, 1, 2, 3, 4, 7): only the compulsory first loads remain. In between, OPT is always lowest, and LRU is usually closer to OPT than FIFO is.`,
        },
        {
          type: 'check',
          question: 'Page 3 was loaded long ago but was referenced one step ago. FIFO and LRU both need a victim. Which statement is true?',
          choices: [
            { text: 'Both protect page 3, since it was just used.', correct: false, why: 'FIFO ignores hits completely; it only knows load order.' },
            { text: 'FIFO may evict page 3 (it is old), while LRU will not (it is the most recently used).', correct: true, why: 'Correct. A hit updates LRU\'s order but not FIFO\'s. Mixing these up is a listed common mistake.' },
            { text: 'LRU may evict page 3, FIFO will not.', correct: false, why: 'That is backwards: LRU evicts the page with the oldest last use, which cannot be the page used one step ago.' },
          ],
        },
        {
          type: 'check',
          question: 'Why is OPT studied if it cannot be implemented?',
          choices: [
            { text: 'It is used inside real kernels with a prediction of the future.', correct: false, why: 'No kernel can know the future reference string; real systems use approximations of LRU.' },
            { text: 'It is the fastest algorithm to compute.', correct: false, why: 'It needs to scan ahead through the future references, and in any case it cannot run online.' },
            { text: 'It gives the minimum possible fault count, so it is a benchmark: an algorithm close to OPT on a trace is doing well.', correct: true, why: 'Correct. Measuring against OPT tells you how much room for improvement is left.' },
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
          html: `You would expect more frames to mean fewer faults. For FIFO, that is not always true. <b>Belady's anomaly</b>: with some reference strings, FIFO has <b>more</b> faults with more frames. The classic string is <code>1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5</code>.`,
        },
        {
          type: 'example',
          title: 'Worked example 10.4 — FIFO with 3 frames versus 4 frames',
          intro: 'Run FIFO on 1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5 twice, once with 3 frames and once with 4.',
          steps: [
            '<b>3 frames:</b> 1, 2, 3 fill the frames (3 faults). 4 evicts 1, 1 evicts 2, 2 evicts 3, 5 evicts 4 (7 faults so far). Frames now hold {5, 1, 2}.',
            '<b>3 frames, continued:</b> 1 and 2 hit. 3 evicts 1, 4 evicts 2, and 5 hits. Total <b>9 faults</b>.',
            '<b>4 frames:</b> 1, 2, 3, 4 fill the frames (4 faults). 1 and 2 hit. 5 evicts 1 (the oldest).',
            '<b>4 frames, continued:</b> now the chain starts: 1 evicts 2, 2 evicts 3, 3 evicts 4, 4 evicts 5, 5 evicts 1. Every one of these faults. Total <b>10 faults</b>.',
          ],
          conclusion: 'FIFO gives <b>9 faults with 3 frames but 10 with 4 frames</b>. With 4 frames, FIFO keeps a different set of pages, and the arrival of 5 evicts 1, then 1 evicts 2, and so on in a chain.',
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
          caption: 'Belady\'s anomaly live: run FIFO with 3 frames (9 faults), then switch frames from 3 to 4 and watch the count go up to 10. Then switch to LRU and repeat (10 faults, then 8): no anomaly.',
        },
        {
          type: 'keyIdea',
          title: 'Stack algorithms',
          html: `LRU and OPT are <b>stack algorithms</b>: the set of pages in memory with n frames is always a subset of the set with n + 1 frames, so they never show the anomaly. (LRU on this string: 10 faults with 3 frames, 8 with 4.) For LRU the reason is simple: with n frames memory holds exactly the n most recently used pages, and those are always among the n + 1 most recently used.`,
        },
        {
          type: 'reveal',
          prompt: 'In the Belady string, at the 8th reference (page 1), what does each FIFO configuration hold, and why does that break the subset property?',
          answer: '3-frame FIFO holds {1, 2, 5}, so 1 hits. 4-frame FIFO holds {2, 3, 4, 5}, so 1 faults. The 3-frame set is not a subset of the 4-frame set (page 1 is missing from the larger memory), which is exactly what a stack algorithm forbids.',
        },
        {
          type: 'check',
          question: 'Which algorithms can show Belady\'s anomaly?',
          choices: [
            { text: 'FIFO, LRU and OPT', correct: false, why: 'LRU and OPT are stack algorithms and are immune.' },
            { text: 'LRU only', correct: false, why: 'LRU is a stack algorithm: its n most recent pages are always among its n + 1 most recent.' },
            { text: 'FIFO (but not LRU or OPT)', correct: true, why: 'Correct. FIFO\'s contents depend on load order, so a bigger memory can hold a different, non-superset set of pages.' },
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
          html: `Exact LRU would need the hardware to record a timestamp or reorder a list on <i>every</i> memory access, which is too expensive. Real hardware gives each page only a <b>reference bit</b>, which is set to 1 whenever the page is accessed. The <b>second-chance (clock)</b> algorithm arranges the frames in a circle with a "hand" pointing at the next candidate. On a fault, look at the page under the hand: if its bit is 1, clear it to 0 (giving it a second chance) and advance; if its bit is 0, evict that page. If every bit is 1, the hand sweeps the full circle and the algorithm degenerates into FIFO.`,
        },
        {
          type: 'note',
          title: 'Why it approximates LRU',
          html: `A page whose bit is still 0 when the hand comes round has not been touched since the hand last passed it, so it has not been used "recently" (within one sweep). A page in active use keeps getting its bit set back to 1 and keeps being skipped. The bit gives one bit of recency information instead of a full timestamp.`,
        },
        {
          type: 'p',
          html: `The <b>enhanced</b> version also uses the dirty bit, preferring the class (ref 0, dirty 0), then (0, 1), then (1, 0), then (1, 1), because clean pages are cheaper to evict: (0, 0) is neither recently used nor modified, the ideal victim; (0, 1) is not recent but needs a write-back; (1, 0) is recent but clean; (1, 1) is recent and dirty, the worst choice.`,
        },
        {
          type: 'example',
          title: 'Worked example 10.5 — Clock with 3 frames on 0, 1, 2, 0, 3, 0, 4, 2, 3, 0',
          intro: 'Conventions: a newly loaded page gets reference bit 1, and the hand then moves to the frame after it. The superscript is the reference bit, and ◄ marks the hand\'s position after each step. A hit sets the bit to 1 and does not move the hand.',
          steps: [
            '0, 1, 2 fill the frames with every bit at 1, and the hand wraps back to F0.',
            '0 is a hit, so its bit stays 1.',
            'For 3, every bit is 1, so the hand clears F0, F1 and F2, comes back to F0 (now bit 0) and evicts page 0. The hand moves to F1.',
            'Then 0 is a fault: F1 (page 1) has bit 0 after the sweep, so page 1 is evicted.',
            'For 4, F2 (page 2) has bit 0, so page 2 is evicted.',
            'For 2, all three bits are 1 again, so the hand sweeps the full circle and evicts 3 from F0.',
            'Then 3 evicts 0 (F1, bit 0), and 0 evicts 4 (F2, bit 0).',
          ],
          conclusion: '<b>Total: 9 faults.</b> On this short string that is the same as FIFO. The clock algorithm does better when pages that are re-referenced while in memory get their second chance.',
        },
        {
          type: 'table',
          caption: 'Clock, 3 frames: 9 faults (superscript = reference bit, ◄ = hand position after the step)',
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
          caption: 'Example 10.5 with the clock algorithm. Watch the reference bits and the hand; at the reference to 3 the hand sweeps the whole circle. Then switch to FIFO: same 9 faults on this string.',
        },
        {
          type: 'check',
          question: 'When does the clock algorithm behave exactly like FIFO?',
          choices: [
            { text: 'When every page has its reference bit set at each fault, so the hand sweeps the whole circle and evicts the page it started at.', correct: true, why: 'Correct. With all bits 1, second chances give no information, and the hand evicts in circular (load) order.' },
            { text: 'When no page is ever dirty.', correct: false, why: 'The basic clock algorithm ignores the dirty bit entirely.' },
            { text: 'Never; clock always beats FIFO.', correct: false, why: 'Example 10.5 gives 9 faults for both; clock is an approximation, not a guaranteed improvement.' },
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
          html: `How many frames should each process get? <b>Equal allocation</b> gives m/n frames each (m frames, n processes). <b>Proportional allocation</b> gives a<sub>i</sub> = (s<sub>i</sub>/S) × m for a process of size s<sub>i</sub>, where S = Σ s<sub>i</sub>. For example, with 62 frames and processes of 10 and 127 pages: 10/137 × 62 ≈ 4 and 127/137 × 62 ≈ 57.`,
        },
        {
          type: 'definitions',
          title: 'Replacement scope',
          items: [
            { term: 'Global replacement', html: 'A faulting process can take a frame from any process. Better overall throughput, but one process\'s behavior affects everyone else\'s fault rate.' },
            { term: 'Local replacement', html: 'A process replaces only its own pages, so its performance depends only on itself.' },
          ],
        },
        {
          type: 'keyIdea',
          title: 'Thrashing',
          html: `A process is <b>thrashing</b> when it spends more time paging than executing, because it does not have enough frames for the pages it is actively using. It faults, evicts a page it will need soon, faults again, and so on. The vicious cycle: CPU utilization drops, so a naive OS thinks "the CPU is idle, admit more processes", which takes even more frames away, causing more faults and even lower utilization.`,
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
          caption: 'The thrashing feedback loop. The fix is to go the other way: reduce the degree of multiprogramming.',
        },
        {
          type: 'definitions',
          title: 'Models that prevent thrashing',
          items: [
            { term: 'Locality model', html: 'A process moves through <b>localities</b> (sets of pages used together, such as a function and its data). If it has enough frames for its current locality, it faults only when it moves to a new one.' },
            { term: 'Working-set model', html: 'WS(t, Δ) = the set of pages referenced in the last Δ references. The total demand is D = Σ WSS<sub>i</sub>. If D &gt; the number of available frames, thrashing will happen, so the OS should suspend a process.' },
            { term: 'Page-fault frequency (PFF) control', html: 'If a process\'s fault rate is above an upper bound, give it more frames; if it is below a lower bound, take some away.' },
          ],
        },
        {
          type: 'example',
          title: 'Worked example 10.6 — Working set',
          intro: 'Reference string (times 1–10): 1, 2, 3, 2, 1, 4, 4, 4, 3, 4, with Δ = 4.',
          steps: [
            'At t = 5, the last 4 references (times 2–5) are 2, 3, 2, 1, so WS = {1, 2, 3} and <b>WSS = 3</b>.',
            'At t = 10, the last 4 (times 7–10) are 4, 4, 3, 4, so WS = {3, 4} and <b>WSS = 2</b>. The locality has shrunk, so this process could give a frame back.',
          ],
        },
        {
          type: 'note',
          title: 'Choosing Δ',
          html: `The window size is a tuning knob. If Δ is too small, the working set misses pages of the current locality and the process faults too often. If Δ is too large, the window spans several localities and the OS reserves frames the process no longer needs.`,
        },
        {
          type: 'check',
          question: 'CPU utilization is low and the paging disk is saturated. What should the OS do?',
          choices: [
            { text: 'Admit more processes to use the idle CPU.', correct: false, why: 'That is the naive response that feeds the thrashing loop: each new process takes frames away from the others.' },
            { text: 'Suspend or swap out a process so the remaining ones have enough frames for their working sets.', correct: true, why: 'Correct. Lowering the degree of multiprogramming breaks the cycle.' },
            { text: 'Switch from LRU to FIFO.', correct: false, why: 'No replacement algorithm can help when the frames are fewer than the total working-set demand.' },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common virtual-memory mistakes',
          items: [
            'Counting the initial loads into empty frames as hits. They are faults (compulsory misses), so always count them.',
            'In LRU, choosing the page that was loaded earliest (that is FIFO) instead of the one used least recently. A hit updates LRU\'s order but not FIFO\'s.',
            'In OPT, looking backward instead of forward.',
            'Thinking Belady\'s anomaly affects LRU or OPT. It does not.',
            'Forgetting the units in EAT: 8 ms = 8,000,000 ns.',
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'List the main steps the OS takes on a page fault.', a: 'Trap; check legality; find a free frame or a victim (writing it back if dirty); read the page from disk; update the page table; restart the instruction.' },
    { q: 'Which replacement algorithm is optimal, and why can\'t it be used in practice?', a: 'OPT (evict the page used furthest in the future). It needs to know future references.' },
    { q: 'What is Belady\'s anomaly, and which algorithms are immune to it?', a: 'More frames giving more faults. It affects FIFO. LRU and OPT (the stack algorithms) are immune.' },
    { q: 'What is thrashing, and how does the working-set model help prevent it?', a: 'Spending more time paging than executing. The working-set model tracks each process\'s active page set and suspends processes when the total demand exceeds the available frames.' },
  ],
  quiz: [
    {
      id: 'ch10-q1',
      question: 'Memory access = 100 ns, page-fault service = 10 ms, fault rate p = 0.0001. What is the EAT, approximately?',
      choices: [
        { text: '100 ns', correct: false, why: 'This ignores faults entirely. Even 1 fault in 10,000 accesses adds about 1,000 ns on average.' },
        { text: '1,100 ns', correct: true, why: 'Correct: 0.9999 × 100 + 0.0001 × 10,000,000 = 99.99 + 1,000 ≈ 1,100 ns, an 11× slowdown.' },
        { text: '200 ns', correct: false, why: 'That would need p ≈ 10<sup>−5</sup>, ten times smaller than given.' },
        { text: '10,100 ns', correct: false, why: 'This uses p = 0.001; check the decimal places (0.0001 × 10,000,000 = 1,000).' },
      ],
    },
    {
      id: 'ch10-q2',
      question: 'Frames hold pages A, B, C, loaded in that order. The next references are B, A, then D (a fault). Which page does LRU evict, and which does FIFO evict?',
      choices: [
        { text: 'LRU evicts A; FIFO evicts A', correct: false, why: 'A was just referenced, so it is the most recently used and LRU would keep it.' },
        { text: 'LRU evicts C; FIFO evicts C', correct: false, why: 'FIFO evicts the earliest-loaded page, which is A, regardless of later hits.' },
        { text: 'LRU evicts C; FIFO evicts A', correct: true, why: 'Correct. Recency order after B, A is C (oldest use), B, A. FIFO ignores the hits and evicts A, the first loaded.' },
        { text: 'LRU evicts B; FIFO evicts C', correct: false, why: 'B was used before A, but C has not been used since it was loaded, so C is least recent. FIFO evicts A.' },
      ],
    },
    {
      id: 'ch10-q3',
      question: 'Why does a pure demand-paged process start with a page fault on its very first instruction?',
      choices: [
        { text: 'Because the loader deliberately corrupts the first page.', correct: false, why: 'Nothing is corrupted. The page is simply not loaded yet.' },
        { text: 'Because no pages are in memory at start, so even the first instruction fetch touches an invalid page.', correct: true, why: 'Correct. Those first faults are compulsory misses, and they always count as faults.' },
        { text: 'Because the TLB is empty.', correct: false, why: 'An empty TLB causes TLB misses (a page-table walk), not page faults.' },
        { text: 'Because the instruction is illegal.', correct: false, why: 'The reference is legal; it just is not in RAM yet. An illegal one would kill the process.' },
      ],
    },
    {
      id: 'ch10-q4',
      question: 'What makes an algorithm a "stack algorithm"?',
      choices: [
        { text: 'It keeps its pages on a stack data structure.', correct: false, why: 'LRU can be implemented with a stack, but the term refers to a property, not an implementation.' },
        { text: 'It never evicts the most recently loaded page.', correct: false, why: 'That is not the definition, and FIFO also has that property yet is not a stack algorithm.' },
        { text: 'It has fewer faults than FIFO on every string.', correct: false, why: 'LRU can do worse than FIFO on some strings (practice problem 3: LRU 9, FIFO 6) and is still a stack algorithm.' },
        { text: 'For every string, the pages in memory with n frames are a subset of the pages in memory with n + 1 frames.', correct: true, why: 'Correct. That inclusion property guarantees more frames never cause more faults.' },
      ],
    },
    {
      id: 'ch10-q5',
      question: 'In the enhanced clock algorithm, which (reference, dirty) class is the first choice for eviction?',
      choices: [
        { text: '(0, 0)', correct: true, why: 'Correct. Not recently used and clean: unlikely to be needed and free to discard.' },
        { text: '(0, 1)', correct: false, why: 'Not recently used, but dirty, so it costs a write-back. It is the second choice.' },
        { text: '(1, 0)', correct: false, why: 'Recently used, so likely needed again soon. It is the third choice.' },
        { text: '(1, 1)', correct: false, why: 'Recently used and dirty: the worst victim.' },
      ],
    },
    {
      id: 'ch10-q6',
      question: 'Reference string 1, 2, 1, 3, 2, 4, 4, 1 (times 1–8), Δ = 3. What is the working set at t = 6?',
      choices: [
        { text: '{2, 3, 4}', correct: true, why: 'Correct: times 4–6 are 3, 2, 4.' },
        { text: '{1, 2, 3, 4}', correct: false, why: 'That uses a window larger than Δ = 3; page 1 was last referenced at time 3.' },
        { text: '{2, 4}', correct: false, why: 'The window is the last 3 references, times 4, 5 and 6, which includes page 3 at time 4.' },
        { text: '{1, 3, 4}', correct: false, why: 'Page 1 is outside the window and page 2 (time 5) is inside it.' },
      ],
    },
    {
      id: 'ch10-q7',
      question: 'A naive OS responds to low CPU utilization by admitting more processes. Why is that disastrous when the system is thrashing?',
      choices: [
        { text: 'New processes take frames from existing ones, raising everyone\'s fault rate and pushing CPU utilization even lower.', correct: true, why: 'Correct. This is the vicious cycle of thrashing.' },
        { text: 'New processes cannot be scheduled while others are faulting.', correct: false, why: 'They can be scheduled; the problem is that they also need frames and start faulting too.' },
        { text: 'The CPU overheats from the extra processes.', correct: false, why: 'The CPU is mostly idle during thrashing; the bottleneck is the paging disk.' },
        { text: 'It has no effect, because thrashing is caused by the replacement algorithm.', correct: false, why: 'Thrashing is caused by too few frames for the total working-set demand, which more processes make worse.' },
      ],
    },
    {
      id: 'ch10-q8',
      question: 'With proportional allocation, 60 frames are shared by processes of 10 and 50 pages. How many frames does each get?',
      choices: [
        { text: '30 and 30', correct: false, why: 'That is equal allocation (m/n), not proportional.' },
        { text: '6 and 54', correct: false, why: 'Check the ratio: 10/60 × 60 = 10, not 6.' },
        { text: '10 and 50', correct: true, why: 'Correct: S = 60, so 10/60 × 60 = 10 and 50/60 × 60 = 50.' },
        { text: '12 and 48', correct: false, why: 'The shares must be in the ratio 10 : 50 = 1 : 5, and 12 : 48 is 1 : 4.' },
      ],
    },
    {
      id: 'ch10-q9',
      question: 'How does copy-on-write make <code>fork()</code> cheap?',
      choices: [
        { text: 'It copies the parent\'s pages to disk instead of RAM.', correct: false, why: 'Nothing is copied at fork time at all.' },
        { text: 'Parent and child share pages marked read-only, and a page is copied only when one of them writes to it.', correct: true, why: 'Correct. If the child calls exec soon, most pages are never copied.' },
        { text: 'The child gets no pages until it calls exec.', correct: false, why: 'The child can run and read all of the parent\'s pages; it just shares them until a write.' },
        { text: 'It marks the child\'s pages dirty so they are written back lazily.', correct: false, why: 'The trick is the read-only marking, which turns the first write into a fault that triggers the copy.' },
      ],
    },
    {
      id: 'ch10-q10',
      question: 'FIFO with 4 frames, string 1, 2, 3, 4, 5, 1. How many faults?',
      choices: [
        { text: '5', correct: false, why: 'Page 5 evicts page 1 (the oldest), so the final reference to 1 also faults.' },
        { text: '4', correct: false, why: 'There are 5 distinct pages, so at least 5 compulsory faults.' },
        { text: '6', correct: true, why: 'Correct: 1–4 fill the frames (4), 5 evicts 1 (5), then 1 evicts 2 (6).' },
        { text: '3', correct: false, why: 'Initial loads into empty frames are faults, not hits.' },
      ],
    },
    {
      id: 'ch10-q11',
      question: 'Why is exact LRU rarely implemented, and what is used instead?',
      choices: [
        { text: 'It needs future knowledge; systems use OPT instead.', correct: false, why: 'That describes OPT, which also cannot be implemented. LRU only needs the past.' },
        { text: 'It suffers from Belady\'s anomaly; systems use FIFO instead.', correct: false, why: 'LRU is immune to Belady\'s anomaly; FIFO is the one that suffers.' },
        { text: 'It always performs worse than FIFO.', correct: false, why: 'LRU is usually close to OPT and better than FIFO on typical workloads.' },
        { text: 'It needs a timestamp or list update on every memory access, which is too costly; hardware reference bits and the clock algorithm approximate it.', correct: true, why: 'Correct. One reference bit per page is cheap, and clock uses it to give recently used pages a second chance.' },
      ],
    },
    {
      id: 'ch10-q12',
      question: 'During page-fault handling, why does the faulting process move to the Waiting state?',
      choices: [
        { text: 'Because the disk read takes milliseconds, and the CPU can run other processes meanwhile.', correct: true, why: 'Correct. Blocking the faulting process and scheduling others keeps the CPU busy during slow I/O.' },
        { text: 'Because it is being terminated.', correct: false, why: 'Only illegal references terminate the process. A legal fault just waits for the page.' },
        { text: 'Because the page table is locked.', correct: false, why: 'The wait is for the disk I/O, not for a lock.' },
        { text: 'Because the instruction must be recompiled.', correct: false, why: 'The instruction is simply re-executed once the page is loaded.' },
      ],
    },
  ],
  practice: [
    {
      id: 'ch10-p1',
      level: 'Easy',
      prompt: 'Put these page-fault steps in order: (a) restart the instruction, (b) trap to the OS, (c) read the page from disk, (d) update the page table, (e) find a free frame or choose a victim, (f) check that the reference is legal.',
      answer: '(b) trap → (f) check legality → (e) find a frame or victim → (c) read from disk → (d) update the page table → (a) restart the instruction.',
    },
    {
      id: 'ch10-p2',
      level: 'Easy',
      prompt: 'Memory access = 200 ns and page-fault service = 8 ms. What is the EAT if 1 access in 1,000 faults? What fault rate keeps the slowdown under 10%?',
      answer: 'EAT = 0.999 × 200 + 0.001 × 8,000,000 = 199.8 + 8,000 = <b>8,199.8 ns ≈ 8.2 μs</b>.<br>For under 10% slowdown: 200 + 7,999,800p &lt; 220, so <b>p &lt; 20/7,999,800 ≈ 2.5 × 10<sup>−6</sup></b> (fewer than 1 fault per 399,990 accesses).',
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
      ], 'F F F . F F F F F F')}<b>FIFO = 6, OPT = 5, LRU = 9.</b> Here LRU does worse than FIFO. The string cycles through 4 pages with only 3 frames, so the least recently used page is always the one needed next. No practical algorithm wins on every string.`,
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
      prompt: 'Reference string 2, 3, 2, 1, 5, 2, 4, 5, 3, 2, 5, 2 with 3 frames: (a) FIFO, OPT and LRU fault counts; (b) trace the clock algorithm.',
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
(b) <b>Clock</b> (superscript = reference bit, ◄ = hand position after the step):
<pre>Ref       2     3     2     1     5     2     4     5     3     2     5     2
F0        2¹    2¹    2¹    2¹◄   5¹    5¹    5¹◄   5¹◄   3¹    3¹    3¹◄   3¹◄
F1              3¹    3¹    3¹    3⁰◄   2¹    2¹    2¹    2⁰◄   2¹◄   2⁰    2¹
F2                          1¹    1⁰    1⁰◄   4¹    4¹    4⁰    4⁰    5¹    5¹
Fault?    F     F     ·     F     F     F     F     ·     F     ·     F     ·</pre>
<b>Clock = 8 faults</b>, between LRU (7) and FIFO (9), as expected for an LRU approximation. Key moment: at the reference to 5 (position 5), pages 2 and 3 both have bit 1, but page 2's second chance does not save it here, because the hand clears every bit and comes back to F0.`,
    },
    {
      id: 'ch10-p6',
      level: 'Medium',
      prompt: 'Show that LRU does not exhibit Belady\'s anomaly on 1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5 by counting its faults with 3 and 4 frames.',
      answer: `<b>LRU with 3 frames:</b>${frameText(REF_B, [
        '1 1 1 4 4 4 5 5 5 3 3 3',
        '- 2 2 2 1 1 1 1 1 1 4 4',
        '- - 3 3 3 2 2 2 2 2 2 5',
      ], 'F F F F F F F . . F F F')}<b>LRU with 4 frames:</b>${frameText(REF_B, [
        '1 1 1 1 1 1 1 1 1 1 1 5',
        '- 2 2 2 2 2 2 2 2 2 2 2',
        '- - 3 3 3 3 5 5 5 5 4 4',
        '- - - 4 4 4 4 4 4 3 3 3',
      ], 'F F F F . . F . . F F F')}<b>10 faults with 3 frames and 8 with 4.</b> More frames give fewer faults, so there is no anomaly. (FIFO gave 9 and 10.)`,
    },
    {
      id: 'ch10-p7',
      level: 'Medium',
      prompt: 'Reference string (times 1–12): 1, 2, 1, 3, 4, 4, 3, 5, 5, 3, 4, 5, with Δ = 5. Give WS at t = 6 and at t = 12.',
      answer: 't = 6: references 2–6 are 2, 1, 3, 4, 4, so <b>WS = {1, 2, 3, 4}</b> and WSS = 4.<br>t = 12: references 8–12 are 5, 5, 3, 4, 5, so <b>WS = {3, 4, 5}</b> and WSS = 3.',
    },
    {
      id: 'ch10-p8',
      level: 'Medium',
      prompt: 'A system shows 20% CPU utilization and 99% paging-disk utilization. Is it thrashing? Should the degree of multiprogramming go up or down? Name two other remedies.',
      answer: '<b>Yes</b>, this is classic thrashing: the CPU is mostly idle while the paging disk is saturated. <b>Decrease</b> the degree of multiprogramming by suspending or swapping out a process, so the others get enough frames for their working sets. Other remedies: add RAM, use local replacement or the working-set/PFF policies to limit the damage, and improve program locality.',
    },
    {
      id: 'ch10-p9',
      level: 'Exam',
      prompt: 'Explain, using the definition of a stack algorithm, why LRU can never show Belady\'s anomaly while FIFO can.',
      answer: 'An algorithm is a <b>stack algorithm</b> if, for every reference string and every n, the set of pages in memory with n frames ⊆ the set with n + 1 frames.<br>For <b>LRU</b>, the pages in memory with n frames are exactly the n most recently used pages, and those are always contained in the n + 1 most recently used pages. So any reference that hits with n frames also hits with n + 1 frames, and the fault count cannot go up.<br><b>FIFO</b>\'s contents depend on load order, and with more frames a different set of pages can be resident (in the Belady string, 4-frame FIFO holds {2, 3, 4, 5} when 1 is referenced, while 3-frame FIFO holds {1, 2, 5}). The subset property fails, so the anomaly is possible.',
    },
  ],
};
