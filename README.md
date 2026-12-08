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

## Desktop app

The study tool also runs as a desktop app built with Electron. It uses the same interface in its own window, with native menus and no browser or local server.

```bash
npm install          # once: installs Electron and electron-builder (dev only)
npm run app          # run the desktop app from source (the first run downloads Electron, about 110 MB)
npm run dist:win     # → dist/COS-Study-Setup-<version>.exe (installer) and dist/COS-Study-Portable-<version>.exe
npm run dist:mac     # → .dmg (build on macOS)
npm run dist:linux   # → .AppImage
npm run app:test     # drive the real app window (on Linux without a display: xvfb-run -a npm run app:test)
```

- **Just want to use the app?** You don't need Node or npm: download `COS-Study-Setup-<version>.exe` or `COS-Study-Portable-<version>.exe` from the *COS-Study-windows-x64* artifact of the latest CI run (repository → Actions).
- **First run from source:** `npm run app` sets up Electron with `scripts/ensure-electron.mjs`. It downloads the release that Electron's checksums pin and unpacks it with the system's own `tar`/`unzip`. This avoids Electron's native unzip helper, which fails with "Cannot find native binding" on PCs without the Visual C++ runtime. Run `npm run app:setup` to do this step on its own.
- **Installer:** adds Start menu and desktop shortcuts and an uninstaller, and lets you choose the install folder. No administrator rights are needed.
- **Portable:** a single `.exe` that runs without installing.
- **Menus:** *Go* jumps to the Dashboard, Simulator lab, Glossary or My progress (<kbd>Ctrl</kbd>+<kbd>1</kbd>–<kbd>4</kbd>), *Search lessons* (<kbd>Ctrl</kbd>+<kbd>F</kbd>), Back and Forward (<kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd>). *View* has zoom and full screen.
- **Progress:** saved on the computer in the app's data folder (`%APPDATA%\COS Study` on Windows), so it is kept between launches and upgrades. Export and import from *My progress* use native file dialogs.
- **Security:** the window loads only the app's own files through a private `app://` scheme, with context isolation and the sandbox on. Links to websites open in your default browser.
- **Unsigned:** the executables are not code-signed, so Windows SmartScreen may say "Windows protected your PC" the first time. Choose **More info → Run anyway**.

CI runs the desktop test on Linux and Windows, builds the Windows installer and portable app on a Windows runner, and attaches both to each run as artifacts. On Linux, the installer target needs a working Wine, so `npm run dist:win` there can build `portable` and `zip` but may fail at `nsis`.

## Tests

```bash
npm run validate   # schema check of every chapter (quiz answers, explanations, widgets, allowed HTML)
npm test           # simulator unit tests, checked against every worked example in the guide
npm run e2e        # headless-Chromium walk through every lesson and the main interactions (needs playwright)
npm run check      # all three
```
