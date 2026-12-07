// Minimal, safe syntax highlighter for C, shell and Makefile listings. Returns HTML.
import { escapeHtml } from './dom.js';

const C_KEYWORDS = new Set(
  'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool size_t ssize_t pid_t pthread_t pthread_mutex_t pthread_cond_t sem_t NULL true false FILE'.split(' '),
);

const C_TOKENS = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(^[ \t]*#\s*\w+)|\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b/gm;

export function highlight(code, language) {
  if (language === 'c') return highlightC(code);
  if (language === 'bash' || language === 'make') return highlightShell(code);
  return escapeHtml(code);
}

function highlightC(code) {
  let out = '';
  let last = 0;
  for (const m of code.matchAll(C_TOKENS)) {
    out += escapeHtml(code.slice(last, m.index));
    const [tok, comment, str, pre, num, word] = m;
    if (comment) out += `<span class="tok-comment">${escapeHtml(tok)}</span>`;
    else if (str) out += `<span class="tok-string">${escapeHtml(tok)}</span>`;
    else if (pre) out += `<span class="tok-pre">${escapeHtml(tok)}</span>`;
    else if (num) out += `<span class="tok-number">${escapeHtml(tok)}</span>`;
    else if (word && C_KEYWORDS.has(word)) out += `<span class="tok-keyword">${escapeHtml(tok)}</span>`;
    else if (word && code[m.index + tok.length] === '(') out += `<span class="tok-fn">${escapeHtml(tok)}</span>`;
    else out += escapeHtml(tok);
    last = m.index + tok.length;
  }
  return out + escapeHtml(code.slice(last));
}

function highlightShell(code) {
  return code
    .split('\n')
    .map((line) => {
      const hash = line.search(/(^|\s)#/);
      if (hash !== -1 && !/^\s*#include/.test(line)) {
        return escapeHtml(line.slice(0, hash)) + `<span class="tok-comment">${escapeHtml(line.slice(hash))}</span>`;
      }
      if (/^[\w.$()-]+\s*:/.test(line)) return `<span class="tok-keyword">${escapeHtml(line)}</span>`;
      return escapeHtml(line).replace(/^(\$ )/, '<span class="tok-pre">$1</span>');
    })
    .join('\n');
}
