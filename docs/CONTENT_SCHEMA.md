# Lesson content schema

Every chapter lives in `src/content/chNN-<slug>.js` and default-exports one plain object.
Content is data: the app renders it, tracks progress on it, and grades the quizzes.
`npm run validate` checks every chapter file against this schema.

## Chapter object

```js
export default {
  id: 'ch04',                 // 'ch' + two-digit chapter number
  number: 4,                  // chapter number from the source guide (2–16)
  slug: 'processes',          // URL slug, lowercase-hyphenated
  title: 'Processes',
  unit: 'Process management', // grouping label shown in the sidebar
  summary: 'One sentence shown on the dashboard card.',
  bigIdea: 'HTML paragraph: the chapter\'s big idea / analogy.',
  objectives: ['What the learner will be able to explain or do', '...'], // 3–6 items
  sections: [Section, ...],   // the lesson, in order
  checkYourself: [{ q: 'HTML', a: 'HTML' }, ...],      // quick recall, answer revealed on click
  quiz: [QuizItem, ...],      // auto-graded multiple choice, at least 8
  practice: [PracticeItem, ...] // the guide's practice problems with full worked answers
};
```

### Section

```js
{ id: 'ch04-layout', number: '4.1', title: 'The memory layout of a process', blocks: [Block, ...] }
```
`id` must be unique across the whole app (prefix with the chapter id).

### Blocks

All `html` fields accept a small HTML subset: `<b> <strong> <i> <em> <code> <br> <sub> <sup>
<ul> <ol> <li> <p> <span> <kbd> <a href>`. Escape literal `<`, `>` and `&` inside html strings as
`&lt;` `&gt;` `&amp;` (for example `<code>#include &lt;stdio.h&gt;</code>`). Code blocks are plain text
and are escaped by the renderer, so write them raw.

| type | fields | renders as |
|---|---|---|
| `p` | `html` | paragraph |
| `heading` | `text` | sub-heading inside a section |
| `keyIdea` | `title`, `html` | blue "key idea / definition" callout |
| `definitions` | `title`, `items: [{ term, html }]` | glossary-style definition list (terms also feed the app glossary) |
| `example` | `title`, `intro?` (html), `steps: [html]`, `conclusion?` (html) | tan worked-example box; steps are revealed one at a time ("Next step") or all at once |
| `mistakes` | `title?`, `items: [html]` | red "common mistakes" callout |
| `note` | `title?`, `html` | neutral aside ("Why it matters", extended explanation) |
| `list` | `ordered: bool`, `items: [html]` | list |
| `table` | `caption?`, `headers: [html]`, `rows: [[html]]` | responsive table |
| `code` | `language: 'c'\|'bash'\|'text'\|'make'`, `code`, `output?`, `caption?` | code listing, optional "Output" panel |
| `figure` | `html`, `caption` | diagram; `html` may be a `<div class="diagram ...">` built with the diagram helpers below, or inline `<svg>` using `currentColor` / CSS variables |
| `widget` | `name`, `props`, `caption?` | interactive simulator (see catalog) |
| `check` | `question` (html), `choices: [{ text (html), correct: bool, why (html) }]` | inline knowledge check; every choice explains why it is right or wrong |
| `reveal` | `prompt` (html), `answer` (html) | "think first, then reveal" prompt |

### QuizItem

```js
{ id: 'ch04-q1', question: 'HTML', choices: [{ text: 'HTML', correct: true|false, why: 'HTML' }] }
```
Exactly one choice is correct. Every choice has a `why` that explains why it is correct or what
misconception makes it wrong.

### PracticeItem

```js
{ id: 'ch04-p1', level: 'Easy'|'Medium'|'Exam', prompt: 'HTML', code?: 'raw code', answer: 'HTML', answerCode?: 'raw code' }
```

## Diagram helpers (for `figure.html`)

Plain HTML that the stylesheet turns into diagrams. No inline styles needed.

```html
<!-- Vertical stack (memory layout, layered OS). First item is drawn on top. -->
<div class="diagram stack">
  <div class="cell accent">Stack <small>locals, return addresses</small></div>
  <div class="cell muted">free space</div>
  <div class="cell">Heap <small>malloc'd memory</small></div>
</div>

<!-- Horizontal flow with arrows between boxes -->
<div class="diagram flow">
  <div class="cell">New</div><div class="arrow">admitted →</div><div class="cell">Ready</div>
</div>

<!-- Grid of boxes (e.g. RAID stripes, frames): set columns with data-cols -->
<div class="diagram grid" data-cols="4"><div class="cell">A1</div>...</div>
```
Cell modifiers: `accent`, `muted`, `good`, `bad`, `warn`.

## Widget catalog

Widgets are interactive and editable by the learner; `props` set the starting state.

| name | props | what it does |
|---|---|---|
| `scheduler` | `algorithm`: `FCFS SJF SRTF PRIORITY_NP PRIORITY_P RR MLQ MLFQ`; `quantum?` (RR, default 2); `processes?`: `[{ id, arrival, burst, priority?, queue? ('fg'\|'bg') }]` (default: the guide's common set P1–P5); `mlfqQuanta?` (default `[2,4]`); `compare?: bool` (show all algorithms' averages side by side) | Gantt chart, per-process C/T/W/R table with averages, event-by-event narration with the ready queue. Uses the guide's tie-breaking rules. |
| `pageReplacement` | `algorithm`: `FIFO LRU OPT CLOCK`; `frames` (default 3); `refs`: number array | frame grid, faults/hits, per-step explanation of the victim choice; learner can switch algorithm and frame count (Belady demos) |
| `bankers` | `resources`: `['A','B','C']`; `available`; `max` (matrix); `allocation` (matrix); `request?`: `{ process: 1, vector: [1,0,2] }`; `mode?`: `'safety'` (default) or `'detection'` with `requestMatrix` instead of `max` | Need matrix, step-by-step safety (or detection) algorithm, Work vector trace, safe sequence |
| `diskScheduling` | `algorithm`: `FCFS SSTF SCAN CSCAN LOOK CLOOK`; `head`; `requests`; `maxCylinder` (default 199); `direction`: `'up'\|'down'` | head-movement chart, service order, per-leg distances, total |
| `addressTranslation` | `pageSize` (bytes); `pageTable`: frame numbers by page (`null` = invalid); `address` (logical, decimal); `addressBits?` (for the binary split, e.g. 16) | splits address into page/offset (decimal + binary), looks up the frame, shows the physical address or a page fault |
| `memoryAllocation` | `holes`: sizes in KB; `requests`: sizes in KB; `strategy`: `first best worst` | animated placement into holes, shows leftover fragments and failures |
| `raceCondition` | `initial?` (default 0); `preset?`: `'lost-update'\|'serial'` | two threads each doing `x++` as load/add/store; learner picks the interleaving and watches the update get lost (or not); optional mutex toggle |
| `processStates` | — | five-state process diagram; learner fires events (admit, dispatch, I/O wait, I/O done, interrupt, exit) and sees legal/illegal transitions |
| `eat` | `memoryTime` (ns), `tlbTime` (ns, default 0), `hitRatio` (0–1), `levels` (page-table levels, default 1) | effective access time calculator with the formula worked out |
| `inodeSize` | `blockSize` (bytes), `pointerSize` (bytes), `direct` (default 12), `single`, `double`, `triple` (counts, default 1 each) | maximum file size computed term by term |
| `amdahl` | `parallel` (0–1), `cores` | speedup and a curve over core counts |
| `forkTree` | `forks` (1–4) | draws the process tree for N sequential `fork()` calls and counts processes / lines printed |
