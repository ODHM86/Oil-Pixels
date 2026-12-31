'use strict';

window.ProjectStore = {
  async list(kind) {
    return (await api('projects', { kind, field: db.field })).rows;
  },
  load(id) {
    return api('project', { id, field: db.field });
  },
  save(kind, name, data, id = null, version = null) {
    if (!canWrite()) throw Error('This account has read-only access.');
    return api('saveProject', { kind, name, data, id, version, field: db.field });
  },
};
async function openAdministration(turn) {
  const status = await api('administration');
  if (turn !== requestId || !user.installer) return;
  const source = db.fields.find((f) => f.id === status.gatewayField);
  $('#content').innerHTML =
    heading('', 'Installer account · ' + user.email) +
    `<section class="card sf-release">
    <div><small>Installed release</small><h2>Oil Pixels ${esc(status.version)}</h2>
    <p>Inspect an upgrade package, verify its signature and install the release.</p></div>
    <a href="upgrade.php" class="button primary">${icon('upload')} Package upgrade</a></section>
    <section id="pta-admin" class="card sf-info" translate="no"></section>
    <div class="sf-columns"><section class="card sf-info"><h2>Access and history</h2>
      <p>Only the account that installed this workspace can manage users, view the audit trail or apply updates.</p>
      <div class="line wrap">${button('nav', 'Team access', 'users', '', 'users')}${button('nav', 'Activity log', 'audit', '', 'audit')}</div></section>
    <section class="card sf-info"><h2>System checks</h2>
      <div class="line between"><span>Package verification</span><strong>${status.signedPackages ? 'Ready' : 'Needs PHP zip and sodium'}</strong></div>
      <div class="line between"><span>Telemetry gateway</span><strong${source?.name?' translate="no"':''}>${status.gatewayField ? esc(source?.name || 'Review field ID') : 'Disabled'}</strong></div>
      <div class="line between"><span>Remote controls</span><strong>Simulation only</strong></div></section></div>
    <section class="card"><div class="cap"><h2>Database migrations</h2></div>
    ${table(['Schema version', 'Applied · UTC'], status.migrations.map((m) => `<tr><td>${esc(m.version)}</td><td>${esc(m.applied_at)}</td></tr>`).join(''))}</section>`;
  mountPtaAdmin($('#pta-admin'),status.ptaAddon);
}

let intelligenceContext = null;
document.addEventListener('sf:logout', () => {
  intelligenceContext = null;
});
function attachAdvisor() {
  if (schema[page]) return attachSensitivity();
  if (!['wells', 'assets', 'overview', 'production', 'logs'].includes(page)) return;
  const parent = $('#content .heading>.line');
  if (!parent || !db.wells.length || $('#sf-analyze')) return;
  const link = document.createElement('button');
  link.id = 'sf-analyze';
  link.innerHTML = icon('intelligence') + (page === 'logs' ? 'Analyze log' : 'Analyze rates');
  link.onclick = guard(async () => {
    intelligenceContext = {
      field: db.field,
      source: page === 'logs' ? 'logs' : 'field',
      well: page === 'logs' ? window.logContext?.well_id : page === 'production' ? wellFilter : '',
      reservoir: page === 'production' ? reservoirFilter : '',
      log: page === 'logs' ? window.logContext?.log_name : null,
    };
    await navigate('intelligence');
  });
  parent.prepend(link);
}
const insightSources = [
  ['field', 'Production history'],
  ['logs', 'Well log curves'],
  ['eia', 'EIA · US oil'],
  ['seg', 'SEG · Well logs'],
];
async function openIntelligence(turn) {
  const ctx = intelligenceContext?.field === db.field ? intelligenceContext : {};
  intelligenceContext = null;
  const initial = db.wells.length ? ctx.source || 'field' : 'eia';
  const choices = db.wells.length ? insightSources : insightSources.slice(2);
  $('#content').innerHTML =
    heading('', 'Train a local neural network and evaluate it on withheld measurements.') +
    `<section class="card sf-data"><div class="sf-controls"><label>Data source<select id="ml-source">${opts(choices, initial)}</select></label>
    <div id="ml-options"></div></div><div id="ml-content" aria-live="polite"></div></section>
    <section class="card sf-info sf-method"><h2>How to interpret these results</h2>
      <p>The network fits the first 80% of usable pairs and tests on the last 20%. A lower mean absolute error (MAE) indicates closer predictions. The reference repeats the previous measurement. Each prediction uses observed inputs, including prior observations in the test interval.</p>
      <p>Uneven reporting, changing well counts and workovers can dominate a field trend. An unusual residual is a reason to check the data. Nothing here updates a measurement or sends a control signal.</p>
      <details><summary>Model and datasets</summary><p>Inputs are standardized from training data. The network uses a fixed, seeded tanh hidden layer with a linear shortcut. Output weights minimize squared error with ridge regularization. The next period estimate refits all available pairs. Missing periods break training sequences.</p>
      <p>The bundled <a href="samples/eia-oil.csv" download>EIA oil series</a> and <a href="samples/seg-logs.csv" download>SEG SHRIMPLIN log</a> are separate public examples. They are never merged into field records. <a href="samples/SOURCES.txt" target="_blank" rel="noopener">Sources and licenses</a></p></details></section>`;
  const source = $('#ml-source'),
    options = $('#ml-options'),
    out = $('#ml-content');
  // Fit once using native source values. Display-only scaling keeps the
  // original split, residual ranking and neural predictions reproducible.
  let seq = 0, reproject = null;
  const targets = () => {
    const u = operationUnits();
    return [['oil','Oil · '+u.unit('oil')],['gas','Gas · '+u.unit('gas')],
      ['water','Water · '+u.unit('water')],['wcut','Water cut · %'],['gor','GOR · '+u.unit('gor')]];
  };
  watchModelUnits(() => {
    if (requestId !== turn) return;
    const signal = options.querySelector('[name=mlSignal]');
    if (signal) signal.innerHTML = opts(targets(), signal.value);
    reproject?.();
  });
  const current = (n) => requestId === turn && seq === n;
  // Well, log and curve identifiers are user data and may coincide with
  // ordinary English names. The parent label still follows the UI language.
  const namedSelect=(key,title,items,selected)=>
    `<label>${esc(title)}<select name="${key}">${opts(items, selected, true)}</select></label>`;
  function alertBox(err) {
    out.innerHTML = empty(err.message);
  }
  async function run(setup = false) {
    const n = ++seq,
      s = source.value;
    reproject = null;
    out.innerHTML = empty('Preparing measurements…');
    try {
      if (setup) {
        const pairs = wellOpts().filter(([id]) => !ctx.reservoir || well(id)?.reservoir_id == ctx.reservoir);
        options.innerHTML =
          s === 'field'
            ? namedSelect(
                'mlWell',
                'Well',
                [
                  [
                    '',
                    ctx.reservoir
                      ? db.reservoirs.find((r) => r.id == ctx.reservoir)?.name || 'Reservoir'
                      : 'All wells',
                  ],
                  ...pairs,
                ],
                ctx.well,
              ) +
              select(
                'mlSignal',
                'Target',
                targets(),
                ctx.signal || 'oil',
              ) +
              dateBtn()
            : s === 'logs'
              ? namedSelect('mlWell', 'Well', wellOpts(), ctx.well) + '<span id="ml-log-options"></span>'
              : `<a class="button" download href="samples/${s === 'eia' ? 'eia-oil' : 'seg-logs'}.csv">${icon('download')} Download example</a>`;
      }
      const wellId = options.querySelector('[name=mlWell]')?.value;
      if (s === 'field') {
        const r = await api('production', {
          field: db.field,
          start: db.start,
          end: db.end,
          well: wellId,
          reservoir: ctx.reservoir,
        });
        if (!current(n)) return;
        const map = new Map(r.series.map((item) => [item.day, item])),
          signal = $('[name=mlSignal]');
        const labels = Array.from({ length: db.days }, (_, i) => addDay(db.start, i));
        const values = labels.map((day) => {
          const v = map.get(day);
          // A missing gas report interrupts the time series and cannot be
          // used to calculate GOR. Measured zero remains a valid value.
          return !v || (['gas','gor'].includes(signal.value) && (v.gas == null || v.gas === ''))
            ? null
            : signal.value === 'wcut'
              ? cut(v)
              : signal.value === 'gor'
                ? gorValue(v)
                : +v[signal.value];
        });
        return show(
          labels,
          FieldML.series(values),
          opSource(signal.selectedOptions[0]),
          'Daily totals · ' + db.start + ' – ' + db.end,
          'Next day', signal.value,
        );
      }
      if (s === 'logs') {
        const key = { field: db.field, well_id: +wellId };
        if (setup || !$('[name=mlLog]')) {
          const { logs } = await api('wellLogs', key);
          if (!current(n)) return;
          if (!logs.length) throw Error('No log sets on this well. Select another well or import a log.');
          $('#ml-log-options').innerHTML =
            namedSelect(
              'mlLog',
              'Log set',
              logs.map((x) => x.log_name),
              ctx.log,
            ) + '<span id="ml-curves"></span>';
        }
        const info = await api('logSamples', { ...key, log_name: $('[name=mlLog]').value, limit: 5000 });
        if (!current(n)) return;
        const keys = Object.keys(info.units);
        if (!$('#ml-curves select')) {
          $('#ml-curves').innerHTML = namedSelect(
            'mlCurve',
            'Predict',
            keys.map((k) => [k, k + ' · ' + info.units[k]]),
            keys[0],
          );
        }
        const target = $('[name=mlCurve]').value;
        const features = keys.filter((k) => k !== target).slice(0, 6);
        if (!features.length) throw Error('Import a second curve to model relationships at the same depth.');
        const usable = info.rows.filter((r) =>
          [...features, target].every((k) => Number.isFinite(r.values[k])),
        );
        const axis = usable.map((r) => +r.depth),
          y = usable.map((r) => r.values[target]);
        const model = FieldML.evaluate(
          usable.map((r) => features.map((k) => r.values[k])),
          y,
          [y[0], ...y.slice(0, -1)],
        );
        return show(
          axis,
          model,
          target + ' · ' + info.units[target],
          features.join(', ') +
            ' → ' +
            target +
            ' · ' +
            usable.length +
            ' complete depths among the first ' +
            info.rows.length,
          null,
        );
      }
      const response = await fetch('samples/' + (s === 'eia' ? 'eia-oil' : 'seg-logs') + '.csv');
      if (!response.ok) throw Error('Example file unavailable.');
      const rows = SheetFiles.parse(await response.text()).slice(1);
      if (!current(n)) return;
      if (s === 'eia')
        return show(
          rows.map((r) => r[0]),
          FieldML.series(rows.map((r) => +r[1])),
          'Oil · thousand bbl/d',
          'US Energy Information Administration · Monthly field production, 1920–2026',
          'Next month', 'eia',
        );
      const target = rows.map((r) => +r[5]);
      const result = FieldML.evaluate(
        rows.map((r) => [+r[2], +r[3], +r[4], +r[6]]),
        target,
        [target[0], ...target.slice(0, -1)],
      );
      show(
        rows.map((r) => +r[1]),
        result,
        'PHIND · %',
        'SEG · SHRIMPLIN · GR, ILD_log10, DeltaPHI and PE → PHIND',
        null,
      );
    } catch (e) {
      if (current(n)) alertBox(e);
    }
  }
  function show(labels, model, target, subtitle, horizon, quantity) {
    reproject = () => {
      const u = operationUnits();
      const depthLabels = horizon ? labels : labels.map((d) => +u.show('md',d).toFixed(7)+' '+u.unit('md'));
      const factor = !quantity || quantity === 'wcut' ? 1 : u.show(quantity === 'eia' ? 'oil' : quantity,1);
      const label = quantity === 'eia' ? (window.sfUnits?.metric ? 'Oil · thousand m³/d' : target)
        : targets().find(([key]) => key === quantity)?.[1] || target;
      const scale = (v) => Number.isFinite(v) ? v*factor : v;
      draw(depthLabels, { ...model, fit:model.fit.map(scale), actual:model.actual.map(scale),
        next:scale(model.next), error:scale(model.error), baseline:scale(model.baseline) }, label, subtitle, horizon);
    };
    reproject();
  }
  function draw(labels, model, target, subtitle, horizon) {
    const { fit, actual, split, error, baseline, next } = model;
    const rows = actual.map((v, i) => ({
      position: labels[model.at?.[i] ?? split + i],
      observed: v,
      predicted: fit[i],
      residual: v - fit[i],
    }));
    const report = rows
      .slice()
      .sort((a, b) => Math.abs(b.residual) - Math.abs(a.residual))
      .slice(0, 5);
    const better = error < baseline;
    const score = (k, v) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`;
    out.innerHTML = `<div class="cap wrap"><div><h2${source.value === 'logs' ? ' translate="no"' : ''}>${esc(target)}</h2><small>${esc(subtitle)}</small></div><button id="ml-download">${icon('download')} Evaluation CSV</button></div>
      <div class="sf-scores">${score('Training pairs', fmt(split))}${score('Test pairs', fmt(rows.length))}${score('Neural MAE', sig(error))}${score('Reference MAE', sig(baseline))}
      ${horizon ? score(horizon + ' · model', sig(next)) : ''}</div>
      <div class="sf-verdict ${better ? 'good' : ''}">${better ? 'Lower test error than the previous-value reference.' : 'The previous-value reference was at least as accurate. Treat model estimates with caution.'}</div>
      <div class="legendBar line wrap"><span><i class="dot" style="background:#007d6a"></i> Observed</span><span><i class="dot" style="background:#6172c3"></i> Neural estimate</span><small>Held-out observations in order · ${esc(rows[0].position)} – ${esc(rows.at(-1).position)}</small></div>
      <div class="chart" id="ml-chart"></div>
      <div class="cap"><h2>Largest discrepancies</h2><small>Observed minus estimated</small></div>
      ${table(['Date or depth', 'Observed', 'Neural estimate', 'Residual'], report.map((r) => `<tr><td>${esc(r.position)}</td><td>${sig(r.observed)}</td><td>${sig(r.predicted)}</td><td>${sig(r.residual)}</td></tr>`).join(''))}`;
    const plot = $('#ml-chart');
    const series = [
      ['Observed', actual, '#007d6a'],
      ['Neural estimate', fit, '#6172c3'],
    ].map(([label, v, color]) => ({ label, color, points: v.map((y, i) => [i + 1, y]) }));
    plot.redraw = () => chart(plot, series, { zero: false, xLabel: 'Test observation', yLabel: target });
    plot.redraw();
    $('#ml-download').onclick = () =>
      csv(
        'oil-pixels-evaluation',
        rows.map((r) => ({ target, ...r })),
        ['target', 'position', 'observed', 'predicted', 'residual'],
      );
  }
  $('#ml-options').addEventListener('click', (event) => {
    if (event.target.closest('[data-act=dates]')) {
      intelligenceContext = {
        field: db.field,
        source: 'field',
        well: options.querySelector('[name=mlWell]')?.value,
        reservoir: ctx.reservoir,
        signal: options.querySelector('[name=mlSignal]')?.value,
      };
    }
  });
  source.onchange = () => run(true);
  options.onchange = (e) => {
    if (e.target.name === 'mlWell' && source.value === 'logs') $('#ml-log-options').replaceChildren();
    if (e.target.name === 'mlLog') $('#ml-curves').replaceChildren();
    run();
  };
  await run(true);
}

function attachSensitivity() {
  const target = $('.eng-display');
  if (!target || $('#sensitivity')) return;
  const mode = page,
    turn = requestId,
    form = $('#calc'),
    fields = schema[mode].fields;
  const card = document.createElement('details');
  card.className = 'card sf-sensitivity';
  card.id = 'sensitivity';
  card.innerHTML = `<summary>${icon('intelligence')} Neural sensitivity analysis</summary>
    <p>Vary one input by up to 15% around this case. Fit a local neural model to seven engineering calculations and test it on two withheld cases. Search an output target within this interval and verify it with the engineering solver.</p>
    <div class="line wrap">${select(
      'sf-variable',
      'Vary input',
      fields.map((f) => [f.key, f.label]),
      fields[0].key,
    )}
     <button id="sf-fit">Run 9 cases</button></div><div id="sf-response" aria-live="polite"></div>`;
  target.querySelector('.equation').after(card);
  const variable = $('[name=sf-variable]'),
    fit = $('#sf-fit'),
    response = $('#sf-response');
  let revision = 0;
  function reset() {
    revision++;
    response.replaceChildren();
    fit.disabled = false;
    fit.textContent = 'Run 9 cases';
  }
  form.addEventListener('input', reset);
  variable.onchange = reset;
  $$('.eng-units select,.eng-units button').forEach((b) =>
    b.addEventListener(b.tagName === 'BUTTON' ? 'click' : 'change', reset),
  );
  fit.onclick = async () => {
    reset();
    const id = revision;
    const valid = () => id === revision && turn === requestId && card.isConnected;
    const f = fields.find((d) => d.key === variable.value);
    if (!form.reportValidity()) return;
    const inputs = EngineeringUnits.read(form, fields, engineeringDisplay);
    const v = +inputs[f.key],
      span = Math.abs(v) * 0.15 || Math.min(f.max * 0.05, 10);
    const min = Math.max(f.min, v - span),
      max = Math.min(f.max, v + span);
    const display = engineeringDisplay(f.unit),
      convert = engineeringDisplay;
    const calc = (value) => api('compute', { mode, inputs: { ...inputs, [f.key]: value } });
    const cases = [];
    fit.disabled = true;
    try {
      for (let i = 0; i < 9; i++) {
        if (!valid()) return;
        fit.textContent = 'Calculating ' + (i + 1) + ' / 9';
        const x = min + (i * (max - min)) / 8;
        const r = await calc(x);
        cases.push({ x, metrics: EngineeringUnits.metrics(r.metrics, convert), warnings: r.warnings || [] });
      }
      if (!valid()) return;
      const metrics = cases[0].metrics
        .map((m, i) => [i, m.label + (m.unit ? ' · ' + m.unit : '')])
        .filter(([i]) => cases.every((c) => Number.isFinite(c.metrics[i]?.value)));
      if (!metrics.length) throw Error('No consistently numeric output across this interval.');
      const dynamic = metrics.find(([i]) =>
        cases.some((c) => c.metrics[i].value !== cases[0].metrics[i].value),
      );
      response.innerHTML = `<div class="sf-model-output">${select('sf-property', 'Response', metrics, (dynamic || metrics[0])[0])}</div><div id="sf-analysis"></div>`;
      const property = $('[name=sf-property]');
      const analyze = () => {
        const k = +property.value,
          y = (c) => c.metrics[k].value;
        const training = cases.filter((_, i) => i !== 2 && i !== 6),
          withheld = [cases[2], cases[6]];
        const grid = Array.from({ length: 101 }, (_, i) => min + ((max - min) * i) / 100);
        const predicted = FieldML.predict(
          training.map((c) => [c.x]),
          training.map(y),
          grid.map((x) => [x]),
        );
        const errors = withheld.map((c, i) => Math.abs(y(c) - predicted[i === 0 ? 25 : 75]));
        const unit = cases[0].metrics[k].unit || '',
          warn = cases.filter((c) => c.warnings?.length).length;
        const panel = $('#sf-analysis');
        panel.innerHTML = `<p>Withheld MAE <b>${sig((errors[0] + errors[1]) / 2)} ${esc(unit)}</b> · ${warn} cases with solver warnings</p>
          <div class="legendBar line wrap"><span><i style="background:#007d6a" class="dot"></i> Solver</span><span><i style="background:#6172c3" class="dot"></i> Neural fit</span></div>
          <div id="sf-chart" class="chart"></div><div class="line wrap">${number('sf-goal', 'Target ' + unit, Number(y(cases[4]).toPrecision(7)), 'required')}<button id="sf-find">Find and verify</button></div>
          <p id="sf-check" role="status"></p><details><summary>Solver values and warnings</summary>${table([esc(f.label) + ' · ' + esc(display.unit), 'Response', 'Use', 'Warnings'], cases.map((c) => `<tr><td>${sig(display.show(c.x))}</td><td>${sig(y(c))}</td><td>${withheld.includes(c) ? 'Test' : 'Fit'}</td><td>${c.warnings.map(w=>`<div>${esc(w)}</div>`).join('')}</td></tr>`).join(''))}</details>`;
        const plot = $('#sf-chart');
        plot.redraw = () =>
          chart(
            plot,
            [
              {
                points: cases.map((c) => [display.show(c.x), y(c)]),
                color: '#007d6a',
                label: 'Solver',
                unit,
              },
              {
                points: grid.map((x, i) => [display.show(x), predicted[i]]),
                color: '#6172c3',
                label: 'Neural fit',
                unit,
              },
            ],
            { zero: false, xLabel: f.label + ' · ' + display.unit, yLabel: unit },
          );
        plot.redraw();
        const find = $('#sf-find'),
          check = $('#sf-check'),
          input = $('[name=sf-goal]');
        input.oninput = () => {
          check.textContent = '';
        };
        find.onclick = async () => {
          if (!input.reportValidity()) return;
          const goal = +input.value;
          const closest = predicted.reduce(
            (best, n, i) => (Math.abs(n - goal) < Math.abs(predicted[best] - goal) ? i : best),
            0,
          );
          if (Math.max(...predicted) - Math.min(...predicted) < 1e-10) {
            check.textContent = 'The selected response is constant. Choose a different input or output.';
            return;
          }
          find.disabled = true;
          try {
            const x = grid[closest],
              r = await calc(x);
            if (!valid() || !check.isConnected || +input.value !== goal) return;
            const actual = EngineeringUnits.metrics(r.metrics, convert)[k]?.value;
            const prefix =
              goal < Math.min(...predicted) || goal > Math.max(...predicted)
                ? 'Target outside model range. '
                : '';
            // Keep solver warnings as independent text nodes so changing
            // language also updates the result of the last verification.
            check.replaceChildren(prefix,
              'Closest sampled input ' + sig(display.show(x)) + ' ' + display.unit,
              ' · Solver ' + sig(actual) + ' ' + unit + ' · Neural ' + sig(predicted[closest]) + ' ' + unit + '. ',
              ...(r.warnings || []).map(w => w + ' '));
            if (Number.isFinite(actual)) {
              const apply = document.createElement('button');
              apply.textContent = 'Copy to case inputs';
              apply.onclick = () => {
                const edited = form.elements.namedItem(f.key);
                edited.value = display.show(x);
                edited.dispatchEvent(new Event('input', { bubbles: true }));
                edited.focus();
              };
              check.append(' ', apply);
            }
          } catch (e) {
            check.textContent = e.message;
          } finally {
            find.disabled = false;
          }
        };
      };
      property.onchange = analyze;
      analyze();
    } catch (e) {
      if (valid()) response.replaceChildren('Sensitivity stopped. ', e.message);
    } finally {
      if (valid()) {
        fit.disabled = false;
        fit.textContent = 'Run 9 cases';
      }
    }
  };
}
