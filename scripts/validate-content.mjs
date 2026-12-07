// Validates every chapter file in src/content against docs/CONTENT_SCHEMA.md.
// Usage: node scripts/validate-content.mjs [file ...]
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { validateChapter } from '../src/lib/validate.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const contentDir = path.join(root, 'src', 'content');
const args = process.argv.slice(2);
const files = args.length
  ? args.map((f) => path.resolve(f))
  : readdirSync(contentDir).filter((f) => /^ch\d\d-.*\.js$/.test(f)).map((f) => path.join(contentDir, f));

let failed = 0;
const seen = new Set();
for (const file of files) {
  let mod;
  try {
    mod = await import(pathToFileURL(file).href);
  } catch (err) {
    console.error(`✗ ${path.basename(file)}: cannot import: ${err.message}`);
    failed++;
    continue;
  }
  const errors = validateChapter(mod.default, seen);
  if (errors.length) {
    failed++;
    console.error(`✗ ${path.basename(file)}`);
    for (const e of errors) console.error(`   - ${e}`);
  } else {
    const c = mod.default;
    console.log(`✓ ${path.basename(file)}: ${c.sections.length} sections, ${c.quiz.length} quiz, ${c.practice.length} practice`);
  }
}
process.exit(failed ? 1 : 0);
