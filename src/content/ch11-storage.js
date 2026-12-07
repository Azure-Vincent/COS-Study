// Chapter 11 — Storage and file systems
export default {
  id: 'ch11',
  number: 11,
  slug: 'storage-file-systems',
  title: 'Storage and file systems',
  unit: 'Storage & I/O',
  summary: 'How HDDs and SSDs work, how the OS orders disk requests, and how a file system maps named files onto numbered blocks (allocation, inodes, free space, journaling, RAID).',
  bigIdea: `RAM forgets everything when the power goes off, so anything worth keeping lives on <b>persistent storage</b>: hard disks and SSDs. A disk is just a huge array of numbered fixed-size <b>blocks</b>. The <b>file system</b> is the OS layer that turns that array into the friendly world of named files inside folders. Think of a warehouse full of numbered shelves (blocks) and a catalog (the file system's metadata) that tells you which shelves hold the pieces of "report.docx". This chapter covers how the hardware works, how to schedule disk requests, and how files are laid out on blocks.`,
  objectives: [
    'Compare HDDs and SSDs and estimate HDD access time from seek time, rotational latency and transfer time.',
    'Trace FCFS, SSTF, SCAN, LOOK, C-SCAN and C-LOOK on a request queue and compute total head movement in either direction.',
    'Explain files, directories, hard and symbolic links, mounting and UNIX permissions.',
    'Compare contiguous, linked and indexed allocation, and compute an inode\'s maximum file size and which pointer covers a given byte offset.',
    'Describe bitmaps, free lists, journaling and RAID levels, including usable capacity and failures survived.',
  ],
  sections: [
    {
      id: 'ch11-hdd-ssd',
      number: '11.1',
      title: 'HDD vs SSD',
      blocks: [
        {
          type: 'p',
          html: `Two very different technologies hide behind the word "disk". A <b>hard disk drive (HDD)</b> is mechanical: data sits on spinning magnetic platters and is read by a head on a moving arm. A <b>solid-state drive (SSD)</b> stores data in NAND flash chips and has no moving parts. The OS sees both as an array of blocks, but their performance behaves very differently, and that changes what the OS should optimize.`,
        },
        {
          type: 'table',
          caption: 'HDD and SSD compared',
          headers: ['', 'Hard disk drive (HDD)', 'Solid-state drive (SSD, NAND flash)'],
          rows: [
            ['<b>How it works</b>', 'spinning platters; a read/write head on an arm moves over concentric <b>tracks</b>, which are divided into <b>sectors</b>. The same track on every platter forms a <b>cylinder</b>.', 'no moving parts; flash memory cells organized into pages and blocks'],
            ['<b>Access time</b>', '<b>seek time</b> (move the arm, ms) + <b>rotational latency</b> (wait for the sector to spin under the head, on average half a rotation) + <b>transfer time</b>', 'tens of μs; nearly the same for random and sequential access'],
            ['<b>Quirks</b>', 'random access is very slow, so <b>disk scheduling</b> matters', 'it cannot overwrite in place (it must erase a whole block first); cells wear out, so the controller does <b>wear leveling</b>; the OS sends <b>TRIM</b> to report deleted blocks'],
          ],
        },
        {
          type: 'definitions',
          title: 'Disk geometry and timing terms',
          items: [
            { term: 'Track', html: 'One concentric ring on a platter surface. The head reads a track as the platter spins beneath it.' },
            { term: 'Sector', html: 'The smallest addressable piece of a track (traditionally 512 bytes, 4 KB on modern drives).' },
            { term: 'Cylinder', html: 'The set of tracks at the same arm position on every platter. Moving between cylinders requires a seek; reading different platters of the same cylinder does not.' },
            { term: 'Seek time', html: 'Time to move the arm to the right cylinder (milliseconds). It grows with the distance moved, which is why disk scheduling tries to minimize head movement.' },
            { term: 'Rotational latency', html: 'Time waiting for the wanted sector to rotate under the head. On average this is half a rotation.' },
            { term: 'Transfer time', html: 'Time to actually read or write the bytes once the head is in place; tiny for a single block.' },
            { term: 'Wear leveling', html: 'An SSD controller technique that spreads writes across all flash blocks, because each cell survives only a limited number of erase cycles.' },
            { term: 'TRIM', html: 'A command the OS sends to an SSD to say which blocks no longer hold live data, so the controller can erase them in the background instead of copying dead data around.' },
          ],
        },
        {
          type: 'example',
          title: 'Rotational latency of a 7200 RPM disk',
          intro: 'Average rotational latency is half the time of one full rotation.',
          steps: [
            'One rotation takes 60 / 7200 s = 8.33 ms (60 seconds per minute divided by 7200 rotations per minute).',
            'On average the wanted sector is half a rotation away, so the average rotational latency is 8.33 / 2 = <b>4.17 ms</b>.',
          ],
          conclusion: 'Compared with nanosecond RAM accesses, several milliseconds of mechanical delay per random access is enormous. That gap is the reason the order of disk requests matters so much on an HDD.',
        },
        {
          type: 'note',
          title: 'Why an SSD cannot overwrite in place',
          html: `Flash is written in <b>pages</b> (a few KB) but erased only in much larger <b>blocks</b> (many pages). To change one page, the controller writes the new version to a fresh, already-erased page and marks the old one stale; later, garbage collection copies the live pages out of a block and erases the whole block. TRIM helps because it tells the controller which pages are dead, so it does not waste effort copying them. Since there is no arm, "seek distance" has no meaning on an SSD.`,
        },
        {
          type: 'check',
          question: 'Why is disk scheduling important for an HDD but nearly irrelevant for an SSD?',
          choices: [
            { text: 'An HDD\'s access time is dominated by mechanical seek and rotation, which depend on where the head is; an SSD has no moving parts, so random and sequential accesses cost about the same.', correct: true, why: 'Correct. Reordering requests saves arm movement on an HDD. An SSD has no arm, so there is little to save.' },
            { text: 'SSDs have a built-in scheduler, so the OS is not allowed to reorder requests.', correct: false, why: 'The OS can still choose an order (Linux often uses "none", which is FCFS). It simply gains little, because SSD access time does not depend on position.' },
            { text: 'HDDs transfer data more slowly, and scheduling speeds up the transfer time.', correct: false, why: 'Scheduling does not change transfer time; it reduces seek distance (and indirectly waiting). The transfer of one block is already tiny.' },
          ],
        },
      ],
    },
    {
      id: 'ch11-disk-sched',
      number: '11.2',
      title: 'Disk (HDD) scheduling',
      blocks: [
        {
          type: 'p',
          html: `When many requests are waiting, the OS chooses their order to reduce total <b>head movement</b> (seek distance). The total head movement is the sum of the absolute distances between consecutive cylinders the head visits. All examples use cylinders <b>0–199</b>, the head at <b>53</b>, and the request queue <b>98, 183, 37, 122, 14, 124, 65, 67</b> (in arrival order).`,
        },
        {
          type: 'definitions',
          title: 'The algorithms',
          items: [
            { term: 'FCFS (disk)', html: 'Serve in arrival order. It is fair but can zigzag wildly across the disk.' },
            { term: 'SSTF (shortest seek time first)', html: 'Always go to the closest pending request. It is like SJF for the disk, so it can <b>starve</b> requests far away if new nearby requests keep arriving.' },
            { term: 'SCAN (elevator)', html: 'Move in one direction serving requests, go all the way to the <b>end of the disk</b>, then reverse.' },
            { term: 'LOOK', html: 'Like SCAN, but reverse at the <b>last request</b> in that direction instead of the disk edge.' },
            { term: 'C-SCAN (circular SCAN)', html: 'Serve only while moving in one direction. At the end, jump back to the other end without serving anything, and continue in the same direction. It gives more uniform waiting times.' },
            { term: 'C-LOOK', html: 'Like C-SCAN, but turn around at the last request in each direction (jump from the farthest request to the lowest pending request).' },
          ],
        },
        {
          type: 'note',
          title: 'Why C-SCAN gives more uniform waits',
          html: `With SCAN, a request just behind the head after it reverses waits only a short time, but a request at the far end just after the head left waits for two full sweeps. The middle cylinders get visited twice per round trip, the edges once. C-SCAN treats the disk like a circle: every cylinder is visited once per cycle in the same direction, so the worst-case wait is the same everywhere.`,
        },
        {
          type: 'keyIdea',
          title: 'Convention: the return seek',
          html: `The total head movement <b>includes the return seek</b> in C-SCAN and C-LOOK, because the arm physically moves. Some instructors exclude it, so check. Excluding it, C-SCAN below would be 382 − 199 = 183. On an SSTF distance tie, this guide breaks the tie toward the <b>lower cylinder</b>.`,
        },
        {
          type: 'example',
          title: 'Worked example 11.1 — Total head movement for each algorithm',
          intro: 'Cylinders 0–199, head at 53, queue 98, 183, 37, 122, 14, 124, 65, 67.',
          steps: [
            '<b>FCFS</b>: 53 → 98 → 183 → 37 → 122 → 14 → 124 → 65 → 67. Movement = 45 + 85 + 146 + 85 + 108 + 110 + 59 + 2 = <b>640</b>.',
            '<b>SSTF</b>: from 53 the closest is 65 (12 away, versus 37 at 16). Then 67 (2). From 67: 37 is 30 away and 98 is 31, so go to 37. Then 14 (23). From 14 the closest remaining is 98, then 122, 124, 183.',
            'SSTF path 53 → 65 → 67 → 37 → 14 → 98 → 122 → 124 → 183. Movement = 12 + 2 + 30 + 23 + 84 + 24 + 2 + 59 = <b>236</b>.',
            '<b>SCAN, moving toward 0</b>: 53 → 37 → 14 → 0 (the edge) → reverse → 65 → 67 → 98 → 122 → 124 → 183. Movement = 16 + 23 + 14 + 65 + 2 + 31 + 24 + 2 + 59 = <b>236</b>. (Shortcut: 53 down to 0 = 53, plus 0 up to 183 = 183.)',
            '<b>LOOK, moving toward 0</b>: 53 → 37 → 14 (the last request, so reverse) → 65 → 67 → 98 → 122 → 124 → 183. Movement = 16 + 23 + 51 + 2 + 31 + 24 + 2 + 59 = <b>208</b>.',
            '<b>C-SCAN, moving toward 199</b>: 53 → 65 → 67 → 98 → 122 → 124 → 183 → 199 → jump to 0 → 14 → 37. Movement = 12 + 2 + 31 + 24 + 2 + 59 + 16 + 199 + 14 + 23 = <b>382</b>.',
            '<b>C-LOOK, moving toward 199</b>: 53 → 65 → 67 → 98 → 122 → 124 → 183 → jump to 14 → 37. Movement = 12 + 2 + 31 + 24 + 2 + 59 + 169 + 23 = <b>322</b>.',
          ],
          conclusion: 'Shortcut for the sweeping algorithms: add the straight-line legs. For example LOOK toward 0 is (53 − 14) + (183 − 14) = 39 + 169 = 208.',
        },
        {
          type: 'widget',
          name: 'diskScheduling',
          props: { algorithm: 'SCAN', head: 53, requests: [98, 183, 37, 122, 14, 124, 65, 67], maxCylinder: 199, direction: 'down' },
          caption: 'This is the guide\'s queue with SCAN moving toward 0 (236). Switch to FCFS, SSTF and LOOK and confirm 640, 236 and 208, then flip the direction to "up" and reproduce the other column of the table below.',
        },
        {
          type: 'widget',
          name: 'diskScheduling',
          props: { algorithm: 'CSCAN', head: 53, requests: [98, 183, 37, 122, 14, 124, 65, 67], maxCylinder: 199, direction: 'up' },
          caption: 'C-SCAN moving toward 199 (382, including the 199-cylinder return seek). Switch to C-LOOK (322) and notice the jump now goes 183 → 14 instead of 199 → 0.',
        },
        {
          type: 'figure',
          html: `<svg viewBox="0 0 640 520" role="img" aria-label="Head paths for six disk scheduling algorithms">
<g transform="translate(20,20)">
<text font-size="13" font-weight="bold" fill="currentColor" x="0" y="0">FCFS: 640</text><line stroke="currentColor" stroke-width="1" opacity="0.5" x1="0" y1="10" x2="280" y2="10"/><text font-size="12" fill="currentColor" x="0" y="24">0</text><text font-size="12" fill="currentColor" x="262" y="24">199</text>
<polyline fill="none" stroke="currentColor" stroke-width="2" points="74,30 137,44 256,58 52,72 170,86 20,100 173,114 91,128 94,142"/>
</g>
<g transform="translate(340,20)">
<text font-size="13" font-weight="bold" fill="currentColor" x="0" y="0">SSTF: 236</text><line stroke="currentColor" stroke-width="1" opacity="0.5" x1="0" y1="10" x2="280" y2="10"/><text font-size="12" fill="currentColor" x="0" y="24">0</text><text font-size="12" fill="currentColor" x="262" y="24">199</text>
<polyline fill="none" stroke="currentColor" stroke-width="2" points="74,30 91,44 94,58 52,72 20,86 137,100 170,114 173,128 256,142"/>
</g>
<g transform="translate(20,190)">
<text font-size="13" font-weight="bold" fill="currentColor" x="0" y="0">SCAN (toward 0): 236</text><line stroke="currentColor" stroke-width="1" opacity="0.5" x1="0" y1="10" x2="280" y2="10"/><text font-size="12" fill="currentColor" x="0" y="24">0</text><text font-size="12" fill="currentColor" x="262" y="24">199</text>
<polyline fill="none" stroke="currentColor" stroke-width="2" points="74,30 52,44 20,58 0,72 91,86 94,100 137,114 170,128 173,142 256,156"/>
</g>
<g transform="translate(340,190)">
<text font-size="13" font-weight="bold" fill="currentColor" x="0" y="0">LOOK (toward 0): 208</text><line stroke="currentColor" stroke-width="1" opacity="0.5" x1="0" y1="10" x2="280" y2="10"/><text font-size="12" fill="currentColor" x="0" y="24">0</text><text font-size="12" fill="currentColor" x="262" y="24">199</text>
<polyline fill="none" stroke="currentColor" stroke-width="2" points="74,30 52,44 20,58 91,72 94,86 137,100 170,114 173,128 256,142"/>
</g>
<g transform="translate(20,360)">
<text font-size="13" font-weight="bold" fill="currentColor" x="0" y="0">C-SCAN (toward 199): 382</text><line stroke="currentColor" stroke-width="1" opacity="0.5" x1="0" y1="10" x2="280" y2="10"/><text font-size="12" fill="currentColor" x="0" y="24">0</text><text font-size="12" fill="currentColor" x="262" y="24">199</text>
<polyline fill="none" stroke="currentColor" stroke-width="2" points="74,30 91,44 94,58 137,72 170,86 173,100 256,114 279,128"/>
<polyline fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3" points="279,128 0,142"/>
<polyline fill="none" stroke="currentColor" stroke-width="2" points="0,142 20,156 52,170"/>
</g>
<g transform="translate(340,360)">
<text font-size="13" font-weight="bold" fill="currentColor" x="0" y="0">C-LOOK (toward 199): 322</text><line stroke="currentColor" stroke-width="1" opacity="0.5" x1="0" y1="10" x2="280" y2="10"/><text font-size="12" fill="currentColor" x="0" y="24">0</text><text font-size="12" fill="currentColor" x="262" y="24">199</text>
<polyline fill="none" stroke="currentColor" stroke-width="2" points="74,30 91,44 94,58 137,72 170,86 173,100 256,114"/>
<polyline fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3" points="256,114 20,128"/>
<polyline fill="none" stroke="currentColor" stroke-width="2" points="20,128 52,142"/>
</g>
</svg>`,
          caption: 'Figure 11.1 — Head paths for the guide\'s queue (time runs downward; the horizontal axis is the cylinder number 0–199). Dashed lines are the return jumps of C-SCAN and C-LOOK, which serve nothing but still count as movement.',
        },
        {
          type: 'p',
          html: `The direction matters, so always read it from the problem. Totals in both directions (return seek included for C-SCAN and C-LOOK):`,
        },
        {
          type: 'table',
          caption: 'Total head movement, head at 53, queue 98, 183, 37, 122, 14, 124, 65, 67',
          headers: ['Algorithm', 'Head moving up (toward 199)', 'Head moving down (toward 0)'],
          rows: [
            ['FCFS', '640', '640'],
            ['SSTF', '236', '236'],
            ['SCAN', '331', '236'],
            ['LOOK', '299', '208'],
            ['C-SCAN', '382', '386'],
            ['C-LOOK', '322', '326'],
          ],
        },
        {
          type: 'reveal',
          prompt: 'Where does SCAN moving up = 331 come from? Work it out with the shortcut before revealing.',
          answer: 'Up from 53 to the edge 199 = 146, then reverse and come down to the lowest request 14 = 199 − 14 = 185. Total 146 + 185 = 331. LOOK up stops at 183 instead: (183 − 53) + (183 − 14) = 130 + 169 = 299. C-SCAN down: 53 → 0 = 53, jump 0 → 199 = 199, then 199 → 65 = 134, total 386. C-LOOK down: 53 → 14 = 39, jump 14 → 183 = 169, 183 → 65 = 118, total 326.',
        },
        {
          type: 'note',
          title: 'Which to use?',
          html: `SSTF and LOOK are common defaults. SCAN and C-SCAN are good under heavy load, because they cannot starve requests: the sweep is guaranteed to reach every cylinder. Linux today uses deadline-based and fair-queueing I/O schedulers, and for SSDs it often uses "none" (FCFS), since seeks do not exist.`,
        },
        {
          type: 'check',
          question: 'Why can SSTF starve a request but SCAN cannot?',
          choices: [
            { text: 'SSTF always picks the nearest request, so a steady stream of nearby arrivals can keep a far request waiting forever; SCAN keeps sweeping in one direction and must eventually pass every cylinder.', correct: true, why: 'Correct. This is the same reason SJF can starve long jobs: a greedy "closest first" choice has no bound on how long the far request waits.' },
            { text: 'SSTF ignores the request queue and serves requests at random.', correct: false, why: 'SSTF is deterministic: it always picks the minimum distance. The problem is the greedy choice, not randomness.' },
            { text: 'SCAN serves requests in arrival order, which is always fair.', correct: false, why: 'That describes FCFS. SCAN serves by position along the sweep, not by arrival order.' },
          ],
        },
        {
          type: 'check',
          question: 'In the guide\'s example, LOOK toward 0 gives 208 while SCAN toward 0 gives 236. Where does the difference of 28 come from?',
          choices: [
            { text: 'SCAN travels from 14 down to the edge 0 and back up to 14, an extra 14 + 14 = 28 cylinders that LOOK skips.', correct: true, why: 'Correct. Both serve the same requests in the same order; only SCAN visits the edge.' },
            { text: 'LOOK serves the requests in a different order, starting with 65.', correct: false, why: 'Both go 37, 14 first (moving toward 0), then 65 upward. The order is identical.' },
            { text: 'LOOK does not count the reversal as movement.', correct: false, why: 'Reversing costs nothing extra by itself; the difference is purely the distance from 14 to 0 and back.' },
          ],
        },
      ],
    },
    {
      id: 'ch11-files-dirs',
      number: '11.3',
      title: 'Files and directories',
      blocks: [
        {
          type: 'definitions',
          title: 'Definitions',
          items: [
            { term: 'File', html: 'A named collection of related data on storage. Its <b>attributes</b> (metadata) include the name, an identifier (inode number), type, size, location, protection and timestamps.' },
            { term: 'File operations', html: 'create, <b>open</b> (returns a <b>file descriptor</b>; the OS adds an entry to the <b>open-file table</b>, which holds the current file position), read, write, seek (reposition), close and delete.' },
            { term: 'Access methods', html: '<b>Sequential</b> (read the next record, like a tape) or <b>direct/random</b> (read block n).' },
            { term: 'Directory', html: 'A table that maps names to files. Structures: single-level, two-level (one per user), <b>tree</b> (hierarchical, with absolute paths like <code>/home/ana/os/hw1.c</code> and relative paths like <code>os/hw1.c</code>), and <b>acyclic graph</b> (sharing via links).' },
            { term: 'Hard link', html: 'A second directory entry pointing to the <b>same inode</b>. The file is deleted only when its <b>link count</b> reaches 0.' },
            { term: 'Symbolic (soft) link', html: 'A small file that contains a <b>path name</b>, which can <b>dangle</b> if the target is deleted.' },
            { term: 'Mounting', html: 'Attaching a file system (on a device) at a directory (the <b>mount point</b>) of the existing tree.' },
            { term: 'UNIX permissions', html: 'read/write/execute bits for owner, group and others, as in <code>rwxr-x---</code> = 750.' },
          ],
        },
        {
          type: 'note',
          title: 'Why open() exists at all',
          html: `Looking a path up means reading directories from disk, one per path component. <code>open</code> does that work once, then records the result (the inode and the current position) in the open-file table and hands back a small integer. Every later <code>read</code> or <code>write</code> uses the descriptor, so the OS never has to resolve the name again, and the file position advances automatically for sequential access.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">dir entry "notes.txt"</div><div class="arrow">→</div><div class="cell accent">inode 4711 <small>link count 2</small></div><div class="arrow">←</div><div class="cell">dir entry "backup.txt" <small>hard link</small></div></div>
<div class="diagram flow"><div class="cell warn">symlink "shortcut" <small>contents: "notes.txt"</small></div><div class="arrow">path lookup →</div><div class="cell">dir entry "notes.txt"</div></div>`,
          caption: 'Hard links are two names for one inode; a symbolic link is a separate file that stores a path and is resolved by name each time it is opened.',
        },
        {
          type: 'note',
          title: 'Reading permission octal',
          html: `Each class gets one octal digit: r = 4, w = 2, x = 1. <code>rwx</code> = 4+2+1 = 7, <code>r-x</code> = 4+1 = 5, <code>---</code> = 0, so <code>rwxr-x---</code> = 750: the owner can do everything, the group can read and execute, others have no access.`,
        },
        {
          type: 'check',
          question: 'You create a hard link <code>b</code> to file <code>a</code> and a symbolic link <code>s</code> to <code>a</code>, then run <code>rm a</code>. What happens?',
          choices: [
            { text: '<code>b</code> still opens the data (the link count drops from 2 to 1); <code>s</code> dangles because the path "a" no longer exists.', correct: true, why: 'Correct. A hard link is a full directory entry for the inode; the symlink only stores the name "a", which is now gone.' },
            { text: 'Both <code>b</code> and <code>s</code> stop working, because the file was deleted.', correct: false, why: 'rm only removes one directory entry and decrements the link count. The inode and data survive while the count is above 0.' },
            { text: 'Both keep working, because each holds a copy of the data.', correct: false, why: 'Neither link copies data. The symlink holds only a path, so it breaks when that path disappears.' },
          ],
        },
      ],
    },
    {
      id: 'ch11-allocation',
      number: '11.4',
      title: 'Allocation methods: which blocks hold a file?',
      blocks: [
        {
          type: 'p',
          html: `The file system must record which disk blocks belong to each file. The three classic answers trade speed of access against flexibility and fragmentation.`,
        },
        {
          type: 'table',
          caption: 'Allocation methods',
          headers: ['Method', 'How', 'Pros', 'Cons'],
          rows: [
            ['<b>Contiguous</b>', 'the file occupies blocks b, b+1, …, b+n−1; the directory stores (start, length)', 'fastest sequential and direct access (block i = b + i)', '<b>external fragmentation</b>; files are hard to grow'],
            ['<b>Linked</b>', 'each block holds a pointer to the next; the directory stores the first and last block', 'no external fragmentation; easy to grow', 'direct access needs i reads to reach block i; pointers use space; one bad pointer loses the rest of the file. The <b>FAT</b> variant keeps all the pointers in a table at the start of the disk, which can be cached.'],
            ['<b>Indexed</b>', 'each file has an <b>index block</b> holding the addresses of all its blocks', 'direct access with no external fragmentation', 'overhead of the index block; large files need multi-level or linked index blocks, which is the UNIX inode'],
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram grid" data-cols="8"><div class="cell accent">A0</div><div class="cell accent">A1</div><div class="cell accent">A2</div><div class="cell muted">free</div><div class="cell good">B0</div><div class="cell good">B1</div><div class="cell muted">free</div><div class="cell muted">free</div></div>
<div class="diagram flow"><div class="cell">block 9</div><div class="arrow">next →</div><div class="cell">block 16</div><div class="arrow">next →</div><div class="cell">block 1</div><div class="arrow">next →</div><div class="cell muted">end</div></div>
<div class="diagram flow"><div class="cell accent">index block <small>[9, 16, 1, 25]</small></div><div class="arrow">entry i → block</div><div class="cell">data blocks 9, 16, 1, 25</div></div>`,
          caption: 'Top: contiguous (file A in blocks 0–2, file B in 4–5; a 3-block file no longer fits in the scattered free space). Middle: linked (follow the chain). Bottom: indexed (one lookup in the index block finds any block).',
        },
        {
          type: 'note',
          title: 'Why FAT fixes most of linked allocation\'s slowness',
          html: `In plain linked allocation, finding block i means reading i blocks from disk just to follow the pointers. FAT moves all the "next" pointers into one table. That table is small enough to cache in RAM, so following the chain becomes i memory lookups instead of i disk reads; only the final data block is read from disk.`,
        },
        {
          type: 'check',
          question: 'A program reads byte 1,000,000 of a large file directly (no sequential reading). Which allocation method makes this most expensive?',
          choices: [
            { text: 'Linked allocation without a cached FAT', correct: true, why: 'Correct. Each block only knows its successor, so the OS must read every block before the target to follow the chain.' },
            { text: 'Contiguous allocation', correct: false, why: 'Contiguous is the cheapest: the block number is computed directly as b + i, one read.' },
            { text: 'Indexed allocation', correct: false, why: 'The index block gives the address of block i directly (plus maybe one or two indirect blocks for huge files), not a chain of i reads.' },
          ],
        },
      ],
    },
    {
      id: 'ch11-inodes',
      number: '11.5',
      title: 'UNIX inodes and the maximum file size',
      blocks: [
        {
          type: 'keyIdea',
          title: 'Inode',
          html: `An <b>inode</b> (index node) is the per-file metadata record: mode/permissions, owner, size, timestamps, link count, and block pointers. A classic layout (ext2/ext3 style) has <b>12 direct</b> pointers plus one <b>single</b>, one <b>double</b> and one <b>triple indirect</b> pointer. File names are <b>not</b> in the inode. They are in directories, which map names to inode numbers.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
<div class="diagram stack"><div class="cell accent">inode <small>mode, owner, size, timestamps, links</small></div><div class="cell">direct 0</div><div class="cell">direct 1</div><div class="cell muted">⋮</div><div class="cell">direct 11</div><div class="cell warn">single indirect</div><div class="cell warn">double indirect</div><div class="cell warn">triple indirect</div></div>
<div class="arrow">→</div>
<div class="diagram stack"><div class="cell">direct → data block</div><div class="cell">single → ptr block → data</div><div class="cell">double → ptr block → ptr block → data</div><div class="cell">triple → ptr block → ptr block → ptr block → data</div></div>
</div>`,
          caption: 'Figure 11.2 — An inode with direct, single, double and triple indirect pointers. Each pointer block holds (block size / pointer size) pointers. Only one path per level is shown.',
        },
        {
          type: 'p',
          html: `The key number is <b>pointers per block = block size / pointer size</b>. Call it P. A single indirect pointer reaches P data blocks, a double indirect reaches P × P, and a triple reaches P × P × P. So the maximum number of blocks is <code>direct + P + P² + P³</code>, and the maximum file size is that times the block size.`,
        },
        {
          type: 'example',
          title: 'Worked example 11.2 — Maximum file size',
          intro: 'Blocks are 4 KB = 4096 bytes, and pointers (block addresses) are 4 bytes. The inode has 12 direct, 1 single, 1 double and 1 triple indirect pointer.',
          steps: [
            'Pointers per block: 4096 / 4 = 1024 (2<sup>10</sup>).',
            'Direct: 12 blocks.',
            'Single indirect: one block of pointers covers 1024 blocks.',
            'Double indirect: 1024 pointer blocks, each pointing to 1024 data blocks, gives 1024² = 1,048,576 blocks.',
            'Triple indirect: 1024³ = 1,073,741,824 blocks.',
            'Total blocks = 12 + 1024 + 1,048,576 + 1,073,741,824 = 1,074,791,436.',
            'Maximum size = 1,074,791,436 × 4096 bytes = 4,402,345,721,856 bytes ≈ 4 TiB (2<sup>42</sup> bytes, plus a little: 4 GiB from the double level, 4 MiB from the single level and 48 KiB direct).',
          ],
          conclusion: 'In practice the 32-bit block numbers or the size field may limit this further. The idea is that small files are fast (all direct) and large files are still possible.',
        },
        {
          type: 'widget',
          name: 'inodeSize',
          props: { blockSize: 4096, pointerSize: 4, direct: 12, single: 1, double: 1, triple: 1 },
          caption: 'Preset to Worked example 11.2. Try 1 KB blocks with 10 direct pointers (Practice 11.3) and watch every indirect level shrink by a factor of 4, 16 and 64.',
        },
        {
          type: 'example',
          title: 'Worked example 11.3 — Which pointer holds byte 60,000?',
          intro: 'Same layout: 4 KB blocks, 12 direct pointers, 1024 pointers per block.',
          steps: [
            'Block index = 60000 div 4096 = 14.',
            'Offset within that block = 60000 − 14 × 4096 = 60000 − 57344 = 2656.',
            'Indices 0–11 are direct, so index 14 lies in the single indirect range (12 to 1035), at entry 14 − 12 = 2 of the single-indirect block.',
            'If the inode is already in memory, reading this byte takes <b>2 disk reads</b>: the indirect block, then the data block.',
          ],
        },
        {
          type: 'note',
          title: 'The ranges, written out',
          html: `With 12 direct pointers and P = 1024: direct covers block indices 0–11; single indirect 12–1035 (12 + 1024 − 1); double indirect starts at 1036 and covers 1,048,576 blocks; triple indirect starts after that. Inside the double range, position k uses outer entry k div 1024 and inner entry k mod 1024. Disk reads (with the inode cached) = number of pointer blocks on the path + 1 data block: 1 for direct, 2 for single, 3 for double, 4 for triple.`,
        },
        {
          type: 'check',
          question: 'Why does the classic inode mix direct pointers with indirect ones instead of using only a triple indirect pointer?',
          choices: [
            { text: 'Most files are small; direct pointers let them be read with no extra pointer-block reads, while indirect levels still allow huge files.', correct: true, why: 'Correct. The design optimizes the common case (small files, all direct) without capping the size of large files.' },
            { text: 'Direct pointers are larger and can address more of the disk.', correct: false, why: 'All pointers are the same size (here 4 bytes). The difference is how many levels of lookup they need.' },
            { text: 'Triple indirect pointers cannot address data blocks below 1 GB.', correct: false, why: 'Any pointer can address any block. The cost is the extra reads through three levels of pointer blocks.' },
          ],
        },
      ],
    },
    {
      id: 'ch11-free-journal',
      number: '11.6',
      title: 'Free-space management and journaling',
      blocks: [
        {
          type: 'definitions',
          title: 'Tracking free blocks and staying consistent',
          items: [
            { term: 'Bitmap (bit vector)', html: 'One bit per block (1 = free in Silberschatz\'s convention). It is compact and makes finding contiguous runs easy. Size example: a 1 TB disk with 4 KB blocks has 2<sup>40</sup> / 2<sup>12</sup> = 2<sup>28</sup> blocks, so the bitmap is 2<sup>28</sup> bits = 32 MB.' },
            { term: 'Linked free list', html: 'Each free block points to the next one. It wastes no extra space, but it is slow to traverse. <b>Grouping</b> (the first free block stores n free addresses) and <b>counting</b> (store (start, count) runs) improve it.' },
            { term: 'Journaling', html: 'Log-structured metadata: the intended updates of an operation are first written to a <b>journal</b> as a transaction, marked committed, and then applied to the real structures.' },
          ],
        },
        {
          type: 'example',
          title: 'Bitmap size for a 1 TB disk',
          steps: [
            'Number of blocks = 1 TB / 4 KB = 2<sup>40</sup> / 2<sup>12</sup> = 2<sup>28</sup> blocks.',
            'One bit per block: 2<sup>28</sup> bits.',
            'Convert to bytes: 2<sup>28</sup> / 8 = 2<sup>25</sup> bytes = 32 MB.',
          ],
          conclusion: '32 MB out of 1 TB is about 0.003% of the disk, small enough to cache in RAM.',
        },
        {
          type: 'keyIdea',
          title: 'Why journaling is needed',
          html: `One operation, such as creating a file, updates several on-disk structures (the bitmap, the inode, the directory). A crash in the middle leaves them inconsistent, for example a block marked used that no file owns, or a directory entry pointing to an uninitialized inode. A journaling file system (ext4, NTFS) first writes the intended updates to a journal as a transaction, marks it <b>committed</b>, and then applies it. After a crash, the system <b>replays committed transactions and discards uncommitted ones</b>, which takes seconds instead of a full <code>fsck</code> scan.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">write updates to journal</div><div class="arrow">→</div><div class="cell accent">write commit record</div><div class="arrow">→</div><div class="cell">apply to bitmap, inode, directory</div><div class="arrow">→</div><div class="cell good">free the journal entry</div></div>`,
          caption: 'Journaling write order. A crash before the commit record: discard the transaction (nothing was applied). A crash after it: replay the transaction from the journal.',
        },
        {
          type: 'check',
          question: 'The system crashes after a transaction\'s updates were written to the journal but before its commit record was written. What does recovery do?',
          choices: [
            { text: 'Discards the transaction, so the file system looks as if the operation never started.', correct: true, why: 'Correct. Without a commit record the transaction is incomplete, and the real structures were not touched yet, so discarding it leaves them consistent.' },
            { text: 'Replays it, because the updates are already in the journal.', correct: false, why: 'Only committed transactions are replayed. An uncommitted one might be partial, so replaying it could create inconsistency.' },
            { text: 'Runs a full fsck scan of the whole disk.', correct: false, why: 'Avoiding the full scan is the whole point of the journal. Recovery only looks at the journal.' },
          ],
        },
      ],
    },
    {
      id: 'ch11-raid',
      number: '11.7',
      title: 'RAID (brief)',
      blocks: [
        {
          type: 'p',
          html: `<b>RAID</b> (redundant array of independent disks) combines several disks for speed (<b>striping</b> data across disks) and/or reliability (<b>mirroring</b> or <b>parity</b>). With N disks of capacity C each:`,
        },
        {
          type: 'table',
          caption: 'RAID levels (N disks of capacity C)',
          headers: ['Level', 'Idea', 'Usable capacity', 'Survives'],
          rows: [
            ['RAID 0', 'block striping, no redundancy', 'N·C', 'no disk failure'],
            ['RAID 1', 'mirroring (an exact copy)', 'N·C / 2', '1 disk per mirror pair'],
            ['RAID 4', 'striping + a dedicated parity disk', '(N−1)·C', '1 disk (the parity disk is a bottleneck)'],
            ['RAID 5', 'striping + parity distributed across all the disks', '(N−1)·C', '1 disk'],
            ['RAID 6', 'like RAID 5 with two independent parities (P + Q)', '(N−2)·C', '2 disks'],
            ['RAID 10 (1+0)', 'stripe across mirrored pairs', 'N·C / 2', '1 disk per pair, fast rebuild'],
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram grid" data-cols="4"><div class="cell">Disk 0</div><div class="cell">Disk 1</div><div class="cell">Disk 2</div><div class="cell">Disk 3</div><div class="cell">A1</div><div class="cell">A2</div><div class="cell">A3</div><div class="cell accent">Ap</div><div class="cell">B1</div><div class="cell">B2</div><div class="cell accent">Bp</div><div class="cell">B3</div><div class="cell">C1</div><div class="cell accent">Cp</div><div class="cell">C2</div><div class="cell">C3</div><div class="cell accent">Dp</div><div class="cell">D1</div><div class="cell">D2</div><div class="cell">D3</div></div>`,
          caption: 'RAID 5 with 4 disks: each stripe has 3 data blocks and 1 parity block (highlighted), and the parity rotates across disks so no single disk becomes the bottleneck that RAID 4\'s parity disk is.',
        },
        {
          type: 'keyIdea',
          title: 'Parity is XOR',
          html: `Parity is the <b>XOR</b> of the data blocks in a stripe. If one block is lost, XOR-ing the survivors with the parity rebuilds it. RAID protects against disk failure, not against accidental deletion or corruption, so it is <b>not a backup</b>.`,
        },
        {
          type: 'example',
          title: 'Rebuilding a lost block with XOR',
          intro: 'A stripe holds three 4-bit data blocks: A1 = 1010, A2 = 0110, A3 = 1100.',
          steps: [
            'Parity Ap = 1010 XOR 0110 XOR 1100. First 1010 XOR 0110 = 1100, then 1100 XOR 1100 = 0000. So Ap = 0000.',
            'Disk 1 fails and A2 is lost.',
            'Rebuild A2 = A1 XOR A3 XOR Ap = 1010 XOR 1100 XOR 0000 = 0110, which is the original A2.',
          ],
          conclusion: 'This works because x XOR x = 0: XOR-ing in every surviving block cancels them out and leaves exactly the missing one. One parity can rebuild only one missing block per stripe, which is why RAID 5 survives exactly 1 failure.',
        },
        {
          type: 'check',
          question: 'Why is RAID 5 not a substitute for backups?',
          choices: [
            { text: 'If a user deletes a file or software corrupts it, RAID faithfully applies that change to every disk and to the parity.', correct: true, why: 'Correct. RAID keeps the array consistent with whatever was written, mistakes included. A backup keeps an older, independent copy.' },
            { text: 'RAID 5 cannot survive any disk failure.', correct: false, why: 'RAID 5 survives one disk failure. The problem is that disk failure is not the only way to lose data.' },
            { text: 'RAID 5 stores data unencrypted.', correct: false, why: 'Encryption is unrelated to the backup question; RAID simply has no history of earlier versions.' },
          ],
        },
        {
          type: 'mistakes',
          title: 'Common storage mistakes',
          items: [
            'Ignoring the stated head direction in SCAN and LOOK, or going to the disk edge in LOOK (only SCAN and C-SCAN go to the edge).',
            'Forgetting the return seek in C-SCAN, or counting it when your instructor does not. State your assumption.',
            'In SSTF, choosing by arrival order on a distance tie without stating a rule. (This guide breaks a tie toward the lower cylinder.)',
            'In inode problems, using bits instead of bytes for the pointer size, or forgetting that the count is pointers per block = block size / pointer size.',
            'Thinking a hard link and a symbolic link behave the same way when the original file is deleted.',
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'Name the three components of HDD access time.', a: 'Seek time, rotational latency and transfer time.' },
    { q: 'What is the difference between SCAN and LOOK?', a: 'SCAN travels to the disk\'s edge before reversing, and LOOK reverses at the last pending request.' },
    { q: 'Why does linked allocation make direct access slow?', a: 'To reach block i you must read blocks 0 … i−1 to follow the pointers.' },
    { q: 'What does a journal record, and how does it help after a crash?', a: 'It records the intended metadata updates as transactions before applying them. After a crash, committed transactions are replayed and incomplete ones discarded, so the file system becomes consistent quickly without a full scan.' },
  ],
  quiz: [
    {
      id: 'ch11-q1',
      question: 'A disk spins at 6000 RPM. What is its average rotational latency?',
      choices: [
        { text: '10 ms', correct: false, why: '10 ms is the time for a full rotation (60 / 6000 s). The average wait is half a rotation.' },
        { text: '5 ms', correct: true, why: 'Correct. One rotation = 60 / 6000 s = 10 ms, and on average the sector is half a rotation away: 5 ms.' },
        { text: '100 ms', correct: false, why: 'This inverts the ratio. 6000 rotations per minute is 100 per second, so one rotation is 10 ms, not 100 ms.' },
        { text: '0.17 ms', correct: false, why: 'That would be a nonsensically fast mechanical disk. Recompute 60 s / 6000 = 0.01 s.' },
      ],
    },
    {
      id: 'ch11-q2',
      question: 'Head at 50, queue 90, 30, 60 (arrival order), cylinders 0–199. What is the FCFS total head movement?',
      choices: [
        { text: '100', correct: false, why: '100 is SSTF: 50 → 60 (10), then 30 and 90 tie at 30 so take the lower, 30 (30), then 90 (60). FCFS must follow arrival order.' },
        { text: '80', correct: false, why: '80 is LOOK toward 0: 50 → 30 → 60 → 90 = 20 + 60. FCFS does not reorder.' },
        { text: '130', correct: true, why: 'Correct. 50 → 90 is 40, 90 → 30 is 60, 30 → 60 is 30, total 130.' },
        { text: '60', correct: false, why: '60 is only the span between the lowest and highest request (90 − 30). The head moves back and forth, and every leg counts.' },
      ],
    },
    {
      id: 'ch11-q3',
      question: 'Why does LOOK usually produce less head movement than SCAN in the same direction?',
      choices: [
        { text: 'LOOK serves requests in a different, shorter order.', correct: false, why: 'LOOK and SCAN serve the same requests in the same order; they differ only at the turnaround point.' },
        { text: 'LOOK reverses at the last pending request instead of travelling on to the disk edge and back.', correct: true, why: 'Correct. The saved distance is twice the gap between the last request and the edge (28 in the guide\'s example toward 0).' },
        { text: 'LOOK does not count the reversal as movement.', correct: false, why: 'Every cylinder travelled counts. LOOK simply travels fewer of them.' },
        { text: 'LOOK jumps back to cylinder 0 without counting the seek.', correct: false, why: 'That describes C-SCAN/C-LOOK\'s return jump, and the guide counts it.' },
      ],
    },
    {
      id: 'ch11-q4',
      question: 'Under heavy load with requests arriving everywhere, which algorithm guarantees that no request waits indefinitely?',
      choices: [
        { text: 'SSTF', correct: false, why: 'SSTF is greedy and can starve far requests while nearby ones keep arriving.' },
        { text: 'C-SCAN', correct: true, why: 'Correct. The sweep reaches every cylinder once per cycle, so every request is served within one cycle, with uniform waiting times.' },
        { text: 'None, all disk schedulers can starve requests', correct: false, why: 'SCAN-family algorithms (and FCFS) cannot starve, because they bound how long any request waits.' },
        { text: 'Any algorithm that minimizes total head movement', correct: false, why: 'Minimizing movement greedily is exactly what causes starvation in SSTF.' },
      ],
    },
    {
      id: 'ch11-q5',
      question: 'Blocks are 2 KB and pointers are 4 bytes. How many data blocks can a single double-indirect pointer reach?',
      choices: [
        { text: '512', correct: false, why: '512 = 2048 / 4 is the number of pointers per block, which is what a single indirect pointer reaches.' },
        { text: '1024', correct: false, why: 'Adding instead of multiplying (512 + 512) is the mistake here; each of the 512 pointer blocks reaches 512 data blocks.' },
        { text: '262,144', correct: true, why: 'Correct. Pointers per block = 2048 / 4 = 512, and double indirect reaches 512² = 262,144 data blocks.' },
        { text: '4,194,304', correct: false, why: 'This uses 2048 pointers per block (forgetting to divide by the pointer size), giving 2048².' },
      ],
    },
    {
      id: 'ch11-q6',
      question: 'With the guide\'s layout (4 KB blocks, 12 direct, 1024 pointers per block), byte offset 40,000 is in which block index, and how many disk reads does it take if the inode is cached?',
      choices: [
        { text: 'Block 9, direct pointer, 1 read', correct: true, why: 'Correct. 40000 div 4096 = 9 (9 × 4096 = 36,864). Index 9 is within 0–11, so it is direct: just the data block.' },
        { text: 'Block 9, single indirect, 2 reads', correct: false, why: 'Single indirect starts at index 12. Index 9 is still one of the 12 direct pointers.' },
        { text: 'Block 10, direct pointer, 1 read', correct: false, why: '10 × 4096 = 40,960 is already past 40,000, so the index is 9, not 10.' },
        { text: 'Block 39, single indirect, 2 reads', correct: false, why: 'This divides by 1024 instead of 4096; the block size is 4 KB.' },
      ],
    },
    {
      id: 'ch11-q7',
      question: 'Why is contiguous allocation prone to external fragmentation?',
      choices: [
        { text: 'Each block wastes space on a next pointer.', correct: false, why: 'That is a cost of linked allocation, not contiguous.' },
        { text: 'Files need runs of consecutive free blocks; as files are created and deleted, free space breaks into gaps too small for new files even when the total is enough.', correct: true, why: 'Correct. This is the same problem as variable-partition memory allocation: free space exists but not in one piece.' },
        { text: 'The index block takes space even for tiny files.', correct: false, why: 'That is the overhead of indexed allocation.' },
        { text: 'The disk head must seek between the blocks of every file.', correct: false, why: 'Contiguous files have the opposite property: their blocks are adjacent, which is why sequential access is fastest.' },
      ],
    },
    {
      id: 'ch11-q8',
      question: 'Creating a file updates the free-block bitmap, the new inode and the directory. The machine crashes after only the bitmap was updated, on a file system without a journal. What is the result?',
      choices: [
        { text: 'Nothing is wrong; the next boot finishes the operation automatically.', correct: false, why: 'Without a journal, nothing records what the operation intended, so it cannot be finished or undone automatically.' },
        { text: 'The disk is physically damaged.', correct: false, why: 'The problem is logical inconsistency of metadata, not hardware damage.' },
        { text: 'A block is marked as used but no file owns it, an inconsistency that only a full fsck scan can find.', correct: true, why: 'Correct. This is exactly the partial-update problem journaling solves: with a journal, the uncommitted transaction would just be discarded.' },
        { text: 'The new file exists but is empty.', correct: false, why: 'The directory entry and inode were never written, so the file does not exist at all.' },
      ],
    },
    {
      id: 'ch11-q9',
      question: 'You have six 4 TB disks in RAID 6. What is the usable capacity, and how many simultaneous failures does it survive?',
      choices: [
        { text: '20 TB, survives 1', correct: false, why: 'That is RAID 5: (6−1) × 4 TB with one parity.' },
        { text: '16 TB, survives 2', correct: true, why: 'Correct. RAID 6 uses two parities: (6−2) × 4 TB = 16 TB, and it survives any 2 failures.' },
        { text: '12 TB, survives 3', correct: false, why: '12 TB is RAID 10\'s N·C/2. RAID 6 never guarantees 3 failures.' },
        { text: '24 TB, survives 2', correct: false, why: '24 TB is the raw total (RAID 0). Two disks\' worth of space goes to parity.' },
      ],
    },
    {
      id: 'ch11-q10',
      question: 'Why does RAID 5 distribute parity across all disks instead of using one parity disk like RAID 4?',
      choices: [
        { text: 'Every write updates the stripe\'s parity; with one parity disk, all writes queue on that disk, so spreading parity removes the bottleneck.', correct: true, why: 'Correct. Capacity and fault tolerance are the same as RAID 4; the gain is write performance.' },
        { text: 'Distributed parity lets RAID 5 survive two disk failures.', correct: false, why: 'RAID 5 still has one parity per stripe and survives only 1 failure; surviving 2 needs RAID 6.' },
        { text: 'It gives more usable capacity than RAID 4.', correct: false, why: 'Both give (N−1)·C.' },
        { text: 'XOR parity only works when it is spread over several disks.', correct: false, why: 'XOR works the same wherever the parity block is stored.' },
      ],
    },
    {
      id: 'ch11-q11',
      question: 'A 512 GB disk (2<sup>39</sup> bytes) uses 4 KB blocks. How large is its free-space bitmap?',
      choices: [
        { text: '16 MB', correct: true, why: 'Correct. 2<sup>39</sup> / 2<sup>12</sup> = 2<sup>27</sup> blocks = 2<sup>27</sup> bits = 2<sup>24</sup> bytes = 16 MB.' },
        { text: '128 MB', correct: false, why: 'This forgets to divide by 8: 2<sup>27</sup> bits is 2<sup>24</sup> bytes, not 2<sup>27</sup> bytes.' },
        { text: '32 MB', correct: false, why: '32 MB is the answer for a 1 TB disk; this disk is half that size.' },
        { text: '128 KB', correct: false, why: 'This divides by the block size twice. The bitmap needs one bit per block.' },
      ],
    },
  ],
  practice: [
    {
      id: 'ch11-p1',
      level: 'Easy',
      prompt: 'A disk spins at 7200 RPM, has an average seek time of 5 ms and transfers 100 MB/s. Estimate the time to read one random 4 KB block.',
      answer: `Rotation = 60/7200 s = 8.33 ms, so the average latency = 4.17 ms.<br>Transfer = 4096 B / 100,000,000 B/s ≈ 0.041 ms.<br>Total ≈ 5 + 4.17 + 0.04 ≈ <b>9.2 ms</b>.<br>Seek and rotation dominate, which is why the order of requests matters.`,
    },
    {
      id: 'ch11-p2',
      level: 'Medium',
      prompt: 'Cylinders are 0–199 and the head is at 50, moving toward 199. The queue is 82, 170, 43, 140, 24, 16, 190. Compute the total head movement for FCFS, SSTF, SCAN, C-SCAN, LOOK and C-LOOK.',
      answer: `(Head at 50, moving toward 199; the return seek is counted for the circular algorithms.)<ul>
<li><b>FCFS</b>: 50 → 82 → 170 → 43 → 140 → 24 → 16 → 190 = 32 + 88 + 127 + 97 + 116 + 8 + 174 = <b>642</b></li>
<li><b>SSTF</b>: 50 → 43 → 24 → 16 → 82 → 140 → 170 → 190 = 7 + 19 + 8 + 66 + 58 + 30 + 20 = <b>208</b> (from 50, 43 is 7 away and 82 is 32, so go down first)</li>
<li><b>SCAN</b>: 50 → 82 → 140 → 170 → 190 → 199 → 43 → 24 → 16 = 32 + 58 + 30 + 20 + 9 + 156 + 19 + 8 = <b>332</b></li>
<li><b>C-SCAN</b>: 50 → 82 → 140 → 170 → 190 → 199 → 0 → 16 → 24 → 43 = 32 + 58 + 30 + 20 + 9 + 199 + 16 + 8 + 19 = <b>391</b> (192 without the return seek)</li>
<li><b>LOOK</b>: 50 → 82 → 140 → 170 → 190 → 43 → 24 → 16 = 32 + 58 + 30 + 20 + 147 + 19 + 8 = <b>314</b></li>
<li><b>C-LOOK</b>: 50 → 82 → 140 → 170 → 190 → 16 → 24 → 43 = 32 + 58 + 30 + 20 + 174 + 8 + 19 = <b>341</b></li>
</ul>`,
    },
    {
      id: 'ch11-p3',
      level: 'Medium',
      prompt: 'An inode has 10 direct pointers and one each of single, double and triple indirect. Blocks are 1 KB and pointers are 4 bytes. What is the maximum file size?',
      answer: `Pointers per block = 1024 / 4 = 256.<br>Blocks = 10 + 256 + 256² + 256³ = 10 + 256 + 65,536 + 16,777,216 = 16,843,018 blocks.<br>× 1 KB = 16,843,018 KB = 17,247,250,432 bytes ≈ <b>16.06 GiB</b>.`,
    },
    {
      id: 'ch11-p4',
      level: 'Medium',
      prompt: 'With the layout of Worked example 11.2 (4 KB blocks, 12 direct pointers, 1024 pointers per block), which pointer structure holds byte offset 5,000,000? How many disk reads are needed to read it if only the inode is cached?',
      answer: `Block index = 5,000,000 div 4096 = 1220 (offset 2880 within the block).<br>The direct range is 0–11, the single indirect range is 12–1035, and double indirect starts at 1036. 1220 ≥ 1036, so it is in the <b>double indirect</b> range, at position 1220 − 1036 = 184 within it: outer entry 184 div 1024 = 0, inner entry 184 mod 1024 = 184.<br>Reads: the double-indirect block, the first-level pointer block, then the data block = <b>3 disk reads</b>.`,
    },
    {
      id: 'ch11-p5',
      level: 'Easy',
      prompt: 'How large is a free-space bitmap for a 1 TB disk with 4 KB blocks?',
      answer: `2<sup>40</sup> / 2<sup>12</sup> = 2<sup>28</sup> blocks, so 2<sup>28</sup> bits = 2<sup>25</sup> bytes = <b>32 MB</b>.`,
    },
    {
      id: 'ch11-p6',
      level: 'Medium',
      prompt: 'A file has 100 blocks. How many disk I/Os does it take to add a block in the middle (after block 50) under contiguous, linked and indexed allocation? Assume the directory/inode is in memory, there is no free space after the file for contiguous allocation (but there is room before it, so the file can be shifted), and the new block\'s data is in memory.',
      answer: `<ul>
<li><b>Contiguous: 101.</b> Shift the first 50 blocks one position earlier (50 reads + 50 writes), then write the new block (1).</li>
<li><b>Linked: 52.</b> Read blocks 1–50 to find block 50 (50 reads), write the new block with its pointer to the old block 51 (1), and rewrite block 50 with its pointer to the new block (1).</li>
<li><b>Indexed: 1.</b> Write the new block. The index block is updated in memory (it is eventually written once).</li>
</ul>`,
    },
    {
      id: 'ch11-p7',
      level: 'Medium',
      prompt: 'You have four 2 TB disks. Give the usable capacity under RAID 0, RAID 10, RAID 5 and RAID 6, and how many simultaneous disk failures each survives.',
      answer: `<ul>
<li><b>RAID 0</b>: 8 TB, survives 0 failures.</li>
<li><b>RAID 10</b>: 4 TB, survives 1 guaranteed (2 if they are in different mirror pairs).</li>
<li><b>RAID 5</b>: (4−1) × 2 = 6 TB, survives 1.</li>
<li><b>RAID 6</b>: (4−2) × 2 = 4 TB, survives any 2.</li>
</ul>`,
    },
    {
      id: 'ch11-p8',
      level: 'Medium',
      prompt: 'Explain the difference between a hard link and a symbolic link. What happens to each when the original name is removed with <code>rm</code>?',
      answer: `A hard link is another directory entry for the same inode, and the inode's link count goes up. A symbolic link is a separate small file that stores a path.<br>After <code>rm original</code>, the hard link still works perfectly: the link count drops by 1, and the data is freed only when it reaches 0. The symbolic link becomes <b>dangling</b>, because the path it names no longer exists, so opening it fails.`,
    },
  ],
};
