'use strict';
const $ = (s, node = document) => node.querySelector(s),
  $$ = (s, node = document) => [...node.querySelectorAll(s)];
const root = $('#root'),
  panel = $('#panel'),
  note = $('#notice');
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const fmt = (v, d = 0) =>
  v === null || v === '' || v === undefined || !Number.isFinite(+v)
    ? '—'
    : (+v).toLocaleString('en-US', { maximumFractionDigits: d });
const sig = (v) => (Number.isFinite(v) ? v.toLocaleString('en-US', { maximumSignificantDigits: 5 }) : '—');
const date = (s, year = false) =>
  s
    ? new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: year ? 'numeric' : undefined,
        timeZone: 'UTC',
      })
    : '—';
const today = () => new Date().toISOString().slice(0, 10);
const addDay = (s, n) => new Date(Date.parse(s) + 864e5 * n).toISOString().slice(0, 10);
const cut = (r) => (+r.oil + +r.water > 0 ? (100 * r.water) / (+r.oil + +r.water) : null);
const obj = (f) => Object.fromEntries(new FormData(f));
const paths = {
  twin: 'M3 4h18v16H3zM3 12h4l2-5 4 10 2-5h6',
  network: 'M4 4h5v5H4zM15 15h5v5h-5zM15 4h5v5h-5zM9 6h6M7 9v8h8',
  geomodel: 'M2 7l10-5 10 5-10 5zM2 7v10l10 5 10-5V7M12 12v10M2 12l10 5 10-5',
  intelligence: 'M3 20V4m0 16h18M6 16l4-5 4 2 6-8m-5 1 5-1 0 5',
  administration: 'M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6',
  assets: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  logs: 'M3 3h18v18H3zM8 3v18m6-18-3 5 6 4-5 4 4 5M3 8h5M3 13h5M3 18h5',
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  wells: 'M4 21h16M6 21l5-18h2l5 18M7 15h10M8 9h8M8 15l8 5M16 15l-8 5M8 5h8',
  production: 'M3 20h18M6 16V9m6 7V4m6 12v-5',
  pvt: 'M9 3h6M10 3v7L4 19q-.6 2 2 2h12q2.6 0 2-2l-6-9V3M8 14h8',
  nodal: 'M3 3v18h18M6 6q11 2 14 12M6 17q4-11 14-11',
  vlp: 'M5 20V4m14 16V4M12 18V6M8 10l4-4 4 4',
  horizontal: 'M3 6v12M21 6v12M3 8h18M3 16h18M8 12h8m-2-2 2 2-2 2',
  lift: 'M3 17l9-8 9 8M3 11l9-8 9 8M12 10v11',
  decline: 'M3 3v18h18M6 6q3 11 14 11',
  volumetrics: 'm12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  cases: 'M3 5h7l2 2h9v13H3zM3 10h18',
  papers: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  documentation: 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h5',
  audit: 'M4 7V3m0 4h4M4 7a9 9 0 1 1-1 9M12 7v6l4 2',
  users:
    'M16 21v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 3q6 3 0 7m0 4q5 1 5 7',
  down: 'm6 9 6 6 6-6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  search: 'M17 17l5 5M18 10a8 8 0 1 0-16 0 8 8 0 1 0 16 0',
  calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',
  oil: 'M12 2Q9 7 6 11a7 7 0 1 0 12 0Q15 7 12 2zM8 15q.5 3 3 3',
  gas: 'M12 2c2 5-2 7-2 10-2 0-3-2-3-4-7 10 1 14 5 14 10 0 10-11 0-20ZM10 21q-2-3 2-7 4 4 2 7',
  water: 'M2 7q3-3 6 0t6 0 7 0M2 12q3-3 6 0t6 0 7 0M2 17q3-3 6 0t6 0 7 0',
  wc: 'M19 5 5 19M10 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  menu: 'M3 6h18M3 12h18M3 18h18',
  edit: 'm4 16 12-12q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  upload: 'M12 15V3M7 8l5-5 5 5M4 16v5h16v-5',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  logout: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  pin: 'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  run: 'M7 4v16l13-8z',
  external: 'M13 4h7v7m0-7L9 15M9 5H4v15h15v-5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3v.1',
};
function icon(k) {
  return `<svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k] || ''}"/></svg>`;
}
const brand = `<div class="brand"><img src="assets/mark.svg" alt="">StrataField</div>`;
// Keep the working tab open so reading a manual never discards an import or an unsaved case.
const documentationLink = `<a class="button docs-link" href="documentation.php" target="_blank" rel="noopener" aria-label="Documentation (opens in a new tab)">${icon('documentation')}Documentation${icon('external')}</a>`;
const button = (action, label, ic = '', cls = '', id = '') =>
  `<button type="button" class="${cls}" data-act="${action}" data-id="${esc(id)}">${ic ? icon(ic) : ''}${esc(label)}</button>`;
const tool = (a, label, ic, id = '') =>
  `<button type="button" data-act="${a}" data-id="${esc(id)}" title="${esc(label)}" aria-label="${esc(label)}" class="tool">${icon(ic)}</button>`;
const opts = (pairs, selected) =>
  pairs
    .map((v) => {
      const [key, name] = Array.isArray(v) ? v : [v, v];
      return `<option value="${esc(key)}" ${String(key) === String(selected) ? 'selected' : ''}>${esc(name)}</option>`;
    })
    .join('');
const select = (k, title, pairs, val) =>
  `<label>${title}<select name="${k}">${opts(pairs, val)}</select></label>`;
const input = (k, title, v = '', type = 'text', attrs = 'required') =>
  `<label>${esc(title)}<input name="${k}" type="${type}" value="${esc(v)}" ${attrs}></label>`;
const number = (k, title, v = '', attrs = 'required min="0"') =>
  input(k, title, v, 'number', 'step="any" ' + attrs);
const empty = (s) => `<div class="empty">${esc(s)}</div>`;
const table = (head, body) =>
  `<div class="scroll"><table><thead><tr>${head.map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
const colors = { oil: '#079b80', gas: '#e99337', water: '#4689ec', wc: '#8866d4' };
const states = { Producing: '#139e83', 'Shut in': '#eca54c', Workover: '#6387dd', Idle: '#a2aebd' };
const badges = (s) => `<span class="pill" style="--tone:${states[s]}">${esc(s)}</span>`;
let user,
  appVersion,
  schema,
  db,
  page = 'overview',
  timer,
  period = { field: 0, days: 30, end: '' },
  offset = 0,
  wellFilter = '',
  search = '',
  topic = '',
  saved = false,
  result,
  activeWell = '',
  currentCase,
  compare,
  hidden = new Set(),
  requestId = 0;
const canWrite = () => user.role !== 'viewer';
const field = () => db.fields.find((f) => f.id == db.field);
const well = (id) => db.wells.find((w) => w.id == id);
const wellOpts = () => db.wells.map((w) => [w.id, w.name]);
let currentRows = [];
function toast(s) {
  clearTimeout(timer);
  note.textContent = s;
  note.classList.add('on');
  timer = setTimeout(() => note.classList.remove('on'), 4000);
}
function error(e) {
  const box = panel.open ? $('#issue', panel) : $('#issue', root);
  if (box) {
    box.textContent = e.message;
    box.hidden = false;
  } else toast(e.message);
}
function guard(fn) {
  return async (e) => {
    try {
      await fn(e);
    } catch (err) {
      error(err);
    }
  };
}
async function api(action, data = {}) {
  const res = await fetch('api.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-StrataField': '1', 'X-CSRF': user?.csrf || '' },
    body: JSON.stringify({ ...data, action }),
  });
  if (res.status === 401 && action !== 'login') {
    login();
    throw Error('Session expired. Please sign in again.');
  }
  const response = await res.json().catch(() => ({ error: 'Server unavailable. Check your connection.' }));
  if (!res.ok || response.error) throw Error(response.error);
  return response;
}
function login() {
  document.dispatchEvent(new Event('sf:logout'));
  user = null;
  panel.close();
  document.body.className = 'auth';
  db = null;
  ++requestId;
  root.innerHTML = `<main class="authbox">${brand}<h1>Sign in</h1><p>Open your field operations workspace.</p>
    <form>${input('email', 'Email', '', 'email', 'required autocomplete="email"')}${input('password', 'Password', '', 'password', 'required autocomplete="current-password"')}
    <p id="issue" role="alert" hidden></p><button class="primary wide">Sign in</button></form>${documentationLink}</main>`;
  $('form', root).onsubmit = guard(async (e) => {
    e.preventDefault();
    await api('login', obj(e.target));
    await start();
  });
}
async function start() {
  const init = await api('init');
  ({ user, schema, version: appVersion } = init);
  db = null;
  if (init.upgrade) return showUpgrade();
  resetWorkspace();
  document.body.className = '';
  page = 'overview';
  period = { field: 0, days: 30, end: '' };
  await refresh();
}
panel.onclose = () => {
  if (!panel.open) panel.replaceChildren();
};
function modal(title, body, submit, fn) {
  panel.innerHTML = `<div class="line between"><h2>${esc(title)}</h2>${tool('close', 'Close', 'close')}</div>
  <form>${body}<p role="alert" id="issue" hidden></p>${submit ? `<div class="actions">${button('close', 'Cancel')}<button class="primary">${esc(submit)}</button></div>` : ''}</form>`;
  panel.showModal();
  $('form', panel).onsubmit = guard(async (e) => {
    e.preventDefault();
    if (!fn) return;
    const btn = $('button.primary', panel);
    btn.disabled = true;
    try {
      await fn(obj(e.target));
      panel.close();
    } finally {
      btn.disabled = false;
    }
  });
}
async function refresh() {
  db = await api('dashboard', period);
  period.field = db.field;
  await render();
}
const titles = {
  assets: 'Asset hierarchy',
  logs: 'Well logs',
  importProduction: 'Import production',
  importLogs: 'Import well logs',
  overview: 'Field overview',
  wells: 'Well directory',
  production: 'Production log',
  cases: 'Saved cases',
  papers: 'Paper library',
  audit: 'Activity log',
  users: 'Team access',
  administration: 'Administration',
  intelligence: 'Field intelligence',
  twin: 'Digital twin',
  network: 'Surface network',
  geomodel: 'Geomodeling',
};
const title = (p) => schema[p]?.label || titles[p];
const navGroups = () => [
  ['Operations', ['overview', 'assets', 'wells', 'production', 'logs']],
  ['Modeling', ['twin', 'network', 'geomodel', 'intelligence']],
  ['Engineering', ['pvt', 'nodal', 'vlp', 'horizontal', 'lift', 'decline', 'volumetrics', 'cases']],
  ['Workspace', ['papers', ...(user.installer ? ['administration'] : [])]],
];
function navigate(k) {
  if (!discardImport()) return;
  reservoirFilter = '';
  page = k;
  offset = 0;
  wellFilter = '';
  currentCase = compare = result = null;
  activeWell = '';
  panel.close();
  window.scrollTo(0, 0);
  return render();
}
function shell() {
  document.body.classList.remove('opened');
  const parent =
    { importProduction: 'production', importLogs: 'logs', users: 'administration', audit: 'administration' }[
      page
    ] || page;
  const group = navGroups().find((g) => g[1].includes(parent))?.[0] || 'Administration';
  document.title = title(page) + ' · StrataField';
  root.innerHTML = `<aside>${brand}<nav>${navGroups()
    .map(
      ([name, keys]) =>
        `<div class="navtitle">${name}</div>${keys.map((k) => button('nav', k === 'overview' ? 'Overview' : k === 'wells' ? 'Wells' : title(k), k, parent === k ? 'active' : '', k)).join('')}`,
    )
    .join('')}${documentationLink}</nav>
    <div class="account"><button data-act="profile"><span class="avatar">${esc(
      user.name
        .split(' ')
        .map((s) => s[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
    )}</span>
    <span><b>${esc(user.name)}</b><small>${esc(user.role)}</small></span></button>${tool('logout', 'Sign out', 'logout')}</div></aside>
    <div class="veil" data-act="menu"></div><div class="workspace">
    <header>${tool('menu', 'Open navigation', 'menu')}<div class="fieldSelect">${icon('pin')}<select id="field" aria-label="Select field">
    ${opts([...db.fields.map((f) => [f.id, f.name]), ...(canWrite() ? [['new', '+ Add field']] : [])], db.field)} </select>${icon('down')}</div>
    ${field()?.demo ? '<span class="demo">Sample data</span>' : ''}
    <div class="grow"></div><button data-act="search" class="finder">${icon('search')}<span>Find a well or tool</span><kbd>⌘ K</kbd></button>
    ${user.installer ? tool('nav', 'Administration', 'administration', 'administration') : ''}${tool('guide', 'Help and units', 'help')}</header><main id="content" data-group="${group}"></main></div>`;
  $('#field').onchange = guard(async (e) => {
    if (!discardImport()) {
      e.target.value = db.field;
      return;
    }
    if (e.target.value === 'new') {
      e.target.value = db.field;
      return fieldForm();
    }
    resetWorkspace();
    period.field = +e.target.value;
    period.end = '';
    activeWell = '';
    wellFilter = '';
    offset = 0;
    currentCase = compare = result = null;
    await refresh();
  });
}
function heading(actions = '', desc = '') {
  return `<div class="heading"><div><h1>${esc(title(page))}</h1>${desc ? `<p>${esc(desc)}</p>` : ''}</div><div class="line">${actions}</div></div>`;
}
const dateBtn = () => button('dates', date(db.start) + ' – ' + date(db.end, true), 'calendar');
const addBtn = () =>
  canWrite()
    ? button(
        db.wells.length ? 'record' : db.fields.length ? 'well' : 'newfield',
        db.wells.length ? 'Add production' : db.fields.length ? 'Add well' : 'Add field',
        'plus',
        'primary',
      )
    : '';
async function render() {
  const turn = ++requestId;
  if (['users', 'audit', 'administration'].includes(page) && !user.installer) page = 'overview';
  shell();
  const content = $('#content');
  if (
    !field() &&
    ['overview', 'assets', 'wells', 'production', 'logs', 'twin', 'network', 'geomodel'].includes(page)
  ) {
    content.innerHTML =
      heading(addBtn()) +
      empty(
        'No fields yet. ' +
          (canWrite() ? 'Create a field, then add your first well.' : 'Contact your administrator.'),
      );
    return;
  }
  if (page === 'overview') overview();
  else if (page === 'assets') assetPage();
  else if (page === 'logs') await wellLogsPage(turn);
  else if (page === 'importProduction' || page === 'importLogs') {
    if (canWrite() && db.wells.length) return openImport(page === 'importLogs' ? 'logs' : 'production');
    return navigate(page === 'importLogs' ? 'logs' : 'production');
  } else if (page === 'wells') directory();
  else if (page === 'production') await logPage(turn);
  else if (schema[page]) await engineering(turn);
  else if (page === 'cases') cases();
  else if (page === 'papers') await library(turn);
  else if (page === 'twin') await openTwin(turn);
  else if (page === 'geomodel') await openGeomodel(turn);
  else if (page === 'network') await openNetwork(turn);
  else if (page === 'intelligence') await openIntelligence(turn);
  else if (page === 'administration') await openAdministration(turn);
  else if (page === 'users') await users(turn);
  else if (page === 'audit') await audit(turn);
  if (turn === requestId) attachAdvisor();
}

function spark(values, color, key) {
  const clean = values.filter((v) => v !== null);
  if (clean.length < 2) return '';
  const lo = Math.min(...clean),
    range = Math.max(...clean) - lo || 1;
  const points = values.map((v, i) =>
    v === null ? null : [2 + (i * 85) / (values.length - 1), 30 - ((v - lo) * 25) / range],
  );
  const d = points.map((p, i) => (p ? (points[i - 1] ? 'L' : 'M') + p.join(',') : '')).join(' ');
  return `<svg class="spark" viewBox="0 0 90 36" aria-hidden="true"><defs><linearGradient id="sp${key}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".25"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${clean.length === values.length ? `<path d="${d}L87 36H2Z" fill="url(#sp${key})"/>` : ''}<path d="${d}" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;
}
function stat(key, label, unit, rows) {
  const values = rows.map((r) => (!r ? null : key === 'wc' ? cut(r) : +r[key]));
  const v = values.at(-1),
    prev = values.at(-2),
    delta = v != null && prev != null && prev !== 0 ? 100 * (v / prev - 1) : null;
  return `<div class="card stat" style="--tone:${colors[key]}"><div class="line"><i>${icon(key)}</i>${label}</div>
   <div class="value">${fmt(v, key === 'wc' ? 1 : 0)} <small>${unit}</small></div>
   <div class="delta">${delta === null ? 'No daily comparison' : `<b class="${delta < 0 ? 'fall' : ''}">${delta > 0 ? '↗' : delta < 0 ? '↘' : ''} ${fmt(Math.abs(delta), 1)}%</b> vs prior day`}</div>${spark(values.slice(-18), colors[key], key)}</div>`;
}
function roundMax(v) {
  if (v <= 0) return 1;
  const scale = 10 ** Math.floor(Math.log10(v));
  return (Math.ceil((v / scale) * 2) / 2) * scale;
}
function chart(
  el,
  series,
  {
    dates = [],
    zero = true,
    xLabel = '',
    yLabel = '',
    rightLabel = '',
    marker = null,
    markerUnits = ['STB/d', 'psia'],
  } = {},
) {
  const width = Math.max(320, el.clientWidth || 650),
    height = el.clientHeight || 250;
  const left = width < 500 ? 48 : 60,
    right = rightLabel ? 52 : 22,
    top = 26,
    bottom = xLabel ? 46 : 32;
  const w = width - left - right,
    h = height - top - bottom;
  const usable = series.flatMap((s) =>
    s.points.filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1])),
  );
  if (!usable.length) {
    el.innerHTML = empty('No plottable values in this range.');
    return;
  }
  const xs = usable.map((p) => p[0]),
    minX = dates.length ? 0 : Math.min(...xs),
    maxX = dates.length ? dates.length - 1 : Math.max(...xs);
  const x = (v) => left + (maxX === minX ? 0.5 : (v - minX) / (maxX - minX)) * w;
  const axis = (secondary) => {
    const a = series
      .filter((s) => !!s.right === secondary)
      .flatMap((s) => s.points.map((p) => p?.[1]).filter(Number.isFinite));
    const lo = a.length ? Math.min(...a) : 0,
      hi = a.length ? Math.max(...a) : 1;
    const low = zero ? Math.min(lo, 0) : lo,
      high = zero ? roundMax(hi) : hi;
    return [low, high === low ? low + 1 : high];
  };
  const [yl, yh] = axis(false),
    [rl, rh] = axis(true);
  const y = (v, r) => top + h * (1 - (r ? (v - rl) / (rh - rl) : (v - yl) / (yh - yl)));
  const tick = (v) =>
    Math.abs(v) >= 1e6
      ? fmt(v / 1e6, 1) + 'M'
      : Math.abs(v) >= 1000
        ? fmt(v / 1000, 2) + 'k'
        : Math.abs(v) < 1
          ? fmt(v, 4)
          : fmt(v, 2);
  let svg = `<text x="${left}" y="12">${esc(yLabel)}</text><text x="${left + w}" y="12" text-anchor="end">${esc(rightLabel)}</text>`;
  for (let i = 0; i <= 4; i++) {
    const py = top + h * (1 - i / 4);
    svg += `<path d="M${left} ${py}h${w}" stroke="#dfe6ee" stroke-dasharray="${i ? '3 4' : '0'}"/><text x="${left - 10}" y="${py + 4}" text-anchor="end">${tick(yl + ((yh - yl) * i) / 4)}</text>`;
    if (rightLabel) svg += `<text x="${left + w + 9}" y="${py + 4}">${tick(rl + ((rh - rl) * i) / 4)}</text>`;
  }
  const n = Math.min(dates.length ? dates.length - 1 : 6, Math.max(2, Math.floor(w / 85)));
  for (let i = 0; i <= n; i++) {
    let v = minX + ((maxX - minX) * i) / (n || 1);
    if (dates.length) v = Math.round(v);
    svg += `<text x="${x(v)}" y="${top + h + 22}" text-anchor="${i === n && !rightLabel ? 'end' : 'middle'}">${dates.length ? date(dates[v], dates.length > 365) : tick(v)}</text>`;
  }
  if (xLabel) svg += `<text x="${left + w / 2}" y="${height - 1}" text-anchor="middle">${esc(xLabel)}</text>`;
  series.forEach((s, i) => {
    const points = s.points.map((p) => (p && p.every(Number.isFinite) ? [x(p[0]), y(p[1], s.right)] : null));
    const d = points.map((p, j) => (p ? (points[j - 1] ? 'L' : 'M') + p.join(',') : '')).join(' ');
    if (s.area && points.every(Boolean) && points.length > 1) {
      const id = 'g' + el.id + i;
      svg += `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${s.color}" stop-opacity=".15"/><stop offset="1" stop-color="${s.color}" stop-opacity=".01"/></linearGradient></defs><path d="${d} L${points.at(-1)[0]} ${top + h} H${points[0][0]}Z" fill="url(#${id})"/>`;
    }
    svg += `<path d="${d}" stroke="${s.color}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    points.forEach((p, j) => {
      if (p && ((!points[j - 1] && !points[j + 1]) || j === points.length - 1))
        svg += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${s.color}" stroke="white" stroke-width="1.5"/>`;
    });
  });
  if (marker && marker.every(Number.isFinite)) {
    const [mx, my] = [x(marker[0]), y(marker[1], false)];
    svg += `<path d="M${left} ${my}H${mx}V${top + h}" stroke="#986429" stroke-dasharray="4 3" fill="none"/><circle cx="${mx}" cy="${my}" r="5.5" fill="#de942f" stroke="white" stroke-width="2"><title>Operating point · ${sig(marker[0])} ${esc(markerUnits[0])} · ${sig(marker[1])} ${esc(markerUnits[1])}</title></circle>`;
  }
  el.innerHTML = `<svg width="100%" height="100%" viewBox="0 0 ${width} ${height}">${svg}<path class="cross" stroke="#8696ab" stroke-dasharray="3 3"/></svg><div class="tip" hidden></div>`;
  const tip = $('.tip', el),
    cross = $('.cross', el);
  el.onpointermove = (e) => {
    const px = Math.min(left + w, Math.max(left, e.clientX - el.getBoundingClientRect().left));
    const target = minX + ((px - left) / w) * (maxX - minX);
    const near = dates.length
      ? Math.round(target)
      : xs.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
    cross.setAttribute('d', `M${x(near)} ${top}v${h}`);
    tip.innerHTML =
      `<strong>${dates.length ? date(dates[near], true) : esc(xLabel) + ' · ' + sig(near)}</strong>` +
      series
        .map((s) => {
          const p = s.points.find((p) => p && Math.abs(p[0] - near) < 1e-7);
          return p ? `<div>${esc(s.label)} &nbsp; ${sig(p[1])} ${esc(s.unit || '')}</div>` : '';
        })
        .join('');
    tip.hidden = false;
    tip.style.left =
      Math.min(width - tip.offsetWidth - 2, Math.max(0, px + (px > w / 2 ? -tip.offsetWidth - 12 : 12))) +
      'px';
  };
  el.onpointerleave = () => {
    tip.hidden = true;
    cross.removeAttribute('d');
  };
}
function statusCard() {
  let start = 0;
  const counts = Object.entries(states)
    .map(([s, color]) => ({ s, color, n: db.wells.filter((w) => w.status === s).length }))
    .filter((v) => v.n);
  return `<section class="card status"><div class="cap"><h2>Well status</h2>${tool('nav', 'Manage wells', 'arrow', 'wells')}</div>
  <div class="ring"><svg viewBox="0 0 120 120">${counts
    .map(({ color, n }) => {
      let span = (n / db.wells.length) * 100;
      const mark = `<circle r="49" cx="60" cy="60" pathLength="100" stroke-width="13" fill="none" stroke="${color}" stroke-dasharray="${Math.max(0.2, span - (counts.length === 1 ? 0 : 1))} 100" stroke-dashoffset="-${start}" transform="rotate(-90 60 60)"/>`;
      start += span;
      return mark;
    })
    .join('')}</svg><div><b>${db.wells.length}</b><small>Total wells</small></div></div>
  <div class="counts">${counts.map(({ s, color, n }) => `<div class="line"><i class="dot" style="background:${color}"></i>${s}<b>${n}</b><small>${fmt((n * 100) / db.wells.length)}%</small></div>`).join('')}</div></section>`;
}
function overview() {
  const dates = Array.from({ length: db.days }, (_, i) => addDay(db.start, i));
  const lookup = new Map(db.series.map((r) => [r.day, r])),
    rows = dates.map((d) => lookup.get(d)),
    last = rows.at(-1);
  const metrics = [
    ['oil', 'Oil production', 'STB/d'],
    ['gas', 'Gas production', 'Mscf/d'],
    ['water', 'Water production', 'bbl/d'],
    ['wc', 'Water cut', '%'],
  ];
  $('#content').innerHTML =
    heading(dateBtn() + addBtn()) +
    (!db.wells.length
      ? empty('Add a well to begin recording production.')
      : `
    <div class="stats">${metrics.map((v) => stat(...v, rows)).join('')}</div>
    ${last?.reports !== db.wells.length ? `<div class="warning">${last?.reports || 0} of ${db.wells.length} wells reported on ${date(db.end, true)}. Missing volumes are excluded.</div>` : ''}
    <div class="dashgrid"><section class="card history">
      <div class="cap"><h2>Production history</h2><div class="segment">${[7, 30, 90, 365].map((d) => button('days', d === 365 ? '1Y' : d + 'D', '', d === db.days ? 'sel' : '', d)).join('')}</div></div>
      <div class="legend">${metrics
        .slice(0, 3)
        .map(
          ([key, name]) =>
            `<button class="${hidden.has(key) ? 'muted' : ''}" data-act="series" data-id="${key}"><i class="dot" style="background:${colors[key]}"></i>${name.split(' ')[0]}</button>`,
        )
        .join('')}</div>
      <div class="chart" id="history"></div></section>${statusCard()}</div>
    <section class="card"><div class="cap"><h2>Well performance</h2>${button('nav', 'View all wells', 'arrow', 'link reverse', 'wells')}</div>${wellTable([...db.wells].sort((a, b) => +b.oil - +a.oil).slice(0, 6), false)}</section>`);
  if (!db.wells.length) return;
  const series = metrics
    .slice(0, 3)
    .filter(([key]) => !hidden.has(key))
    .map(([key, name, unit]) => ({
      label: name.split(' ')[0],
      unit,
      color: colors[key],
      area: key !== 'gas',
      right: key === 'gas',
      points: rows.map((r, i) => [i, r ? +r[key] : null]),
    }));
  const el = $('#history');
  const draw = () =>
    chart(el, series, {
      dates,
      yLabel: series.some((s) => s.unit !== 'Mscf/d') ? 'bbl/d' : 'Mscf/d',
      rightLabel: series.some((s) => s.right) ? 'Mscf/d' : '',
    });
  if (series.length === 1 && series[0].right) series[0].right = false;
  if (!series.length) el.innerHTML = empty('Select a fluid to see production.');
  else {
    draw();
    el.redraw = draw;
  }
}
let resizeTimer;
window.onresize = () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => $$('.chart').forEach((el) => el.redraw?.()), 100);
};
function wellTable(rows, editing = true) {
  if (!rows.length) return empty('No matching wells.');
  return table(
    [
      'Well',
      'Reservoir',
      'Status',
      'Lift method',
      'Last report',
      'Oil · STB/d',
      'Gas · Mscf/d',
      'Water · bbl/d',
      'Water cut',
      '',
    ],
    rows
      .map(
        (w) => `<tr>
    <td>${button('detail', w.name, '', 'link wellname', w.id)}</td><td>${esc(w.reservoir)}</td><td>${badges(w.status)}</td><td>${esc(w.lift)}</td><td>${date(w.day, true)}</td>
    <td>${fmt(w.oil, 1)}</td><td>${fmt(w.gas, 1)}</td><td>${fmt(w.water, 1)}</td><td>${cut(w) === null ? '—' : fmt(cut(w), 1) + '%'}</td><td>${editing && canWrite() ? tool('well', 'Edit well', 'edit', w.id) : tool('detail', 'Well details', 'arrow', w.id)}</td></tr>`,
      )
      .join(''),
  );
}
function directory() {
  $('#content').innerHTML =
    heading(
      canWrite()
        ? button('newfield', 'Add field', 'plus') + button('well', 'Add well', 'plus', 'primary')
        : ' ',
      field().basin + ' · Latest reports through ' + date(db.end, true),
    ) +
    `<section class="card"><div class="cap"><h2>${db.wells.length} wells</h2><input class="small" type="search" placeholder="Well, reservoir, status or lift" aria-label="Filter wells" id="filter"></div><div id="list">${wellTable(db.wells)}</div></section>`;
  $('#filter').oninput = (e) =>
    ($('#list').innerHTML = wellTable(
      db.wells.filter((w) =>
        (w.name + ' ' + w.status + ' ' + w.reservoir + ' ' + w.lift)
          .toLowerCase()
          .includes(e.target.value.toLowerCase()),
      ),
    ));
}

function wellForm(id) {
  const w = well(id) || {};
  const fields = [
    ['tvd', 'True vertical depth · ft'],
    ['md', 'Measured depth · ft'],
    ['tubing_id', 'Tubing ID · in'],
    ['pr', 'Reservoir pressure · psia'],
    ['pi', 'Liquid PI · STB/d/psi'],
    ['temp_f', 'Temperature · °F'],
    ['api', 'Oil gravity · °API'],
    ['gas_sg', 'Gas gravity · air = 1'],
    ['rsb', 'Solution GOR at Pb · scf/STB'],
  ];
  modal(
    w.id ? 'Edit well' : 'Add well',
    `<p>${esc(field().name)} · Enter measured values or documented estimates.</p>${input('name', 'Well name', w.name)}${assetInput(
      'reservoir',
      'Primary reservoir',
      w.reservoir,
      db.reservoirs.map((r) => r.name),
    )}<div class="pair">${select('status', 'Current status', Object.keys(states), w.status)}${select('lift', 'Lift method', ['Natural flow', 'ESP', 'Gas lift', 'Rod pump', 'PCP', 'Other'], w.lift)}${fields.map(([k, t]) => number(k, t, w[k])).join('')}</div>`,
    'Save well',
    async (d) => {
      await api('well', { ...d, field_id: db.field, id: w.id, version: w.version });
      await refresh();
      toast('Well saved');
    },
  );
}
function detail(id) {
  const w = well(id);
  modal(
    w.name,
    `<p>${esc(field().name)} · ${esc(w.lift)} · ${esc(w.status)}</p><div class="pairs">${[
      ['TVD / MD', fmt(w.tvd) + ' / ' + fmt(w.md) + ' ft'],
      ['Tubing ID', fmt(w.tubing_id, 4) + ' in'],
      ['Reservoir pressure', fmt(w.pr) + ' psia'],
      ['Productivity', fmt(w.pi, 4) + ' STB/d/psi'],
      ['Oil gravity', fmt(w.api, 2) + ' °API'],
      ['Latest report', date(w.day, true)],
      ['Oil', fmt(w.oil, 2) + ' STB/d'],
      ['Water cut', fmt(cut(w), 1) + '%'],
    ]
      .map(([k, v]) => `<div>${k}<b>${v}</b></div>`)
      .join('')}</div>
  <div class="line wrap">${button('wellLog', 'Production log', 'production', '', id)}${button('openLogs', 'Well logs', 'logs', '', id)}${button('analyze', 'Nodal analysis', 'nodal', 'primary', id)}${canWrite() ? button('well', 'Edit well', 'edit', '', id) : ''}</div>`,
  );
}
function record(id) {
  const r = currentRows.find((r) => r.id == id) || {};
  modal(
    r.id ? 'Correct production' : 'Add production',
    `<p>Daily stock-tank volumes for ${esc(field().name)}. Gas is in thousands of standard cubic feet.</p>
  <div class="pair">${select('well_id', 'Well', wellOpts(), r.well_id || wellFilter)}${input('day', 'Report date', r.day || today(), 'date')}
  ${number('oil', 'Oil · STB', r.oil)}${number('gas', 'Gas · Mscf', r.gas)}${number('water', 'Water · bbl', r.water)}
  ${number('hours', 'Producing hours', r.hours ?? 24, 'min="0" max="24" required')}${number('whp', 'Wellhead pressure · psia', r.whp, 'min="0.001"')}</div>
  ${input('notes', 'Notes', r.notes, 'text', 'maxlength="500"')}`,
    'Save production',
    async (d) => {
      await api('record', { ...d, id: r.id, version: r.version });
      if (d.day > db.end || d.day < db.start) period.end = d.day;
      offset = 0;
      if (wellFilter) wellFilter = d.well_id;
      await refresh();
      toast('Production saved');
    },
  );
}
function pager(count, size = 50) {
  return `<div class="pager"><span>${count ? fmt(offset + 1) + '–' + fmt(Math.min(offset + size, count)) + ' of ' : ''}${fmt(count)} records</span><div class="line">${offset ? button('offset', 'Previous', '', '', offset - size) : ''}${offset + size < count ? button('offset', 'Next', 'arrow', 'reverse', offset + size) : ''}</div></div>`;
}
function csv(name, rows, keys) {
  if (!rows.length) return toast('No data to export');
  const cell = (v) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^\s*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const data = [keys, ...rows.map((r) => keys.map((k) => r[k]))]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }));
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function datesForm() {
  modal(
    'Reporting period',
    `<p>Show daily production through the selected date. Well details use the latest report on or before that date.</p><div class="pair">${input('start', 'From', db.start, 'date')}${input('end', 'Through', db.end, 'date')}</div>${button('latest', 'Latest 30 days', 'calendar')}`,
    'Apply dates',
    async (d) => {
      const days = 1 + (Date.parse(d.end) - Date.parse(d.start)) / 864e5;
      if (d.start < '1900-01-01' || d.end > '2099-12-31') throw Error('Choose dates within 1900–2099.');
      if (days < 1 || days > 20000) throw Error('Choose between 1 and 20,000 days.');
      period = { field: db.field, days, end: d.end };
      offset = 0;
      await refresh();
    },
  );
}

function cases() {
  $('#content').innerHTML =
    heading('', 'Saved inputs and results across all fields. Open a snapshot to compare or rerun it.') +
    `<section class="card">${db.cases.length ? table(['Case', 'Calculation', 'Field', 'Well', 'Saved by', 'UTC', ''], db.cases.map((c) => `<tr><td>${button('case', c.name, '', 'link', c.id)}</td><td>${esc(title(c.mode))}</td><td>${esc(c.field || '—')}</td><td>${esc(c.well || '—')}</td><td>${esc(c.author)}</td><td>${esc(c.created_at)}</td><td>${tool('case', 'Open case', 'arrow', c.id)}</td></tr>`).join('')) : empty('Run an engineering calculation and save a case to see it here.')}</section>`;
}
async function library(turn) {
  const data = await api('papers', { q: search, topic, saved, offset });
  if (turn !== requestId) return;
  const n = fmt(data.topics.reduce((a, t) => a + +t.n, 0));
  $('#content').innerHTML =
    heading(
      button('saved', saved ? 'All papers' : 'Bookmarks', 'bookmark', saved ? 'primary' : ''),
      n + ' Crossref citations linked to OnePetro. Partial coverage. Full text may require publisher access.',
    ) +
    `<section class="card"><form id="lookup" class="cap wrap"><input class="grow" name="q" type="search" maxlength="140" value="${esc(search)}" placeholder="Title, author, publication or DOI" aria-label="Search literature">
   <select name="topic" aria-label="Select topic">${opts([['', 'All topics'], ...data.topics.map((t) => [t.topic, t.topic + ' (' + fmt(t.n) + ')'])], topic)}</select><button class="primary">${icon('search')} Search</button></form>
   ${pager(+data.count, 25)}
   ${
     data.rows
       .map(
         (
           r,
         ) => `<article><div class="grow"><small>${esc(r.topic)} &nbsp; · &nbsp; ${esc(r.year)} &nbsp; · &nbsp; ${esc(r.publication)}</small>
     <a href="https://doi.org/${esc(encodeURI(r.doi))}" target="_blank" rel="noopener noreferrer">${esc(r.title)} ${icon('external')}</a>
     <p>${esc(r.authors)}</p><small>${esc(r.doi)}</small></div>
     <button class="tool ${r.saved ? 'marked' : ''}" title="Bookmark paper" aria-label="Bookmark paper" aria-pressed="${!!r.saved}" data-act="bookmark" data-id="${esc(r.doi)}">${icon('bookmark')}</button></article>`,
       )
       .join('') || empty('No matching records. Try another term or topic.')
   }
    ${data.count > 25 ? pager(+data.count, 25) : ''}</section>`;
  const titles = data.rows.map((r) => r.title);
  $$('article', $('#content')).forEach((article, index) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'link sf-related';
    b.textContent = 'Similar on this page';
    b.onclick = () => {
      const ranked = FieldML.related(titles, index);
      const matches = ranked
        .map(
          ({ i, score }) =>
            `<p><a href="https://doi.org/${esc(encodeURI(data.rows[i].doi))}" target="_blank" rel="noopener noreferrer">${esc(titles[i])}</a><br><small>Title similarity · ${fmt(score * 100, 1)}%</small></p>`,
        )
        .join('');
      modal(
        'Related citations',
        `<p>Term-weighted title similarity within these results. These scores do not measure study quality.</p>${matches || empty('No overlapping weighted title terms on this page.')}`,
      );
    };
    $('.grow', article).append(b);
  });
  $('#lookup').onsubmit = guard(async (e) => {
    e.preventDefault();
    const d = obj(e.target);
    topic = d.topic;
    search = d.q;
    offset = 0;
    await render();
  });
  $('#lookup select').onchange = () => $('#lookup').requestSubmit();
}
async function users(turn) {
  const data = await api('users');
  if (turn !== requestId) return;
  $('#content').innerHTML =
    heading(
      button('nav', 'Administration', 'administration', '', 'administration') +
        button('newUser', 'Add user', 'plus', 'primary'),
      'Everyone in this workspace can see all fields and cases.',
    ) +
    `<section class="card">${table(['Name', 'Email', 'Role', 'Access', ''], data.rows.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${u.enabled ? 'Enabled' : 'Disabled'}</td><td>${u.id === user.id ? 'You' : button(u.enabled ? 'disable' : 'enable', u.enabled ? 'Disable' : 'Enable', '', '', u.id)}</td></tr>`).join(''))}</section>`;
}
async function audit(turn) {
  const data = await api('audit', { offset });
  if (turn !== requestId) return;
  currentRows = data.rows;
  $('#content').innerHTML =
    heading(
      button('nav', 'Administration', 'administration', '', 'administration'),
      'Changes to records and workspace access, newest first.',
    ) +
    `<section class="card">${table(['Action', 'Description', 'User', 'UTC', ''], data.rows.map((a) => `<tr><td>${esc(a.action)}</td><td class="notes">${esc(a.summary)}</td><td>${esc(a.name)}</td><td>${esc(a.created_at)}</td><td>${a.changes ? button('change', 'Details', '', 'link', a.id) : ''}</td></tr>`).join(''))}${pager(data.count)}</section>`;
}

function quickFind() {
  modal(
    'Find a well or tool',
    input('query', 'Search', '', 'search', 'autocomplete="off"') + '<div id="matches"></div>',
  );
  const update = () => {
    const s = $('[name=query]', panel).value.toLowerCase();
    const hits = [
      ...db.wells.map((w) => [w.name, 'detail', w.id, 'wells']),
      ...navGroups()
        .flatMap((g) => g[1])
        .map((k) => [title(k), 'nav', k, k]),
      ['Documentation', 'documentation'],
    ]
      .filter((a) => a[0].toLowerCase().includes(s))
      .slice(0, 15);
    $('#matches').innerHTML =
      hits
        .map(([label, a, id, k]) => (a === 'documentation' ? documentationLink : button(a, label, k, 'link', id)))
        .join('') || empty('No matches.');
  };
  $('[name=query]', panel).oninput = update;
  update();
  $('form', panel).onsubmit = (e) => {
    e.preventDefault();
    $('#matches button, #matches a')?.click();
  };
}
document.addEventListener('keydown', (e) => {
  if (user && db && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !panel.open) {
    e.preventDefault();
    quickFind();
  }
});
document.addEventListener(
  'click',
  guard(async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const { act, id } = el.dataset;
    switch (act) {
      case 'close':
        return panel.close();
      case 'nav':
        return navigate(id);
      case 'menu':
        return document.body.classList.toggle('opened');
      case 'logout':
        if (!discardImport()) return;
        await api('logout');
        return login();
      case 'profile':
        return modal(
          'Change password',
          `<p>${esc(user.email)}</p>` +
            input('old', 'Current password', '', 'password', 'required autocomplete="current-password"') +
            input(
              'password',
              'New password · 12–72 bytes',
              '',
              'password',
              'required autocomplete="new-password" minlength="12"',
            ),
          'Update password',
          async (d) => {
            await api('password', d);
            toast('Password changed');
          },
        );
      case 'search':
        return quickFind();
      case 'guide':
        return modal(
          appVersion ? 'StrataField ' + appVersion : 'StrataField',
          `<h3>Production records</h3><p>Each well has one report per calendar day. Enter oil in STB, water in bbl, gas in Mscf (1,000 scf) and time on stream in hours. The overview compares the last day with the day before. Missing reports stay blank.</p>
      <h3>Engineering cases</h3><p>Choose field or metric units in each module. Pressures are absolute. Expand the equations for the method, variables and assumptions. Well inputs use the latest report through the selected date. Target rates are scaled to 24 hours on stream. Verify assumptions and remove any recycled lift gas from the measured GOR.</p>
      <p>Save cases to compare alternatives. The engineering guide included with the package details the models and limitations.</p>
      <div class="line wrap">${documentationLink}${button('nav', 'Browse papers', 'papers', 'primary', 'papers')}</div>`,
        );
      case 'editField':
        return fieldForm(field());
      case 'addReservoir':
        return reservoirForm();
      case 'openLogs':
        if (!discardImport()) return;
        window.logContext = { well_id: +id, log_name: '' };
        panel.close();
        page = 'logs';
        offset = 0;
        return render();
      case 'newfield':
        return fieldForm();
      case 'well':
        return wellForm(id);
      case 'detail':
        return detail(id);
      case 'record':
        return record(id);
      case 'wellLog':
        if (!discardImport()) return;
        reservoirFilter = '';
        page = 'production';
        offset = 0;
        wellFilter = id;
        panel.close();
        return render();
      case 'analyze':
        if (!discardImport()) return;
        page = 'nodal';
        activeWell = id;
        result = currentCase = compare = null;
        panel.close();
        return render();
      case 'dates':
        return datesForm();
      case 'latest':
        period.end = '';
        period.days = 30;
        offset = 0;
        panel.close();
        return refresh();
      case 'days':
        period.days = +id;
        return refresh();
      case 'series':
        hidden.has(id) ? hidden.delete(id) : hidden.add(id);
        return overview();
      case 'offset':
        offset = +id;
        window.scrollTo(0, 0);
        return render();
      case 'import':
        return navigate('importProduction');
      case 'export':
        return exportProduction(id || 'csv');
      case 'reset':
        activeWell = '';
        currentCase = compare = result = null;
        return render();
      case 'resultsCsv':
        return exportEngineering();
      case 'saveCase':
        return modal(
          'Save engineering case',
          input(
            'name',
            'Case name',
            title(page) + ' · ' + (well(activeWell)?.name || today()),
            'text',
            'required maxlength="120"',
          ),
          'Save case',
          async (d) => {
            await api('saveCase', { ...d, well_id: activeWell, mode: result.mode, inputs: result.inputs });
            await refresh();
            toast('Case saved');
          },
        );
      case 'case': {
        const c = await api('case', { id });
        if (c.well_id && !well(c.well_id)) {
          const ref = db.cases.find((r) => r.id == id);
          period.field = db.fields.find((f) => f.name === ref.field)?.id || 0;
          period.end = '';
          db = await api('dashboard', period);
        }
        currentCase = c;
        activeWell = c.well_id || '';
        compare = null;
        page = c.mode;
        return render();
      }
      case 'saved':
        saved = !saved;
        offset = 0;
        return render();
      case 'bookmark': {
        const save = el.getAttribute('aria-pressed') !== 'true';
        await api('bookmark', { doi: id, save });
        if (saved) {
          if ($$('article').length === 1) offset = Math.max(0, offset - 25);
          return render();
        }
        el.classList.toggle('marked', save);
        el.setAttribute('aria-pressed', String(save));
        return;
      }
      case 'newUser':
        return modal(
          'Add user',
          input('name', 'Full name') +
            input('email', 'Email', '', 'email') +
            select('role', 'Access', ['viewer', 'engineer'], 'viewer') +
            input(
              'password',
              'Initial password · 12–72 bytes',
              '',
              'password',
              'required autocomplete="new-password" minlength="12"',
            ) +
            '<p>Viewers can read and calculate. Engineers can edit field data. The original installer manages access.</p>',
          'Create user',
          async (d) => {
            await api('addUser', d);
            await render();
          },
        );
      case 'disable':
      case 'enable':
        return modal(
          'Change access',
          `<p>${act === 'disable' ? 'Disable this user and close active sessions?' : 'Restore this user’s access?'}</p>`,
          'Confirm',
          async () => {
            await api('toggleUser', { id, enabled: act === 'enable' });
            await render();
          },
        );
      case 'change': {
        const c = currentRows.find((a) => a.id == id),
          d = JSON.parse(c.changes);
        const details = (values, prefix = '') =>
          Object.fromEntries(
            Object.entries(values || {}).flatMap(([k, v]) =>
              v && typeof v === 'object' ? Object.entries(details(v, prefix + k + ' · ')) : [[prefix + k, v]],
            ),
          );
        const before = details(d.before),
          after = details(d.after);
        const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
        const summary = details(
          Object.fromEntries(Object.entries(d).filter(([k]) => !['before', 'after'].includes(k))),
        );
        return modal(
          c.action,
          (Object.keys(summary).length
            ? table(
                ['Property', 'Value'],
                Object.entries(summary)
                  .map(([k, v]) => `<tr><td>${esc(k)}</td><td class="notes">${esc(v ?? '—')}</td></tr>`)
                  .join(''),
              )
            : '') +
            (keys.length
              ? table(
                  ['Property', 'Previous', 'New'],
                  keys
                    .map(
                      (k) =>
                        `<tr><td>${esc(k)}</td><td class="notes">${esc(before[k] ?? '—')}</td><td class="notes">${esc(after[k] ?? '—')}</td></tr>`,
                    )
                    .join(''),
                )
              : ''),
        );
      }
    }
  }),
);
window.addEventListener('DOMContentLoaded', () =>
  start().catch((e) => {
    if (!root.innerHTML) root.innerHTML = empty(e.message);
  }),
);
