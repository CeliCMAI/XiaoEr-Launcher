const grid = document.getElementById('grid');
const toast = document.getElementById('toast');
let toastTimer;
let lastKey = ''; // last rendered state, so unchanged lists don't rebuild the grid

function say(msg, ms = 3200) {
  toast.textContent = msg; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// Placeholder cards shown while the app list loads (replaced by the real cards)
function showSkeleton(count = 4) {
  grid.replaceChildren();
  for (let i = 0; i < count; i++) {
    const card = el('section', 'card skeleton');
    card.setAttribute('aria-hidden', 'true');
    const top = el('div', 'top');
    top.append(el('div', 'sk-icon'));
    const lines = el('div', 'sk-lines');
    lines.append(el('div', 'sk-line w70'), el('div', 'sk-line w40'));
    top.append(lines);
    card.append(top, el('div', 'sk-line'), el('div', 'sk-line w85'), el('div', 'sk-btn'));
    grid.append(card);
  }
}

// reveal: stagger the cards in (used only for the first load, not on every refresh)
function render(state, reveal = false) {
  lastKey = JSON.stringify(state);
  document.getElementById('ver').textContent = 'v' + state.version;
  document.getElementById('closeOnLaunch').checked = state.closeOnLaunch;
  grid.replaceChildren();
  for (const [i, a] of state.apps.entries()) {
    const card = el('section', 'card' + (a.found ? ' found' : '') + (a.favorite ? ' favorite' : ''));
    if (reveal) { card.classList.add('reveal'); card.style.setProperty('--d', (i * 45) + 'ms'); }

    const top = el('div', 'top');
    const img = el('img'); img.src = a.iconData || '../assets/' + a.icon; img.alt = '';
    const titles = el('div');
    titles.append(el('div', 'name', a.name), el('div', 'tag', a.tag));
    top.append(img, titles);

    const status = el('div', 'status');
    status.append(el('span', 'dot'), el('span', null, a.found ? 'Ready' : 'Not found'));
    if (a.admin) status.append(el('span', 'admin', 'Needs admin'));

    const row = el('div', 'row');
    const go = el('button', 'go', a.found ? 'Open' : 'Not found');
    go.disabled = !a.found;
    go.onclick = async () => {
      go.disabled = true; go.textContent = 'Opening...';
      const r = await window.xiaoer.launch(a.id);
      go.textContent = a.found ? 'Open' : 'Not found'; go.disabled = !a.found;
      if (r.ok) say(a.name + (a.admin ? ' - approve the Windows prompt' : ' is opening'));
      else {
        console.error(r.error);
        say(a.favorite
          ? "Couldn't open " + a.name + '. Its file may have been moved or removed.'
          : "Couldn't open " + a.name + '. Use Locate... to point to its .exe.', 6000);
      }
    };
    row.append(go);
    if (!a.favorite) {
      const find = el('button', 'sec', 'Locate...');
      find.title = 'Pick the .exe of ' + a.name;
      find.onclick = async () => { render(await window.xiaoer.locate(a.id)); };
      row.append(find);
    }

    card.append(top, el('div', 'desc', a.desc), status, row);

    const links = el('div', 'links');
    if (a.found) {
      const show = el('button', 'link', 'Show in folder'); show.onclick = () => window.xiaoer.reveal(a.id);
      links.append(show);
    }
    const chg = el('button', 'link', 'Change icon');
    chg.onclick = async () => {
      const r = await window.xiaoer.changeIcon(a.id);
      if (r.error) say(r.error, 6000);
      render(r.state);
    };
    links.append(chg);
    if (a.iconCustom) {
      const rst = el('button', 'link', 'Reset icon'); rst.onclick = async () => render(await window.xiaoer.resetIcon(a.id));
      links.append(rst);
    }
    if (a.favorite) {
      const rm = el('button', 'link', 'Remove'); rm.onclick = async () => render(await window.xiaoer.removeFavorite(a.id));
      links.append(rm);
    } else if (a.found && a.custom) {
      const rs = el('button', 'link', 'Reset location'); rs.onclick = async () => render(await window.xiaoer.forget(a.id));
      links.append(rs);
    }
    if (links.childElementCount) card.append(links);

    if (!a.found) {
      card.append(el('div', 'hint', a.favorite
        ? 'This file was moved or deleted. Remove the favorite to clean up.'
        : 'Put the .exe in the launcher "apps" folder, or use Locate...'));
    }
    grid.append(card);
  }

}

document.getElementById('closeOnLaunch').addEventListener('change', (e) => window.xiaoer.closeOnLaunch(e.target.checked));
document.getElementById('addFav').addEventListener('click', async () => render(await window.xiaoer.addFavorite()));
// Pick up newly installed apps, but only rebuild the grid when something actually changed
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
