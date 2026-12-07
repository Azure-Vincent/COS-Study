# COS Study — Computer Operating Systems study tool

An interactive study tool for **COP 4610 Computer Operating Systems**, built from the course study guide.
It turns the guide's chapters 2–16 into step-by-step lessons with live simulators, knowledge checks,
auto-graded quizzes, worked practice problems and progress tracking.

## Run it

No build step and no dependencies — it is plain HTML, CSS and ES modules.

```bash
npm start            # serves the app at http://localhost:5173
```

Any static file server works too (for example GitHub Pages pointed at the repository root).

## What's inside

| Area | Where |
|---|---|
| 15 chapters, 96 lessons (foundations → processes, threads, scheduling, synchronization, deadlock, memory, virtual memory, storage, I/O & protection, shell project, cloud, case studies, cheat sheet) | `src/content/ch*.js` |
| Simulators: CPU scheduling (FCFS, SJF, SRTF, priority, RR, MLQ, MLFQ), page replacement (FIFO, LRU, OPT, clock), Banker's algorithm and deadlock detection, disk scheduling, paging address translation, first/best/worst fit, TLB effective access time, inode file size, Amdahl's law, `fork()` trees, race conditions, process states | `src/lib/sim/` (logic), `src/widgets/` (UI) |
| Lesson renderer, quizzes, routing, glossary, search | `src/lib/render.js`, `src/main.js` |
| Progress tracking (saved in `localStorage`, exportable) | `src/lib/progress.js` |
| Design system: color, type, spacing, radius, elevation and motion tokens; light/dark themes; buttons, forms, cards, tables, badges, tabs, empty/loading states | `src/styles.css` |
| Icons (inline SVG), toasts and confirmation dialog | `src/lib/icons.js`, `src/lib/feedback.js` |

Keyboard: <kbd>/</kbd> jumps to search, <kbd>Esc</kbd> closes the chapter menu on small screens. Motion is reduced when the system asks for it, and every colour pair meets WCAG AA contrast in both themes.

The content format is documented in [`docs/CONTENT_SCHEMA.md`](docs/CONTENT_SCHEMA.md).

## Windows app

```bash
npm run build:exe   # → dist/COS-Study.exe (Windows x64, about 85 MB)
```

`COS-Study.exe` is a single file with nothing to install: double-click it and the study tool opens in your default browser at `http://127.0.0.1:47610/`. Keep the console window open while you study; close it to quit. Running it again while it is open just reopens the browser tab. Progress is saved in the browser for that address, so it carries over between runs.

The build embeds the app into the official Node.js runtime for Windows (same version as the Node that runs the build, downloaded from nodejs.org and checked against its published SHA-256 sums) using Node's single-executable-application feature. It works from Windows, macOS or Linux and needs network access to nodejs.org and the npm registry (for `postject`). CI builds and smoke-tests the executable on Windows and attaches it to each run as an artifact.

Because the executable is not code-signed, Windows SmartScreen may show "Windows protected your PC" the first time: choose **More info → Run anyway**. Windows Firewall should not prompt, since the server only listens on 127.0.0.1.

## Tests

```bash
npm run validate   # schema check of every chapter (quiz answers, explanations, widgets, allowed HTML)
npm test           # simulator unit tests, checked against every worked example in the guide
npm run e2e        # headless-Chromium walk through every lesson and the main interactions (needs playwright)
npm run check      # all three
```
