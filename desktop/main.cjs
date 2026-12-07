// COS Study desktop app (Electron main process).
// Loads the same UI as the web version from a private app:// scheme — no local server, no browser.
'use strict';
const { app, BrowserWindow, Menu, nativeTheme, net, protocol, shell, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'app://cos-study';
const START_URL = `${ORIGIN}/index.html`;
const BG = { light: '#f5f6fa', dark: '#0f131c' };

// A standard, secure scheme gives the UI a stable origin, so ES modules load and
// localStorage (lesson progress, quiz scores, theme) persists between launches.
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// Tests point the app at a throwaway profile.
if (process.env.COS_STUDY_USER_DATA) app.setPath('userData', process.env.COS_STUDY_USER_DATA);

// COS_STUDY_DEBUG=1 prints lifecycle events, for diagnosing start-up problems.
const debug = (...args) => process.env.COS_STUDY_DEBUG && console.error('[cos-study]', ...args);
debug('starting', { userData: app.getPath('userData'), argv: process.argv });
app.on('child-process-gone', (_e, d) => debug('child process gone', d));
app.on('will-quit', () => debug('will-quit'));
app.on('before-quit', () => debug('before-quit', new Error('stack').stack));
app.on('window-all-closed', () => debug('window-all-closed'));
app.on('browser-window-created', () => debug('window created'));
process.on('exit', (code) => debug('exit', code));

if (!app.requestSingleInstanceLock()) {
  debug('another instance holds the single-instance lock; quitting');
  app.quit();
}

// ------------------------------------------------------------------ window state
const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');
function loadState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch {
    return { width: 1280, height: 860 };
  }
}
function saveState(win) {
  try {
    const bounds = win.getNormalBounds();
    fs.writeFileSync(stateFile(), JSON.stringify({ ...bounds, maximized: win.isMaximized() }));
  } catch {
    /* not critical */
  }
}

// ------------------------------------------------------------------ app:// handler
function serveApp() {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.resolve(ROOT, rel);
    const allowed = file === path.join(ROOT, 'index.html') || file.startsWith(path.join(ROOT, 'src') + path.sep);
    if (url.host !== 'cos-study' || !allowed) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

// ------------------------------------------------------------------ window
let win = null;
const go = (hash) => win && win.webContents.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`);

function createWindow() {
  const state = loadState();
  win = new BrowserWindow({
    ...state,
    minWidth: 360,
    minHeight: 480,
    title: 'COS Study',
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? BG.dark : BG.light,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  if (state.maximized) win.maximize();
  win.once('ready-to-show', () => (debug('ready-to-show'), win.show()));
  win.on('close', () => debug('window close', new Error('stack').stack));
  win.on('unresponsive', () => debug('window unresponsive'));
  win.webContents.on('did-finish-load', () => debug('did-finish-load', win.webContents.getURL()));
  win.webContents.on('destroyed', () => debug('webContents destroyed'));
  win.webContents.on('console-message', (e) => e.level === 'error' && debug('renderer console error', e.message));
  win.webContents.on('did-fail-load', (_e, code, desc, url) => debug('did-fail-load', code, desc, url));
  win.webContents.on('render-process-gone', (_e, d) => {
    debug('renderer gone', d);
    if (d.reason !== 'clean-exit' && win) win.reload();
  });
  win.on('close', () => saveState(win));
  win.on('closed', () => (win = null));

  // Links that leave the app open in the system browser; nothing else may navigate the window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(ORIGIN)) return;
    event.preventDefault();
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
  });

  // "Export progress" downloads a JSON file: ask where to save it, defaulting to Documents.
  win.webContents.session.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({
      title: 'Export progress',
      defaultPath: path.join(app.getPath('documents'), item.getFilename()),
      filters: [{ name: 'Progress file', extensions: ['json'] }],
    });
  });

  win.loadURL(START_URL);
}

// ------------------------------------------------------------------ menu
function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: '&File', submenu: [isMac ? { role: 'close' } : { role: 'quit', label: 'E&xit' }] },
    {
      label: '&Go',
      submenu: [
        { label: 'Dashboard', accelerator: 'CmdOrCtrl+1', click: () => go('#/') },
        { label: 'Simulator lab', accelerator: 'CmdOrCtrl+2', click: () => go('#/lab') },
        { label: 'Glossary', accelerator: 'CmdOrCtrl+3', click: () => go('#/glossary') },
        { label: 'My progress', accelerator: 'CmdOrCtrl+4', click: () => go('#/progress') },
        { type: 'separator' },
        { label: 'Search lessons', accelerator: 'CmdOrCtrl+F', click: () => win && win.webContents.executeJavaScript("document.getElementById('search-input')?.focus()") },
        { type: 'separator' },
        { label: 'Back', accelerator: isMac ? 'Cmd+[' : 'Alt+Left', click: () => win && win.webContents.navigationHistory.goBack() },
        { label: 'Forward', accelerator: isMac ? 'Cmd+]' : 'Alt+Right', click: () => win && win.webContents.navigationHistory.goForward() },
      ],
    },
    {
      label: '&View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }]),
      ],
    },
    {
      label: '&Help',
      submenu: [
        {
          label: 'About COS Study',
          click: () =>
            dialog.showMessageBox(win, {
              type: 'info',
              title: 'About COS Study',
              message: `COS Study ${app.getVersion()}`,
              detail: 'Interactive study tool for Computer Operating Systems (COP 4610): lessons, simulators, quizzes and practice problems.\n\nYour progress is saved on this computer.',
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (!win) createWindow();
});

app.whenReady().then(() => {
  debug('ready');
  serveApp();
  buildMenu();
  createWindow();
});
