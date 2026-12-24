'use strict';

// Independent calculation layer. All internal values use named field-unit channels.
const TwinModel = (() => {
  const field = {
    oil_stbd: ['Oil rate', 'STB/d', 'm³/d', 0.158987294928],
    water_bbld: ['Water rate', 'bbl/d', 'm³/d', 0.158987294928],
    gas_mscfd: ['Gas rate', 'Mscf/d', 'Sm³/d', 28.316846592],
    liquid: ['Liquid rate', 'STB/d', 'm³/d', 0.158987294928],
    wcut: ['Water cut', '%', '%', 1],
    gor: ['Gas/oil ratio', 'scf/STB', 'Sm³/m³', 0.028316846592 / 0.158987294928],
    whp_psia: ['Wellhead pressure', 'psia', 'bara', 0.06894757293168],
    pwf_psia: ['Flowing BHP', 'psia', 'bara', 0.06894757293168],
    md_ft: ['Measured depth', 'ft', 'm', 0.3048],
    wob_klbf: ['Weight on bit', 'klbf', 'kN', 4.44822161526],
    rpm: ['Rotary speed', 'rpm', 'rpm', 1],
    torque_lbft: ['Torque', 'lbf·ft', 'kN·m', 0.00135581794833],
    rop_ft_h: ['Penetration rate', 'ft/h', 'm/h', 0.3048],
    bit_in: ['Bit diameter', 'in', 'mm', 25.4],
    mse: ['Specific energy', 'psi', 'MPa', 0.006894757293168],
    step: ['Drawdown', '% of Pr', '% of Pr', 1],
    tau: ['Response time', 'min', 'min', 1],
    ropTarget: ['Final ROP', 'ft/h', 'm/h', 0.3048],
  };
  const ranges = {
    production: { step: [0, 99], wcut: [0, 100], gor: [0, 100000], tau: [0.1, 60] },
    drilling: {
      wob_klbf: [0, 1000],
      rpm: [0, 5000],
      torque_lbft: [0, 1e7],
      bit_in: [0.1, 100],
      rop_ft_h: [0, 10000],
      ropTarget: [0, 10000],
    },
  };
  const channels = (mode, source) =>
    mode === 'production'
      ? [
          'oil_stbd',
          'gas_mscfd',
          'water_bbld',
          'wcut',
          source === 'model' ? 'pwf_psia' : 'whp_psia',
          'liquid',
          'gor',
        ]
      : ['rop_ft_h', 'mse', 'md_ft', 'rpm', 'wob_klbf', 'torque_lbft', 'bit_in'];
  function properties(mode, r) {
    if (!r) return {};
    if (mode === 'production') {
      const q = r.oil_stbd + r.water_bbld;
      return {
        ...r,
        liquid: q,
        wcut: q > 0 ? (100 * r.water_bbld) / q : null,
        gor: r.oil_stbd > 0 ? (1000 * r.gas_mscfd) / r.oil_stbd : null,
      };
    }
    const area = (Math.PI * r.bit_in ** 2) / 4;
    return {
      ...r,
      mse:
        r.rop_ft_h > 0 && area > 0
          ? (1000 * r.wob_klbf + (120 * Math.PI * r.rpm * r.torque_lbft) / r.rop_ft_h) / area
          : null,
    };
  }
  function defaults(mode, w) {
    if (mode === 'drilling')
      return { wob_klbf: 18, rpm: 95, torque_lbft: 6000, bit_in: 8.5, rop_ft_h: 42, ropTarget: 54 };
    const q = +w.oil + +w.water;
    const cut = q > 0 ? (100 * w.water) / q : 20;
    const gor = +w.oil > 0 ? Math.min(100000, (1000 * w.gas) / w.oil) : 800;
    return { step: 30, wcut: cut, gor, tau: 6 };
  }
  function validate(mode, inputs) {
    if (!Object.hasOwn(ranges, mode)) throw Error('Unknown scenario mode.');
    const clean = {};
    for (const [key, [lo, hi]] of Object.entries(ranges[mode])) {
      const v = inputs?.[key];
      // Allow roundoff at a bound after a metric value is formatted for editing.
      const epsilon = 1e-10 * Math.max(1, hi);
      if (!Number.isFinite(v) || v < lo - 1e-10 || v > hi + epsilon)
        throw Error('Check the allowed range for ' + field[key][0].toLowerCase() + '.');
      clean[key] = Math.min(hi, Math.max(lo, v));
    }
    return clean;
  }
  function initial(w) {
    const reported = w.day && +w.hours > 0 ? ((+w.oil + +w.water) * 24) / +w.hours : null;
    const max = +w.pr * +w.pi;
    return reported !== null && reported >= 0 && reported <= max
      ? { q: reported, report: w.day }
      : { q: max * 0.2, report: null };
  }
  // Each deterministic scenario contains a 15-minute baseline and a 45-minute transient.
  function simulate(mode, w, inputs) {
    const c = validate(mode, inputs);
    const start = initial(w).q,
      target = (w.pr * w.pi * (c.step ?? 0)) / 100;
    let md = +w.md,
      last = c.rop_ft_h;
    return Array.from({ length: 121 }, (_, i) => {
      const t = i * 30;
      const elapsed = Math.max(0, t - 900) / 60;
      let values;
      if (mode === 'production') {
        const q = target + (start - target) * Math.exp(-elapsed / c.tau);
        const oil = q * (1 - c.wcut / 100);
        values = {
          oil_stbd: oil,
          water_bbld: q - oil,
          gas_mscfd: (oil * c.gor) / 1000,
          pwf_psia: Math.max(0, w.pr - q / w.pi),
        };
      } else {
        const rop = c.rop_ft_h + (c.ropTarget - c.rop_ft_h) * Math.min(1, elapsed / 10);
        if (i) md += (rop + last) / 2 / 120;
        last = rop;
        values = {
          md_ft: md,
          rop_ft_h: rop,
          wob_klbf: c.wob_klbf,
          rpm: c.rpm,
          torque_lbft: c.torque_lbft,
          bit_in: c.bit_in,
        };
      }
      return { t, quality: 'model', values: properties(mode, values) };
    });
  }
  function replay(rows) {
    return rows
      .slice(0, 120)
      .reverse()
      .map((r) => ({
        t: Date.parse(r.day + 'T00:00:00Z') / 1000,
        quality: 'report',
        values: properties('production', {
          oil_stbd: +r.oil,
          water_bbld: +r.water,
          gas_mscfd: +r.gas,
          whp_psia: r.whp == null ? null : +r.whp,
        }),
      }));
  }
  function status(latest, now, enabled) {
    if (!enabled) return ['offline', 'Gateway disabled'];
    if (!latest) return ['offline', 'Waiting for data'];
    if (now - latest.t > 30) return ['warn', 'Stale signal'];
    if (latest.quality !== 'good') return ['warn', 'Quality · ' + latest.quality];
    return ['online', 'Live · read only'];
  }
  function assess(values, predict) {
    // drawReview inserts a missing value at each long gap and excludes poor quality.
    const xs = values.slice(-120);
    const lo = xs.findLastIndex((v) => !Number.isFinite(v));
    const good = xs.slice(lo + 1);
    if (good.length < 32) return null;
    const history = good.slice(0, -1);
    const flat = Math.max(...history) - Math.min(...history) < 1e-9;
    const x = [],
      y = [];
    for (let i = 3; i < good.length; i++) {
      x.push(good.slice(i - 3, i));
      y.push(good[i]);
    }
    const holdout = 8;
    const train = x.length - holdout - 1;
    const tests = x.slice(train);
    const out = flat ? tests.map(() => history[0]) : predict(x.slice(0, train), y.slice(0, train), tests);
    if (out.length !== tests.length || !out.every(Number.isFinite)) return null;
    const expected = out.at(-1);
    const baseline =
      tests.slice(0, -1).reduce((s, a, j) => s + Math.abs(a.at(-1) - y[train + j]), 0) / holdout;
    const mae = out.slice(0, -1).reduce((s, v, j) => s + Math.abs(v - y[train + j]), 0) / holdout;
    const useNet = !flat && mae < baseline;
    const selected = useNet ? expected : history.at(-1);
    const tolerance = Math.max(4 * Math.min(baseline, mae), 0.02 * Math.abs(selected), 1e-6);
    return {
      estimate: selected,
      mae,
      baseline,
      useNet,
      flat,
      train,
      tolerance,
      flag: Math.abs(good.at(-1) - selected) > tolerance,
    };
  }
  function gap(a, b, source) {
    const span = source === 'history' ? 86400 : 30;
    return !a || b.t <= a.t || b.t - a.t > span;
  }
  return {
    field,
    ranges,
    properties,
    channels,
    defaults,
    simulate,
    validate,
    replay,
    status,
    assess,
    gap,
    initial,
  };
})();

if (typeof window !== 'undefined')
  window.openTwin = async function (turn) {
    const M = TwinModel,
      fid = +db.field,
      content = $('#content');
    if (!db.wells.length) {
      content.innerHTML = heading(addBtn()) + empty('Add a well to view its drilling and production twin.');
      return;
    }
    const alive = () => turn === requestId && content.isConnected && !!user;
    let w = db.wells[0],
      mode = 'production',
      source = w.day ? 'history' : 'model',
      metric = false,
      signal = 'oil_stbd';
    let controls = M.defaults(mode, w),
      rows = [],
      cursor = 0,
      configured = false,
      clock = 0,
      clockRead = 0;
    let generation = 0,
      playTimer,
      feedTimer,
      timeoutTimer,
      playing = false,
      disconnected = false,
      loading = false;
    let limits = {},
      analysis = null,
      analysisKey = '',
      loadError = '';
    const unit = (k) => M.field[k][metric ? 2 : 1],
      label = (k) => M.field[k][0];
    const scale = (k) => (metric ? M.field[k][3] : 1);
    const shown = (k, v) => (Number.isFinite(v) ? v * scale(k) : null);
    const value = (k, v) => (Number.isFinite(v) ? sig(shown(k, v)) : '—');
    const precision = (n) => Number(n.toPrecision(11));
    const model = () => source === 'model',
      gateway = () => source === 'gateway';
    const stamp = (r) =>
      model()
        ? `+${fmt(r.t / 60, 1)} min`
        : new Date(r.t * 1000)
            .toISOString()
            .slice(0, source === 'history' ? 10 : 19)
            .replace('T', ' ') + (gateway() ? ' UTC' : '');
    const keys = () => M.channels(mode, source);
    const active = () => rows[cursor];
    const elapsed = () => Math.max(0, Math.floor((performance.now() - clockRead) / 1000));
    const opNames = { production: 'Production', drilling: 'Drilling' };
    const sourceNames = { history: 'Daily reports', model: 'Simulator', gateway: 'PLC gateway' };
    const get = (s) => $(s, content);
    const validTurn = (n) => alive() && n === generation;
    function stop() {
      playing = false;
      clearTimeout(playTimer);
      clearTimeout(feedTimer);
      clearInterval(timeoutTimer);
      generation++;
    }
    function setPage() {
      if (!keys().includes(signal)) signal = keys()[0];
      content.innerHTML =
        heading(
          `<button id="twGuide">${icon('help')} Gateway guide</button><button id="twExport">${icon('download')} CSV</button>`,
          'Surveillance and remote scenario review · ' + field().name,
        ) +
        `<div id="twWorkspace">
      <section class="card twBar">
        <div class="twSwitch" role="group" aria-label="Operation">${Object.entries(opNames)
          .map(
            ([k, label]) =>
              `<button type="button" data-tw-mode="${k}" aria-pressed="${mode === k}">${label}</button>`,
          )
          .join('')}</div>
        ${select('twWell', 'Well', wellOpts(), w.id)}
        ${select(
          'twSource',
          'Data source',
          Object.entries(sourceNames).filter(([k]) => mode === 'production' || k !== 'history'),
          source,
        )}
        ${select(
          'twUnits',
          'Units',
          [
            ['field', 'Field'],
            ['metric', 'Metric'],
          ],
          metric ? 'metric' : 'field',
        )}
        <div id="twStatus" role="status"></div>
      </section>
      <div id="twMessage"></div>
      <div id="twStats" class="twStats"></div>
      <div class="twLayout">
        <div class="twStack">
          <section class="card twMain">
            <div class="cap wrap"><h2>Signal history</h2><select id="twSignal" aria-label="Trend signal">${opts(
              keys().map((k) => [k, label(k) + ' · ' + unit(k)]),
              signal,
            )}</select></div>
            <div id="twTrend" class="chart"></div>
            <div id="twTime"></div>
          </section>
          <section class="card twWatch">
            <div class="cap wrap"><h2>Signal review</h2><small id="twCount"></small></div>
            <div id="twInference"></div>
            <form id="twLimits" class="twForm"></form>
            <div id="twEvents"></div>
          </section>
        </div>
        <div class="twStack">
          <section class="card twRemote">
            <div class="cap wrap"><h2>Remote operations</h2><span>Simulation only</span></div>
            <div id="twEquipment"></div>
            <div id="twPanel"></div>
          </section>
          <section class="card twShared"><div class="cap"><h2>Shared scenarios</h2></div>
            <div class="twInner"><select id="twProjects" aria-label="Saved scenarios"><option value="">Loading…</option></select>
            <small>Load an input set for this field. Scenarios recalculate with the current well properties.</small></div>
          </section>
        </div>
      </div>
      <details class="card twNotes"><summary>Equations, units and limitations</summary>${explain()}</details>
    </div>`;
      get('[name=twWell]').onchange = guard(async (e) => {
        w = well(e.target.value);
        reset();
        await refreshSource();
      });
      get('[name=twUnits]').onchange = guard(changeUnits);
      get('[name=twSource]').onchange = guard(async (e) => {
        source = e.target.value;
        reset();
        await refreshSource();
      });
      $$('[data-tw-mode]', content).forEach(
        (b) =>
          (b.onclick = guard(async () => {
            if (mode === b.dataset.twMode) return;
            mode = b.dataset.twMode;
            if (source !== 'gateway') source = mode === 'drilling' ? 'model' : w.day ? 'history' : 'model';
            reset();
            await refreshSource();
          })),
      );
      get('#twSignal').onchange = (e) => selectSignal(e.target.value);
      get('#twProjects').onchange = guard(async (e) => {
        const id = +e.target.value;
        if (id) await loadScenario(id);
      });
      get('#twGuide').onclick = guide;
      get('#twExport').onclick = download;
      renderPanel();
      configureLimits();
      listScenarios(generation).catch((e) => {
        if (alive() && get('#twProjects')) get('#twProjects').innerHTML = opts([['', e.message]]);
      });
    }
    function reset() {
      limits = {};
      signal = keys()[0];
      controls = M.defaults(mode, w);
      cursor = 0;
    }
    function selectSignal(k) {
      if (!keys().includes(k)) return;
      signal = k;
      get('#twSignal').value = k;
      configureLimits();
      draw();
    }
    function changeUnits(e) {
      // Retain unsubmitted edits. Switching units must not silently run a scenario,
      // clear a review band or restart the gateway connection.
      const inputForm = get('#twInputs'),
        rangeForm = get('#twLimits');
      const dirty = inputForm && !get('#twUnsaved').hidden;
      const drafts = [];
      for (const [form, names] of [
        [inputForm, Object.keys(M.ranges[mode])],
        [rangeForm, ['low', 'high']],
      ]) {
        if (!form) continue;
        for (const key of names) {
          const input = form.elements[key];
          if (!input.checkValidity()) {
            e.target.value = metric ? 'metric' : 'field';
            input.reportValidity();
            return;
          }
          const channel = form === rangeForm ? signal : key;
          drafts.push([
            form === rangeForm ? '#twLimits' : '#twInputs',
            key,
            channel,
            input.value === '' ? null : input.valueAsNumber / scale(channel),
          ]);
        }
      }
      metric = e.target.value === 'metric';
      get('#twSignal').innerHTML = opts(
        keys().map((k) => [k, label(k) + ' · ' + unit(k)]),
        signal,
      );
      renderPanel();
      configureLimits();
      for (const [selector, key, channel, v] of drafts)
        get(selector).elements[key].value = v == null ? '' : precision(shown(channel, v));
      if (dirty) get('#twUnsaved').hidden = false;
      draw();
    }
    function guide() {
      const channels =
        mode === 'production'
          ? 'oil_stbd, water_bbld, gas_mscfd, whp_psia'
          : 'md_ft, wob_klbf, rpm, torque_lbft, rop_ft_h, bit_in';
      modal(
        'Read-only PLC gateway',
        `<p>Configure your approved historian or OT gateway to forward observations to <code>/telemetry.php</code> over HTTPS. Credentials stay on the gateway and server.</p>
      <h3>Selected asset</h3><p>Field ${fid} · Well ID ${w.id} · ${esc(w.name)} · ${mode}</p>
      <h3>Required channels in field units</h3><p>${channels}</p>
      <p>Use UTC sample times, one aligned snapshot per stream, at most once per second. See <code>docs/twin.md</code> for the schema and quality flags. StrataField polls every five seconds and marks the last reading stale after thirty seconds.</p>
      <p>Simulated controls have no command path to equipment. Use your site's dedicated safeguards and alarm system.</p>`,
      );
    }
    function explain() {
      return `<div>${
        mode === 'production'
          ? `<p><b>q<sub>L</sub> = q<sub>o</sub> + q<sub>w</sub></b> · Water cut = 100 q<sub>w</sub>/q<sub>L</sub> · GOR = 1,000 q<sub>g</sub>/q<sub>o</sub> in scf/STB for gas in Mscf/d. A zero denominator leaves a gap.</p>
       <p><b>Model target q* = J P<sub>r</sub> d / 100</b> for drawdown d (%), reservoir pressure P<sub>r</sub> (psia) and constant liquid productivity J (STB/d/psi). At 15 min the target changes. For time t in minutes since the step, q<sub>L</sub> = q* + (q₀ − q*) exp(−t / τ) and P<sub>wf</sub> = P<sub>r</sub> − q<sub>L</sub>/J. Prescribed water cut and GOR partition the phases. Bottomhole pressure is not wellhead pressure.</p>
       <p>Daily reports show calendar-day volumes per day. The simulator uses the latest reported liquid scaled to 24 producing hours if it is consistent with the assumed PI. Otherwise q₀ uses 20% drawdown. This first-order screening model omits multiphase tubing flow, lift physics and pressure transients.</p>`
          : `<p><b>Mechanical specific energy = (1,000 W + 120 π N T / R) / A</b> in psi, where W is weight on bit (klbf), N rotary speed (rpm), T torque (lbf·ft), R penetration rate (ft/h) and A = π D² / 4 for bit diameter D (in). At zero penetration, MSE is undefined. Surface torque includes friction and can misrepresent bit energy.</p>
       <p><b>Depth increment = (R₁ + R₂) Δt / 2</b> for Δt in hours. The scenario starts at the well's measured depth. At 15 min, ROP ramps linearly to the final rate over ten minutes. This kinematic exercise assumes constant weight, torque and speed. It does not predict rock response or well control.</p>`
      }
       <p>Field units drive the formulas. Metric display uses 1 bbl = 0.1589873 m³, 1 ft = 0.3048 m and 1 psi = 6.894757 kPa. Standard gas volumes preserve the same reference conditions.</p>
       <p>Signal review trains a local neural network on earlier observations, using three preceding readings to estimate the next one. It compares eight held-out errors with persistence, which repeats the previous reading. The latest observation is excluded from fitting and comparison. Review flags are advisory. No automatic equipment actions occur.</p>
       <p>Methods and references are in <code>docs/twin.md</code>.</p></div>`;
    }
    async function listScenarios(n) {
      const saved = await window.ProjectStore.list('twin');
      if (!validTurn(n)) return;
      get('#twProjects').innerHTML = opts([
        ['', saved.length ? 'Load a scenario…' : 'No scenarios saved'],
        ...saved.map((r) => [r.id, r.name]),
      ]);
    }
    async function loadScenario(id) {
      const n = generation;
      const record = await window.ProjectStore.load(id);
      if (!validTurn(n)) return;
      const d = record.data;
      if (
        (record.kind && record.kind !== 'twin') ||
        !d ||
        d.type !== 'twin-v1' ||
        !Number.isInteger(d.well_id) ||
        !well(d.well_id) ||
        !Object.hasOwn(M.ranges, d.mode)
      )
        throw Error('This scenario has no matching model or well in this field.');
      const clean = M.validate(d.mode, d.inputs);
      w = well(d.well_id);
      mode = d.mode;
      source = 'model';
      reset();
      controls = clean;
      signal = keys().includes(d.signal) ? d.signal : keys()[0];
      metric = d.metric === true;
      for (const k of keys()) {
        const { low, high } = d.limits?.[k] || {};
        if (
          (low === null || Number.isFinite(low)) &&
          (high === null || Number.isFinite(high)) &&
          (low == null || high == null || low < high)
        )
          limits[k] = { low, high };
      }
      await refreshSource();
      toast('Loaded ' + record.name);
    }
    function saveScenario() {
      if (!canWrite() || !model()) return;
      if (!applyInputs()) return;
      if (!applyLimits()) return;
      const d = { type: 'twin-v1', mode, well_id: +w.id, inputs: controls, signal, metric, limits };
      const n = generation;
      modal(
        'Save simulation',
        input('name', 'Scenario name', w.name + ' · ' + opNames[mode], 'text', 'required maxlength="80"') +
          '<p>Saves the simulated inputs and review bands for this field. No commands are issued.</p>',
        'Save scenario',
        async (data) => {
          if (!validTurn(n) || !model()) throw Error('Reopen the current well before saving.');
          await window.ProjectStore.save('twin', data.name, d);
          if (validTurn(n)) {
            toast('Scenario saved');
            await listScenarios(n);
          }
        },
      );
    }
    function applyInputs() {
      const form = get('#twInputs');
      if (!form?.reportValidity()) return false;
      const d = obj(form);
      const inputs = Object.fromEntries(Object.keys(M.ranges[mode]).map((k) => [k, +d[k] / scale(k)]));
      controls = M.validate(mode, inputs);
      rows = M.simulate(mode, w, controls);
      cursor = rows.length - 1;
      playing = false;
      clearTimeout(playTimer);
      analysisKey = '';
      draw();
      get('#twUnsaved').hidden = true;
      return true;
    }
    function renderPanel() {
      const fieldPanel = get('#twPanel');
      if (!model()) {
        fieldPanel.innerHTML = `<p>${gateway() ? 'Monitor site observations from an approved gateway.' : 'Replay archived volumes without editing production.'} Switch to a separate simulation to try what-if changes. No equipment commands are available.</p>
      <button class="wide" id="twTry">${icon('run')} Open simulator</button>`;
        get('#twTry').onclick = guard(async () => {
          source = 'model';
          reset();
          await refreshSource();
        });
        return;
      }
      const l = (k, v) => precision(v * scale(k));
      const base = M.initial(w);
      const description =
        mode === 'production'
          ? `Starting liquid ${fmt(shown('liquid', base.q), 1)} ${unit('liquid')} · ${base.report ? 'Scaled from ' + esc(base.report) : 'Assumed 20% drawdown'}`
          : `Start ${fmt(shown('md_ft', +w.md), 1)} ${unit('md_ft')} MD · Prescribed ROP ramp`;
      fieldPanel.innerHTML = `<p>${description}</p>
      <form id="twInputs"><div class="pair">${Object.entries(M.ranges[mode])
        .map(([k, [lo, hi]]) =>
          number(
            k,
            (k === 'rop_ft_h' ? 'Initial ROP' : label(k)) + ' · ' + unit(k),
            l(k, controls[k]),
            `required min="${l(k, lo)}" max="${l(k, hi)}"`,
          ),
        )
        .join('')}</div>
      <small id="twUnsaved" hidden>Inputs changed. Run the scenario to refresh results.</small>
      <div class="line wrap"><button class="primary grow">${icon('run')} Run scenario</button>
      ${canWrite() ? '<button type="button" id="twSave">Save</button>' : ''}</div></form>
      <small>Illustrative local model · No controller writes</small>`;
      get('#twInputs').oninput = () => {
        get('#twUnsaved').hidden = false;
      };
      get('#twInputs').onsubmit = guard((e) => {
        e.preventDefault();
        applyInputs();
      });
      if (get('#twSave')) get('#twSave').onclick = guard(saveScenario);
    }
    function configureLimits() {
      const current = limits[signal] || {};
      const form = get('#twLimits');
      const control = (key, title) =>
        number(
          key,
          title + ' · ' + unit(signal),
          current[key] == null ? '' : precision(shown(signal, current[key])),
          'placeholder="Optional"',
        );
      form.innerHTML =
        control('low', 'Review below') + control('high', 'Review above') + '<button>Apply range</button>';
      form.onsubmit = guard((e) => {
        e.preventDefault();
        if (applyLimits()) draw();
      });
    }
    function applyLimits() {
      const form = get('#twLimits');
      if (!form.reportValidity()) return false;
      const d = obj(form);
      const read = (k) => (d[k] === '' ? null : +d[k] / scale(signal));
      const low = read('low'),
        high = read('high');
      if (low !== null && high !== null && low >= high) throw Error('Enter a lower minimum than maximum.');
      if ([low, high].some((v) => v !== null && (!Number.isFinite(v) || Math.abs(v) > 1e15)))
        throw Error('Review threshold is outside the supported range.');
      limits[signal] = { low, high };
      return true;
    }
    function equipment(r) {
      const rig = mode === 'drilling';
      const a = rig ? 'md_ft' : model() ? 'pwf_psia' : 'whp_psia';
      const b = rig ? 'wob_klbf' : 'liquid';
      const labelAt = (k, y) => `<text x="117" y="${y}" fill="#b1cfd6" font-size="11">${label(k)}</text>
      <text x="117" y="${y + 21}" font-size="17" fill="white" font-weight="600">${value(k, r?.values[k])} <tspan font-size="11" fill="#b1cfd6">${unit(k)}</tspan></text>`;
      get('#twEquipment').innerHTML =
        `<svg viewBox="0 0 306 130" aria-label="${opNames[mode]} schematic" role="img">
      <g fill="none" stroke="#6b96ae" stroke-width="1.4"><path d="M0 66H97M0 79l41 6m13 2 43 6M0 96l41-3m13 0 43 10M0 115l39-6m16 1 42 10" opacity=".6"/>
      <path d="M39 65v50H55V65M26 61h43v5H26z" stroke="#95b9c4"/>
      <g stroke="#58dbbf" stroke-width="2.3">
      ${
        rig
          ? '<path d="M24 60L42 9h11l18 51M30 45h35L37 29h22L42 12M30 45l24-16M47 9v102m-6-7l6 9 6-9M35 20h24"/>'
          : '<path d="M46 110V21M28 40H67M39 17h14v7H39zM40 28h12v6H40zM39 45h14v6H39zM40 55h12v5H40zM69 36l7 4-7 4zM76 40h10v25M28 35v10M41 98l5-6 5 6M41 86l5-6 5 6"/>'
      }
      </g></g>${labelAt(a, 24)}${labelAt(b, 85)}<path d="M117 65H289" stroke="#ffffff" opacity=".17"/></svg>`;
    }
    function download() {
      const fields = keys();
      const headers = fields.map((k) => label(k) + ' (' + unit(k) + ')');
      const time = model() ? 'Elapsed (s)' : 'Sample UTC';
      const data = rows.map((r) => ({
        Source: sourceNames[source],
        Well: w.name,
        Quality: r.quality,
        [time]: model() ? r.t : new Date(r.t * 1000).toISOString(),
        ...Object.fromEntries(fields.map((k, i) => [headers[i], shown(k, r.values[k])])),
      }));
      csv('twin-' + source + '-' + mode, data, ['Source', 'Well', 'Quality', time, ...headers]);
    }
    function showStatus() {
      const current = active();
      const [style, text] = loading
        ? ['offline', 'Loading…']
        : disconnected
          ? ['warn', 'Connection lost']
          : gateway()
            ? M.status(current, clock + elapsed(), configured)
            : [model() ? 'model' : 'offline', model() ? 'Simulation' : 'Historical'];
      get('#twStatus').innerHTML = `<span class="twFlag tw-${style}">${text}</span>`;
      let note = '';
      if (loadError) note = loadError;
      else if (gateway()) {
        const age = current
          ? `Last sample ${fmt(Math.max(0, clock + elapsed() - current.t))} s ago. ${stamp(current)}. `
          : '';
        note =
          (configured ? 'Read-only feed · Polling every 5 s. ' : 'Gateway disabled for this field. ') +
          age +
          (style === 'warn' ? 'Review signal freshness and quality. ' : '') +
          'Site alarms remain authoritative.';
      } else if (model()) note = 'One-hour scenario · 30 s steps · Changes at minute 15 are simulated only.';
      else note = 'Most recent 120 reports through ' + date(db.end, true) + ' · Recorded daily volumes.';
      get('#twMessage').className = style === 'warn' ? 'twWarning' : '';
      get('#twMessage').textContent = note;
    }
    function drawStats(data) {
      const palette = ['#078979', '#cf7928', '#3a78d1', '#7757c0'];
      get('#twStats').innerHTML = keys()
        .slice(0, 4)
        .map((k, i) => {
          const points = [];
          data.slice(-24).forEach((r, i, tail) => {
            if (i && M.gap(tail[i - 1], r, source)) points.push(null);
            points.push(shown(k, r.values[k]));
          });
          return `<button type="button" class="card twTile" data-tw-key="${k}" aria-pressed="${k === signal}" style="--accent:${palette[i]}">
        <span>${label(k)}</span><strong>${value(k, active()?.values[k])} <small>${unit(k)}</small></strong>
        ${spark(points, palette[i], 'tw' + k)}</button>`;
        })
        .join('');
      $$('[data-tw-key]', content).forEach((b) => (b.onclick = () => selectSignal(b.dataset.twKey)));
    }
    function drawTrend(data) {
      const el = get('#twTrend');
      el.onpointermove = el.onpointerleave = el.redraw = null;
      if (!data.length) {
        el.innerHTML = empty(
          loading
            ? 'Loading samples…'
            : gateway()
              ? 'No gateway samples for this stream. Check the gateway guide or use the simulator.'
              : 'No daily reports through the selected end date.',
        );
        return;
      }
      const t0 = data[0].t;
      const step = model() ? 60 : gateway() ? 1 : 86400;
      const points = [];
      data.forEach((r, i) => {
        if (i && M.gap(data[i - 1], r, source)) points.push(null);
        const v = shown(signal, r.values[signal]);
        points.push(v == null ? null : [(r.t - t0) / step, v]);
      });
      const lines = [{ label: label(signal), unit: unit(signal), color: '#008875', points }];
      const { low, high } = limits[signal] || {};
      if (data.length > 1 && points.some(Boolean)) {
        for (const [boundary, v] of [
          ['Low', low],
          ['High', high],
        ]) {
          if (Number.isFinite(v)) {
            const z = shown(signal, v);
            lines.push({
              label: boundary,
              unit: unit(signal),
              color: '#bf7028',
              points: [
                [0, z],
                [(data.at(-1).t - t0) / step, z],
              ],
            });
          }
        }
      }
      const title = model()
        ? 'Elapsed minutes'
        : (gateway() ? 'Seconds from ' : 'Days from ') + stamp(data[0]);
      el.redraw = () =>
        chart(el, lines, { zero: false, xLabel: title, yLabel: label(signal) + ' · ' + unit(signal) });
      el.redraw();
    }
    function drawTime() {
      const el = get('#twTime'),
        r = active();
      if (!r) {
        el.replaceChildren();
        return;
      }
      if (gateway()) {
        el.innerHTML = `<small>${rows.length} observations · ${esc(stamp(r))} · ${esc(r.quality)} quality</small>`;
        return;
      }
      if (!get('#twSlider')) {
        el.innerHTML = `<button id="twPlay" type="button">Replay</button><input id="twSlider" type="range" min="0" aria-label="Review sample">
        <small id="twStamp"></small>`;
        get('#twSlider').oninput = (e) => {
          playing = false;
          clearTimeout(playTimer);
          cursor = +e.target.value;
          draw();
        };
        get('#twPlay').onclick = () => {
          playing = !playing;
          clearTimeout(playTimer);
          if (playing && cursor === rows.length - 1) cursor = 0;
          const n = generation;
          const tick = () => {
            if (!validTurn(n) || !playing) return;
            cursor = Math.min(rows.length - 1, cursor + 1);
            if (cursor === rows.length - 1) playing = false;
            draw();
            if (playing) playTimer = setTimeout(tick, 350);
          };
          draw();
          if (playing) playTimer = setTimeout(tick, 350);
        };
      }
      get('#twSlider').max = rows.length - 1;
      get('#twSlider').value = cursor;
      get('#twPlay').disabled = rows.length < 2;
      get('#twPlay').textContent = playing ? 'Pause' : cursor === rows.length - 1 ? 'Replay' : 'Play';
      get('#twStamp').textContent = stamp(r) + ' · ' + (cursor + 1) + ' / ' + rows.length;
    }
    function drawReview(data) {
      const checks = [],
        range = limits[signal] || {},
        series = [];
      const r = active();
      const latest = gateway() ? M.status(r, clock + elapsed(), configured)[0] : 'online';
      data.forEach((point, i) => {
        if (i && M.gap(data[i - 1], point, source)) series.push(null);
        const v = point.values[signal];
        series.push(v);
        if (point.quality === 'bad' || point.quality === 'uncertain')
          checks.push([stamp(point), 'Quality · ' + point.quality]);
        else if (Number.isFinite(v)) {
          const low = Number.isFinite(range.low) && v < range.low;
          const high = Number.isFinite(range.high) && v > range.high;
          if (low || high)
            checks.push([
              stamp(point),
              (low ? 'Below range' : 'Above range') + ' · ' + value(signal, v) + ' ' + unit(signal),
            ]);
        }
      });
      let result = '';
      if (disconnected || latest !== 'online') result = 'Waiting for current, good-quality observations.';
      else if (playing) result = 'Pause playback to evaluate the selected point.';
      else if (!window.FieldML?.predict) result = 'Local model unavailable.';
      else {
        // A late gateway reading can change the training window without changing its last timestamp.
        const key = signal + ':' + JSON.stringify(series);
        if (key !== analysisKey) {
          try {
            analysis = M.assess(series, (x, y, q) => window.FieldML.predict(x, y, q));
          } catch {
            analysis = null;
          }
          analysisKey = key;
        }
        if (!analysis)
          result = 'Requires 32 consecutive usable samples. A gap or quality issue restarts the window.';
        else {
          const a = analysis;
          const method = a.flat ? 'Constant history' : a.useNet ? 'Neural estimate' : 'Persistence estimate';
          const metrics = a.flat
            ? 'History was flat.'
            : `8-point mean absolute error · Neural ${value(signal, a.mae)} / persistence ${value(signal, a.baseline)} ${unit(signal)}`;
          result = `<b>${method} · ${value(signal, a.estimate)} ${unit(signal)}</b>
           <span>${a.flag ? 'Review deviation' : 'Inside the review band'} · ±${value(signal, a.tolerance)} ${unit(signal)}</span>
           <small>${metrics}</small>`;
          if (a.flag)
            checks.push([
              stamp(r),
              'Estimated deviation · ' + value(signal, r.values[signal] - a.estimate) + ' ' + unit(signal),
            ]);
        }
      }
      if (disconnected || latest === 'warn')
        checks.push(['Now', disconnected ? 'Connection lost' : 'Stale or poor quality']);
      get('#twInference').innerHTML = `<strong>Model check</strong><div>${result}</div>`;
      get('#twCount').textContent = fmt(checks.length) + ' review flags';
      get('#twEvents').innerHTML = checks.length
        ? table(
            ['Time', 'Latest flags · ' + label(signal)],
            checks
              .slice(-5)
              .reverse()
              .map(([t, msg]) => `<tr><td>${esc(t)}</td><td>${esc(msg)}</td></tr>`)
              .join(''),
          )
        : '<small>Set optional review thresholds for this signal. These are local indicators, separate from site alarms.</small>';
    }
    function draw() {
      if (!alive()) return;
      const data = rows.slice(0, cursor + 1);
      get('#twExport').disabled = !rows.length;
      showStatus();
      drawStats(data);
      drawTrend(data);
      drawTime();
      drawReview(data);
      equipment(active());
    }
    async function refreshSource() {
      stop();
      const n = generation;
      rows = [];
      analysisKey = '';
      analysis = null;
      loadError = '';
      loading = !model();
      disconnected = false;
      configured = false;
      setPage();
      if (model()) {
        rows = M.simulate(mode, w, controls);
        cursor = rows.length - 1;
        draw();
        return;
      }
      draw();
      if (!gateway()) {
        try {
          const result = await api('production', {
            field: fid,
            well: +w.id,
            start: '1900-01-01',
            end: db.end,
            export: true,
          });
          if (!validTurn(n)) return;
          rows = M.replay(result.rows);
          cursor = Math.max(0, rows.length - 1);
        } catch (e) {
          if (!validTurn(n)) return;
          loadError = e.message;
          disconnected = true;
        }
        loading = false;
        draw();
        return;
      }
      const poll = async () => {
        if (!validTurn(n)) return;
        if (!document.hidden) {
          try {
            const result = await api('telemetry', { field: fid, well_id: +w.id, mode });
            if (!validTurn(n)) return;
            loadError = '';
            disconnected = false;
            configured = result.enabled;
            clock = result.now;
            clockRead = performance.now();
            rows = result.rows.map((r) => ({ ...r, values: M.properties(mode, r.values) }));
            cursor = Math.max(0, rows.length - 1);
          } catch (e) {
            if (!validTurn(n)) return;
            disconnected = true;
            loadError = 'Polling failed. ' + e.message + ' Retaining the last observations.';
          }
          loading = false;
          draw();
        }
        feedTimer = setTimeout(poll, 5000);
      };
      let last = '';
      timeoutTimer = setInterval(() => {
        if (!validTurn(n)) {
          clearInterval(timeoutTimer);
          return;
        }
        if (!document.hidden) {
          showStatus();
          const status = get('#twStatus').textContent;
          if (status !== last) drawReview(rows);
          last = status;
        }
      }, 1000);
      await poll();
    }
    await refreshSource();
  };
