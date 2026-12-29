'use strict';

// Keep source cells as text. Only the reviewed payload uses database units.
const ImportModel = (() => {
  const labels = {
    well: 'Well name',
    well_id: 'Well ID',
    day: 'Date',
    oil: 'Qo · Oil',
    gas: 'Qg · Gas',
    water: 'Qw · Water',
    gor: 'GOR',
    wcut: 'Water cut',
    whp: 'WHP',
    hours: 'Hours',
    notes: 'Notes',
    depth: 'Measured depth',
    curve: 'Log curve',
    '': 'Ignore',
  };
  const templates = {
    production: [
      'Well',
      'Date',
      'Qo (STB/d)',
      'Qg (Mscf/d)',
      'Qw (bbl/d)',
      'GOR (scf/STB)',
      'Wcut (%)',
      'Hours',
      'WHP (psia)',
      'Notes',
    ],
    logs: ['Well', 'Depth (ft)', 'GR (API)', 'RHOB (g/cm3)', 'NPHI (v/v)', 'RT (ohm.m)'],
  };
  const aliases = {
    well: ['well', 'wellname', 'pozo', 'nombredepozo'],
    well_id: ['wellid'],
    day: ['day', 'date', 'productiondate', 'reportdate', 'proddate', 'fecha'],
    oil: ['oil', 'qo', 'oilrate', 'oilvolume', 'netoil', 'oilproduction', 'bopd', 'petroleo', 'aceite'],
    gas: ['gas', 'qg', 'gasrate', 'gasvolume', 'gasproduction', 'mscfd', 'mcfd'],
    water: ['water', 'qw', 'waterrate', 'watervolume', 'waterproduction', 'bwpd', 'agua'],
    gor: ['gor', 'gasoilratio', 'producinggor', 'rga'],
    wcut: ['wcut', 'wc', 'watercut', 'wcpercent', 'cortedeagua'],
    whp: ['whp', 'wellheadpressure', 'pwh', 'thp'],
    hours: ['hours', 'hrs', 'hoursproduced', 'producinghours', 'hourson', 'horas'],
    notes: ['notes', 'note', 'comment', 'comments', 'remarks', 'notas'],
    depth: ['md', 'depth', 'measureddepth', 'dept', 'profundidad'],
  };
  // Same conversion constants as Engineering.php. Each factor maps source values
  // to the daily volumes, absolute pressure, ratios and depths used by bulkPreview.
  const bbl = 0.158987294928,
    ft = 0.3048,
    psi = 6894.757293168;
  const factors = {
    oil: { 'STB/d': 1, 'm³/d': 1 / bbl },
    gas: { 'Mscf/d': 1, 'scf/d': 0.001, 'MMscf/d': 1000, 'Sm³/d': 0.001 / ft ** 3 },
    water: { 'bbl/d': 1, 'm³/d': 1 / bbl },
    gor: { 'scf/STB': 1, 'Mscf/STB': 1000, 'Sm³/m³': bbl / ft ** 3 },
    wcut: { '%': 1, fraction: 100 },
    whp: { psia: 1, 'bar(a)': 1e5 / psi, 'kPa(a)': 1e3 / psi, 'MPa(a)': 1e6 / psi },
    hours: { h: 1, min: 1 / 60 },
    depth: { ft: 1, m: 1 / ft },
  };
  const forms = {
    'STB/d': ['stb', 'bbl', 'bopd', 'bbld', 'stbday', 'bblday'],
    'bbl/d': ['stb', 'bbl', 'bwpd', 'stbd', 'stbday', 'bblday'],
    'm³/d': ['m3', 'm3day', 'sm3', 'sm3d'],
    'Mscf/d': ['mscf', 'mcf', 'mcfd', 'mscfday'],
    'MMscf/d': ['mmscf', 'mmcf', 'mmcfd', 'mmscfday'],
    'scf/d': ['scf', 'scfday'],
    'Sm³/d': ['sm3', 'm3', 'm3d', 'sm3day'],
    'scf/STB': ['scfbbl'],
    'Mscf/STB': ['mscfbbl'],
    'Sm³/m³': ['m3m3'],
    '%': ['percent', 'pct'],
    fraction: ['frac', 'vv'],
    psia: ['psi'],
    'bar(a)': ['bar'],
    'kPa(a)': ['kpa'],
    'MPa(a)': ['mpa'],
    h: ['hr', 'hrs'],
    m: ['meter', 'meters', 'metre', 'metres'],
    ft: ['feet'],
  };
  const normalize = (s) =>
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9%]/g, '');
  const units = (k) =>
    k === 'day' ? ['YYYY-MM-DD', 'MM/DD/YYYY', 'DD/MM/YYYY'] : Object.keys(factors[k] || {});
  const keys = (kind) =>
    kind === 'logs'
      ? ['well', 'well_id', 'depth', 'curve', '']
      : ['well', 'well_id', 'day', 'oil', 'gas', 'water', 'gor', 'wcut', 'hours', 'whp', 'notes', ''];
  function column(kind, name) {
    const source = String(name ?? '').trim();
    const compact = normalize(source);
    for (const k of keys(kind)) {
      for (const alias of aliases[k] || []) {
        if (!compact.startsWith(alias)) continue;
        const suffix = compact.slice(alias.length);
        const unit = units(k).find((u) => !suffix || normalize(u) === suffix || forms[u]?.includes(suffix));
        if (!suffix || unit) return { source, key: k, unit: unit || '' };
      }
    }
    const parts = source.match(/^(.+?)\s*[\[(]([^\])]+)[\])]$/);
    const mnemonic = (parts?.[1] || source).trim().toUpperCase();
    const curve = kind === 'logs' && /^[A-Z][A-Z0-9_.-]{0,31}$/.test(mnemonic);
    return { source, key: curve ? 'curve' : '', mnemonic, unit: curve ? parts?.[2].trim() || '' : '' };
  }
  const populated = (row) => row.some((v) => String(v ?? '').trim() !== '');
  function headerLikely(kind, row) {
    return row.some((v) => {
      const k = column(kind, v).key;
      return k && k !== 'curve';
    });
  }
  function dateCell(s, unit) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    // Plain Excel day numbers, Windows 1900 epoch, excluding Excel's imaginary leap day.
    if (/^\d{1,7}(\.0+)?$/.test(s) && +s >= 1 && +s <= 2958465 && +s !== 60) {
      return new Date(Date.UTC(1899, 11, +s < 60 ? 31 : 30) + +s * 86400000).toISOString().slice(0, 10);
    }
    const parts = s.split(/[-/.]/);
    if (parts.length === 3 && parts.every((v) => /^\d+$/.test(v))) {
      const [y, m, d] =
        unit === 'MM/DD/YYYY'
          ? [parts[2], parts[0], parts[1]]
          : unit === 'DD/MM/YYYY'
            ? [parts[2], parts[1], parts[0]]
            : parts;
      if (y.length === 4 && m.length <= 2 && d.length <= 2)
        return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    throw Error('Use the selected date format or YYYY-MM-DD.');
  }
  function cellValue(s, { key, unit }) {
    if (key === 'well' || key === 'well_id' || key === 'notes') return s;
    if (key === 'day') return dateCell(s, unit);
    let multiplier = key === 'curve' ? 1 : factors[key][unit];
    if ((key === 'wcut' || key === 'curve') && s.endsWith('%')) {
      s = s.slice(0, -1).trim();
      multiplier = 1;
      if (key === 'curve' && !['%', 'pct', 'percent'].includes(normalize(unit))) {
        if (!['1', 'vv', 'fraction', 'frac'].includes(normalize(unit)))
          throw Error('Check the curve unit for this percentage. Use % or a fraction such as v/v.');
        multiplier = 0.01;
      }
    }
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) || !Number.isFinite(+s * multiplier))
      throw Error('Use a number with a decimal point and no thousands separators.');
    return +s * multiplier;
  }
  function address(index) {
    let name = '';
    for (let n = index + 1; n; n = Math.floor((n - 1) / 26))
      name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    return name;
  }
  function prepare(
    kind,
    columns,
    rows,
    { field, policy, fixedWell, logName, nullValue, multiplier = 1, allowEmpty = false },
  ) {
    const logs = kind === 'logs',
      mapped = new Set(),
      curves = new Set();
    const payload = { field, kind, policy, rows: [] };
    if (![1,1000].includes(multiplier)) throw Error('Select a valid volume multiplier.');
    if (logs) {
      payload.log_name = logName.trim();
      if (!payload.log_name) throw Error('Enter a log name.');
      payload.units = Object.create(null);
    }
    for (const [index, c] of columns.entries()) {
      if (!c.key) continue;
      if (c.key === 'curve') {
        const code = c.mnemonic.trim().toUpperCase();
        if (!/^[A-Z][A-Z0-9_.-]{0,31}$/.test(code))
          throw Error(
            `Column ${address(index)} needs a curve code starting with a letter. Use 1–32 letters, digits, dots, underscores or hyphens.`,
          );
        if (!c.unit.trim()) throw Error(`Enter a unit for ${code}. Use 1 for a unitless curve.`);
        if (curves.has(code)) throw Error(`Map curve ${code} only once.`);
        curves.add(code);
        payload.units[code] = c.unit.trim();
      } else if (mapped.has(c.key)) throw Error(`Map ${labels[c.key]} only once.`);
      mapped.add(c.key);
    }
    const wellColumns = Number(mapped.has('well')) + Number(mapped.has('well_id'));
    if (curves.size > 100) throw Error('Map up to 100 curves per log.');
    if (!wellColumns && !fixedWell) throw Error('Map a well column or select one well for the entire sheet.');
    if (wellColumns && fixedWell)
      throw Error('Set the well column to Ignore to use one well for the entire sheet.');
    if (logs && (!mapped.has('depth') || !curves.size))
      throw Error('Map measured depth and at least one log curve.');
    if (!logs && !mapped.has('day')) throw Error('Map a date column for daily production.');
    if (!logs && mapped.size === 1 + wellColumns) throw Error('Map at least one production value.');
    const indices = [],
      errors = [];
    let samples = 0;
    rows.forEach((row, i) => {
      if (!populated(row)) return;
      const record = fixedWell ? { well_id: +fixedWell } : {};
      if (logs) record.values = Object.create(null);
      for (const [j, c] of columns.entries()) {
        const s = String(row[j] ?? '').trim();
        if (!c.key || !s) continue;
        try {
          if (c.key === 'curve') {
            if (nullValue && Number(s) === Number(nullValue)) continue;
            record.values[c.mnemonic.trim().toUpperCase()] = cellValue(s, c);
            samples++;
          } else {
            // Apply the scale once, only to explicitly mapped fluid volumes.
            // Derived gas and water then use scaled oil in bulkProduction().
            const value = cellValue(s, c);
            const volume = !logs && ['oil','gas','water'].includes(c.key);
            record[c.key] = volume ? value * multiplier : value;
            if (volume && !Number.isFinite(record[c.key])) throw Error('Scaled volume is too large.');
          }
        } catch (e) {
          errors.push({ index: i, column: j, message: e.message });
          break;
        }
      }
      if (
        logs &&
        !Object.keys(record.values).length &&
        nullValue &&
        columns.some(
          (c, j) => c.key === 'curve' && String(row[j] ?? '').trim() && Number(row[j]) === Number(nullValue),
        )
      )
        return;
      indices.push(i);
      payload.rows.push(record);
    });
    if (!payload.rows.length && !allowEmpty && !errors.length) throw Error('Enter at least one row of data.');
    if (payload.rows.length > 5000 || samples > 50000)
      throw Error('Split the sheet into batches of up to 5,000 rows and 50,000 curve values.');
    return { payload, indices, errors };
  }
  // Keep page boundaries stable and cap the worst case for dense log data.
  function batchPlan(kind, columns, length, position = 0) {
    const curves = kind === 'logs' ? columns.filter((c) => c.key === 'curve').length : 0;
    const limit = curves > 10 ? 50 * Math.floor(1000 / curves) : 5000;
    const index = Math.floor(Math.max(0, Math.min(position, length - 1)) / limit);
    const first = index * limit;
    return { limit, index, count: Math.ceil(length / limit), first, end: Math.min(first + limit, length) };
  }
  function batchKey(record, wells) {
    const well = record.well_id || wells.get(record.well?.toLowerCase());
    return Number(well) + '/' + (record.day ?? Math.round(record.depth * 1000));
  }
  return {
    labels,
    templates,
    units,
    keys,
    column,
    populated,
    headerLikely,
    address,
    prepare,
    batchPlan,
    batchKey,
  };
})();

async function openImport(kind) {
  const content = $('#content');
  const logs = kind === 'logs',
    model = ImportModel,
    fieldID = db.field;
  if (!canWrite() || !field() || !db.wells.length) {
    content.innerHTML =
      heading() +
      empty(
        !canWrite() ? 'You need write access to import.' : 'Add a well in this field before importing data.',
      );
    return;
  }
  const template = model.templates[kind],
    pageSize = 50,
    maxColumns = 256;
  const context = logs ? window.logContext : null;
  const wellKey = (key) => key === 'well' || key === 'well_id';
  const action = (k, label, glyph = '', cls = '') =>
    `<button type="button" data-sheet="${k}" class="${cls}">${glyph ? icon(glyph) : ''}${esc(label)}</button>`;
  content.innerHTML =
    heading(
      button('nav', logs ? 'Back to well logs' : 'Back to production', '', '', kind) +
        action('xlsx', 'Excel template', 'download') +
        action('csv', 'CSV template', 'download'),
      logs
        ? 'Map measured depth and one column per curve. Use a separate sheet for each log.'
        : 'Map daily production by well and date. Review any changes before saving.',
    ) +
    `<section id="importer" class="card">
    <div class="sheet-source">
      <div id="sheetDrop" class="line">
        <input type="file" id="sheetFile" accept=".xlsx,.xls,.csv,.tsv,.txt" hidden>
        ${action('upload', 'Choose file', 'upload')}
        <span><b id="sheetName">Drop Excel or CSV here</b><small>XLSX, XLS, CSV or TSV</small></span>
      </div>
      <label class="sheet-paste">Paste a spreadsheet
        <textarea id="sheetPaste" rows="2" placeholder="Copy cells from Excel, then paste here with Ctrl+V or ⌘V"></textarea>
      </label>
    </div>
    <div class="sheet-settings">
      <label hidden id="sheetTabLabel">Worksheet<select id="sheetTab"></select></label>
      <label>Well source<select id="sheetWell">${opts([['', 'From well column'], ...wellOpts()], '')}</select></label>
      ${
        logs
          ? `<label>Log name<input id="sheetLog" maxlength="90" value="Open hole"></label>
        <label>Null value<input id="sheetNull" inputmode="decimal" placeholder="Optional, e.g. -999.25"></label>`
          : '<label>Volume multiplier<select id="sheetMultiplier"><option value="1">×1 · As supplied</option><option value="1000">×1,000 · Thousands</option></select></label>'
      }
      <label>Existing ${logs ? 'depths' : 'reports'}<select id="sheetPolicy">${opts(
        [
          ['insert', 'Stop on duplicates'],
          ['skip', 'Skip existing'],
          ['upsert', 'Update existing and add new'],
        ],
        'insert',
      )}</select></label>
      <label class="check"><input type="checkbox" id="sheetHeader">First row has headers</label>
    </div>
    <div id="batchBar" class="line wrap" hidden>
      <label>Import batch<select id="sheetBatch"></select></label>
      <small>Preview and save one batch at a time. The mapping locks after the first save. Earlier batches stay saved.</small>
    </div>
    <p class="sheet-help" id="sheetHint"></p>
    <div class="sheet-tools line wrap">
      <b id="sheetCount"></b><span id="sheetRange"></span><div class="grow"></div>
      ${action('addRow', 'Row', 'plus') + action('addColumn', 'Column', 'plus') + action('clear', 'Clear')}
    </div>
    <div class="sheet-scroll"><table aria-label="Editable ${logs ? 'well log' : 'production'} data"><thead></thead><tbody></tbody></table></div>
    <div class="sheet-tools line wrap">
      <small>Tab moves across · Enter moves down · Delete clears a cell</small>
      <div class="grow"></div>${action('prev', 'Previous')}<span id="sheetPage"></span>${action('next', 'Next')}
    </div>
    <div id="sheetResult" role="status" aria-live="polite" hidden></div>
    <div class="sheet-footer line wrap">
      <small id="sheetStatus"></small><div class="grow"></div>
      ${action('preview', 'Validate & preview', 'search', 'primary') + action('commit', 'Save changes', 'upload', 'primary')}
    </div>
  </section>`;

  const el = (selector) => $(selector, content);
  const editor = el('#importer'),
    grid = el('.sheet-scroll'),
    header = el('#sheetHeader');
  const wellSelect = el('#sheetWell'),
    policy = el('#sheetPolicy'),
    resultBox = el('#sheetResult');
  const btn = (name) => el(`[data-sheet="${name}"]`);
  let rows,
    columns,
    start = 0,
    sourceHeader = null,
    sheets = [],
    checked = null,
    issues = [];
  let refreshExample = null;
  watchModelUnits(() => refreshExample?.());
  let busy = false,
    dirty = false;
  const completed = new Set(),
    savedKeys = new Set();
  const wellIDs = new Map(db.wells.map((w) => [w.name.toLowerCase(), w.id]));
  const batch = () => model.batchPlan(kind, columns, rows.length, start);
  const batchSelect = el('#sheetBatch');
  function chooseBatch(index) {
    start = batch().limit * index;
    grid.scrollTop = 0;
    invalidate();
    renderGrid();
  }
  function drawBatches(b) {
    const locked = completed.size > 0,
      done = completed.has(b.index);
    el('#batchBar').hidden = b.count === 1;
    if (b.count > 1) {
      batchSelect.innerHTML = opts(
        Array.from({ length: b.count }, (_, i) => [
          i,
          `Batch ${i + 1} of ${b.count} · Rows ${fmt(rowNumber(i * b.limit))}–${fmt(rowNumber(Math.min(rows.length, (i + 1) * b.limit) - 1))}` +
            (completed.has(i) ? ' · Reviewed' : ''),
        ]),
        b.index,
      );
    }
    for (const control of [
      header,
      wellSelect,
      el('#sheetLog'),
      el('#sheetMultiplier'),
      el('#sheetNull'),
      ...$$('thead select, thead input, thead button, tbody button', grid),
    ]) {
      if (control) control.disabled = locked;
    }
    if (done) for (const input of $$('tbody input', grid)) input.disabled = true;
    btn('preview').disabled = done;
    btn('addColumn').disabled = locked || columns.length >= maxColumns;
    btn('addRow').disabled = locked || rows.length >= 50000;
    if (done)
      el('#sheetStatus').textContent = 'This batch is complete. Choose an unreviewed batch to continue.';
  }
  const count = () => rows.filter(model.populated).length;
  const cell = (i, j) => el(`[data-row="${i}"][data-col="${j}"]`);
  const rowNumber = (i) => i + (header.checked ? 2 : 1);
  const controls = () => ({
    field: fieldID,
    policy: policy.value,
    multiplier: logs ? 1 : +el('#sheetMultiplier').value,
    fixedWell: wellSelect.value,
    logName: el('#sheetLog')?.value,
    nullValue: el('#sheetNull')?.value.trim(),
  });
  function invalidate() {
    refreshExample = null;
    checked = null;
    issues = [];
    resultBox.hidden = true;
    resultBox.innerHTML = '';
    for (const tr of $$('tr.invalid', grid)) tr.classList.remove('invalid');
    btn('commit').hidden = true;
    btn('preview').classList.add('primary');
    el('#sheetStatus').textContent = 'Changes stay in this sheet until you save.';
    el('#sheetHint').textContent =
      (logs
        ? 'Use one row per well and depth. Enter each curve’s mnemonic and unit. Use 1 for a unitless curve.'
        : 'New reports need oil, gas or GOR, and water or water cut. Hours default to 24. The multiplier scales only Qo, Qg and Qw in the selected column units.') +
      (policy.value === 'upsert'
        ? logs
          ? ' Blank and ignored curves keep their saved values.'
          : ' Blank cells keep saved values unless GOR or water cut supplies the missing volume.'
        : '');
  }
  function showIssues(list, total = list.length) {
    invalidate();
    issues = list;
    resultBox.className = 'sheet-errors';
    resultBox.innerHTML =
      `<b>${fmt(total)} ${total === 1 ? 'issue' : 'issues'} to review${total > 20 ? ' · first 20 shown' : ''}</b>` +
      list
        .slice(0, 20)
        .map(
          ({ index, column, message }, i) =>
            `<div>${
              index == null
                ? ''
                : action(
                    'issue-' + i,
                    column == null ? 'Row ' + rowNumber(index) : model.address(column) + rowNumber(index),
                    '',
                    'link',
                  )
            } ${esc(message)}</div>`,
        )
        .join('');
    resultBox.hidden = false;
    highlight();
    resultBox.scrollIntoView({ block: 'nearest' });
  }
  function highlight() {
    for (const issue of issues) {
      if (issue.index != null && issue.index >= start && issue.index < start + pageSize)
        cell(issue.index, 0)?.closest('tr').classList.add('invalid');
    }
  }
  function updateCount() {
    el('#sheetCount').textContent = `${fmt(count())} data rows · ${columns.length} columns`;
    el('#sheetRange').textContent = `${columns.filter((c) => c.key).length} mapped`;
  }
  function columnHeader(c, j) {
    const letter = model.address(j);
    const title = c.source || 'Column ' + letter;
    const choices = model.keys(kind).map((k) => [k, model.labels[k]]);
    return `<th scope="col" class="${c.key ? 'mapped' : ''}">
      <div class="line"><b>${letter}</b><span title="${esc(title)}">${esc(title)}</span>
        <button type="button" data-sheet="delColumn-${j}" aria-label="Remove column ${letter}" class="tool">${icon('close')}</button>
      </div>
      <select data-map="${j}" aria-label="Map column ${letter}">${opts(choices, c.key)}</select>
      ${
        c.key === 'curve'
          ? `<div class="sheet-curve"><input data-code="${j}" value="${esc(c.mnemonic)}" maxlength="32" placeholder="Code" aria-label="Curve ${letter} mnemonic">
          <input data-unit="${j}" value="${esc(c.unit)}" maxlength="32" placeholder="Unit" aria-label="Curve ${letter} unit"></div>`
          : model.units(c.key).length
            ? `<select data-unit="${j}" aria-label="${c.key === 'day' ? 'Date format' : 'Units'} for column ${letter}">${opts(model.units(c.key), c.unit)}</select>`
            : `<small>${!c.key ? 'Excluded' : wellKey(c.key) ? model.labels[c.key] : 'Text'}</small>`
      }
    </th>`;
  }

  function dirtySheet(on = true) {
    dirty = on;
    if (on) editor.dataset.dirty = '1';
    else delete editor.dataset.dirty;
  }
  function mayReplace() {
    return !dirty || confirm('Replace the current import sheet and discard its unsaved changes?');
  }
  function renderGrid() {
    start = Math.min(Math.max(0, start), Math.floor((rows.length - 1) / pageSize) * pageSize);
    const b = batch();
    const width = 58 + columns.length * 158;
    el('table').style.minWidth = width + 'px';
    el('thead').innerHTML =
      `<tr><th scope="col"><small>Source<br>Map to<br>Unit</small></th>${columns.map(columnHeader).join('')}</tr>`;
    el('tbody').innerHTML = rows
      .slice(start, start + pageSize)
      .map((row, n) => {
        const i = start + n;
        return (
          `<tr><th scope="row">${rowNumber(i)}<button type="button" class="tool" data-sheet="delRow-${i}" aria-label="Remove row ${rowNumber(i)}">${icon('close')}</button></th>` +
          columns
            .map(
              (c, j) => `<td class="${c.key ? '' : 'ignored'}"><input data-row="${i}" data-col="${j}"
          value="${esc(row[j] ?? '')}" aria-label="${model.address(j)}${rowNumber(i)}" spellcheck="false" autocomplete="off"></td>`,
            )
            .join('') +
          '</tr>'
        );
      })
      .join('');
    el('#sheetPage').textContent =
      `Page ${fmt(1 + (start - b.first) / pageSize)} of ${fmt(Math.ceil((b.end - b.first) / pageSize))}`;
    btn('prev').disabled = start === b.first;
    btn('next').disabled = start + pageSize >= b.end;
    drawBatches(b);
    updateCount();
    highlight();
  }
  function focusCell(i, j) {
    const b = batch();
    if (i < b.first || i >= b.end || j < 0 || j >= columns.length) return;
    if (i < start || i >= start + pageSize) {
      start = Math.floor(i / pageSize) * pageSize;
      renderGrid();
    }
    const target = cell(i, j);
    target.focus({ preventScroll: true });
    target.select();
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function resizeCheck(n, m) {
    if (n > 50000) throw Error('Use at most 50,000 data rows per sheet. Split larger sheets before loading.');
    if (m > maxColumns || n * m > 1000000)
      throw Error(`Use at most ${maxColumns} columns and 1,000,000 cells per sheet.`);
  }
  function setSheet(data, useHeader, isTemplate = false) {
    const width = data.reduce((max, row) => Math.max(max, row.length), 0);
    if (!width || !data.length) throw Error('This sheet has no cells.');
    resizeCheck(data.length - Number(useHeader), width);
    completed.clear();
    savedKeys.clear();
    sourceHeader = useHeader ? data[0].slice() : null;
    header.checked = useHeader;
    columns = Array.from({ length: width }, (_, j) =>
      model.column(kind, sourceHeader?.[j] ?? (isTemplate ? template[j] : '')),
    );
    if (isTemplate && window.sfUnits?.metric) {
      const defaults = { oil:'m³/d', gas:'Sm³/d', water:'m³/d', gor:'Sm³/m³', whp:'bar(a)', depth:'m' };
      for (const col of columns) if (defaults[col.key]) col.unit = defaults[col.key];
    }
    rows = data.slice(+useHeader).map((row) => row.slice());
    if (!rows.length) rows = [[]];
    start = 0;
    grid.scrollTop = grid.scrollLeft = 0;
    if (columns.some((c) => wellKey(c.key))) wellSelect.value = '';
    invalidate();
    renderGrid();
  }
  function clearSource() {
    sheets = [];
    el('#sheetTabLabel').hidden = true;
    el('#sheetName').textContent = 'Drop Excel or CSV here';
  }
  function reset() {
    clearSource();
    policy.value = 'insert';
    if (!logs) el('#sheetMultiplier').value = '1';
    if (logs) {
      el('#sheetLog').value = context?.log_name || 'Open hole';
      el('#sheetNull').value = '';
    }
    setSheet(
      Array.from({ length: 8 }, () => template.map(() => '')),
      false,
      true,
    );
    if (context?.well_id && db.wells.some((w) => w.id == context.well_id)) {
      wellSelect.value = String(context.well_id);
      columns[0].key = '';
      renderGrid();
    }
    dirtySheet(false);
  }
  function replaceSheet(data) {
    if (!data.length || !data.some(model.populated)) throw Error('No data found in this sheet.');
    setSheet(data, model.headerLikely(kind, data[0]));
    if (!logs) el('#sheetMultiplier').value = '1';
    dirtySheet();
  }
  function pasted(text, target) {
    if (!text.trim()) return;
    const block = window.SheetFiles.parse(text);
    const i = +(target.dataset.row || 0),
      j = +(target.dataset.col || 0);
    const width = block.reduce((max, row) => Math.max(max, row.length), 0);
    if (
      target === el('#sheetPaste') ||
      (!count() && i === 0 && j === 0 && model.headerLikely(kind, block[0] || []))
    ) {
      if (count() && !mayReplace()) return;
      replaceSheet(block);
      clearSource();
      el('#sheetName').textContent = 'Pasted cells';
      return focusCell(0, 0);
    }
    const n = Math.max(rows.length, i + block.length),
      m = Math.max(columns.length, j + width);
    resizeCheck(n, m);
    if (
      completed.size &&
      (completed.has(batch().index) || i + block.length > batch().end || m > columns.length)
    )
      throw Error('Paste inside the current batch and existing columns.');
    while (rows.length < n) rows.push([]);
    while (columns.length < m) columns.push(model.column(kind, ''));
    block.forEach((values, r) => values.forEach((value, c) => (rows[i + r][j + c] = value)));
    dirtySheet();
    invalidate();
    renderGrid();
    focusCell(i, j);
  }
  async function load(file) {
    if (!file || !mayReplace()) return;
    const read = await window.SheetFiles.read(file);
    if (!read.length) throw Error('No worksheets found.');
    const index = read.findIndex((s) => s.rows.some(model.populated));
    if (index < 0) throw Error('No data found in this file.');
    replaceSheet(read[index].rows);
    sheets = read;
    const tab = el('#sheetTab');
    tab.innerHTML = opts([['', 'Choose worksheet'], ...sheets.map((s, i) => [i, s.name])], '');
    el('#sheetTabLabel').hidden = sheets.length === 1;
    el('#sheetName').textContent = file.name;
    tab.value = tab.dataset.loaded = String(index);
  }
  async function preview() {
    invalidate();
    const options = controls();
    if (logs && options.nullValue && !Number.isFinite(+options.nullValue))
      throw Error('Enter a numeric null value or leave it blank.');
    const b = batch();
    const selected = rows.slice(b.first, b.end);
    const { payload, indices, errors } = model.prepare(kind, columns, selected, {
      ...options,
      allowEmpty: b.count > 1,
    });
    if (errors.length) return showIssues(errors.map((e) => ({ ...e, index: e.index + b.first })));
    const repeated = [];
    payload.rows.forEach((record, i) => {
      indices[i] += b.first;
      if (savedKeys.has(model.batchKey(record, wellIDs)))
        repeated.push({
          index: indices[i],
          message: 'This record appeared in an earlier batch. Remove the duplicate values from this row.',
        });
    });
    if (repeated.length) return showIssues(repeated);
    const result = payload.rows.length
      ? await api('bulkPreview', payload)
      : { ok: true, rows: 0, inserts: 0, updates: 0, skipped: 0 };
    if (!editor.isConnected) return;
    if (!result.ok || (payload.rows.length && !result.token)) {
      const list = result.errors.map(({ row, message }) => ({ index: indices[row - 1], message }));
      return showIssues(list, result.error_count);
    }
    const n = result.inserts + result.updates;
    resultBox.className = 'sheet-valid';
    resultBox.innerHTML = `<b>${esc(field().name)} · ${b.count > 1 ? 'Batch ' + (b.index + 1) + ' · ' : ''}${fmt(result.rows)} rows reviewed</b>
      <div class="line wrap"><span>${fmt(result.inserts)} new</span><span>${fmt(result.updates)} updates</span>
      <span>${fmt(result.skipped)} skipped</span></div>`;
    if (!logs && payload.rows.length) {
      const preview = document.createElement('div');
      const example = payload.rows.find((r) => ['oil','gas','water'].some(k => r[k] != null));
      refreshExample = () => {
        const u = operationUnits();
        const values = ['oil','gas','water'].filter((k) => example?.[k] != null)
          .map((k) => fmt(u.show(k, example[k]), 5) + ' ' + u.unit(k,true) + ' ' + k);
        preview.textContent = 'Volume multiplier ×' + fmt(options.multiplier) + (example
          ? ' · First supplied volumes after conversion (' + example.day + ') · ' + values.join(' · ')
          : ' · No direct volumes in this batch.');
      };
      refreshExample();
      if (options.multiplier === 1000) preview.className = 'warning';
      resultBox.append(preview);
    }
    const flags=window.FieldML?.reviewRows(payload.rows,logs) || [];
    if(flags.length) {
      const report=document.createElement('details');
      report.innerHTML=`<summary>${fmt(flags.length)} unusual measurements to review</summary><p>Modified z-score above 4.5 within a well and column in this batch. This check skips small groups and columns with zero median absolute deviation. No measurements have been changed.</p>`;
      for (const f of flags.slice(0,12)) {
        const line=document.createElement('p');
        line.textContent='Row '+rowNumber(indices[f.i])+' · '+f.key+' · score '+fmt(f.score,1);
        report.append(line);
      }
      resultBox.append(report);
    }
    resultBox.hidden = false;
    resultBox.scrollIntoView({ block: 'nearest' });
    if (!n && b.count === 1) {
      el('#sheetStatus').textContent = 'No changes to save.';
      return;
    }
    checked = { ...payload, token: result.token };
    btn('preview').classList.remove('primary');
    btn('commit').hidden = false;
    btn('commit').textContent = n
      ? `Save ${fmt(n)} ${n === 1 ? 'change' : 'changes'}`
      : 'Continue without changes';
    el('#sheetStatus').textContent =
      'Review the totals before saving. Editing the sheet will require a new preview.';
  }
  async function commit() {
    if (!checked) return;
    const saved = checked.rows.length
      ? await api('bulkCommit', checked)
      : { inserts: 0, updates: 0, skipped: 0 };
    if (logs && checked.rows.length) {
      const first = checked.rows[0];
      const id =
        first.well_id || db.wells.find((w) => w.name.toLowerCase() === first.well?.toLowerCase())?.id;
      window.logContext = { well_id: Number(id), log_name: checked.log_name };
    }
    const message = `${fmt(saved.inserts)} added · ${fmt(saved.updates)} updated · ${fmt(saved.skipped)} skipped`;
    if (!editor.isConnected) return;
    const b = batch();
    completed.add(b.index);
    for (const record of checked.rows) savedKeys.add(model.batchKey(record, wellIDs));
    checked = null;
    btn('commit').hidden = true;
    if (completed.size < b.count) {
      let next = b.index;
      do {
        next = (next + 1) % b.count;
      } while (completed.has(next));
      chooseBatch(next);
      el('#sheetStatus').textContent =
        `Batch ${b.index + 1} complete · ${message}. Review batch ${next + 1}.`;
      el('#batchBar').scrollIntoView({ block: 'nearest' });
      toast(`Batch ${b.index + 1} complete · ${message}`);
      return;
    }
    dirtySheet(false);
    toast(b.count > 1 ? `All ${b.count} batches complete` : message);
    period.end = '';
    try {
      await refresh();
      await navigate(kind);
    } catch (e) {
      toast('Saved successfully. Reload to see your changes.');
    }
  }
  // Disable editing for the duration of reads and requests. A preview token
  // must always correspond to exactly the cells currently visible to the user.
  async function run(fn, message) {
    if (busy) return;
    const status = el('#sheetStatus'),
      before = status.textContent;
    if (message) {
      busy = editor.inert = true;
      editor.setAttribute('aria-busy', 'true');
      status.textContent = message;
    }
    try {
      await fn();
    } catch (e) {
      if (editor.isConnected) showIssues([{ message: e.message }]);
    } finally {
      if (message) {
        busy = editor.inert = false;
        editor.removeAttribute('aria-busy');
        if (status.textContent === message) status.textContent = before;
      }
    }
  }
  function edit(e) {
    const node = e.target,
      d = node.dataset;
    if (d.row !== undefined) {
      rows[+d.row][+d.col] = node.value;
      updateCount();
    } else if (d.code !== undefined) columns[+d.code].mnemonic = node.value;
    else if (d.unit !== undefined) columns[+d.unit].unit = node.value;
    else if (!['sheetNull', 'sheetLog'].includes(node.id)) return;
    dirtySheet();
    if (checked || !resultBox.hidden) invalidate();
  }
  function change(e) {
    const node = e.target,
      d = node.dataset;
    if (node === batchSelect) return chooseBatch(+node.value);
    if (node.id === 'sheetTab') {
      const i = node.value;
      node.value = node.dataset.loaded ?? '';
      if (!i || !mayReplace()) return;
      replaceSheet(sheets[+i].rows);
      node.value = node.dataset.loaded = i;
      return;
    }
    if (node === header) {
      const useHeader = node.checked;
      node.checked = !useHeader;
      const raw = sourceHeader ? [sourceHeader, ...rows] : [...rows];
      // Preserve the width of a ragged sheet including columns added by hand.
      raw[0] = Array.from({ length: columns.length }, (_, j) => raw[0][j] ?? '');
      setSheet(raw, useHeader);
    } else if (d.map !== undefined) {
      const c = columns[+d.map];
      const guessed = model.column(kind, c.source);
      c.key = node.value;
      c.unit = c.key === guessed.key ? guessed.unit : model.units(c.key)[0] || '';
      if (c.key === 'curve') c.mnemonic = c.mnemonic ?? c.source.toUpperCase();
      if (wellKey(c.key)) wellSelect.value = '';
      renderGrid();
    } else if (node === wellSelect) {
      if (node.value) {
        for (const c of columns) if (wellKey(c.key)) c.key = '';
        renderGrid();
      }
    } else if (d.unit !== undefined) columns[+d.unit].unit = node.value;
    else if (node !== policy && node.id !== 'sheetMultiplier') return;
    dirtySheet();
    invalidate();
  }
  function remove(kind, i) {
    if (kind === 'delRow') {
      if (model.populated(rows[i]) && !confirm(`Remove row ${rowNumber(i)} from this sheet?`)) return;
      rows.splice(i, 1);
      if (!rows.length) rows = [[]];
    } else {
      if (columns.length <= 1) throw Error('Keep at least one column.');
      if (
        rows.some((r) => String(r[i] ?? '').trim()) &&
        !confirm(`Remove column ${model.address(i)} from this sheet?`)
      )
        return;
      columns.splice(i, 1);
      sourceHeader?.splice(i, 1);
      rows.forEach((row) => row.splice(i, 1));
    }
    dirtySheet();
    invalidate();
    renderGrid();
  }
  function addRow() {
    resizeCheck(rows.length + 1, columns.length);
    invalidate();
    rows.push([]);
    start = Math.floor((rows.length - 1) / pageSize) * pageSize;
    renderGrid();
    focusCell(rows.length - 1, 0);
  }
  function addColumn() {
    resizeCheck(rows.length, columns.length + 1);
    columns.push(model.column(kind, ''));
    invalidate();
    renderGrid();
    el(`[data-map="${columns.length - 1}"]`).focus();
  }
  function key(e) {
    const target = e.target;
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || target.dataset.row === undefined) return;
    let i = +target.dataset.row,
      j = +target.dataset.col;
    switch (e.key) {
      case 'ArrowDown':
        i++;
        break;
      case 'ArrowUp':
        i--;
        break;
      case 'ArrowLeft':
        if (target.selectionStart > 0) return;
        j--;
        break;
      case 'ArrowRight':
        if (target.selectionEnd < target.value.length) return;
        j++;
        break;
      case 'Enter':
        i += e.shiftKey ? -1 : 1;
        break;
      case 'Tab':
        j += e.shiftKey ? -1 : 1;
        if (j < 0) {
          i--;
          j = columns.length - 1;
        }
        if (j === columns.length) {
          i++;
          j = 0;
        }
        if (i < batch().first || i === batch().end) return;
        break;
      case 'Delete':
        e.preventDefault();
        target.value = '';
        return edit(e);
      default:
        return;
    }
    e.preventDefault();
    if (e.key === 'Enter' && i === rows.length && !btn('addRow').disabled) addRow();
    focusCell(i, j);
  }
  content.addEventListener('click', (e) => {
    const command = e.target.closest('[data-sheet]')?.dataset.sheet;
    if (!command) return;
    const [op, n] = command.split('-');
    if (op === 'preview') return run(preview, 'Validating all rows…');
    if (op === 'commit') return run(commit, 'Saving changes…');
    run(() => {
      switch (op) {
        case 'upload':
          return el('#sheetFile').click();
        case 'csv':
        case 'xlsx':
          return window.SheetFiles.template(kind, op);
        case 'clear':
          if (mayReplace()) reset();
          break;
        case 'prev':
        case 'next':
          start += op === 'prev' ? -pageSize : pageSize;
          grid.scrollTop = 0;
          renderGrid();
          break;
        case 'issue':
          return focusCell(issues[+n].index, issues[+n].column ?? 0);
        case 'delRow':
        case 'delColumn':
          return remove(op, +n);
        case 'addRow':
          return addRow();
        case 'addColumn':
          return addColumn();
      }
    });
  });
  editor.addEventListener('input', edit);
  editor.addEventListener('keydown', (e) => run(() => key(e)));
  editor.addEventListener('change', (e) => {
    if (e.target.id === 'sheetFile') {
      const file = e.target.files[0];
      e.target.value = '';
      return run(() => load(file), 'Reading file…');
    }
    run(() => change(e));
  });
  editor.addEventListener('paste', (e) => {
    if (e.target.id !== 'sheetPaste' && e.target.dataset.row === undefined) return;
    const text = e.clipboardData?.getData('text/plain');
    if (!text) return;
    e.preventDefault();
    run(() => pasted(text, e.target));
  });
  editor.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    el('#sheetDrop').classList.add('dragging');
  });
  editor.addEventListener('dragleave', (e) => {
    if (!editor.contains(e.relatedTarget)) el('#sheetDrop').classList.remove('dragging');
  });
  editor.addEventListener('drop', (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    el('#sheetDrop').classList.remove('dragging');
    run(() => load(e.dataTransfer.files[0]), 'Reading file…');
  });
  reset();
}

window.addEventListener('beforeunload', (e) => {
  if ($('#importer')?.dataset.dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
});
