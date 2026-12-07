// Schema checks for chapter content (see docs/CONTENT_SCHEMA.md).
// Shared by scripts/validate-content.mjs and the unit tests.

export const BLOCK_FIELDS = {
  p: ['html'],
  heading: ['text'],
  keyIdea: ['title', 'html'],
  definitions: ['title', 'items'],
  example: ['title', 'steps'],
  mistakes: ['items'],
  note: ['html'],
  list: ['items'],
  table: ['headers', 'rows'],
  code: ['language', 'code'],
  figure: ['html', 'caption'],
  widget: ['name', 'props'],
  check: ['question', 'choices'],
  reveal: ['prompt', 'answer'],
};

export const WIDGETS = [
  'scheduler', 'pageReplacement', 'bankers', 'diskScheduling', 'addressTranslation',
  'memoryAllocation', 'raceCondition', 'processStates', 'eat', 'inodeSize', 'amdahl', 'forkTree',
];

const LEVELS = ['Easy', 'Medium', 'Exam'];
const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'code', 'br', 'sub', 'sup', 'ul', 'ol', 'li', 'p', 'span', 'kbd', 'a',
  'div', 'small', 'svg', 'g', 'rect', 'line', 'path', 'text', 'circle', 'polyline', 'polygon',
  'defs', 'marker', 'tspan', 'title', 'ellipse', 'pre',
]);

function checkHtml(where, html, errors) {
  if (typeof html !== 'string') {
    errors.push(`${where}: expected an HTML string`);
    return;
  }
  for (const m of html.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b/g)) {
    if (!ALLOWED_TAGS.has(m[1].toLowerCase())) errors.push(`${where}: tag <${m[1]}> is not allowed (escape literal < as &lt;)`);
  }
  if (/<script|<[^>]*\son\w+\s*=/i.test(html)) errors.push(`${where}: scripts and event handlers are not allowed`);
}

function checkChoices(where, choices, errors) {
  if (!Array.isArray(choices) || choices.length < 2) {
    errors.push(`${where}: needs at least 2 choices`);
    return;
  }
  const correct = choices.filter((c) => c.correct === true).length;
  if (correct !== 1) errors.push(`${where}: exactly one choice must be correct (found ${correct})`);
  choices.forEach((c, i) => {
    checkHtml(`${where}.choices[${i}].text`, c.text, errors);
    if (!c.why) errors.push(`${where}.choices[${i}]: missing "why" explanation`);
    else checkHtml(`${where}.choices[${i}].why`, c.why, errors);
  });
}

export function validateChapter(ch, seenIds = new Set()) {
  const errors = [];
  if (!ch || typeof ch !== 'object') return ['default export is not an object'];
  for (const f of ['id', 'number', 'slug', 'title', 'unit', 'summary', 'bigIdea']) {
    if (ch[f] === undefined || ch[f] === '') errors.push(`missing chapter field "${f}"`);
  }
  if (ch.id && !/^ch\d\d$/.test(ch.id)) errors.push(`id "${ch.id}" must look like ch04`);
  if (!Array.isArray(ch.objectives) || ch.objectives.length < 2) errors.push('objectives: need at least 2');
  if (!Array.isArray(ch.sections) || ch.sections.length === 0) errors.push('sections: need at least 1');
  const uniq = (id, where) => {
    if (!id) errors.push(`${where}: missing id`);
    else if (seenIds.has(id)) errors.push(`${where}: duplicate id "${id}"`);
    else seenIds.add(id);
  };
  (ch.sections || []).forEach((s, si) => {
    const where = `sections[${si}] (${s.number || '?'} ${s.title || ''})`;
    uniq(s.id, where);
    if (!s.title) errors.push(`${where}: missing title`);
    if (!Array.isArray(s.blocks) || !s.blocks.length) errors.push(`${where}: no blocks`);
    (s.blocks || []).forEach((b, bi) => {
      const bw = `${where}.blocks[${bi}] (${b.type})`;
      const req = BLOCK_FIELDS[b.type];
      if (!req) {
        errors.push(`${bw}: unknown block type`);
        return;
      }
      for (const f of req) if (b[f] === undefined) errors.push(`${bw}: missing "${f}"`);
      if (b.html !== undefined) checkHtml(bw, b.html, errors);
      if (b.type === 'widget' && !WIDGETS.includes(b.name)) errors.push(`${bw}: unknown widget "${b.name}"`);
      if (b.type === 'check') {
        checkHtml(`${bw}.question`, b.question, errors);
        checkChoices(bw, b.choices, errors);
      }
      if (b.type === 'example') (b.steps || []).forEach((st, i) => checkHtml(`${bw}.steps[${i}]`, st, errors));
      if (b.type === 'list' || b.type === 'mistakes') (b.items || []).forEach((it, i) => checkHtml(`${bw}.items[${i}]`, it, errors));
      if (b.type === 'definitions') (b.items || []).forEach((it, i) => {
        if (!it.term) errors.push(`${bw}.items[${i}]: missing term`);
        checkHtml(`${bw}.items[${i}]`, it.html, errors);
      });
      if (b.type === 'table') {
        (b.rows || []).forEach((r, ri) => {
          if (!Array.isArray(r)) errors.push(`${bw}.rows[${ri}]: not an array`);
          else if (r.length !== b.headers.length) errors.push(`${bw}.rows[${ri}]: ${r.length} cells but ${b.headers.length} headers`);
          else r.forEach((cell, ci) => checkHtml(`${bw}.rows[${ri}][${ci}]`, String(cell), errors));
        });
      }
      if (b.type === 'reveal') {
        checkHtml(`${bw}.prompt`, b.prompt, errors);
        checkHtml(`${bw}.answer`, b.answer, errors);
      }
    });
  });
  if (!Array.isArray(ch.checkYourself)) errors.push('checkYourself: must be an array');
  (ch.checkYourself || []).forEach((c, i) => {
    checkHtml(`checkYourself[${i}].q`, c.q, errors);
    checkHtml(`checkYourself[${i}].a`, c.a, errors);
  });
  if (!Array.isArray(ch.quiz) || ch.quiz.length < 8) errors.push(`quiz: need at least 8 items (found ${(ch.quiz || []).length})`);
  (ch.quiz || []).forEach((q, i) => {
    uniq(q.id, `quiz[${i}]`);
    checkHtml(`quiz[${i}].question`, q.question, errors);
    checkChoices(`quiz[${i}]`, q.choices, errors);
  });
  if (!Array.isArray(ch.practice)) errors.push('practice: must be an array');
  (ch.practice || []).forEach((p, i) => {
    uniq(p.id, `practice[${i}]`);
    if (!LEVELS.includes(p.level)) errors.push(`practice[${i}]: level must be one of ${LEVELS.join(', ')}`);
    checkHtml(`practice[${i}].prompt`, p.prompt, errors);
    checkHtml(`practice[${i}].answer`, p.answer, errors);
  });
  return errors;
}
