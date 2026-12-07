// Builds a single-file executable of the study tool with Node's Single Executable Applications feature.
//   npm run build:exe                  → dist/COS-Study.exe (Windows x64)
//   node scripts/build-exe.mjs linux-x64 → dist/cos-study-linux-x64 (for testing on Linux)
// The official Node runtime for the target (same version as the Node running this script) is downloaded
// from nodejs.org once and cached in build/; the app files are embedded as SEA assets.
// Needs Node 22+ and network access to nodejs.org and the npm registry (for `postject`).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const target = process.argv[2] || 'win-x64';
const version = process.version;
const TARGETS = {
  'win-x64': { archive: `node-${version}-win-x64.zip`, entry: `node-${version}-win-x64/node.exe`, out: 'COS-Study.exe' },
  'linux-x64': { archive: `node-${version}-linux-x64.tar.xz`, entry: `node-${version}-linux-x64/bin/node`, out: 'cos-study-linux-x64' },
};
const spec = TARGETS[target];
if (!spec) throw new Error(`Unknown target "${target}". Use one of: ${Object.keys(TARGETS).join(', ')}`);
if (Number(version.slice(1).split('.')[0]) < 22) throw new Error(`Node 22 or newer is required (running ${version}).`);

const buildDir = path.join(root, 'build');
const distDir = path.join(root, 'dist');
mkdirSync(buildDir, { recursive: true });
mkdirSync(distDir, { recursive: true });

// 1. Collect the app files to embed.
const assets = { 'index.html': path.join(root, 'index.html') };
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(js|css|svg|png|ico|json)$/.test(name)) assets[path.relative(root, full).split(path.sep).join('/')] = full;
  }
})(path.join(root, 'src'));
console.log(`Embedding ${Object.keys(assets).length} files.`);

// 2. Download (or reuse) the official runtime and check it against nodejs.org's published SHA-256 sums.
const base = `https://nodejs.org/dist/${version}`;
const archivePath = path.join(buildDir, spec.archive);
const runtimePath = path.join(buildDir, `${target}-${version}`, path.basename(spec.entry));
if (!existsSync(runtimePath)) {
  if (!existsSync(archivePath)) {
    console.log(`Downloading ${base}/${spec.archive}`);
    const res = await fetch(`${base}/${spec.archive}`);
    if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`);
    writeFileSync(archivePath, Buffer.from(await res.arrayBuffer()));
  }
  const sums = await (await fetch(`${base}/SHASUMS256.txt`)).text();
  const expected = sums.split('\n').find((l) => l.endsWith(`  ${spec.archive}`))?.split(' ')[0];
  const actual = createHash('sha256').update(readFileSync(archivePath)).digest('hex');
  if (!expected || expected !== actual) {
    rmSync(archivePath);
    throw new Error(`Checksum mismatch for ${spec.archive}; the download was removed, please retry.`);
  }
  const extractDir = path.join(buildDir, `${target}-${version}`);
  mkdirSync(extractDir, { recursive: true });
  if (spec.archive.endsWith('.zip')) {
    const tmp = path.join(buildDir, 'unzip-tmp');
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { recursive: true });
    execFileSync(process.platform === 'win32' ? 'tar.exe' : 'unzip', process.platform === 'win32' ? ['-xf', archivePath, '-C', tmp] : ['-q', archivePath, spec.entry, '-d', tmp], { stdio: 'inherit' });
    copyFileSync(path.join(tmp, spec.entry), runtimePath);
    rmSync(tmp, { recursive: true, force: true });
  } else {
    execFileSync('tar', ['-xJf', archivePath, '-C', extractDir, '--strip-components=2', spec.entry], { stdio: 'inherit' });
  }
}

// 3. Generate the SEA preparation blob. Code cache is off so the blob works on another OS.
const blob = path.join(buildDir, 'sea-prep.blob');
const config = path.join(buildDir, 'sea-config.json');
writeFileSync(config, JSON.stringify({ main: path.join(root, 'desktop', 'launcher.cjs'), output: blob, disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false, assets }, null, 2));
execFileSync(process.execPath, ['--experimental-sea-config', config], { stdio: 'inherit' });

// 4. Copy the runtime and inject the blob.
const out = path.join(distDir, spec.out);
rmSync(out, { force: true });
copyFileSync(runtimePath, out);
if (target === 'win-x64' && process.platform === 'win32') {
  // The official binary is Authenticode-signed; injecting invalidates that signature. Remove it when signtool is available.
  try {
    execFileSync('signtool', ['remove', '/s', out], { stdio: 'ignore' });
  } catch {
    /* optional */
  }
}
execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--yes', 'postject@1.0.0-alpha.6', out, 'NODE_SEA_BLOB', blob, '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2', '--overwrite'], { stdio: 'inherit', shell: process.platform === 'win32' });
if (!out.endsWith('.exe')) chmodSync(out, 0o755);
console.log(`Built ${path.relative(root, out)} (${(statSync(out).size / 1048576).toFixed(1)} MB)`);
