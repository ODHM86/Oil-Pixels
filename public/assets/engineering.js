'use strict';
function wellInputs(w) {
  if (!w) return {};
  const d = { ...w, pressure: w.pr };
  if (+w.hours > 0 && +w.oil + +w.water > 0) {
    d.rate = (((+w.oil + +w.water) * 24) / w.hours).toFixed(3);
    d.water_cut = cut(w).toFixed(3);
    if (+w.oil > 0) {
      d.qi = ((w.oil * 24) / w.hours).toFixed(3);
      if (w.gas != null) d.gor = ((1000 * w.gas) / w.oil).toFixed(3);
    }
  }
  return d;
}

/* Quantities are stored in the API's field basis. Unit preferences affect the
 * editor and its read-only projections only, including charts and downloads. */
const EngineeringUnits = (() => {
  const barrel = 0.158987294928,
    foot = 0.3048,
    pascal = 6894.757293168;
  const linear = (unit, scale = 1, offset = 0) => ({
    unit,
    scale,
    show: (v) => v * scale + offset,
    base: (v) => (v - offset) / scale,
  });
  const definitions = {
    psia: [
      'Absolute pressure',
      linear('psia'),
      linear('bara', pascal / 1e5),
      linear('kPa abs', pascal / 1e3),
      linear('MPa abs', pascal / 1e6),
    ],
    '°F': [
      'Temperature',
      linear('°F'),
      linear('°C', 5 / 9, (-32 * 5) / 9),
      linear('K', 5 / 9, (459.67 * 5) / 9),
    ],
    'scf/STB': [
      'Gas–oil ratio',
      linear('scf/STB'),
      linear('Sm³/m³', foot ** 3 / barrel),
      linear('Mscf/STB', 1 / 1000),
    ],
    'STB/d': ['Liquid rate', linear('STB/d'), linear('m³/d', barrel), linear('m³/h', barrel / 24)],
    'Mscf/d': [
      'Standard gas rate',
      linear('Mscf/d'),
      linear('Sm³/d', foot ** 3 * 1000),
      linear('MMscf/d', 1 / 1000),
    ],
    ft: ['Length and depth', linear('ft'), linear('m', foot)],
    in: ['Pipe dimensions', linear('in'), linear('mm', 25.4), linear('cm', 2.54)],
    'dyn/cm': ['Surface tension', linear('dyn/cm'), linear('mN/m'), linear('N/m', 1 / 1000)],
    acres: [
      'Area',
      linear('acres'),
      linear('ha', (43560 * foot ** 2) / 10000),
      linear('km²', (43560 * foot ** 2) / 1e6),
      linear('m²', 43560 * foot ** 2),
    ],
    STB: [
      'Stock-tank oil',
      linear('STB'),
      linear('m³', barrel),
      linear('MSTB', 1 / 1000),
      linear('MMSTB', 1 / 1e6),
    ],
    rb: ['Reservoir volume', linear('rb'), linear('rm³', barrel)],
    'rb/STB': ['Oil FVF', linear('rb/STB'), linear('rm³/m³')],
    'rb/Mscf': ['Gas FVF', linear('rb/Mscf'), linear('rm³/Sm³', barrel / (1000 * foot ** 3))],
    cP: ['Viscosity', linear('cP'), linear('mPa·s'), linear('Pa·s', 1 / 1000)],
    'kg/m³': [
      'Density',
      linear('kg/m³'),
      linear('kg/m³'),
      linear('lb/ft³', foot ** 3 / 0.45359237),
      linear('g/cm³', 1 / 1000),
    ],
    kW: ['Shaft power', linear('kW'), linear('kW'), linear('hp', 1000 / 745.69987158227)],
    '%': ['Percentages', linear('%'), linear('%'), linear('fraction', 0.01)],
    '%/yr': ['Nominal decline', linear('%/yr'), linear('%/yr'), linear('1/yr', 0.01)],
  };
  const extra = {
    pvt: ['rb/STB', 'rb/Mscf', 'cP', 'kg/m³'],
    lift: ['kW'],
    volumetrics: ['rb'],
    decline: ['STB'],
  };
  const dimensions = (mode, fields) => {
    const units = new Set([...fields.map((f) => f.unit), ...(extra[mode] || [])]);
    return Object.keys(definitions).filter((u) => units.has(u));
  };
  const options = (u) => [...new Set(definitions[u].slice(1).map((choice) => choice.unit))];
  const preset = (metric) =>
    Object.fromEntries(Object.entries(definitions).map(([u, d]) => [u, d[metric ? 2 : 1].unit]));
  function build(prefs) {
    const all = Object.create(null);
    for (const [key, def] of Object.entries(definitions)) {
      all[key] = def.slice(1).find((d) => d.unit === prefs?.[key]) || def[1];
    }
    // A change in pressure, length or rate carries through composite units.
    const { psia: p, ft: l, 'STB/d': q } = all;
    const dp = p.unit.replace(/(a| abs)$/, '');
    all.psi = linear(dp, p.scale);
    all['STB/d/psi'] = linear(q.unit + '/' + dp, q.scale / p.scale);
    all['psi/ft'] = linear(dp + '/' + l.unit, p.scale / l.scale);
    all['ft MD'] = linear(l.unit + ' MD', l.scale);
    all['ft/s'] = linear(l.unit + '/s', l.scale);
    return (u) => all[u] || linear(u);
  }
  const session = new Map();
  const storageKey = () => 'strata.engineering.units.v1.' + (user.guest?'guest':user.id);
  function load() {
    const key = storageKey();
    if (session.has(key)) return session.get(key);
    try {
      return JSON.parse(localStorage.getItem(key)) || {};
    } catch {
      return {};
    }
  }
  function save(prefs) {
    const key = storageKey();
    session.set(key, prefs);
    try {
      localStorage.setItem(key, JSON.stringify(prefs));
    } catch {
      // Private browsing may disable persistence. Keep choices while the page is open.
    }
  }
  const rounded = (n) => +n.toPrecision(12);
  function fill(form, fields, values, convert) {
    for (const f of fields) {
      const el = form.elements.namedItem(f.key),
        d = convert(f.unit),
        v = values[f.key] ?? f.default;
      el.previousElementSibling.textContent = d.unit;
      el.min = rounded(d.show(f.min));
      el.max = rounded(d.show(f.max));
      el.title = el.min + ' – ' + el.max + ' ' + d.unit;
      // Retain unrounded field values so repeated unit changes never drift.
      el.dataset.base = v;
      el.value = v === '' ? '' : rounded(d.show(+v));
      el.dataset.shown = el.value;
    }
  }
  function read(form, fields, convert) {
    return Object.fromEntries(
      fields.map((f) => {
        const el = form.elements.namedItem(f.key);
        if (el.value === '') return [f.key, ''];
        if (el.value === el.dataset.shown) return [f.key, +el.dataset.base];
        if (+el.value === +el.min) return [f.key, f.min];
        if (+el.value === +el.max) return [f.key, f.max];
        return [f.key, convert(f.unit).base(+el.value)];
      }),
    );
  }
  function axis(label, convert) {
    const match = label.match(/ \(([^()]+)\)$/);
    if (!match) return { label, ...linear('') };
    const d = convert(match[1]);
    return { label: label.slice(0, match.index) + ' (' + d.unit + ')', ...d };
  }
  const numeric = (v, d) => (Number.isFinite(v) ? d.show(v) : v);
  function metrics(source, convert) {
    return source.map((m) => {
      const d = convert(m.unit);
      return { ...m, unit: d.unit, value: numeric(m.value, d) };
    });
  }
  function rows(source, convert) {
    const columns = Object.keys(source[0] || {}).map((k) => [k, axis(k, convert)]);
    return source.map((row) => Object.fromEntries(columns.map(([k, d]) => [d.label, numeric(row[k], d)])));
  }
  function charts(source, convert) {
    return source.map((chart) => {
      const x = axis(chart.xLabel, convert),
        y = axis(chart.yLabel, convert);
      return {
        ...chart,
        xLabel: x.label,
        yLabel: y.label,
        series: chart.series.map((s) => ({
          ...s,
          unit: y.unit,
          points: s.points.map((p) => p && [numeric(p[0], x), numeric(p[1], y)]),
        })),
      };
    });
  }
  return { definitions, dimensions, options, preset, load, save, build, fill, read, metrics, rows, charts };
})();

let engineeringDisplay = EngineeringUnits.build({});
function exportEngineering() {
  if (!result || $('#dirty')) return;
  const rows = EngineeringUnits.rows(result.rows, engineeringDisplay);
  return csv(result.mode, rows, Object.keys(rows[0] || {}));
}

function unitControls(units) {
  return `<div class="eng-units">
    <div class="line between"><strong>Units</strong>
      <div class="segment" role="group" aria-label="Engineering unit presets">
        <button type="button" data-preset="field">Field</button>
        <button type="button" data-preset="metric">Metric</button>
      </div>
    </div>
    <details>
      <summary><span id="unit-title">Customize units</span></summary>
      <div class="pair">${units
        .map(
          (u) =>
            `<label>${esc(EngineeringUnits.definitions[u][0])}
          <select data-unit="${esc(u)}">${opts(EngineeringUnits.options(u))}</select></label>`,
        )
        .join('')}</div>
      <p>Presets apply across engineering modules. Pressure, length and rate choices also set gradient and productivity units.${units.includes('scf/STB') ? ' Standard gas volumes use 60 °F and 14.7 psia in all units.' : ''}</p>
    </details>
  </div>`;
}
async function engineering(turn) {
  const mode = page,
    m = schema[mode],
    w = well(activeWell);
  const inputs = currentCase?.result.inputs || (result?.mode === mode ? result.inputs : wellInputs(w));
  const units = EngineeringUnits.dimensions(mode, m.fields);
  const groups = [...new Set(m.fields.map((f) => f.group))];
  const exampleKeys =
    w && !currentCase && !result ? m.fields.filter((f) => inputs[f.key] == null).map((f) => f.key) : [];
  const controls = groups
    .map(
      (g) =>
        `<h3>${esc(g)}</h3><div class="pair">${m.fields
          .filter((f) => f.group === g)
          .map(
            (f) =>
              `<label>${esc(f.label)}${exampleKeys.includes(f.key) ? ' *' : ''} · <span></span><input name="${esc(f.key)}" type="number" step="any" required></label>`,
          )
          .join('')}</div>`,
    )
    .join('');
  const tip = currentCase
    ? 'Saved snapshot · ' + currentCase.name
    : w
      ? 'Prefilled from well and available data through ' +
        date(w.day, true) +
        '. Check all values, including example defaults. Gas volume must exclude injected gas.'
      : 'Illustrative inputs. Replace with calibrated field values.';
  $('#content').innerHTML =
    heading(button('nav', 'Saved cases', 'cases', '', 'cases'), m.description) +
    `<div class="eng"><section class="card controls"><div class="cap"><h2>Inputs</h2>${button('reset', 'Reset', '', 'link')}</div>
    ${unitControls(units)}
    ${mode === 'volumetrics' ? '' : `<label>Load well<select id="source">${opts([['', 'Example inputs'], ...wellOpts()], activeWell, true)}</select></label>`}
    <p class="hint">${esc(tip)}${exampleKeys.length ? '<br><b>* Example value. Verify before use.</b>' : ''}</p><form id="calc">${controls}<p role="alert" id="issue" hidden></p>
    <button class="primary wide">${icon('run')} Run calculation</button></form></section>
    <div class="eng-display"><section class="card equation" aria-labelledby="equation-title"></section>
      <div id="results"></div></div></div>`;
  if ($('#source'))
    $('#source').onchange = guard(async (e) => {
      activeWell = e.target.value;
      result = currentCase = compare = null;
      await render();
    });

  const form = $('#calc');
  const read = () => EngineeringUnits.read(form, m.fields, engineeringDisplay);
  function showUnits(prefs, values) {
    engineeringDisplay = EngineeringUnits.build(prefs);
    const { preset } = EngineeringUnits;
    const match = (set) => units.every((u) => engineeringDisplay(u).unit === set[u]);
    const active = match(preset(false)) ? 'field' : match(preset(true)) ? 'metric' : 'custom';
    for (const b of $$('.eng-units [data-preset]')) {
      const chosen = active === b.dataset.preset;
      b.classList.toggle('sel', chosen);
      b.setAttribute('aria-pressed', String(chosen));
    }
    $('#unit-title').textContent = active === 'custom' ? 'Custom units' : 'Customize units';
    for (const s of $$('.eng-units select')) s.value = engineeringDisplay(s.dataset.unit).unit;
    EngineeringUnits.fill(form, m.fields, values, engineeringDisplay);
    const equation = $('.equation');
    const expanded = $('details', equation)?.open;
    equation.innerHTML = engineeringEquation(mode, engineeringDisplay);
    $('details', equation).open = !!expanded;
  }
  function changeUnits(prefs) {
    const dirty = !!$('#dirty');
    showUnits(prefs, read());
    EngineeringUnits.save(prefs);
    if (result?.mode === mode) {
      outputs();
      if (dirty) markDirty();
    }
  }
  for (const b of $$('.eng-units [data-preset]')) {
    b.onclick = () => window.sfUnits.setMetric(b.dataset.preset === 'metric');
  }
  for (const s of $$('.eng-units select')) {
    s.onchange = () => {
      const prefs = Object.fromEntries(
        Object.keys(EngineeringUnits.definitions).map((u) => [u, engineeringDisplay(u).unit]),
      );
      changeUnits({ ...prefs, [s.dataset.unit]: s.value });
      $('#unit-system').value=window.sfUnits.selector();
    };
  }
  form.applyPreset = changeUnits;
  showUnits(EngineeringUnits.load(), inputs);
  function markDirty() {
    $('#results').parentElement.querySelector(':scope > .op-snapshot')?.remove();

    $('#results').classList.add('stale');
    $$('#results button,#results select').forEach((el) => (el.disabled = true));
    $('#dirty')?.remove();
    $('#results').insertAdjacentHTML(
      'afterbegin',
      '<p id="dirty" class="warning">Inputs changed. Run the calculation to update these results.</p>',
    );
  }
  form.oninput = () => {
    $('#issue').hidden = true;
    markDirty();
  };
  form.onsubmit = guard(async (e) => {
    e.preventDefault();
    const btn = $('.primary', form);
    $('#issue').hidden = true;
    btn.disabled = true;
    try {
      const submitted = read();
      const r = await api('compute', { mode, inputs: submitted });
      if (turn !== requestId || JSON.stringify(submitted) !== JSON.stringify(read())) return;
      currentCase = compare = null;
      result = r;
      outputs();
    } finally {
      btn.disabled = false;
    }
  });
  if (currentCase) {
    result = currentCase.result;
    outputs();
  } else if (result?.mode === mode) outputs();
  else if (form.checkValidity()) form.requestSubmit();
  else
    $('#results').innerHTML = empty(
      'Some well inputs are outside this model’s range. Review them before running.',
    );
}
function outputs() {
  const raw = result,
    el = $('#results');
  const expanded = $('details', el)?.open;
  if (window.opCapture) opCapture(raw.mode,raw.inputs,raw,el.parentElement);
  const r = {
    ...raw,
    metrics: EngineeringUnits.metrics(raw.metrics, engineeringDisplay),
    rows: EngineeringUnits.rows(raw.rows, engineeringDisplay),
    charts: EngineeringUnits.charts(raw.charts, engineeringDisplay),
  };
  const saved = compare ? EngineeringUnits.metrics(compare.result.metrics, engineeringDisplay) : [];
  el.className = '';
  const prev = db.cases.filter((c) => c.mode === page && c.id !== currentCase?.id);
  const palette = ['#099d86', '#497fe8', '#e19830', '#9464c7', '#ba5a72'];
  el.innerHTML = `<section class="card output">
    <div class="cap wrap"><h2${currentCase ? ' translate="no"' : ''}>${currentCase ? esc(currentCase.name) : 'Results'}</h2>
    <div class="line">${button('resultsCsv', 'CSV', 'download')}${canWrite() ? button('saveCase', 'Save case', 'plus', 'save') : ''}</div></div>
    <div class="metrics">${r.metrics.map((m) => `<div><small>${esc(m.label)}</small><b>${sig(m.value)} <small>${esc(m.unit)}</small></b></div>`).join('')}</div>
    <p class="method">${esc(r.method)}</p></section>
    <div class="warning">Screening estimates only. Verify against field tests, PVT measurements and equipment limits before operational use. ${r.warnings.map((s) => '<br>' + esc(s)).join('')}</div>
    ${
      prev.length
        ? `<section class="card compare"><label>Compare results<select id="compare">${opts([['', 'Choose another saved case'], ...prev.map((c) => [c.id, c.name + ' · ' + c.created_at])], compare?.id, true)}</select></label>${
            compare
              ? table(
                  ['Parameter', 'Current', 'Saved', 'Change'],
                  r.metrics
                    .map((m) => {
                      const v = saved.find((n) => n.label === m.label && n.unit === m.unit)?.value;
                      return `<tr><td>${esc(m.label)} · ${esc(m.unit)}</td><td>${sig(m.value)}</td><td>${sig(v)}</td><td>${sig(v != null && m.value != null ? m.value - v : null)}</td></tr>`;
                    })
                    .join(''),
                )
              : ''
          }</section>`
        : ''
    }
    ${r.charts
      .map(
        (ch, i) => `<section class="card plot"><div class="cap"><h2>${esc(ch.title)}</h2></div>
      <div class="legend">${ch.series.map((s, j) => `<span><i class="dot" style="background:${palette[j % 5]}"></i>${esc(s.label)}</span>`).join('')}</div>
      <div class="chart" id="plot${i}"></div></section>`,
      )
      .join('')}
    ${
      r.rows.length
        ? `<details class="card"><summary>Computed data · ${r.rows.length} rows</summary>${table(
            Object.keys(r.rows[0]).map(esc),
            r.rows
              .map(
                (row) =>
                  '<tr>' +
                  Object.keys(r.rows[0])
                    .map((k) => '<td>' + (typeof row[k] === 'string' ? esc(row[k]) : sig(row[k])) + '</td>')
                    .join('') +
                  '</tr>',
              )
              .join(''),
          )}</details>`
        : ''
    }`;
  if (expanded && $('details', el)) $('details', el).open = true;
  if ($('#compare'))
    $('#compare').onchange = guard(async (e) => {
      const id = e.target.value;
      const selected = id ? await api('case', { id }) : null;
      if (result !== raw || $('#compare') !== e.target || e.target.value !== id || $('#dirty')) return;
      compare = selected;
      outputs();
    });
  r.charts.forEach((ch, i) => {
    const plot = $('#plot' + i);
    plot.redraw = () =>
      chart(
        plot,
        ch.series.map((s, j) => ({ ...s, color: palette[j % 5] })),
        {
          xLabel: ch.xLabel,
          yLabel: ch.yLabel,
          zero: false,
          markerUnits: r.metrics.slice(0, 2).map((m) => m.unit),
          marker: r.mode === 'nodal' && i === 0 ? r.metrics.slice(0, 2).map((m) => m.value) : null,
        },
      );
    plot.redraw();
  });
}

/* Equations follow src/Engineering.php and docs/engineering.md. Coefficients
 * in the lead equations are rescaled for the selected display units. */
function engineeringEquation(mode, convert) {
  const unit = (u) => esc(convert(u).unit);
  const scale = (u) => convert(u).scale;
  const coeff = (v) => +v.toPrecision(9);
  const citation = (name, link) =>
    `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(name)}${icon('external')}</a>`;
  const refs = {
    standing: citation(
      'Standing',
      'https://blasingame.engr.tamu.edu/z_zCourse_Archive/P663_14B/P663_14B_Lectures/P663_14B_Mod_01c_RESENG_%28Reservoir_Fluids%29_%5Bv20140727%5D_%28pdf%29.pdf#page=47',
    ),
    vb: citation(
      'Vasquez & Beggs',
      'https://onepetro.org/JPT/article-abstract/32/06/968/121824/Correlations-for-Fluid-Physical-Property',
    ),
    br: citation(
      'Beggs & Robinson',
      'https://onepetro.org/JPT/article-abstract/27/09/1140/164958/Estimating-the-Viscosity-of-Crude-Oil-Systems',
    ),
    dak: citation('Dranchuk & Abou-Kassem', 'https://doi.org/10.2118/75-03-03'),
    lge: citation('Lee et al.', 'https://doi.org/10.2118/1340-PA'),
    vogel: citation('Vogel', 'https://doi.org/10.2118/1476-PA'),
    bb: citation(
      'Beggs & Brill',
      'https://onepetro.org/JPT/article-abstract/25/05/607/165212/A-Study-of-Two-Phase-Flow-in-Inclined-Pipes',
    ),
    colebrook: citation('Colebrook', 'https://doi.org/10.1680/ijoti.1939.13150'),
    esp: citation(
      'ESP handbook',
      'https://dam.bakerhughes.com/m/4e3805415bea2412/original/Baker-Hughes-submersible-pump-handbook-Version-13.pdf',
    ),
    lift: citation(
      'SPE gas lift design',
      'https://onepetro.org/spe/general-information/1639/Gas-lift-system-design',
    ),
    volume: citation(
      'Reservoir engineering notes',
      'https://uomosul.edu.iq/en/petroleumengineering/wp-content/uploads/sites/8/2023/09/Applied-Petroleum-Reservoir-Engineering.pdf#page=46',
    ),
    arps: citation('Arps', 'https://doi.org/10.2118/945228-G'),
  };
  const pressure = unit('psia'),
    rate = unit('STB/d'),
    length = unit('ft');
  const ipr = `<h3>Composite inflow</h3>
    <div class="math">Q = Q<sub>s</sub> + (J P<sub>s</sub> / 1.8) [1 − 0.2r − 0.8r²]</div>
    <p>Below P<sub>s</sub> = min(P<sub>r</sub>, P<sub>b</sub>), use the Vogel curve with r = P<sub>wf</sub> / P<sub>s</sub> and Q<sub>s</sub> = J (P<sub>r</sub> − P<sub>s</sub>). Above this threshold or at 100% water cut, use Q = J (P<sub>r</sub> − P<sub>wf</sub>).</p>
    <p>J is the liquid productivity index in ${unit('STB/d/psi')}. P<sub>r</sub>, P<sub>b</sub> and P<sub>wf</sub> are reservoir, bubble-point and flowing bottomhole pressure in ${pressure}. Water cut stays fixed.</p>`;
  const horizontal = mode === 'horizontal';
  const traverse = `<h3>Beggs–Brill pressure gradient in SI units</h3>
    <div class="math">G = [${horizontal ? '' : 'ρ<sub>s</sub> g sin θ + '}f<sub>tp</sub> ρ<sub>n</sub> v² / (2D)] / (1 − E<sub>k</sub>)</div>
    <div class="math">E<sub>k</sub> = ρ<sub>s</sub> v v<sub>sg</sub> / P</div>
    <p>G is in Pa/m before conversion to ${unit('psi/ft')}. The no-slip density ρ<sub>n</sub> sets friction. The slip density ρ<sub>s</sub> uses liquid holdup. Both are in kg/m³. ${horizontal ? 'The level pipe has no gravity term.' : 'The inclination θ is arcsin(TVD / MD) and g is gravity.'}</p>
    <p>D is bore diameter in metres. The mixture velocity v and superficial gas velocity v<sub>sg</sub> use m/s. P is absolute pressure in Pa. The friction factor f<sub>tp</sub> applies a two-phase correction to Darcy friction, with Colebrook for turbulent flow.</p>
    <p>The solver integrates by midpoint steps using local fluid properties. It stops at an acceleration fraction E<sub>k</sub> of 0.5. Fit the profile to measured pressures. Fittings, transients and slug tracking are excluded.</p>`;

  let title, formula, describe, basis, details, sources;
  switch (mode) {
    case 'pvt': {
      const t = { '°F': 'T', '°C': '(1.8T + 32)', K: '(1.8T − 459.67)' }[unit('°F')];
      const g = scale('scf/STB') === 1 ? 'γ<sub>g</sub>' : `(${coeff(scale('scf/STB'))} γ<sub>g</sub>)`;
      title = 'Standing bubble point';
      formula = `P<sub>b</sub> = ${coeff(18.2 * scale('psia'))} [(R<sub>sb</sub> / ${g})<sup>0.83</sup> × 10<sup>0.00091${t} − 0.0125 API</sup> − 1.4]`;
      describe =
        'Standing’s equation calculates bubble-point pressure from solution gas, gas gravity, temperature and oil gravity.';
      basis = `P<sub>b</sub> in ${pressure} · R<sub>sb</sub> in ${unit('scf/STB')} · T in ${unit('°F')} · oil gravity in °API`;
      details = `<p>γ<sub>g</sub> is gas gravity relative to air. R<sub>sb</sub> is the dissolved gas per stock-tank volume of oil at the bubble point. Use conventional black oil with sweet gas. Compare estimates with laboratory tests.</p>
        <h3>Oil volume in the correlation’s field units</h3>
        <div class="math">B<sub>o</sub> = 0.972 + 0.000147 [R<sub>s</sub> √(γ<sub>g</sub> / γ<sub>o</sub>) + 1.25 T]<sup>1.175</sup></div>
        <p>Use T in °F and R<sub>s</sub> in scf/STB here. Oil gravity γ<sub>o</sub> = 141.5 / (131.5 + API). Below the bubble point, invert Standing for R<sub>s</sub>. Above it, hold R<sub>s</sub> at R<sub>sb</sub> and apply the Vasquez–Beggs correction B<sub>o</sub> = B<sub>ob</sub> (P<sub>b</sub> / P)<sup>C</sup>.</p>
        <div class="math">C = (5R<sub>sb</sub> + 17.2T − 1180γ<sub>g</sub> + 12.61 API − 1433) / 100000</div>
        <h3>Gas volume and viscosity</h3>
        <div class="math">B<sub>g</sub> = Z (T<sub>abs</sub> / T<sub>std</sub>) (P<sub>std</sub> / P)</div>
        <p>Use absolute temperatures and pressures on a consistent basis. The volume ratio uses a gas Z-factor of one at 60 °F and 14.7 psia. Dranchuk–Abou-Kassem gives Z at reservoir conditions. Lee et al. estimate gas viscosity. Beggs–Robinson gives oil viscosity with a Vasquez–Beggs correction above the bubble point.</p>`;
      sources = ['standing', 'vb', 'br', 'dak', 'lge'];
      break;
    }
    case 'nodal':
      title = 'Inflow and outflow balance';
      formula = 'P<sub>IPR</sub>(Q) = P<sub>wh</sub> + ∫<sub>0</sub><sup>MD</sup> G(x, Q) dx';
      describe =
        'Available bottomhole pressure equals wellhead pressure plus pressure loss integrated along the tubing.';
      basis = `Liquid Q in ${rate} · pressure in ${pressure} · gradient G in ${unit('psi/ft')} · depth x in ${length}`;
      details =
        `<p>The outflow side starts at the flowing wellhead pressure P<sub>wh</sub> and integrates to measured depth MD. A scan of 64 positive rates locates sign changes for bisection. The highest accepted intersection is reported. Tangencies can be missed.</p>` +
        ipr +
        traverse;
      sources = ['vogel', 'bb', 'colebrook'];
      break;
    case 'vlp':
    case 'horizontal':
      title = horizontal ? 'Flowline inlet pressure' : 'Vertical lift performance';
      formula = horizontal
        ? 'P<sub>in</sub> = P<sub>out</sub> + ∫<sub>0</sub><sup>L</sup> G(x) dx'
        : 'P<sub>wf</sub> = P<sub>wh</sub> + ∫<sub>0</sub><sup>MD</sup> G(x) dx';
      describe = horizontal
        ? 'Inlet pressure equals outlet pressure plus pressure loss integrated over the level pipe.'
        : 'Flowing bottomhole pressure equals wellhead pressure plus pressure loss integrated along the tubing.';
      basis = `Pressure in ${pressure} · gradient G in ${unit('psi/ft')} · distance x in ${length}`;
      details =
        (horizontal
          ? '<p>Integrate back from the known outlet pressure along length L at uniform temperature. The profile reports distance from the inlet.</p>'
          : '<p>Integrate from the wellhead to measured depth MD. Temperature changes linearly along constant-bore tubing at uniform inclination.</p>') +
        traverse;
      sources = ['bb', 'colebrook'];
      break;
    case 'lift': {
      const k = ((6894.757293168 / scale('psi')) * scale('ft')) / 0.3048;
      title = 'ESP head and stage count';
      formula = `H = ${coeff(k)} ΔP / (ρ<sub>L</sub> g) &ensp; N = ⌈H / H<sub>stage</sub>⌉`;
      describe =
        'Pump head is the pressure rise divided by liquid density and gravity with unit conversion. Divide by head per stage and round up.';
      basis = `Head H in ${length} · pressure rise ΔP in ${unit('psi')} · intake density ρ<sub>L</sub> in kg/m³ · g = 9.80665 m/s²`;
      details =
        `<p>ΔP is required discharge minus intake pressure, floored at zero. Use head per stage from the pump curve at duty. The estimate excludes gas interference, motor losses and viscosity derating.</p>
        <h3>Shaft power in SI units</h3>
        <div class="math">W = ΔP Q<sub>L</sub> / η</div>
        <p>Multiply pressure rise in Pa by local liquid flow in m³/s and divide by fractional efficiency η to get watts. Power is displayed in ${unit('kW')}.</p>
        <h3>Continuous gas lift</h3>
        <div class="math">P<sub>required</sub>(Q, Q<sub>g</sub>) ≤ P<sub>IPR</sub>(Q)</div>
        <p>At fixed liquid rate Q in ${rate}, test 31 injection rates Q<sub>g</sub> in ${unit('Mscf/d')} above the valve. Report the first sufficient rate and the rate at minimum bottomhole pressure separately. Check valve and compressor limits independently.</p>` +
        ipr +
        traverse;
      sources = ['esp', 'lift', 'vogel', 'bb', 'colebrook'];
      break;
    }
    case 'volumetrics': {
      const k = (((43560 * 0.3048 ** 3) / 0.158987294928) * scale('STB')) / (scale('acres') * scale('ft'));
      title = 'Original oil in place';
      formula = `N = ${coeff(k)} A h φ (1 − S<sub>wi</sub> − S<sub>gi</sub>) / B<sub>oi</sub>`;
      describe =
        'Multiply area, net pay, porosity and oil saturation, convert volume and divide by initial oil formation volume factor.';
      basis = `Stock-tank N in ${unit('STB')} · area A in ${unit('acres')} · net pay h in ${length} · B<sub>oi</sub> in ${unit('rb/STB')}`;
      details = `<p>The equation uses fractions for effective porosity φ and initial water and free gas saturations S<sub>wi</sub> and S<sub>gi</sub>. Enter these values as ${unit('%') === '%' ? 'percentages' : 'fractions'}. B<sub>oi</sub> is the initial oil formation volume factor.</p>
        <div class="math">N<sub>remaining</sub> = max(0, N × RF − N<sub>p</sub>)</div>
        <p>RF is the recovery fraction and N<sub>p</sub> is oil produced to date within the same boundary. The single-zone sensitivity varies recovery by up to 15 percentage points each way. It carries no reserves classification.</p>`;
      sources = ['volume'];
      break;
    }
    case 'decline':
      title = 'Arps decline';
      formula = 'q(t) = q<sub>i</sub> (1 + b D<sub>i</sub> t)<sup>−1/b</sup> &ensp; b &gt; 0';
      describe =
        'For positive b, rate equals initial rate times one plus b times initial nominal decline times time, raised to minus one over b.';
      basis = `Rate q in ${rate} · nominal decline entered in ${unit('%/yr')} · time t in years`;
      details = `<p>q<sub>i</sub> is initial oil rate, b is the decline exponent and D<sub>i</sub> is nominal annual decline as a fraction. Each forecast month represents 1/12 year.</p>
        <div class="math">q(t) = q<sub>i</sub> e<sup>−D<sub>i</sub> t</sup> &ensp; b = 0</div>
        <div class="math">N<sub>p</sub>(t) = ${coeff((365.25 * scale('STB')) / scale('STB/d'))} ∫<sub>0</sub><sup>t</sup> q(τ) dτ</div>
        <p>Forecast oil is in ${unit('STB')}. Integration uses 365.25 days per year, the logarithmic limit for b = 1 and flat rate at zero decline. The first economic cutoff or forecast horizon ends the run. There is no downtime or history fit.</p>`;
      sources = ['arps'];
      break;
    default:
      throw new Error('No equation for this module.');
  }
  return `<h2 id="equation-title"><span aria-hidden="true">ƒx</span> ${title}</h2>
    <div class="math" role="math" aria-label="${esc(describe)}">${formula}</div>
    <p class="basis">${basis}</p>
    <details><summary>Equation notes and sources</summary>${details}
      <div class="eq-links">${sources.map((k) => refs[k]).join('')}</div>
    </details>`;
}
