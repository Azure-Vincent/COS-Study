// Desktop launcher for the single-file executable (COS-Study.exe).
// Serves the embedded app on 127.0.0.1 and opens it in the default browser.
// Runs from the repository too (`node desktop/launcher.cjs`), reading files from disk.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

let sea = null;
try {
  sea = require('node:sea');
  if (!sea.isSea()) sea = null;
} catch {
  sea = null;
}

// A fixed port keeps the page's origin stable, so progress saved in the browser persists between runs.
const PREFERRED_PORT = Number(process.env.COS_STUDY_PORT) || 47610;
const PORT_ATTEMPTS = 10;
const HEALTH = '/__cos-study-health';
const ROOT = path.resolve(__dirname, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function readAsset(rel) {
  if (sea) {
    try {
      return Buffer.from(sea.getAsset(rel));
    } catch {
      return null;
    }
  }
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) return null;
  try {
    return fs.readFileSync(file);
  } catch {
    return null;
  }
}

function handler(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }
  if (pathname === HEALTH) {
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('cos-study');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (rel.split('/').includes('..')) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  const body = readAsset(rel);
  if (!body) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(rel)] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

/** Is another copy of the study tool already answering on this port? */
function isOurs(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: HEALTH, timeout: 1500 }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve(data === 'cos-study'));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => (req.destroy(), resolve(false)));
  });
}

function listen(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

function openBrowser(url) {
  if (process.env.COS_STUDY_NO_BROWSER) return;
  const [cmd, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
  } catch {
    // No browser launcher available; the address is printed below.
  }
}

async function main() {
  for (let port = PREFERRED_PORT; port < PREFERRED_PORT + PORT_ATTEMPTS; port++) {
    const url = `http://127.0.0.1:${port}/`;
    try {
      await listen(port);
    } catch (err) {
      if (err.code === 'EADDRINUSE' && (await isOurs(port))) {
        console.log(`COS Study is already running. Opening ${url}`);
        openBrowser(url);
        setTimeout(() => process.exit(0), 500);
        return;
      }
      if (err.code === 'EADDRINUSE' || err.code === 'EACCES') continue;
      throw err;
    }
    console.log('COS Study — Computer Operating Systems study tool');
    console.log(`Running at ${url}`);
    if (port !== PREFERRED_PORT) console.log(`(Port ${PREFERRED_PORT} was busy, so progress saved at the usual address is not visible here.)`);
    console.log('Your browser should open automatically. Keep this window open while you study; close it to quit.');
    openBrowser(url);
    return;
  }
  throw new Error(`No free port between ${PREFERRED_PORT} and ${PREFERRED_PORT + PORT_ATTEMPTS - 1}.`);
}

main().catch((err) => {
  console.error(`COS Study could not start: ${err.message}`);
  console.error('Press Ctrl+C to close this window.');
  setInterval(() => {}, 1 << 30);
});
