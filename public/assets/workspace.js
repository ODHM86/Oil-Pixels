'use strict';
let reservoirFilter = '',
  plotMode = 'rates',
  depthUnit = 'ft';
window.addEventListener('sf-units', () => { depthUnit = window.sfUnits.metric ? 'm' : 'ft'; });
// Use engineering presets for operational values. Storage and API requests
// always remain in field units. Exports capture one preset for every page.
function watchModelUnits(update) {
  window.addEventListener('sf-units', update);
  window.addEventListener('sf-before-render', () => window.removeEventListener('sf-units', update), { once:true });
}
function operationUnits(metric = !!window.sfUnits?.metric) {
  const convert = EngineeringUnits.build(EngineeringUnits.preset(metric));
  const definitions = {
    oil: 'STB/d', water: 'STB/d', gas: 'Mscf/d', np: 'STB', gor: 'scf/STB',
    whp: 'psia', pr: 'psia', pi: 'STB/d/psi', tvd: 'ft', md: 'ft',
    temp_f: '°F', tubing_id: 'in', rsb: 'scf/STB', api: '°API', gas_sg: 'air = 1',
  };
  const spec = (k) => convert(definitions[k]);
  return {
    show: (k, v) => v == null || v === '' ? v : spec(k).show(+v),
    base: (k, v) => v == null || v === '' ? v : spec(k).base(+v),
    unit: (k, volume = false) => {
      const label = k === 'water' && !metric ? 'bbl/d' : spec(k).unit;
      return volume ? label.replace(/\/d$/, '') : label;
    },
  };
}

// Numeric editor drafts keep the original precision across multiple switches.
// A local selector can switch units while the modal covers the global switch.
function operationForm(fields, values, volume = false) {
  let metric = !!window.sfUnits?.metric, units = operationUnits(metric);
  const pick = select('draftUnits', 'Entry units', [['field','Field'], ['metric','Metric']], metric ? 'metric' : 'field');
  const html = fields.map(([key, label]) =>
    `<label>${esc(label)} · <span data-quantity="${key}"></span><input name="${key}" type="number" step="any" ${key === 'whp' ? '' : 'required'}></label>`
  ).join('');
  const form = () => $('form', panel);
  function fill(data) {
    for (const [k] of fields) {
      const input = form().elements[k], raw = data[k] ?? '';
      $(`[data-quantity="${k}"]`, panel).textContent = units.unit(k, volume);
      input.dataset.base = raw;
      input.value = raw === '' ? '' : +units.show(k, raw).toPrecision(12);
      input.dataset.shown = input.value;
    }
  }
  function read() {
    return Object.fromEntries(fields.map(([k]) => {
      const input = form().elements[k];
      const v = input.value === input.dataset.shown ? input.dataset.base : units.base(k, input.value);
      return [k, v];
    }));
  }
  function mount() {
    const picker = form().elements.draftUnits;
    fill(values);
    picker.onchange = () => {
      const draft = read();
      metric = picker.value === 'metric';
      units = operationUnits(metric);
      fill(draft);
    };
    const sync = () => {
      picker.value = window.sfUnits.metric ? 'metric' : 'field';
      picker.onchange();
    };
    window.addEventListener('sf-units', sync);
    panel.addEventListener('close', () => window.removeEventListener('sf-units', sync), { once:true });
  }
  return { pick, html, read, mount };
}

function undoControl() {
  if (!canWrite()) return '';
  const title = db.undo ? 'Undo ' + db.undo.summary : 'No production or hierarchy changes to undo';
  return `<button type="button" data-undo="${db.undo?.id ?? ''}" title="${esc(title)}" ${db.undo ? '' : 'disabled'}>Undo</button>`;
}
function deleteControl(kind, row) {
  if (!canWrite()) return '';
  return `<button type="button" class="link assetDelete" data-remove="${kind}" data-name="${esc(row.name)}"
    data-id="${row.id}" data-version="${row.version || 0}" aria-label="Delete ${kind} ${esc(row.name)}">Delete</button>`;
}
function emptyAssets() {
  if (!canWrite() || !db.unassigned?.length) return '';
  return `<section class="card emptyAssets"><div class="cap"><h2>Empty branches</h2><small>No linked assets</small></div>
    ${table(['Level','Parent','Name',''],db.unassigned.map((r) =>
      `<tr><td>${r.kind}</td><td>${esc(r.parent) || '—'}</td><td>${esc(r.name)}</td><td>${deleteControl(r.kind, r)}</td></tr>`
    ).join(''))}</section>`;
}
document.addEventListener('click', guard(async (event) => {
  const button = event.target.closest('[data-remove], [data-undo]');
  if (!button || !canWrite()) return;
  const { remove, name, id, version, undo } = button.dataset;
  if (remove) {
    if (!confirm(`Delete ${remove} “${name}”? Linked assets and records prevent deletion.`)) return;
    await api('deleteAsset', {kind:remove, name, id, version});
    if (remove === 'field' && db.field == id) period.field = 0;
  } else {
    if (!db.undo || !confirm(`Undo your last change?\n\n${db.undo.summary}`)) return;
    await api('undo', {id:undo});
  }
  resetWorkspace();
  await refresh();
  toast(remove ? 'Asset deleted' : 'Change undone');
}));

// Use UTC calendar boundaries. The first bucket may be partial. Emit gaps
// for unreported intervals, and derive ratios only from summed volumes.
function productionBuckets(rows, start, end, interval) {
  const buckets = [];
  let cursor = start, next, row = 0, np = 0;
  while (cursor <= end) {
    const d = new Date(cursor + 'T00:00:00Z');
    if (interval === 'year') d.setUTCFullYear(d.getUTCFullYear() + 1, 0, 1);
    else if (interval === 'month') d.setUTCMonth(d.getUTCMonth() + 1, 1);
    else d.setUTCDate(d.getUTCDate() + (interval === 'week' ? 7 - (d.getUTCDay() + 6) % 7 : 1));
    next = d.toISOString().slice(0, 10);
    let oil = 0, gas = 0, water = 0, pressure = 0, samples = 0, days = 0;
    while (row < rows.length && rows[row].day < next && rows[row].day <= end) {
      const r = rows[row++];
      if (r.day < cursor) continue;
      days++;
      oil += +r.oil;
      gas += +r.gas;
      water += +r.water;
      if (r.whp != null) {
        const n = +(r.whp_n ?? 1);
        pressure += +r.whp * n;
        samples += n;
      }
    }
    np += oil;
    const values = days ? {
      oil, gas, water, np, gor: gorValue({oil,gas}), wcut: cut({oil,water}),
      whp: samples ? pressure / samples : null,
    } : null;
    buckets.push({day:cursor, end:next > end ? end : addDay(next, -1), values});
    cursor = next;
  }
  return buckets;
}
let plotInterval = 'day', productionChartType = 'line';
function productionControls() {
  return `<div class="line wrap prodScale">
    ${select('plotInterval','Group by',[['day','Day'],['week','Week'],['month','Month'],['year','Year']],plotInterval)}
    ${select('plotType','Plot type',[['line','Line'],['area','Area'],['bar','Bar'],['scatter','Scatter']],productionChartType)}
    <small>${plotInterval === 'day' ? 'Daily volumes' : 'Period totals · reported days only'}${plotInterval === 'week' ? ' · Monday start' : ''}</small>
  </div>`;
}
function watchProductionControls(redraw) {
  $('[name=plotInterval]').onchange = (e) => {
    plotInterval = e.target.value;
    $('.prodScale').outerHTML = productionControls();
    watchProductionControls(redraw);
    redraw();
  };
  $('[name=plotType]').onchange = (e) => {
    productionChartType = e.target.value;
    redraw();
  };
}

function resetWorkspace() {
  offset = 0;
  reservoirFilter = wellFilter = activeWell = '';
  window.logContext = null;
  currentCase = result = compare = null;
}
function discardImport() {
  return !$('#importer')?.dataset.dirty || confirm('Discard changes to your import?');
}
function showUpgrade() {
  document.body.className = 'auth';
  const admin = user.installer;
  root.innerHTML = `<main class="authbox">${brand}<h1>Administration · ${esc(appVersion)}</h1>
    <p>${admin ? 'Back up your database and stop other application versions before continuing. Finish the upgrade by adding the module registry and any missing project, installer and telemetry tables. Production, cases, logs and accounts are preserved. The database user needs CREATE and REFERENCES during this step.' : 'Ask the original installer to sign in and upgrade this workspace.'}</p>
    <p role="alert" id="issue" hidden></p>
    <div class="line">${button('logout', 'Sign out')}${admin ? '<button class="primary grow" id="upgrade">Upgrade database</button>' : ''}</div></main>`;
  if (admin)
    $('#upgrade').onclick = guard(async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await api('upgrade');
        await start();
      } finally {
        btn.disabled = false;
      }
    });
}
function assetInput(key, label, value, names) {
  const id = 'list-' + key;
  return (
    input(
      key,
      label,
      value === 'Unassigned' ? '' : value,
      'text',
      `maxlength="90" list="${id}" placeholder="Select or type a name"`,
    ) + `<datalist id="${id}">${opts([...new Set(names)].filter((n) => n && n !== 'Unassigned'))}</datalist>`
  );
}
function fieldForm(f = {}) {
  modal(
    f.id ? 'Edit field hierarchy' : 'Add field',
    ['country', 'region', 'basin']
      .map((k) =>
        assetInput(
          k,
          k[0].toUpperCase() + k.slice(1),
          f[k],
          db.fields.map((a) => a[k]),
        ),
      )
      .join('') +
      input('name', 'Field name', f.name, 'text', 'required maxlength="90"') +
      '<p>Leave an unknown level blank to mark it Unassigned. Changes apply to this field and its wells.</p>',
    f.id ? 'Save field' : 'Create field',
    async (d) => {
      const r = await api('field', { ...d, id: f.id, version: f.version });
      if (!f.id) {
        resetWorkspace();
        period.field = r.id;
        period.end = '';
        page = 'assets';
      }
      await refresh();
    },
  );
}
function reservoirForm() {
  modal(
    'Add reservoir',
    `<p>${esc(field().name)}</p>` + input('name', 'Reservoir name', '', 'text', 'required maxlength="90"'),
    'Create reservoir',
    async (d) => {
      await api('reservoir', { field: db.field, ...d });
      await refresh();
    },
  );
}
function assetPage() {
  const f = field();
  const fields = db.fields
    .slice()
    .sort((a, b) =>
      ['country', 'region', 'basin', 'name'].reduce(
        (comparison, k) => comparison || a[k].localeCompare(b[k]),
        0,
      ),
    );
  const path = [
    ['country', 'Country'],
    ['region', 'Region'],
    ['basin', 'Basin'],
    ['name', 'Field'],
  ];
  const groups = db.reservoirs.map((r) => ({ ...r, wells: db.wells.filter((w) => w.reservoir_id === r.id) }));
  $('#content').innerHTML =
    heading(
      canWrite()
        ? undoControl() + button('editField', 'Edit field', 'edit') + button('newfield', 'Add field', 'plus', 'primary')
        : '',
    ) +
    `<section class="card assetPath">${path.map(([k, label]) => `<div><small>${label}</small><strong>${esc(f[k])}</strong></div>`).join(icon('arrow'))}</section>
    <section class="card assetGroups"><div class="cap wrap"><h2>${groups.length} reservoirs · ${db.wells.length} wells</h2>
    ${canWrite() ? `<div class="line wrap">${button('addReservoir', 'Add reservoir', 'plus')}${button('well', 'Add well', 'plus', 'primary')}</div>` : ''}</div>
    ${
      groups
        .map(
          (g) => `<div class="assetGroup"><div class="line between"><strong>${esc(g.name)}</strong><div class="line wrap">${deleteControl("reservoir",g)}
      ${g.wells.length ? `<button class="link" data-reservoir="${g.id}">${icon('production')} Production</button>` : '<small>No wells assigned</small>'}</div></div>
      <div class="line wrap">${g.wells.map((w) => `<div class="wellChip">${button('detail', w.name, 'wells', 'link', w.id)}${canWrite() ? tool('well', 'Edit well or change reservoir', 'edit', w.id) + deleteControl('well', w) : ''}</div>`).join('')}</div></div>`,
        )
        .join('') || empty('Create a reservoir or add a well to this field.')
    }</section>
    <section class="card"><div class="cap"><h2>All fields</h2><small>${fields.length} total</small></div>
    ${table(
      [...path.map((p) => p[1]), ''],
      fields
        .map(
          (row) => `<tr>${path
            .slice(0, 3)
            .map(([k]) => `<td>${esc(row[k])}</td>`)
            .join('')}
    <td><button class="link" data-field="${row.id}">${esc(row.name)}${row.id === f.id ? ' · Selected' : ''}</button></td><td>${deleteControl('field', row)}</td></tr>`,
        )
        .join(''),
    )}</section>` + emptyAssets();
  $$('[data-field]').forEach(
    (b) =>
      (b.onclick = () => {
        $('#field').value = b.dataset.field;
        $('#field').dispatchEvent(new Event('change'));
      }),
  );
  $$('[data-reservoir]').forEach(
    (b) =>
      (b.onclick = guard(async () => {
        reservoirFilter = b.dataset.reservoir;
        wellFilter = '';
        offset = 0;
        page = 'production';
        await render();
      })),
  );
}

const scope = () => ({
  field: db.field,
  well: wellFilter,
  reservoir: reservoirFilter,
  start: db.start,
  end: db.end,
  offset,
});
const gorValue = (r) => (+r.oil > 0 ? (1000 * r.gas) / r.oil : null);
const productionHeaders = (u) => [
  'Well',
  'Date',
  `Qo (${u.unit('oil')})`,
  `Qg (${u.unit('gas')})`,
  `Qw (${u.unit('water')})`,
  `GOR (${u.unit('gor')})`,
  'Wcut (%)',
  'Hours',
  `WHP (${u.unit('whp')})`,
  'Notes',
];
const productionValues = (r,u) => [
  r.well,
  r.day,
  u.show('oil',r.oil),
  u.show('gas',r.gas),
  u.show('water',r.water),
  u.show('gor',gorValue(r)),
  cut(r),
  +r.hours,
  u.show('whp',r.whp),
  r.notes,
];
async function exportProduction(format) {
  const filter = scope(),
    u = operationUnits(), rows = [productionHeaders(u)];
  let count;
  do {
    const r = await api('production', { ...filter, offset: rows.length - 1, export: true });
    if (!r.rows.length) break;
    rows.push(...r.rows.map((r) => productionValues(r,u)));
    count = r.total.n;
  } while (rows.length - 1 < count);
  if (rows.length === 1) return toast('No data to export');
  return SheetFiles.download('production-' + filter.start + '-' + filter.end, rows, format);
}
const plots = {
  rates: ['Fluids', 'oil', 'gas', 'water'],
  oil: ['Qo', 'oil'],
  gas: ['Qg', 'gas'],
  water: ['Qw', 'water'],
  gor: ['GOR', 'gor'],
  wcut: ['Wcut', 'wcut'],
  whp: ['WHP', 'whp'],
  cumulative: ['Cumulative oil', 'np'],
};
function productionPlot(series) {
  const container = $('#prodPlot');
  function plot() {
    const bins = productionBuckets(series, db.start, db.end, plotInterval);
    const u = operationUnits(), totals = plotInterval !== 'day';
    const metrics = {
      oil: ['Oil', u.unit('oil',totals), colors.oil],
      gas: ['Gas', u.unit('gas',totals), colors.gas],
      water: ['Water', u.unit('water',totals), colors.water],
      gor: ['Gas/oil ratio', u.unit('gor'), '#9b5e1f'],
      wcut: ['Water cut', '%', colors.wc],
      whp: ['Mean wellhead pressure', u.unit('whp'), '#345db5'],
      np: ['Cumulative oil', u.unit('np'), colors.oil],
    };
    $$('[data-plot]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.plot === plotMode)));
    container.hidden = !plotMode;
    if (!plotMode) {
      container.replaceChildren();
      return;
    }
    const lines = plots[plotMode].slice(1).map((k) => {
      const [label, unit, color] = metrics[k];
      return {
        label,
        unit,
        color,
        right: k === 'gas' && plotMode === 'rates',
        points: bins.map(({values}, i) => {
          const value = k === 'wcut' ? values?.wcut : u.show(k,values?.[k]);
          return value == null ? null : [i, +value];
        }),
      };
    });
    container.innerHTML = `<div class="legendBar line wrap">${lines.map((l) => `<span><i class="dot" style="background:${l.color}"></i> ${l.label} · ${l.unit}</span>`).join('')}
      <small>${fmt(series.length)} reported days · all pages</small></div><div class="chart" id="dailyPlot"></div>`;
    const el = $('#dailyPlot');
    el.redraw = () =>
      chart(el, lines, {
        dates: bins.map((b) => b.day), ends: bins.map((b) => b.end),
        type: productionChartType,
        yLabel: lines.length > 1 ? u.unit('water',totals) : lines[0].unit,
        rightLabel: lines.length > 1 ? u.unit('gas',totals) : '',
      });
    el.redraw();
  }
  $$('[data-plot]').forEach(
    (b) =>
      (b.onclick = () => {
        plotMode = b.dataset.plot;
        plot();
      }),
  );
  watchProductionControls(plot);
  plot();
}
async function logPage(turn) {
  const { rows, total, series } = await api('production', scope());
  if (turn !== requestId) return;
  currentRows = rows;
  const u = operationUnits();
  const wells = db.wells.filter((w) => !reservoirFilter || w.reservoir_id == reservoirFilter);
  $('#content').innerHTML =
    heading(
      undoControl() + (canWrite() && db.wells.length ? button('import', 'Import data', 'upload') : '') +
        (rows.length
          ? button('export', 'CSV', 'download', '', 'csv') + button('export', 'Excel', 'download', '', 'xlsx')
          : '') +
        addBtn(),
      field().name + ' · Daily volumes by well',
    ) +
    `<section class="card productionData"><div class="cap wrap"><div class="line wrap">
      <select id="reservoirFilter" aria-label="Filter by reservoir">${opts([['', 'All reservoirs'], ...db.reservoirs.map((r) => [r.id, r.name])], reservoirFilter)}</select>
      <select id="wellFilter" aria-label="Filter by well">${opts([['', 'All wells'], ...wells.map((w) => [w.id, w.name])], wellFilter)}</select>${dateBtn()}</div>
      <small>Period totals &nbsp; ${['oil','gas','water'].map(k => fmt(u.show(k,total[k]),2)+' '+u.unit(k,true)+' '+k).join(' · ')}</small></div>
      ${
        rows.length
          ? `<div class="plotTools line wrap" role="group" aria-label="Plot daily production">${icon('production')}<strong>Plot</strong>
        ${Object.entries(plots)
          .map(([k, [name]]) => `<button data-plot="${k}">${name}</button>`)
          .join('')}
        <button data-plot="">Table only</button></div>${productionControls()}<div id="prodPlot"></div>` +
            table(
              [...productionHeaders(u), ''],
              rows
                .map(
                  (
                    r,
                  ) => `<tr><td>${button('detail', r.well, '', 'link', r.well_id)}</td><td>${date(r.day, true)}</td>
          ${productionValues(r,u)
            .slice(2, -1)
            .map((n) => `<td>${fmt(n, 3)}</td>`)
            .join('')}<td class="notes">${esc(r.notes)}</td>
          <td>${canWrite() ? tool('record', 'Correct production', 'edit', r.id) : ''}</td></tr>`,
                )
                .join(''),
            )
          : empty('No reports for these filters. Change the well or dates, or import production.')
      }${pager(+total.n)}</section>`;
  $('#reservoirFilter').onchange = guard(async (e) => {
    reservoirFilter = e.target.value;
    wellFilter = '';
    offset = 0;
    await render();
  });
  $('#wellFilter').onchange = guard(async (e) => {
    wellFilter = e.target.value;
    offset = 0;
    await render();
  });
  if (rows.length) productionPlot(series);
}

function logTrack(rows, name, unit, factor) {
  const nums = rows.map((r) => r.values[name]).filter(Number.isFinite);
  if (!nums.length) return empty('No readings on this interval.');
  const low = Math.min(...nums),
    high = Math.max(...nums);
  const top = rows[0].depth,
    base = rows.at(-1).depth;
  const x = (v) => 100 + 230 * (high === low ? 0.5 : (v - low) / (high - low));
  const y = (d) => 32 + 350 * (base === top ? 0.5 : (d - top) / (base - top));
  let grid = '',
    dots = '',
    path = '',
    continuous = false;
  for (let i = 0; i <= 10; i++) {
    const py = 32 + 35 * i;
    const d = top + (i * (base - top)) / 10;
    grid += `<path d="M90 ${py}H340" stroke="#e2e9ee"/>`;
    if (base !== top || i === 5)
      grid += `<text x="81" y="${py + 4}" text-anchor="end">${fmt(d * factor, 3)}</text>`;
  }
  for (let i = 0; i <= 4; i++)
    grid += `<path d="M${100 + 57.5 * i} 32v350" stroke="#e2e9ee" stroke-dasharray="4 4"/>`;
  rows.forEach((r, i) => {
    const v = r.values[name];
    if (!Number.isFinite(v)) {
      continuous = false;
      return;
    }
    const px = x(v).toFixed(2),
      py = y(r.depth).toFixed(2);
    path += (continuous ? 'L' : 'M') + px + ' ' + py;
    if (nums.length < 80 || (!continuous && !Number.isFinite(rows[i + 1]?.values[name]))) {
      dots += `<circle cx="${px}" cy="${py}" r="3" fill="#008473"><title>${fmt(r.depth * factor, 5)} ${depthUnit} · ${v} ${esc(unit)}</title></circle>`;
    }
    continuous = true;
  });
  return `<svg viewBox="0 0 358 405" role="img" aria-label="${esc(name)} versus measured depth">
    <text x="80" y="16" text-anchor="end">MD · ${depthUnit}</text>
    <text x="100" y="16">${sig(low)}</text><text x="330" y="16" text-anchor="end">${sig(high)}</text>
    ${grid}<path d="${path}" fill="none" stroke="#008473" stroke-linejoin="round" stroke-width="1.8"/>${dots}</svg>`;
}
async function wellLogsPage(turn) {
  if (!window.logContext) depthUnit = window.sfUnits?.metric ? 'm' : 'ft';
  const w = well(window.logContext?.well_id) || db.wells[0];
  if (!w) {
    $('#content').innerHTML = heading(addBtn()) + empty('Add a well to start loading logs.');
    return;
  }
  const key = { field: db.field, well_id: w.id };
  const { logs } = await api('wellLogs', key);
  if (turn !== requestId) return;
  const ctx = window.logContext || {};
  const log = logs.find((l) => l.log_name === ctx.log_name) || logs[0];
  const same = ctx.well_id === w.id && ctx.log_name === log?.log_name;
  const state = (window.logContext = {
    ...key,
    log_name: log?.log_name || '',
    range: same ? ctx.range : null,
    curve: same ? ctx.curve : null,
  });
  const factor = depthUnit === 'm' ? 0.3048 : 1;
  const depth = (d) => Number((d * factor).toFixed(7));
  const titles = logs.map((l) => [l.log_name, l.log_name + ' · ' + fmt(l.count)]);
  const filters = `<section class="card logFilters"><div class="line wrap">
    ${select('logWell', 'Well', wellOpts(), w.id)}
    ${log ? select('logName', 'Log set', titles, log.log_name) + select('depthUnit', 'Measured depth', ['ft', 'm'], depthUnit) : ''}
    ${log ? `<small>${fmt(log.count)} depths · ${fmt(depth(log.min_depth), 4)}–${fmt(depth(log.max_depth), 4)} ${depthUnit}<br>${Object.keys(log.units).length} curves</small>` : ''}</div></section>`;
  $('#content').innerHTML =
    heading(
      (log
        ? '<button data-log-export="csv">' +
          icon('download') +
          'CSV</button><button data-log-export="xlsx">' +
          icon('download') +
          'Excel</button>'
        : '') + (canWrite() ? button('nav', 'Import logs', 'upload', 'primary', 'importLogs') : ''),
      [field().name, w.reservoir, w.name].join(' · '),
    ) +
    filters +
    '<div id="logBody"></div>';
  const redraw = () => {
    offset = 0;
    return render();
  };
  $('[name=logWell]').onchange = guard((e) => {
    window.logContext = { well_id: +e.target.value };
    return redraw();
  });
  const body = $('#logBody');
  if (!log) {
    body.innerHTML = `<section class="card blankLog">${icon('logs')}<h2>No logs for ${esc(w.name)}</h2>
    <p>Choose another well or import measured depth and curves such as gamma ray, density, neutron porosity and resistivity.</p>
    ${canWrite() ? button('nav', 'Import Excel, CSV or pasted cells', 'upload', '', 'importLogs') : ''}</section>`;
    return;
  }
  $('[name=logName]').onchange = guard((e) => {
    window.logContext = { well_id: w.id, log_name: e.target.value };
    return redraw();
  });
  $('[name=depthUnit]').onchange = guard((e) => {
    depthUnit = e.target.value;
    return render();
  });
  const request = { ...key, log_name: log.log_name, ...state.range };
  const curves = Object.keys(log.units);
  const labels = curves.map((c) => c + (log.units[c] ? ' (' + log.units[c] + ')' : ''));
  const top = state.range?.from_depth ?? log.min_depth,
    base = state.range?.to_depth ?? log.max_depth;
  $('.logFilters').insertAdjacentHTML(
    'beforeend',
    `<form class="line wrap" id="depthRange">${number('top', 'Top · ' + depthUnit, depth(top))}${number('base', 'Base · ' + depthUnit, depth(base))}
     <button>Apply range</button><button type="button" class="link" id="logReset">Full log</button></form>`,
  );
  $('#depthRange').onsubmit = guard((e) => {
    e.preventDefault();
    const d = obj(e.target);
    if (+d.top > +d.base) throw Error('Base depth must be at least the top depth.');
    state.range = { from_depth: +d.top / factor, to_depth: +d.base / factor };
    return redraw();
  });
  $('#logReset').onclick = guard(() => {
    state.range = null;
    return redraw();
  });
  $$('[data-log-export]').forEach(
    (b) =>
      (b.onclick = guard(async () => {
        const out = [['Well', 'Depth (' + depthUnit + ')', ...labels]];
        let total;
        do {
          const part = await api('logSamples', { ...request, offset: out.length - 1, limit: 1000 });
          if (!part.rows.length) break;
          total = part.count;
          out.push(
            ...part.rows.map((r) => [w.name, depth(r.depth), ...curves.map((k) => r.values[k] ?? null)]),
          );
        } while (out.length - 1 < total);
        if (out.length === 1) return toast('No readings in this range.');
        return SheetFiles.download(w.name + '-' + log.log_name, out, b.dataset.logExport);
      })),
  );
  // Plot the full current 5,000-sample block. Table paging within the block keeps the same track scale.
  const block = 5000 * Math.floor(offset / 5000);
  const { rows, count } = await api('logSamples', { ...request, offset: block, limit: 5000 });
  if (turn !== requestId) return;
  if (!rows.length) {
    body.innerHTML = empty('No samples in this depth interval. Select Full log to reset.');
    return;
  }
  const sampleRows = rows.slice(offset - block, offset - block + 50);
  body.innerHTML = `<div class="logLayout">
    <section class="card track"><div class="cap">${select(
      'logCurve',
      'Curve track',
      curves.map((c, i) => [c, labels[i]]),
      state.curve,
    )}</div>
    <div id="track"></div><small>Samples ${fmt(block + 1)}–${fmt(block + rows.length)} of ${fmt(count)} · MD increases down</small></section>
    <section class="card samples"><div class="cap wrap"><h2>${esc(log.log_name)}</h2><small>${fmt(count)} depths in range</small></div>
      ${table(['MD (' + depthUnit + ')', ...labels.map(esc)], sampleRows.map((r) => `<tr><td>${fmt(depth(r.depth), 7)}</td>${curves.map((k) => `<td>${r.values[k] ?? '—'}</td>`).join('')}</tr>`).join(''))}
      ${pager(count)}</section></div>`;
  const picker = $('[name=logCurve]');
  const paint = () => {
    state.curve = picker.value;
    $('#track').innerHTML = logTrack(rows, state.curve, log.units[state.curve], factor);
  };
  picker.onchange = paint;
  paint();
}
