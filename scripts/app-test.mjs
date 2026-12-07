// Desktop app smoke test: launches the Electron app (no browser, no server) and drives its window.
// Usage: npm run app:test   (on Linux CI without a display: xvfb-run npm run app:test)
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let _electron;
try {
  ({ _electron } = require('playwright'));
} catch {
  ({ _electron } = await import('playwright'));
}
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const profile = mkdtempSync(path.join(tmpdir(), 'cos-study-app-'));
const failures = [];
// Never hang CI: give up after three minutes with whatever was learned so far.
const watchdog = setTimeout(() => {
  console.error(`✗ desktop app test timed out. Failures so far: ${failures.join('; ') || 'none'}`);
  process.exit(1);
}, 180_000);
watchdog.unref();
const expect = (cond, msg) => cond || failures.push(msg);
const shot = process.env.APP_SCREENSHOT;

// app.close() can wait forever on some Linux runners: the process logs a clean exit but lingers while the
// inspector detaches. Close politely, then make sure the process is gone before relaunching.
async function closeApp(app) {
  const proc = app.process();
  await Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL');
  await new Promise((r) => (proc.exitCode !== null || proc.signalCode !== null ? r() : proc.once('exit', r)));
}

async function launch() {
  const app = await _electron.launch({
    executablePath: require('electron'),
    args: [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, COS_STUDY_USER_DATA: profile },
  });
  app.process().stderr?.on('data', (d) => process.env.APP_TEST_VERBOSE && process.stderr.write(`[electron] ${d}`));
  const win = await app.firstWindow();
  win.on('pageerror', (e) => failures.push(`page error: ${e.message}`));
  win.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/package.json') && failures.push(`console error: ${m.text()}`));
  await win.waitForSelector('.hero h1');
  return { app, win };
}

try {
  let { app, win } = await launch();
  expect(win.url().startsWith('app://cos-study/'), `app should load from app://, got ${win.url()}`);
  expect((await win.title()).includes('COS Study'), `window title should name the app, got ${await win.title()}`);
  expect((await win.locator('.card').count()) === 15, 'dashboard should show 15 chapter cards');
  const menu = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map((i) => i.label.replace('&', '')));
  expect(['File', 'Go', 'View', 'Help'].every((l) => menu.includes(l)), `native menu should have File/Go/View/Help, got ${menu}`);
  if (shot) await win.screenshot({ path: `${shot}-dashboard.png` });

  // The native Go menu navigates the window.
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.find((i) => i.label.includes('Go')).submenu.items.find((i) => i.label === 'Simulator lab').click());
  await win.waitForSelector('.sim-card');
  expect((await win.locator('.sim-card').count()) === 12, 'Go → Simulator lab should open the lab');

  // Lesson completion and a simulator, exactly as in the web version.
  await win.evaluate(() => (location.hash = '#/c/cpu-scheduling/s/ch06-fcfs'));
  await win.getByRole('button', { name: 'Mark complete' }).click();
  await win.evaluate(() => (location.hash = '#/lab/scheduler'));
  await win.locator('.widget select').first().selectOption('SRTF');
  expect((await win.locator('.stat-value').nth(1).textContent()) === '3.8', 'SRTF average waiting time should be 3.8');
  if (shot) await win.screenshot({ path: `${shot}-scheduler.png` });

  // Only the app's own files are served.
  const blocked = await win.evaluate(async () => (await fetch('app://cos-study/package.json')).status);
  expect(blocked === 404, 'app:// must not expose files outside the app');

  // External links never navigate the app window.
  await win.evaluate(() => (location.href = 'https://example.com/'));
  await win.waitForTimeout(300);
  expect(win.url().startsWith('app://cos-study/'), 'external navigation should be blocked');

  // Progress survives a restart.
  await closeApp(app);
  ({ app, win } = await launch());
  const saved = await win.evaluate(() => localStorage.getItem('cos-study:progress:v1') || '');
  expect(saved.includes('ch06-fcfs'), 'progress should persist after restarting the app');
  await closeApp(app);
} catch (err) {
  failures.push(`unexpected: ${err.stack || err.message}`);
} finally {
  rmSync(profile, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`✗ ${failures.length} app failure(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('✓ desktop app passed');
// Playwright's Electron connection can keep the event loop alive after the app is gone.
process.exit(0);
