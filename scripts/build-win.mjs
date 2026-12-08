// Builds the Windows installer (NSIS) and portable app: `npm run dist:win`.
//
// On Windows this is a plain electron-builder run. On Linux and macOS, electron-builder normally runs
// an intermediate installer under Wine to produce the uninstaller. Instead, this script has it read
// the uninstaller straight out of that installer with its built-in UninstallerReader (pure JavaScript,
// the path electron-builder already uses on recent macOS), so no Wine is needed.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { build, Platform, Arch } = require('electron-builder');

if (process.platform !== 'win32') {
  const macosVersion = require('app-builder-lib/out/util/macosVersion');
  macosVersion.isMacOsCatalina = () => true;
}

const artifacts = await build({
  targets: Platform.WINDOWS.createTarget(['nsis', 'portable'], Arch.x64),
  publish: 'never',
});
for (const file of artifacts) if (file.endsWith('.exe')) console.log(`Built ${file}`);
