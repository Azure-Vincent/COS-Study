// Makes sure the Electron runtime used by `npm run app` is downloaded and unpacked.
//
// Electron's own first-run installer unpacks its zip with a native Node module that needs the
// Microsoft Visual C++ runtime (VCRUNTIME140.dll) on Windows, and that security policies can block.
// When it fails, `npm run app` stops with "Cannot find native binding". This script does the same
// job without native code: it downloads the same release with Electron's downloader (checked
// against Electron's published SHA-256 sums) and unpacks it with the operating system's own tool.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const electronDir = path.dirname(require.resolve('electron/package.json'));
const { version } = require('electron/package.json');
const platform = process.env.ELECTRON_INSTALL_PLATFORM || process.env.npm_config_platform || process.platform;
const arch = process.env.ELECTRON_INSTALL_ARCH || process.env.npm_config_arch || process.arch;
const exeName = { win32: 'electron.exe', darwin: 'Electron.app/Contents/MacOS/Electron', linux: 'electron' }[platform];
if (!exeName) throw new Error(`The desktop app has no Electron build for ${platform}.`);

const distDir = path.join(electronDir, 'dist');
const pathFile = path.join(electronDir, 'path.txt');

function installed() {
  try {
    return (
      readFileSync(path.join(distDir, 'version'), 'utf8').trim().replace(/^v/, '') === version &&
      readFileSync(pathFile, 'utf8') === exeName &&
      existsSync(path.join(distDir, exeName))
    );
  } catch {
    return false;
  }
}

function unzip(zip, dest) {
  const attempts = [];
  if (process.platform === 'win32') {
    // Windows 10 (1803+) and 11 ship bsdtar, which reads zip files. Use it by full path so a
    // GNU tar from Git for Windows, which cannot read zip files, is not picked up instead.
    attempts.push([path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', dest]]);
    attempts.push(['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`]]);
  } else if (process.platform === 'darwin') {
    attempts.push(['ditto', ['-x', '-k', zip, dest]]); // keeps the app bundle's symlinks and signatures intact
  } else {
    attempts.push(['unzip', ['-q', '-o', zip, '-d', dest]]);
    attempts.push(['bsdtar', ['-xf', zip, '-C', dest]]);
  }
  const errors = [];
  for (const [cmd, args] of attempts) {
    try {
      execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      return;
    } catch (err) {
      errors.push(`${path.basename(cmd)}: ${String(err.stderr || err.message).trim().split('\n')[0]}`);
    }
  }
  throw new Error(`Could not unpack ${path.basename(zip)} (${errors.join('; ')}).`);
}

if (installed()) process.exit(0);

console.log(`Setting up Electron ${version} for ${platform}-${arch} (first run only)…`);
const getUrl = pathToFileURL(createRequire(path.join(electronDir, 'package.json')).resolve('@electron/get'));
const { downloadArtifact } = await import(getUrl.href);
const zip = await downloadArtifact({
  version,
  artifactName: 'electron',
  platform,
  arch,
  checksums: require('electron/checksums.json'),
  cacheRoot: process.env.electron_config_cache,
});

rmSync(distDir, { recursive: true, force: true });
rmSync(pathFile, { force: true });
mkdirSync(distDir, { recursive: true });
unzip(zip, distDir);
const typeDefs = path.join(distDir, 'electron.d.ts');
if (existsSync(typeDefs)) renameSync(typeDefs, path.join(electronDir, 'electron.d.ts'));
writeFileSync(pathFile, exeName);
if (!installed()) throw new Error(`Electron was unpacked, but ${exeName} is missing from ${distDir}.`);
console.log('Electron is ready.');
