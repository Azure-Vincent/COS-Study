// End-to-end smoke test in headless Chromium: renders every route, fails on any console error,
// and exercises progress tracking, quizzes, practice self-grading and the simulators.
// Usage: npm run e2e   (needs the `playwright` package; set PW_CHROMIUM to a browser path if required)
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';
import { chapters } from '../src/content/index.js';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = await import('playwright'));
}

const PORT = 5190;
const server = await startServer(PORT);
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const failures = [];
const base = `http://localhost:${PORT}/`;

async function newPage(viewport = { width: 1280, height: 900 }) {
  const page = await browser.newPage({ viewport });
  page.on('console', (m) => m.type() === 'error' && failures.push(`console error on ${page.url()}: ${m.text()}`));
  page.on('pageerror', (e) => failures.push(`page error on ${page.url()}: ${e.message}`));
  return page;
}
const expect = (cond, msg) => cond || failures.push(msg);

try {
  const page = await newPage();
  await page.goto(base);
  await page.waitForSelector('.hero h1');
  expect((await page.locator('.card').count()) === chapters.length, 'dashboard should show one card per chapter');
  expect(!(await page.content()).includes('How to study'), 'excluded chapter must not appear');

  // Every chapter, section, recall, quiz and practice page renders with content and no errors.
  let sections = 0;
  for (const ch of chapters) {
    for (const sub of ['', '/recall', '/quiz', '/practice']) {
      await page.goto(`${base}#/c/${ch.slug}${sub}`);
      await page.waitForSelector('main h1');
      const strayPage = await page.evaluate(() => /(\bnull\b(?! terminator| pointer| byte| character)|\bundefined\b|\[object Object\]|\bNaN\b)/.exec(document.querySelector('main').innerText)?.[0]);
      expect(!strayPage, `${ch.slug}${sub}: rendered a stray "${strayPage}"`);
    }
    for (const s of ch.sections) {
      await page.goto(`${base}#/c/${ch.slug}/s/${s.id}`);
      await page.waitForSelector('.prose');
      const blocks = await page.locator('.prose > *').count();
      expect(blocks >= s.blocks.length, `${s.id}: rendered ${blocks} of ${s.blocks.length} blocks`);
      expect((await page.locator('.widget-error').count()) === 0, `${s.id}: a widget failed to mount`);
      const stray = await page.evaluate(() => /(nullnull|undefinedundefined|\[object Object\]|\bNaN\b)/.test(document.querySelector('.prose').innerText));
      expect(!stray, `${s.id}: rendered a stray null/undefined/[object Object]`);
      sections++;
    }
  }

  // Lesson completion updates progress and the sidebar.
  const ch = chapters.find((c) => c.slug === 'cpu-scheduling');
  await page.goto(`${base}#/c/${ch.slug}/s/${ch.sections[0].id}`);
  await page.getByRole('button', { name: 'Mark complete' }).click();
  expect((await page.locator('.nav-sections .dot.done').count()) >= 1, 'sidebar should show a completed section');
  expect((await page.locator('.toast').count()) >= 1, 'marking a lesson complete should show a confirmation toast');
  expect((await page.getByRole('button', { name: 'Mark as not done' }).getAttribute('aria-pressed')) === 'true', 'completion toggle should report its pressed state');

  // Stepping through a worked example.
  const ex = page.locator('.callout-example').first();
  if (await ex.count()) {
    const before = await ex.locator('.steps li:not([hidden])').count();
    const next = ex.getByRole('button', { name: 'Next step' });
    if (await next.isEnabled()) {
      await next.click();
      expect((await ex.locator('.steps li:not([hidden])').count()) === before + 1, 'Next step should reveal one more step');
    }
  }

  // Quiz: answer every question correctly and check the score is recorded.
  await page.goto(`${base}#/c/${ch.slug}/quiz`);
  for (let i = 0; i < ch.quiz.length; i++) {
    const idx = ch.quiz[i].choices.findIndex((c) => c.correct);
    await page.locator('.quiz-item').nth(i).locator('.choice').nth(idx).click();
  }
  expect((await page.locator('.quiz-footer .verdict.good').count()) === 1, 'perfect quiz should pass');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('cos-study:progress:v1')));
  expect(stored.quizzes.ch06?.best === ch.quiz.length, 'quiz score should persist');

  // Retake; a wrong answer shows the explanation of the correct one.
  await page.getByRole('button', { name: 'Retake quiz' }).click();
  const wrong = ch.quiz[0].choices.findIndex((c) => !c.correct);
  await page.locator('.quiz-item').first().locator('.choice').nth(wrong).click();
  expect((await page.locator('.quiz-item').first().locator('.fb-correct').count()) === 1, 'wrong answer should show the correct one');

  // Practice self-grade.
  await page.goto(`${base}#/c/${ch.slug}/practice`);
  await page.locator('.practice-card').first().locator('summary').click();
  await page.locator('.practice-card').first().getByRole('button', { name: 'I solved it' }).click();
  expect((await page.locator('.practice-card.is-done, .practice-card [aria-pressed="true"]').count()) >= 1, 'practice should be marked solved');

  // Lab landing lists every simulator.
  await page.goto(`${base}#/lab`);
  expect((await page.locator('.sim-card').count()) === 12, 'lab landing should list all 12 simulators');

  // Scheduler widget: switch algorithm and check SRTF average waiting time from the guide (3.8).
  await page.goto(`${base}#/lab/scheduler`);
  await page.locator('.widget select').first().selectOption('SRTF');
  expect((await page.locator('.stat-value').nth(1).textContent()) === '3.8', 'SRTF avg waiting should be 3.8');
  await page.locator('.widget select').first().selectOption('RR');
  expect((await page.locator('.gantt-seg').count()) === 11, 'RR q=2 should have 11 Gantt segments');

  // Page replacement: FIFO 15 faults, Belady anomaly table present.
  await page.goto(`${base}#/lab/pageReplacement`);
  expect((await page.locator('.stat-value').first().textContent()) === '15', 'FIFO should give 15 faults');
  await page.getByRole('button', { name: 'Next reference' }).click();
  expect((await page.locator('.frame-grid td.is-fault').count()) === 1, 'one step should show one fault');

  // Banker's: safe sequence.
  await page.goto(`${base}#/lab/bankers`);
  expect((await page.locator('.verdict.good').first().textContent()).includes('<P1, P3, P4, P0, P2>'), "Banker's should report the guide's safe sequence");

  // Disk: FCFS 640.
  await page.goto(`${base}#/lab/diskScheduling`);
  expect((await page.locator('.stat-value').first().textContent()) === '640', 'FCFS disk total should be 640');

  // Race condition: bad interleaving loses an update.
  await page.goto(`${base}#/lab/raceCondition`);
  await page.getByRole('button', { name: 'Play the bad interleaving' }).click();
  expect((await page.locator('.verdict.bad').count()) === 1, 'bad interleaving should lose an update');

  // Every lab widget mounts.
  for (const name of ['processStates', 'addressTranslation', 'memoryAllocation', 'eat', 'inodeSize', 'amdahl', 'forkTree']) {
    await page.goto(`${base}#/lab/${name}`);
    await page.waitForSelector('.widget');
    expect((await page.locator('.widget-error').count()) === 0, `${name} failed to mount`);
  }

  // Glossary and search.
  await page.goto(`${base}#/glossary`);
  expect((await page.locator('.glossary dt').count()) > 50, 'glossary should collect definitions');
  await page.goto(`${base}#/search?q=thrashing`);
  expect((await page.locator('.search-results li').count()) > 0, 'search should find thrashing');

  // Progress page shows completed material; reload keeps it.
  await page.goto(`${base}#/progress`);
  await page.reload();
  expect((await page.locator('.progress-table .text-good').count()) >= 1, 'progress page should show the passed quiz after reload');

  // Reset asks for confirmation; cancelling keeps progress.
  await page.getByRole('button', { name: 'Reset all progress' }).click();
  expect(await page.locator('dialog.dialog[open]').isVisible(), 'reset should open a confirmation dialog');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.locator('dialog.dialog').waitFor({ state: 'detached', timeout: 2000 }).catch(() => failures.push('cancel should close the dialog'));
  expect((await page.locator('.progress-table .text-good').count()) >= 1, 'cancelling reset should keep progress');

  // Search with no match shows an empty state rather than a blank page.
  await page.goto(`${base}#/search?q=zzqqxx`);
  expect((await page.locator('.empty').count()) === 1, 'no-result search should show an empty state');

  // Mobile: menu opens and closes.
  const mobile = await newPage({ width: 390, height: 800 });
  await mobile.goto(base);
  await mobile.getByRole('button', { name: 'Open chapter menu' }).click();
  await mobile.locator('#sidebar').waitFor({ state: 'visible', timeout: 2000 }).catch(() => failures.push('mobile menu should open'));
  expect((await mobile.locator('#nav-toggle').getAttribute('aria-expanded')) === 'true', 'menu button should report expanded');
  await mobile.keyboard.press('Escape');
  await mobile.locator('#sidebar').waitFor({ state: 'hidden', timeout: 2000 }).catch(() => failures.push('Escape should close the mobile menu'));
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(!overflow, 'dashboard should not scroll horizontally on mobile');

  console.log(`Rendered ${chapters.length} chapters and ${sections} lesson sections.`);
} catch (err) {
  failures.push(`unexpected: ${err.stack || err.message}`);
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(`✗ ${failures.length} e2e failure(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('✓ e2e passed');
