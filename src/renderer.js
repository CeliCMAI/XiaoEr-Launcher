const grid = document.getElementById('grid');
const dockEl = document.getElementById('dock');
const toast = document.getElementById('toast');
const menu = document.getElementById('ctx');
const DOCK_MAX = 5;
let toastTimer;
let lastKey = ''; // last rendered state, so unchanged lists don't rebuild the screen
let lastState = null;
let showHidden = false; // whether hidden built-in apps are listed (dimmed)

function say(msg, ms = 3200) {
  toast.textContent = msg; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// Placeholder tiles shown while the app list loads
function showSkeleton(count = 6) {
  grid.replaceChildren();
  for (let i = 0; i < count; i++) {
    const t = el('div', 'tile skeleton');
    t.setAttribute('aria-hidden', 'true');
    t.append(el('div', 'sk-icon'), el('div', 'sk-line w70'));
    grid.append(t);
  }
}

async function launchApp(a) {
  if (!a.found) { say("Couldn't open " + a.name + '. Right-click it and choose Locate… to point to its .exe.', 6000); return; }
  const r = await window.xiaoer.launch(a.id);
  if (r.ok) say(a.name + (a.admin ? ' - approve the Windows prompt' : ' is opening'));
  else {
    console.error(r.error);
    say(a.favorite
      ? "Couldn't open " + a.name + '. Its file may have been moved or removed.'
      : "Couldn't open " + a.name + '. Use Locate... to point to its .exe.', 6000);
  }
}

// Save a new home-screen order and dock, then redraw
function saveLayout(order, dock) { return window.xiaoer.layout(order, dock).then(render); }

// Move an app to the dock or the grid. targetId = the tile it is dropped on (null = end of the list).
async function moveItem(dragId, targetId, zone) {
  if (!dragId || !lastState || dragId === targetId) return;
  const allIds = lastState.apps.map((a) => a.id);
  let dock = (lastState.dock || []).filter((id) => id !== dragId);
  let order = allIds.filter((id) => id !== dragId);
  if (zone === 'dock') {
    if (dock.length >= DOCK_MAX) { say('The dock is full (' + DOCK_MAX + ' apps). Remove one first.', 4000); return; }
    const at = targetId ? dock.indexOf(targetId) : -1;
    dock.splice(at === -1 ? dock.length : at, 0, dragId);
  } else {
    const at = targetId ? order.indexOf(targetId) : -1;
    order.splice(at === -1 ? order.length : at, 0, dragId);
  }
  await saveLayout(order, dock);
}

function clearDropMarks() {
  document.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
}

// One app tile: icon (plus a label on the home grid), click to open, right-click for actions, drag to arrange
function makeTile(a, { dock = false, index = 0, reveal = false } = {}) {
  const t = el('div', 'tile' + (dock ? ' dock-tile' : '') + (a.found ? '' : ' not-found') + (a.hidden ? ' is-hidden' : ''));
  t.draggable = true;
  t.title = a.name + (a.found ? '' : ' (not found)');
  const img = el('img', 'app-icon'); img.src = a.iconData || '../assets/' + a.icon; img.alt = '';
  t.append(img);
  if (!dock) t.append(el('div', 'label', a.name));
  if (reveal) { t.classList.add('reveal'); t.style.setProperty('--d', (index * 40) + 'ms'); }

  t.onclick = () => launchApp(a);
  t.oncontextmenu = (e) => { e.preventDefault(); openMenu(a, e.clientX, e.clientY, dock); };
  t.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', a.id);
    e.dataTransfer.effectAllowed = 'move';
    t.classList.add('dragging');
  });
  t.addEventListener('dragend', () => { t.classList.remove('dragging'); clearDropMarks(); });
  t.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move'; t.classList.add('drop-target'); });
  t.addEventListener('dragleave', () => t.classList.remove('drop-target'));
  t.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation(); clearDropMarks();
    moveItem(e.dataTransfer.getData('text/plain'), a.id, dock ? 'dock' : 'grid');
  });
  return t;
}

function render(state, reveal = false) {
  lastKey = JSON.stringify(state);
  lastState = state;
  document.getElementById('ver').textContent = 'v' + state.version;
  document.getElementById('closeOnLaunch').checked = state.closeOnLaunch;

  const hiddenCount = state.apps.filter((a) => a.hidden).length;
  const showBtn = document.getElementById('showHidden');
  showBtn.hidden = hiddenCount === 0;
  showBtn.textContent = showHidden ? 'Hide hidden apps' : 'Show hidden (' + hiddenCount + ')';

  // dock
  const byId = new Map(state.apps.map((a) => [a.id, a]));
  const dockApps = (state.dock || []).map((id) => byId.get(id)).filter(Boolean);
  dockEl.replaceChildren();
  if (!dockApps.length) dockEl.append(el('div', 'dock-empty', 'Drag apps here to pin them to the dock'));
  dockApps.forEach((a, i) => dockEl.append(makeTile(a, { dock: true, index: i, reveal })));

  // home grid: every app that is not in the dock
  grid.replaceChildren();
  const inDock = new Set(state.dock || []);
  const visible = state.apps.filter((a) => (showHidden || !a.hidden) && !inDock.has(a.id));
  if (!visible.length) grid.append(el('p', 'empty', 'No more apps here. Drag apps back from the dock, or add a favorite app.'));
  visible.forEach((a, i) => grid.append(makeTile(a, { index: i, reveal })));
}

// ---------------------------------------------------------------- right-click menu
function closeMenu() { menu.hidden = true; }

function openMenu(a, x, y, inDock) {
  menu.replaceChildren();
  const item = (label, fn, opts = {}) => {
    const b = el('button', 'ctx-item' + (opts.danger ? ' danger' : ''), label);
    b.disabled = !!opts.disabled;
    b.onclick = async () => { closeMenu(); await fn(); };
    menu.append(b);
  };
  const dockFull = (lastState.dock || []).length >= DOCK_MAX;

  if (a.found) item('Open', () => launchApp(a));
  if (inDock) {
    item('Remove from Dock', () => saveLayout(lastState.apps.map((x) => x.id), (lastState.dock || []).filter((id) => id !== a.id)));
  } else {
    item(dockFull ? 'Add to Dock (dock is full)' : 'Add to Dock', () => moveItem(a.id, null, 'dock'), { disabled: dockFull });
  }
  if (a.found) item('Show in folder', () => window.xiaoer.reveal(a.id));
  if (!a.favorite) item('Locate…', async () => render(await window.xiaoer.locate(a.id)));
  item('Change icon', async () => {
    const r = await window.xiaoer.changeIcon(a.id);
    if (r.error) say(r.error, 6000);
    render(r.state);
  });
  if (a.iconCustom) item('Reset icon', async () => render(await window.xiaoer.resetIcon(a.id)));
  if (a.found && a.custom) item('Reset location', async () => render(await window.xiaoer.forget(a.id)));
  if (a.favorite) item('Remove favorite', async () => render(await window.xiaoer.removeFavorite(a.id)), { danger: true });
  else item(a.hidden ? 'Restore' : 'Hide', async () => render(await window.xiaoer.hide(a.id, !a.hidden)));

  menu.hidden = false;
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - h - 8)) + 'px';
}

document.addEventListener('mousedown', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
window.addEventListener('blur', closeMenu);
window.addEventListener('resize', closeMenu);

// Dropping onto the empty part of the grid or dock moves the app to the end
grid.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
grid.addEventListener('drop', (e) => { e.preventDefault(); clearDropMarks(); moveItem(e.dataTransfer.getData('text/plain'), null, 'grid'); });
dockEl.addEventListener('dragover', (e) => { e.preventDefault(); dockEl.classList.add('drop-target'); });
dockEl.addEventListener('dragleave', (e) => { if (!dockEl.contains(e.relatedTarget)) dockEl.classList.remove('drop-target'); });
dockEl.addEventListener('drop', (e) => { e.preventDefault(); clearDropMarks(); moveItem(e.dataTransfer.getData('text/plain'), null, 'dock'); });

document.getElementById('closeOnLaunch').addEventListener('change', (e) => window.xiaoer.closeOnLaunch(e.target.checked));
document.getElementById('addFav').addEventListener('click', async () => render(await window.xiaoer.addFavorite()));
document.getElementById('showHidden').addEventListener('click', () => { showHidden = !showHidden; if (lastState) render(lastState); });
// Pick up newly installed apps, but only redraw when something actually changed
window.addEventListener('focus', async () => {
  if (!lastKey) return; // first load still in progress; it will render the list itself
  const state = await window.xiaoer.list();
  if (JSON.stringify(state) !== lastKey) render(state);
});
showSkeleton();
window.xiaoer.list().then((state) => render(state, true));

// Light / dark mode toggle. The button names the mode it switches to.
const themeBtn = document.getElementById('theme');
function paintThemeButton() {
  const dark = document.documentElement.dataset.theme === 'dark';
  themeBtn.textContent = dark ? 'Light mode' : 'Dark mode';
}
themeBtn.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('xiaoer-theme', next); } catch (e) { /* storage unavailable */ }
  paintThemeButton();
});
paintThemeButton();
