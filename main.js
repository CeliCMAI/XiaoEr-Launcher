// XiaoEr Launcher - main process
// Power by NEKOFLY
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const APP_NAME = 'XiaoEr Launcher';
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.nekofly.xiaoer-launcher');

if (!app.requestSingleInstanceLock()) { app.quit(); }

// ---------------------------------------------------------------- sub apps
// To add another XiaoEr tool later, just add one entry here (and an icon in assets/).
// exe: file-name patterns (* wildcard). dirs: default install folders.
const env = process.env;
const PF = env['ProgramFiles'] || 'C:\\Program Files';
const PF86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
const LAD = env['LOCALAPPDATA'] || '';
const APPS = [
  {
    id: 'ssh',
    name: 'XiaoEr SSH ACCESS',
    tag: 'SSH client',
    desc: 'Tabbed SSH and local terminal client with saved, encrypted sessions.',
    icon: 'ssh.png',
    admin: false,
    exe: ['XiaoEr SSH ACCESS.exe', 'XiaoEr-SSH-ACCESS-Portable-*.exe', 'XiaoEr-SSH-ACCESS*.exe'],
    dirs: [path.join(LAD, 'Programs', 'XiaoEr SSH ACCESS'), path.join(PF, 'XiaoEr SSH ACCESS')],
  },
  {
    id: 'usb',
    name: 'XiaoEr USB-Maker',
    tag: 'Windows installer USB',
    desc: 'Make a bootable Windows 10/11 USB from an ISO with local-account setup. Erases the USB drive.',
    icon: 'usb.png',
    admin: true, // needs administrator rights (Windows will show the UAC prompt)
    exe: ['XiaoEr USB-Maker.exe', 'XiaoEr-USB-Maker.exe', 'XiaoErUSBMaker.exe'],
    dirs: [path.join(PF, 'XiaoEr USB-Maker'), path.join(PF86, 'XiaoEr USB-Maker')],
  },
  {
    id: 'healthy',
    name: 'XiaoEr PC & Storage Healthy',
    tag: 'PC and disk health',
    desc: 'Real-time PC and disk health with the Baby Cutie Mood overlay (English / Khmer).',
    icon: 'healthy.png',
    admin: false,
    exe: ['XiaoErHealthy.exe'],
    dirs: [path.join(PF, 'XiaoErHealthy'), path.join(LAD, 'Programs', 'XiaoErHealthy'), path.join(PF86, 'XiaoErHealthy')],
  },
];

// ---------------------------------------------------------------- config
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
function loadCfg() {
  try {
    // strip a UTF-8 byte-order mark: some editors and PowerShell add one, and JSON.parse rejects it
    const text = fs.readFileSync(cfgFile(), 'utf8').replace(/^\uFEFF/, '');
    return Object.assign({ paths: {}, closeOnLaunch: false, favorites: [] }, JSON.parse(text));
  } catch (e) {
    // unreadable config: keep a copy so the next save does not silently overwrite the user's data
    if (fs.existsSync(cfgFile())) {
      try { fs.copyFileSync(cfgFile(), cfgFile() + '.broken-' + Date.now()); } catch { /* ignore */ }
    }
    return { paths: {}, closeOnLaunch: false, favorites: [] };
  }
}
function saveCfg(c) {
  fs.mkdirSync(path.dirname(cfgFile()), { recursive: true });
  fs.writeFileSync(cfgFile(), JSON.stringify(c, null, 2));
}
let cfg = { paths: {}, closeOnLaunch: false };

// ---------------------------------------------------------------- finding apps
const wild = (p) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');

function scanDir(dir, patterns, depth) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  // patterns are in priority order: exact names win over wildcards
  for (const p of patterns) {
    const re = wild(p);
    const hit = entries.find((e) => e.isFile() && re.test(e.name));
    if (hit) return path.join(dir, hit.name);
  }
  if (depth > 0) {
    for (const e of entries) {
      if (e.isDirectory() && e.name !== 'node_modules') {
        const r = scanDir(path.join(dir, e.name), patterns, depth - 1);
        if (r) return r;
      }
    }
  }
  return null;
}

function searchRoots() {
  const roots = [];
  const portableDir = env.PORTABLE_EXECUTABLE_DIR; // set by electron-builder portable exe
  const exeDir = path.dirname(process.execPath);
  if (portableDir) roots.push(path.join(portableDir, 'apps'), portableDir);
  roots.push(path.join(exeDir, 'resources', 'apps'), path.join(exeDir, 'apps'));
  roots.push(path.join(app.getPath('userData'), 'apps'));
  if (!app.isPackaged) roots.push(path.join(__dirname, 'apps'));
  return roots;
}

function locate(def) {
  const saved = cfg.paths[def.id];
  if (saved && fs.existsSync(saved)) return saved;
  for (const r of searchRoots()) {
    const f = scanDir(r, def.exe, 1);
    if (f) return f;
  }
  for (const d of def.dirs) {
    const f = scanDir(d, def.exe, 0);
    if (f) return f;
  }
  return null;
}

// ---------------------------------------------------------------- favorites
// User-pinned apps or shortcuts (.exe / .lnk). Ids are prefixed "fav:" so they never clash with APPS ids.
const favIcons = new Map(); // file path -> icon data URL (or null), read once per path
async function favIcon(p) {
  if (!favIcons.has(p)) {
    try { favIcons.set(p, (await app.getFileIcon(p, { size: 'large' })).toDataURL()); }
    catch { favIcons.set(p, null); }
  }
  return favIcons.get(p);
}
const favOf = (id) => (cfg.favorites || []).find((f) => 'fav:' + f.id === id);

// User-chosen icons, saved as data URLs in config.icons, keyed by card id ("ssh" or "fav:<id>")
const iconOverride = (id) => (cfg.icons || {})[id] || null;

// ---------------------------------------------------------------- home screen layout
// cfg.order: ids in the order the user arranged them. cfg.dock: up to DOCK_MAX ids pinned to the dock.
const DOCK_MAX = 5;
function arrange(items) {
  const order = cfg.order || [];
  const rank = (id) => { const i = order.indexOf(id); return i === -1 ? Infinity : i; };
  return items.map((it, idx) => ({ it, idx }))
    .sort((x, y) => (rank(x.it.id) - rank(y.it.id)) || (x.idx - y.idx))
    .map((x) => x.it);
}

async function snapshot() {
  const builtIn = APPS.map((d) => {
    const p = locate(d);
    const override = iconOverride(d.id);
    return { id: d.id, name: d.name, tag: d.tag, desc: d.desc, icon: d.icon, iconData: override, iconCustom: !!override,
      admin: d.admin, path: p, found: !!p, custom: !!(cfg.paths[d.id] && p === cfg.paths[d.id]),
      hidden: (cfg.hidden || []).includes(d.id) };
  });
  const favs = await Promise.all((cfg.favorites || []).map(async (f) => {
    const found = fs.existsSync(f.path);
    const id = 'fav:' + f.id; const override = iconOverride(id);
    return { id, name: f.name, tag: 'Favorite', desc: f.path, icon: 'icon.png', iconData: override || (found ? await favIcon(f.path) : null), iconCustom: !!override,
      admin: false, path: f.path, found, custom: false, favorite: true };
  }));
  const items = arrange(builtIn.concat(favs));
  const shown = new Set(items.filter((a) => !a.hidden).map((a) => a.id));
  const dock = (cfg.dock || []).filter((id) => shown.has(id)).slice(0, DOCK_MAX);
  return { version: app.getVersion(), closeOnLaunch: cfg.closeOnLaunch, apps: items, dock };
}

// ---------------------------------------------------------------- launching
const psq = (s) => "'" + String(s).replace(/'/g, "''") + "'";

function launch(def, exePath) {
  return new Promise((resolve) => {
    const cwd = path.dirname(exePath);
    try {
      let child;
      if (def.admin) {
        // Ask Windows for elevation (UAC prompt). Plain spawn fails with error 740 for admin-only exes.
        const cmd = `Start-Process -FilePath ${psq(exePath)} -WorkingDirectory ${psq(cwd)} -Verb RunAs`;
        child = spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-Command', cmd],
          { detached: true, stdio: 'ignore', windowsHide: true });
      } else {
        child = spawn(exePath, [], { cwd, detached: true, stdio: 'ignore' });
      }
      let done = false;
      const finish = (r) => { if (!done) { done = true; resolve(r); } };
      child.on('error', (e) => finish({ ok: false, error: e.message }));
      child.unref();
      // spawn errors arrive quickly; if none, treat as started
      setTimeout(() => finish({ ok: true }), 600);
    } catch (e) { resolve({ ok: false, error: e.message }); }
  });
}

// ---------------------------------------------------------------- window
let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 980, height: 720, minWidth: 760, minHeight: 600,
    title: APP_NAME, backgroundColor: '#060d24', show: false,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { cfg = loadCfg(); createWindow(); });
app.on('window-all-closed', () => app.quit());

// ---------------------------------------------------------------- IPC
const byId = (id) => APPS.find((a) => a.id === id);

ipcMain.handle('apps:list', () => snapshot());

ipcMain.handle('apps:launch', async (_e, id) => {
  const f = favOf(id);
  if (f) {
    if (!fs.existsSync(f.path)) return { ok: false, error: 'not-found' };
    const err = await shell.openPath(f.path); // opens .exe and .lnk; empty string means success
    if (err) return { ok: false, error: err };
    if (cfg.closeOnLaunch) setTimeout(() => app.quit(), 400);
    return { ok: true };
  }
  const def = byId(id); if (!def) return { ok: false, error: 'Unknown app' };
  const p = locate(def);
  if (!p) return { ok: false, error: 'not-found' };
  const r = await launch(def, p);
  if (r.ok && cfg.closeOnLaunch) setTimeout(() => app.quit(), 400);
  return r;
});

ipcMain.handle('apps:locate', async (_e, id) => {
  const def = byId(id); if (!def) return snapshot();
  const r = await dialog.showOpenDialog(win, {
    title: `Find ${def.name}`, properties: ['openFile'],
    filters: [{ name: 'Programs', extensions: ['exe'] }],
  });
  if (!r.canceled && r.filePaths[0]) { cfg.paths[id] = r.filePaths[0]; saveCfg(cfg); }
  return snapshot();
});

ipcMain.handle('apps:forget', (_e, id) => { delete cfg.paths[id]; saveCfg(cfg); return snapshot(); });

// Save the home screen order and dock. Unknown ids are dropped; the dock keeps at most DOCK_MAX.
ipcMain.handle('layout:set', (_e, order, dock) => {
  const known = new Set([...APPS.map((a) => a.id), ...(cfg.favorites || []).map((f) => 'fav:' + f.id)]);
  cfg.order = (Array.isArray(order) ? order : []).filter((id) => known.has(id));
  cfg.dock = (Array.isArray(dock) ? dock : []).filter((id) => known.has(id)).slice(0, DOCK_MAX);
  saveCfg(cfg);
  return snapshot();
});

// Hide or show a built-in app card (favorites are removed instead). Stored in config.hidden.
ipcMain.handle('apps:hide', (_e, id, hide) => {
  if (!byId(id)) return snapshot();
  const set = new Set(cfg.hidden || []);
  if (hide) set.add(id); else set.delete(id);
  cfg.hidden = [...set];
  saveCfg(cfg);
  return snapshot();
});

ipcMain.handle('favorites:add', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Add a favorite app', properties: ['openFile'],
    filters: [{ name: 'Apps and shortcuts', extensions: ['exe', 'lnk'] }],
  });
  const p = !r.canceled && r.filePaths[0];
  if (p && !cfg.favorites.some((f) => f.path.toLowerCase() === p.toLowerCase())) {
    cfg.favorites = cfg.favorites.concat({ id: Date.now().toString(36), name: path.basename(p, path.extname(p)), path: p });
    saveCfg(cfg);
  }
  return snapshot();
});

ipcMain.handle('favorites:remove', (_e, id) => {
  cfg.favorites = cfg.favorites.filter((f) => 'fav:' + f.id !== id);
  saveCfg(cfg);
  return snapshot();
});

// ---------------------------------------------------------------- custom icons
const ICON_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp' };
const ICON_MAX_BYTES = 512 * 1024;

ipcMain.handle('icon:change', async (_e, id) => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose an icon', properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'ico', 'webp'] }],
  });
  const p = !r.canceled && r.filePaths[0];
  if (!p) return { state: await snapshot() };
  const mime = ICON_TYPES[path.extname(p).toLowerCase()];
  if (!mime || fs.statSync(p).size > ICON_MAX_BYTES) {
    return { state: await snapshot(), error: 'Pick a PNG, JPG, ICO or WebP image under 512 KB.' };
  }
  cfg.icons = cfg.icons || {};
  cfg.icons[id] = `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
  saveCfg(cfg);
  return { state: await snapshot() };
});

ipcMain.handle('icon:reset', async (_e, id) => {
  if (cfg.icons) { delete cfg.icons[id]; saveCfg(cfg); }
  return snapshot();
});

ipcMain.handle('apps:reveal', (_e, id) => {
  const f = favOf(id);
  const def = byId(id); const p = f ? (fs.existsSync(f.path) && f.path) : (def && locate(def));
  if (p) shell.showItemInFolder(p);
  return !!p;
});

ipcMain.handle('settings:closeOnLaunch', (_e, v) => { cfg.closeOnLaunch = !!v; saveCfg(cfg); return cfg.closeOnLaunch; });
