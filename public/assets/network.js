'use strict';

// The stored model uses ft, in, psia, STB/d, Mscf/d, °F and cP. Pipe integration runs in SI.
const SurfaceNetwork = (() => {
  const psi = 6894.757293168,
    ft = 0.3048,
    inch = 0.0254,
    barrel = 0.158987294928,
    gasVolume = 1000 * ft ** 3;
  const units = {
    length: ['ft', 'm', ft],
    diameter: ['in', 'mm', 25.4],
    pressure: ['psia', 'bara', psi / 1e5],
    drop: ['psi', 'bar', psi / 1e5],
    liquid: ['bbl/d', 'm³/d', barrel],
    gas: ['Mscf/d', 'Sm³/d', gasVolume],
    temp: ['°F', '°C', 5 / 9, 32],
    velocity: ['ft/s', 'm/s', ft],
    scalar: ['', '', 1],
    viscosity: ['cP', 'mPa·s', 1],
    percent: ['%', '%', 1],
  };
  function converter(mode) {
    const metric = mode === 'metric';
    return {
      label: (k) => units[k][+metric],
      show: (k, v) => (metric ? (v - (units[k][3] || 0)) * units[k][2] : v),
      read: (k, v) => (metric ? v / units[k][2] + (units[k][3] || 0) : v),
    };
  }
  const kinds = { well: 'Well', junction: 'Junction', separator: 'Separator', sink: 'Outlet' };
  const fields = {
    well: [
      ['oil', 'Oil', 'liquid', 0, 1e8],
      ['water', 'Water', 'liquid', 0, 1e8],
      ['gas', 'Free gas', 'gas', 0, 1e8],
      ['whp', 'WHP budget', 'pressure', 0, 50000],
    ],
    junction: [],
    separator: [
      ['efficiency', 'Gas removed', 'percent', 0, 100],
      ['loss', 'Pressure loss', 'drop', 0, 10000],
      ['capacity', 'Liquid capacity', 'liquid', 1, 1e8],
    ],
    sink: [['pressure', 'Receiving pressure', 'pressure', 1, 50000]],
    pipe: [
      ['length', 'Length', 'length', 1, 1e6],
      ['diameter', 'Inside diameter', 'diameter', 0.25, 96],
      ['rise', 'Outlet rise', 'length', -1e6, 1e6],
      ['roughness', 'Roughness', 'diameter', 0, 0.5],
      ['k', 'Local loss K', 'scalar', 0, 1e4],
      ['vmax', 'Speed limit', 'velocity', 0.1, 1e3],
      ['pmax', 'Pressure limit', 'pressure', 1, 50000],
    ],
    fluid: [
      ['temp', 'Temperature', 'temp', -80, 600],
      ['z', 'Gas Z', 'scalar', 0.1, 3],
      ['oilSG', 'Oil SG', 'scalar', 0.3, 2],
      ['waterSG', 'Water SG', 'scalar', 0.8, 2],
      ['gasSG', 'Gas SG', 'scalar', 0.1, 4],
      ['oilMu', 'Oil viscosity', 'viscosity', 0.01, 1e5],
      ['waterMu', 'Water viscosity', 'viscosity', 0.01, 1e3],
      ['gasMu', 'Gas viscosity', 'viscosity', 0.001, 1],
    ],
  };
  const baseFluid = {
    temp: 95,
    z: 0.93,
    oilSG: 0.86,
    waterSG: 1.02,
    gasSG: 0.74,
    oilMu: 4,
    waterMu: 0.8,
    gasMu: 0.013,
  };
  const makePipe = (id, from, to, diameter = 4) => ({
    id,
    from,
    to,
    diameter,
    length: 2500,
    rise: 8,
    roughness: 0.0018,
    k: 2,
    vmax: 45,
    pmax: 600,
  });
  function wellValues(w) {
    return w
      ? {
          name: w.name,
          wellId: +w.id,
          day: w.day || '',
          oil: +w.oil || 0,
          gas: +w.gas || 0,
          water: +w.water || 0,
          whp: +w.whp || 0,
        }
      : { wellId: 0, day: '', oil: 900, gas: 600, water: 220, whp: 250 };
  }
  function makeNode(id, type, x, y, w = null) {
    const defaults = {
      well: wellValues(w),
      junction: {},
      separator: { capacity: 7500, loss: 8, efficiency: 94 },
      sink: { pressure: 100 },
    };
    return { id, type, name: kinds[type] + ' ' + id.slice(1), x, y, ...defaults[type] };
  }
  function blank() {
    return { format: 1, units: 'field', scale: 100, nodes: [], pipes: [], fluid: { ...baseFluid } };
  }
  function template(wells = []) {
    const data = blank();
    const active = wells
      .filter((w) => w.day && +w.oil + +w.gas + +w.water > 0 && w.status === 'Producing')
      .slice(0, 3);
    const sources = active.length ? active : [null, null, null];
    sources.forEach((w, i) => {
      const id = 'n' + (i + 1);
      data.nodes.push(makeNode(id, 'well', 80, 210 + 140 * (i - (sources.length - 1) / 2), w));
      data.pipes.push(makePipe('p' + (i + 1), id, 'n4'));
    });
    data.nodes.push(
      { ...makeNode('n4', 'junction', 292, 210), name: 'Manifold' },
      { ...makeNode('n5', 'separator', 493, 210), name: 'Separator A' },
      { ...makeNode('n6', 'sink', 696, 210), name: 'Export' },
    );
    data.pipes.push(makePipe('p4', 'n4', 'n5', 8), makePipe('p5', 'n5', 'n6', 6));
    return data;
  }
  function ensure(test, message) {
    if (!test) throw Error(message);
  }
  function validFields(values, type, label) {
    for (const [key, name, unit, min, max] of fields[type]) {
      const v = values[key];
      const u = units[unit][0];
      ensure(Number.isFinite(v) && v >= min && v <= max, `${label} · ${name} must be ${min}–${max} ${u}.`);
    }
  }
  // One downstream path per node. Topological sorting supports arbitrary ordering of saved elements.
  function topology(data, complete = true) {
    ensure(
      data?.format === 1 &&
        ['field', 'metric'].includes(data.units) &&
        data.fluid &&
        Array.isArray(data.nodes) &&
        Array.isArray(data.pipes),
      'Choose an Oil Pixels network project.',
    );
    const { nodes, pipes } = data;
    ensure(nodes.length <= 48 && pipes.length <= 48, 'Use at most 48 nodes and 48 pipes per model.');
    ensure(Number.isFinite(data.scale) && data.scale >= 1 && data.scale <= 300, 'Rate scale must be 1–300%.');
    validFields(data.fluid, 'fluid', 'Fluid');
    const byId = new Map(),
      edges = new Map(),
      incoming = new Map(),
      ids = new Set(),
      wellIds = new Set();
    for (const n of nodes) {
      ensure(
        n &&
          typeof n.id === 'string' &&
          /^n\d{1,6}$/.test(n.id) &&
          !ids.has(n.id) &&
          Object.hasOwn(kinds, n.type) &&
          typeof n.type === 'string' &&
          typeof n.name === 'string' &&
          n.name.trim() &&
          n.name.length <= 90 &&
          Number.isFinite(n.x) &&
          Number.isFinite(n.y) &&
          Math.abs(n.x) < 10000 &&
          Math.abs(n.y) < 10000,
        'Check node identity, name and coordinates.',
      );
      ids.add(n.id);
      byId.set(n.id, n);
      incoming.set(n.id, []);
      validFields(n, n.type, n.name);
      if (n.type === 'well') {
        ensure(
          Number.isSafeInteger(n.wellId) && n.wellId >= 0 && typeof n.day === 'string',
          'Invalid source reference.',
        );
        if (n.wellId) {
          ensure(!wellIds.has(n.wellId), n.name + ' is already in the network. Choose another well.');
          wellIds.add(n.wellId);
        }
      }
    }
    for (const p of pipes) {
      ensure(p && typeof p.id === 'string' && /^p\d{1,6}$/.test(p.id) && !ids.has(p.id), 'Check pipe IDs.');
      ids.add(p.id);
      const a = byId.get(p.from),
        b = byId.get(p.to);
      ensure(
        a && b && a !== b && a.type !== 'sink' && b.type !== 'well',
        'Use a different downstream node. A well starts a route and an outlet ends it.',
      );
      ensure(!edges.has(p.from), a.name + ' already has a downstream pipe. Edit that pipe to reroute flow.');
      edges.set(p.from, p);
      incoming.get(p.to).push(p);
      validFields(p, 'pipe', p.id.toUpperCase());
      ensure(
        p.length >= Math.abs(p.rise),
        p.id.toUpperCase() + ' · Elevation change cannot exceed pipe length.',
      );
      ensure(
        p.roughness / p.diameter <= 0.05,
        p.id.toUpperCase() + ' · Use relative roughness at most 0.05.',
      );
    }
    const degree = new Map([...incoming].map(([id, list]) => [id, list.length]));
    const order = nodes.filter((n) => !degree.get(n.id));
    for (let i = 0; i < order.length; i++) {
      const p = edges.get(order[i].id);
      if (!p) continue;
      degree.set(p.to, degree.get(p.to) - 1);
      if (!degree.get(p.to)) order.push(byId.get(p.to));
    }
    ensure(
      order.length === nodes.length,
      'Loop detected. Each source must reach one outlet without cycling.',
    );
    if (complete) {
      ensure(
        nodes.some((n) => n.type === 'well'),
        'Add a source well to the network.',
      );
      ensure(
        nodes.some((n) => n.type === 'sink'),
        'Add an outlet with a receiving pressure.',
      );
      for (const n of nodes) {
        ensure(n.type === 'well' || incoming.get(n.id).length, n.name + ' needs an incoming pipe.');
        ensure(n.type === 'sink' || edges.has(n.id), n.name + ' needs a downstream pipe.');
      }
    }
    return { order, byId, edges, incoming };
  }
  function friction(re, relative) {
    if (!re) return 0;
    if (re <= 2000) return 64 / re;
    const turbulent = (r) => 0.25 / Math.log10(relative / 3.7 + 5.74 / r ** 0.9) ** 2;
    if (re >= 4000) return turbulent(re);
    return ((64 / 2000) * (4000 - re)) / 2000 + (turbulent(4000) * (re - 2000)) / 2000;
  }
  const dry = () => ({ oil: 0, water: 0, gas: 0 });
  const moving = (q) => q.oil + q.water + q.gas > 0;
  function add(q, r) {
    for (const k of ['oil', 'water', 'gas']) q[k] += r[k];
  }
  // Integrate upstream from the receiving pressure using an explicit midpoint step.
  function traverse(pipe, q, outlet, fluid) {
    const result = { outlet, inlet: outlet, friction: 0, static: 0, speed: 0, peak: outlet, gasFraction: 0 };
    if (!moving(q)) return result;
    const D = pipe.diameter * inch,
      area = (Math.PI * D ** 2) / 4;
    const oil = (q.oil * barrel) / 86400,
      water = (q.water * barrel) / 86400,
      gas = (q.gas * gasVolume) / 86400;
    const liquid = oil + water,
      gasFactor = (gas * 14.7 * fluid.z * (fluid.temp + 459.67)) / 519.67;
    const mass = 1000 * (oil * fluid.oilSG + water * fluid.waterSG) + gas * 1.225 * fluid.gasSG;
    const liquidMu = oil * fluid.oilMu + water * fluid.waterMu;
    const ld = (pipe.length * ft) / D,
      rel = pipe.roughness / pipe.diameter;
    const sample = (p) => {
      ensure(
        Number.isFinite(p) && p > 0 && p <= 200000,
        pipe.id.toUpperCase() + ' · Pressure exceeds the model range. Review geometry, elevation and rates.',
      );
      const g = gasFactor / p,
        flow = liquid + g,
        v = flow / area,
        rho = mass / flow;
      const mu = ((liquidMu + g * fluid.gasMu) * 0.001) / flow;
      const f = friction((rho * v * D) / mu, rel);
      const wall = ((f * ld + pipe.k) * rho * v * v) / (2 * psi);
      const head = (rho * 9.80665 * pipe.rise * ft) / psi;
      result.speed = Math.max(result.speed, v / ft);
      result.gasFraction = Math.max(result.gasFraction, g / flow);
      result.peak = Math.max(result.peak, p);
      return { wall, head, loss: wall + head };
    };
    let remaining = 1,
      steps = 0;
    while (remaining > 1e-10) {
      ensure(
        ++steps <= 2048,
        pipe.id.toUpperCase() + ' · Integration stalled. Check the flow and elevation.',
      );
      const start = sample(result.inlet);
      const step = Math.min(remaining, 1 / 20, (0.05 * result.inlet) / Math.max(Math.abs(start.loss), 1e-12));
      const mid = sample(result.inlet + 0.5 * step * start.loss);
      result.friction += mid.wall * step;
      result.static += mid.head * step;
      result.inlet += mid.loss * step;
      remaining -= step;
    }
    sample(result.inlet);
    return result;
  }
  function solve(data, scale = data.scale, graph = topology(data)) {
    ensure(Number.isFinite(scale) && scale >= 1 && scale <= 300, 'Rate scale must be 1–300%.');
    const { order, incoming, edges } = graph;
    const nodes = {},
      pipes = {},
      feed = dry(),
      out = dry(),
      warnings = [],
      notes = [];
    let removed = 0,
      peak = 0,
      utilization = 0,
      limiter = '',
      missing = false;
    const check = (value, limit, title) => {
      const ratio = value / limit;
      if (ratio > utilization) {
        utilization = ratio;
        limiter = title;
      }
      if (ratio > 1 + 1e-9) warnings.push(`${title} at ${(ratio * 100).toFixed(1)}% of limit.`);
    };
    // Standard volumes travel downstream. Separator gas is a metered side stream.
    for (const n of order) {
      const q = dry();
      if (n.type === 'well') {
        for (const k of ['oil', 'water', 'gas']) q[k] = (n[k] * scale) / 100;
        add(feed, q);
      } else for (const p of incoming.get(n.id)) add(q, nodes[p.from].output);
      const gas = n.type === 'separator' ? q.gas * (n.efficiency / 100) : 0;
      const output = { ...q, gas: q.gas - gas };
      // If the whole stream leaves by the unmodelled gas side, the export
      // boundary cannot determine the pressure needed by the supplying wells.
      ensure(
        !moving(q) || moving(output),
        n.name +
          ' · All incoming gas exits through the side stream. Route the gas directly to a receiving outlet or supply a liquid feed.',
      );
      removed += gas;
      nodes[n.id] = { q, output, removed: gas };
      if (n.type === 'sink') add(out, output);
      if (n.type === 'separator') check(q.oil + q.water, n.capacity, n.name + ' · liquid load');
    }
    ensure(moving(feed), 'Enter at least one nonzero source rate.');
    // Back-propagate receiving pressures through the same tree.
    for (const n of order.slice().reverse()) {
      const node = nodes[n.id],
        p = edges.get(n.id);
      if (p) {
        const line = traverse(p, node.output, nodes[p.to].inlet, data.fluid);
        pipes[p.id] = { ...line, q: node.output };
        node.outlet = line.inlet;
        if (moving(node.output)) {
          check(line.speed, p.vmax, p.id.toUpperCase() + ' · speed');
          check(line.peak, p.pmax, p.id.toUpperCase() + ' · pressure');
          if (line.gasFraction > 0.9)
            notes.push(
              p.id.toUpperCase() +
                ' · More than 90% free gas by in-situ volume. Verify slip and compressibility.',
            );
        }
      } else node.outlet = n.pressure;
      node.inlet = node.outlet + (n.type === 'separator' && moving(node.q) ? n.loss : 0);
      if (n.type === 'well' && moving(node.q)) {
        peak = Math.max(peak, node.inlet);
        if (n.whp > 0) check(node.inlet, n.whp, n.name + ' · required WHP');
        else {
          missing = true;
          notes.push(n.name + ' · No WHP budget. Source pressure constraint omitted.');
        }
      }
    }
    return { scale, feed, out, removed, nodes, pipes, peak, utilization, limiter, warnings, notes, missing };
  }
  // Train on a coarse grid. All recommendations and constraint checks use hydraulic results.
  function sweep(data, predict) {
    const graph = topology(data),
      rows = [];
    for (let scale = 5; scale <= 150; scale++) {
      try {
        const r = solve(data, scale, graph);
        ensure(!r.missing, 'Enter each active well’s WHP budget to compare scenarios.');
        rows.push({
          scale,
          peak: r.peak,
          utilization: r.utilization,
          limiter: r.limiter,
          liquid: r.feed.oil + r.feed.water,
          meets: r.warnings.length === 0,
        });
      } catch (e) {
        if (!e.message.includes('model range') && !e.message.includes('Integration stalled')) throw e;
        rows.push({ scale, error: e.message });
      }
    }
    const valid = rows.filter((r) => !r.error),
      training = valid.filter((r) => r.scale % 10 === 0 || r.scale === 5);
    const best = valid.filter((r) => r.meets).at(-1);
    let mae = null,
      estimate = null;
    if (training.length >= 6 && typeof predict === 'function') {
      const y = predict(
        training.map((r) => [r.scale]),
        training.map((r) => r.peak),
        valid.map((r) => [r.scale]),
      );
      if (y.length === valid.length && y.every(Number.isFinite)) {
        valid.forEach((r, i) => (r.predicted = y[i]));
        const holdout = valid.filter((r) => !training.includes(r));
        if (holdout.length)
          mae = holdout.reduce((s, r) => s + Math.abs(r.predicted - r.peak), 0) / holdout.length;
        estimate = training.length;
      }
    }
    return { rows, best, mae, estimate };
  }
  return {
    converter,
    kinds,
    fields,
    makeNode,
    makePipe,
    wellValues,
    blank,
    template,
    topology,
    friction,
    traverse,
    solve,
    sweep,
    moving,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SurfaceNetwork;

if (typeof window !== 'undefined')
  (() => {
    const N = SurfaceNetwork,
      drafts = new Map();
    document.addEventListener('sf:logout', () => drafts.clear());
    const glyph = {
      well: 'M-10 10 H10 M-8 10 L-1 -11 H1 L8 10 M-5 2 H5 M-6 2 L7 10 M6 2 L-7 10 M-7 -7 H7',
      junction: 'M-11 -8 H-6 Q0 -8 0 -2 V2 Q0 8 -6 8 H-11 M0 0 H11 M7 -4 L11 0 L7 4',
      separator: 'M-6 -8 H6 A7 8 0 0 1 6 8 H-6 A7 8 0 0 1 -6 -8 M-11 2 H11 M0 -8 V-12 M0 8 V12',
      sink: 'M-11 10 V-5 Q0 -13 11 -5 V10 Z M-11 -5 H11 M-8 3 H8',
    };
    const tone = { well: '#087e6b', junction: '#3a6795', separator: '#805aae', sink: '#1d3853' };
    const buttonNet = (key, text, ic = '', cls = '', disabled = false) =>
      `<button type="button" data-net="${key}" class="${cls}" ${disabled ? 'disabled' : ''}>${ic ? icon(ic) : ''}${esc(text)}</button>`;
    const clone = (v) => JSON.parse(JSON.stringify(v));
    const idFor = (collection, prefix) =>
      prefix + (Math.max(0, ...collection.map((e) => Number(e.id.slice(1)))) + 1);
    const short = (s, max = 17) => (s.length > max ? s.slice(0, max - 1) + '…' : s);
    const item = (g, id) => g.nodes.find((n) => n.id === id) || g.pipes.find((p) => p.id === id);
    const isPipe = (n) => n.id.startsWith('p');
    const nameFor = (g, p) =>
      isPipe(p) ? p.id.toUpperCase() + ' · ' + item(g, p.from).name + ' → ' + item(g, p.to).name : p.name;
    const dimension = (g) => [
      Math.max(780, ...g.nodes.map((n) => n.x + 85)),
      Math.max(420, ...g.nodes.map((n) => n.y + 75)),
    ];
    const pretty = (v) => Number(v.toPrecision(10));
    const draft = (data, project = null) => ({
      data,
      project,
      undo: [],
      active: data.nodes[0]?.id || '',
      dirty: false,
      tab: 'pipes',
      analysis: null,
    });
    const summary = (c, k, v, d = 1) => fmt(c.show(k, v), d) + ' ' + c.label(k);

    function arrange(g) {
      const { order, incoming } = N.topology(g, false);
      const levels = {},
        groups = [];
      for (const n of order) {
        const lvl = Math.max(0, ...incoming.get(n.id).map((p) => levels[p.from] + 1));
        levels[n.id] = lvl;
        (groups[lvl] ??= []).push(n);
      }
      const height = Math.max(420, ...groups.map((list) => 130 * list.length + 30));
      for (let i = 0; i < groups.length; i++) {
        const list = groups[i];
        list.forEach((n, j) => {
          n.x = 80 + i * Math.max(190, Math.round(610 / Math.max(1, groups.length - 1)));
          n.y = height / 2 + (j - (list.length - 1) / 2) * 130;
        });
      }
    }
    function diagram(g, r, active, connecting, mode) {
      const c = N.converter(g.units);
      const link = g.pipes
        .map((p) => {
          const a = item(g, p.from),
            b = item(g, p.to),
            dx = b.x - a.x,
            dy = b.y - a.y,
            L = Math.hypot(dx, dy) || 1;
          const line = r?.pipes[p.id];
          const warn = line && N.moving(line.q) && (line.speed > p.vmax || line.peak > p.pmax);
          const color = p.id === active ? '#007c68' : warn ? '#cc672c' : '#6a91ae';
          const x = (a.x + b.x) / 2,
            y = (a.y + b.y) / 2;
          const path = `M ${a.x} ${a.y} L ${b.x - (34 * dx) / L} ${b.y - (34 * dy) / L}`;
          const name = nameFor(g, p);
          return `<g data-element="${p.id}" tabindex="0" role="button" aria-label="${esc(name)}">
      <title>${esc(name)} · ${summary(c, 'diameter', p.diameter, 2)} · ${summary(c, 'length', p.length)}</title>
      <path d="${path}" fill="none" stroke="transparent" stroke-width="22"/>
      <path d="${path}" fill="none" stroke="${color}" stroke-width="${p.id === active ? 4 : 2.5}" marker-end="url(#netArrow)"/>
      <g transform="translate(${x} ${y})"><rect x="-20" y="-11" width="40" height="22" rx="6" fill="white" stroke="${color}"/>
      <text y="4" fill="${color}">${p.id.toUpperCase()}</text></g></g>`;
        })
        .join('');
      const objects = g.nodes
        .map((n) => {
          const v = r?.nodes[n.id],
            selected = active === n.id || connecting === n.id;
          const val = !v
            ? N.kinds[n.type]
            : !N.moving(v.q)
              ? 'Idle'
              : mode === 'pressure'
                ? summary(c, 'pressure', v.inlet)
                : mode === 'gas'
                  ? summary(c, 'gas', v.q.gas, 0)
                  : summary(c, 'liquid', v.q.oil + v.q.water, 0);
          const warn =
            v &&
            ((n.type === 'well' && N.moving(v.q) && n.whp && v.inlet > n.whp) ||
              (n.type === 'separator' && v.q.oil + v.q.water > n.capacity));
          const color = warn ? '#b05523' : tone[n.type];
          return `<g data-element="${n.id}" tabindex="0" role="button" aria-label="${esc(n.name)}" transform="translate(${n.x} ${n.y})">
      <title>${esc(n.name)} · ${N.kinds[n.type]} · ${esc(val)}</title>
      <circle r="30" fill="white" stroke="${selected ? '#19b49b' : '#d9e6eb'}" stroke-width="${selected ? 3 : 1.5}"/>
      <circle r="24" fill="${color}"/><path d="${glyph[n.type]}" stroke="#fff" fill="none" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>
      <text y="-40" class="net-name" translate="no">${esc(short(n.name))}</text><text class="net-reading" fill="${color}" y="50">${esc(val)}</text></g>`;
        })
        .join('');
      return `<defs><pattern id="netDots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#d7e3eb"/></pattern>
      <marker id="netArrow" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L10 5 L0 10Z" fill="#537d93"/></marker></defs>
      <rect width="100%" height="100%" fill="url(#netDots)"/>${link}${objects}
      ${!g.nodes.length ? '<text x="390" y="210" class="net-name">Add a well, then a receiving outlet.</text>' : ''}`;
    }
    function parameterInputs(values, type, c) {
      return N.fields[type]
        .map(([key, label, unit]) => {
          const name = label + (c.label(unit) ? ' · ' + c.label(unit) : '');
          return number(key, name, pretty(c.show(unit, values[key])), 'required');
        })
        .join('');
    }
    function applyParams(target, type, values, c) {
      for (const [k, , unit] of N.fields[type]) {
        if (values[k] !== '' && Number.isFinite(+values[k])) {
          if (+values[k] !== pretty(c.show(unit, target[k]))) target[k] = c.read(unit, +values[k]);
        } else throw Error('Enter a numeric value for ' + k + '.');
      }
    }
    function editor(g, active) {
      const x = item(g, active),
        c = N.converter(g.units);
      if (!x) return empty('Select an element to edit its properties.');
      const type = isPipe(x) ? 'pipe' : x.type;
      const choose = select(
        'element',
        'Inspect element',
        [...g.nodes, ...g.pipes].map((n) => [n.id, nameFor(g, n)]),
        active,
      );
      let body = '';
      if (type === 'pipe') {
        const list = (excluded) => g.nodes.filter((n) => n.type !== excluded).map((n) => [n.id, n.name]);
        body = `<div class="pair">${select('from', 'From', list('sink'), x.from)}${select('to', 'To', list('well'), x.to)}</div>`;
      } else {
        if (type === 'well') {
          const label = x.wellId
            ? `${well(x.wellId)?.name || 'Unlisted well'} · ${x.day || 'No report'}`
            : 'Manual source';
          body = `<div class="net-reference"><small>${esc(label)}</small>${buttonNet('wellSource', 'Load well', '', 'link', !db.wells.length)}</div>`;
        }
        body += input('name', 'Name', x.name, 'text', 'required maxlength="90"');
      }
      const notes = {
        well: 'A zero WHP budget omits the pressure check. Verify free gas and rates before use.',
        junction: 'Combines all incoming streams at one pressure.',
        separator: 'Gas removed leaves through a side stream. Liquid continues downstream.',
        sink: 'Receiving pressure is absolute and fixes the downstream boundary.',
        pipe: 'A positive rise means uphill flow. Line length is independent of the drawing.',
      };
      return `<div class="net-picker">${choose}</div><form id="net-edit">
      ${body}<div class="pair">${parameterInputs(x, type, c)}</div>
      <small>${notes[type]}</small><div class="line between">${buttonNet('delete', 'Remove', '', 'net-remove')}
      <button class="primary">Apply edits</button></div></form>`;
    }
    function readings(g, r, tab) {
      const c = N.converter(g.units);
      const h = (name, k) => name + ' · ' + c.label(k);
      const rateHead = [h('Oil', 'liquid'), h('Water', 'liquid'), h('Free gas', 'gas')];
      const units = (key, v) => pretty(c.show(key, v));
      const rates = (q) => [units('liquid', q.oil), units('liquid', q.water), units('gas', q.gas)];
      if (tab === 'nodes') {
        const keys = [
          'Node',
          'Type',
          ...rateHead,
          h('Gas removed', 'gas'),
          h('Inlet', 'pressure'),
          h('Discharge', 'pressure'),
          h('WHP margin', 'drop'),
        ];
        const rows = g.nodes.map((n) => {
          const { q, inlet, outlet, removed } = r.nodes[n.id];
          return [
            n.name,
            N.kinds[n.type],
            ...rates(q),
            units('gas', removed),
            N.moving(q) ? units('pressure', inlet) : null,
            N.moving(q) ? units('pressure', outlet) : null,
            n.type === 'well' && n.whp && N.moving(q) ? units('drop', n.whp - inlet) : null,
          ];
        });
        return { keys, rows, items: g.nodes };
      }
      const keys = [
        'Pipe',
        'From',
        'To',
        ...rateHead,
        h('Inlet', 'pressure'),
        h('Outlet', 'pressure'),
        h('Friction + K', 'drop'),
        h('Static', 'drop'),
        h('Max speed', 'velocity'),
        h('Max pressure', 'pressure'),
        'Gas vol. %',
      ];
      const rows = g.pipes.map((p) => {
        const a = r.pipes[p.id];
        return [
          p.id.toUpperCase(),
          item(g, p.from).name,
          item(g, p.to).name,
          ...rates(a.q),
          ...(N.moving(a.q)
            ? [
                units('pressure', a.inlet),
                units('pressure', a.outlet),
                units('drop', a.friction),
                units('drop', a.static),
                units('velocity', a.speed),
                units('pressure', a.peak),
                100 * a.gasFraction,
              ]
            : Array(7).fill(null)),
        ];
      });
      return { keys, rows, items: g.pipes };
    }
    function metrics(g, r) {
      const c = N.converter(g.units);
      const stats = [
        ['Source liquid', 'liquid', r && r.feed.oil + r.feed.water],
        ['Separated gas', 'gas', r?.removed],
        ['Highest required WHP', 'pressure', r?.peak],
        ['Peak limit use', 'percent', r && r.utilization * 100],
      ];
      return `<div class="net-metrics">${stats.map(([key, u, v]) => `<div><small>${key}</small><strong>${r ? fmt(c.show(u, v), 1) : '—'} <span>${c.label(u)}</span></strong></div>`).join('')}</div>`;
    }
    function results(g, r, tab) {
      if (!r) return '';
      const { keys, rows, items } = readings(g, r, tab);
      const cells = rows
        .map(
          (
            row,
            i,
          ) => `<tr><td><button type="button" class="link" translate="no" data-pick="${items[i].id}">${esc(row[0])}</button></td>
      ${row
        .slice(1)
        .map((v) => `<td${tab === 'pipes' && typeof v === 'string' ? ' translate="no"' : ''}>${typeof v === 'string' ? esc(v) : fmt(v, 3)}</td>`)
        .join('')}</tr>`,
        )
        .join('');
      return `<section class="card net-results"><div class="cap wrap"><h2>Hydraulic results</h2><div class="line wrap">
      ${buttonNet('pipes', 'Pipes', '', tab === 'pipes' ? 'net-on' : '')}${buttonNet('nodes', 'Nodes', '', tab === 'nodes' ? 'net-on' : '')}
      ${buttonNet('export', 'CSV', 'download')}</div></div>${table(keys, cells)}</section>`;
    }
    function sweepPanel(g, s) {
      if (!s) return '';
      const c = N.converter(g.units),
        b = s.best;
      const misses = s.rows.filter((r) => r.error).length;
      return `<section class="card net-comparison"><div class="cap wrap"><h2>Rate scenarios</h2>
    ${buttonNet('exportSweep', 'CSV', 'download')}${buttonNet('hideSweep', 'Close', 'close', 'link')}</div>
    <div class="net-compare-head"><div><strong>${b ? `${b.scale}% · ${summary(c, 'liquid', b.liquid)}` : 'No tested scale meets the limits'}</strong>
    <p>${b ? `Highest tested rate within the model limits. Closest constraint is ${esc(b.limiter)} at ${fmt(100 * b.utilization, 1)}%.` : ''}
    146 scenarios from 5% to 150% at one-point intervals. ${misses ? misses + ' cases were outside the pressure model range.' : ''}</p></div>
    ${b ? buttonNet('applySweep', 'Use ' + b.scale + '% in model', '', 'primary') : ''}</div>
    <div class="net-comparison-text"><span>Hydraulic model</span>
    ${
      s.mae === null
        ? '<small>Insufficient training cases for the neural curve.</small>'
        : `<span>Neural estimate</span>
    <small>${s.estimate} training cases · Mean absolute error on withheld cases ${summary(c, 'drop', s.mae, 3)}</small>`
    }</div>
    <div class="chart" id="net-chart"></div>
    <p>The neural fit approximates required wellhead pressure. The hydraulic solver checks every candidate against the entered limits. This screen never writes equipment settings.</p></section>`;
    }
    function drawSweep(g, s, el) {
      if (!s || !el) return;
      const c = N.converter(g.units);
      const lines = [
        ['peak', 'Hydraulic model', '#07836f'],
        ['predicted', 'Neural estimate', '#9262ce'],
      ]
        .slice(0, s.mae === null ? 1 : 2)
        .map(([k, label, color]) => ({
          label,
          color,
          unit: c.label('pressure'),
          points: s.rows.map((r) => (Number.isFinite(r[k]) ? [r.scale, c.show('pressure', r[k])] : null)),
        }));
      el.redraw = () =>
        chart(el, lines, {
          zero: false,
          xLabel: 'Source scale · %',
          yLabel: 'Peak WHP · ' + c.label('pressure'),
        });
      el.redraw();
    }
    const method = `<details class="card net-method"><summary>Equations, units and limits</summary>
    <p>Each well supplies fixed oil, water and free gas. Junctions add each stream. The separator removes the specified fraction of incoming gas, then applies a fixed pressure loss. The calculation works upstream from the receiving outlet.</p>
    <p class="net-eq">Q<sub>g</sub> = Q<sub>std</sub> Z (p<sub>std</sub> / p) (T / T<sub>std</sub>) &nbsp; · &nbsp; v = Q / A &nbsp; · &nbsp; Re = ρ v D / μ</p>
    <p class="net-eq">p<sub>in</sub> − p<sub>out</sub> = ∑ [(f ΔL / D + ΔK) ρ v² / 2 + ρ g Δz]</p>
    <p>SI integration uses absolute pressure. The gas volume correction takes an absolute temperature ratio at 14.7 psia and 60 °F standard conditions. Mixture density is total mass rate divided by in-situ flow. Viscosity is volume weighted. Darcy friction is 64/Re for laminar flow and Swamee–Jain above Re 4,000 with a linear transition from 2,000. ΔK is the allocated local loss coefficient. Positive Δz is uphill.</p>
    <p>Steady, isothermal screening assumes no slip, unit liquid volume factors and constant gas Z. Check all snapshots and equipment limits. The model excludes loops, branching to multiple downstream pipes, phase equilibrium, acceleration, slugging, thermal effects, production deliverability and transient controls. Verify with field data and a qualified engineer before operational use.</p>
    <p>References &nbsp; <a href="https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P10113EM.TXT" target="_blank" rel="noopener noreferrer">EPA pipe loss equations</a> ·
    <a href="https://www.mdpi.com/2311-5521/9/3/67" target="_blank" rel="noopener noreferrer">Homogeneous flow model</a></p></details>`;

    window.openNetwork = async (turn) => {
      if (turn !== requestId) return;
      const box = $('#content'),
        key = String(user.id) + '-' + String(db.field);
      if (!drafts.has(key)) drafts.set(key, draft(N.template(db.wells)));
      let state = drafts.get(key),
        connecting = null,
        metric = 'pressure',
        solved,
        editing = false;
      const canPersist = Boolean(db.field && canWrite());
      const current = () => turn === requestId && box.isConnected;
      const lookup = (s) => $(s, box);
      const change = (action, selected = state.active, keepSweep = false) => {
        const proposed = clone(state.data);
        action(proposed);
        N.topology(proposed, false);
        state.undo.push({ data: state.data, active: state.active });
        if (state.undo.length > 24) state.undo.shift();
        state.data = proposed;
        state.active = selected;
        state.dirty = true;
        if (!keepSweep) state.analysis = null;
        connecting = null;
        paint();
      };
      const reset = (g, project = null) => {
        N.topology(g, false);
        state = draft(g, project);
        drafts.set(key, state);
        connecting = null;
        paint();
      };
      const discard = () => !state.dirty || confirm((window.opText || String)('Discard unsaved changes to this network?'));
      const ready = () => {
        if (!editing) return true;
        if (confirm((window.opText || String)('Discard the unapplied element edits?'))) {
          editing = false;
          paint();
          return true;
        }
        return false;
      };
      function renderDrawing() {
        const canvas = lookup('#net-svg');
        if (canvas) canvas.innerHTML = diagram(state.data, solved, state.active, connecting, metric);
      }
      // A unit switch is a view preference. It does not apply a draft, push
      // an undo frame, change the model geometry or discard a rate sweep.
      const selectedUnits = () => window.sfUnits?.metric ? 'metric' : 'field';
      watchModelUnits(() => {
        if (!current() || selectedUnits() === state.data.units) return;
        const prior = N.converter(state.data.units), next = N.converter(selectedUnits());
        const element = item(state.data, state.active);
        const pending = editing && lookup('#net-edit') ? obj(lookup('#net-edit')) : null;
        const percent = lookup('#net-scale [name=scale]')?.value;
        const hadEdits = editing;
        if (pending && element) {
          const type = isPipe(element) ? 'pipe' : element.type;
          for (const [key, , unit] of N.fields[type]) {
            // Untouched values will be reprojected from the original model.
            // Keep blank cells and all edited names or pipe connections.
            if (pending[key] === '') continue;
            if (+pending[key] === pretty(prior.show(unit,element[key]))) delete pending[key];
            else pending[key] = +next.show(unit,prior.read(unit,+pending[key])).toPrecision(14);
          }
        }
        paint();
        if (percent != null) lookup('#net-scale [name=scale]').value = percent;
        if (pending) {
          const target = lookup('#net-edit');
          for (const [key,value] of Object.entries(pending)) target.elements.namedItem(key).value = value;
          editing = hadEdits;
        }
      });
      function paint() {
        if (!current()) return;
        const g = state.data;
        if (window.sfUnits) g.units = selectedUnits();
        const old = lookup('.net-scroll');
        const scroll = [old?.scrollLeft || 0, old?.scrollTop || 0];
        const details = lookup('.net-method')?.open;
        const [w, h] = dimension(g);
        editing = false;
        let failure = '';
        solved = null;
        try {
          solved = N.solve(g);
        } catch (e) {
          failure = e.message;
        }
        const alerts = solved?.warnings || [];
        const idle = g.nodes.filter((n) => n.type === 'well' && !N.moving(n));
        const missing = g.nodes.filter((n) => n.type === 'well' && n.wellId && !well(n.wellId));
        const notes = solved?.notes || [];
        const gasNotes = notes.filter((v) => v.includes('free gas'));
        const notices = [...alerts, ...notes.filter((v) => !gasNotes.includes(v))];
        const sources = g.nodes.filter((n) => n.type === 'well' && n.wellId);
        const reports = new Set(sources.filter((n) => n.day).map((n) => n.day));
        if (sources.some(n=>well(n.wellId)?.gas == null && n.gas===0))
          notices.push('Source gas was not reported. The model assumes zero free gas until you edit the well node.');
        if (reports.size > 1)
          notices.push(
            'Sources use different report dates. Review the source snapshots before comparing rates.',
          );
        if (sources.some((n) => well(n.wellId) && n.day !== (well(n.wellId).day || '')))
          notices.push(
            'A snapshot date differs from the latest report in view. Select the source and choose Load well to refresh it.',
          );
        if (gasNotes.length)
          notices.push(
            'Free gas exceeds 90% by volume in ' +
              gasNotes.map((v) => v.split(' · ')[0]).join(', ') +
              '. Verify gas basis and slip.',
          );
        if (idle.length)
          notices.push(
            'No flow in ' + idle.map((n) => n.name).join(', ') + '. Verify idle sections separately.',
          );
        if (missing.length) notices.push('Stored snapshots include wells no longer available in this field.');
        const start = connecting && item(g, connecting);
        const hint = start
          ? `Choose a downstream node for ${start.name}.`
          : connecting !== null
            ? 'Choose the upstream node, then the downstream node.'
            : 'Drag a node to move it. Select a pipe or node to edit.';
        const modelName = state.project?.name || 'New network';
        const manual = g.nodes.filter((n) => n.type === 'well' && !n.wellId).length;
        const snapshots = g.nodes.filter((n) => n.type === 'well' && n.wellId).length;
        const desc = `${field()?.name || 'Example workspace'} · ${snapshots} well snapshots · ${manual} manual sources · Steady-state screening`;
        box.innerHTML =
          heading(
            buttonNet('new', 'New', 'plus') +
              (db.field ? buttonNet('open', 'Open', 'cases') : '') +
              (canPersist
                ? (state.project ? buttonNet('copy', 'Save as') : '') +
                  buttonNet('save', 'Save network', '', 'primary')
                : ''),
            desc,
          ) +
          `<div id="net-work">
        <section class="card net-top"><div class="net-title">
          <div><strong${state.project ? ' translate="no"' : ''}>${esc(modelName)}</strong><small>${state.dirty ? 'Unsaved changes' : state.project ? 'Saved snapshot' : 'Illustrative geometry and limits'}</small></div>
          <div class="line wrap">
          <form id="net-scale" class="line"><label>Rate scale · %<input type="number" name="scale" min="1" max="300" required step="any" value="${g.scale}"></label>
          <button>Set</button></form>
          <select id="net-units" aria-label="Network units">${opts(
            [
              ['field', 'Field units'],
              ['metric', 'Metric units'],
            ],
            g.units,
          )}</select>
          ${buttonNet('fluids', 'Fluid', 'oil')}${buttonNet('sweep', 'Rate sweep', 'run', 'primary', !solved && !failure.includes('model range') && !failure.includes('Integration stalled'))}
          </div>
        </div>${metrics(g, solved)}</section>
        <div class="net-layout">
        <section class="card net-board">
        <div class="net-tools line wrap">
          ${Object.entries(N.kinds)
            .map(([k, label]) => buttonNet('add-' + k, label, 'plus'))
            .join('')}
          ${buttonNet('connect', connecting === null ? 'Pipe' : 'Cancel pipe', connecting === null ? 'arrow' : 'close', connecting === null ? '' : 'net-on', g.nodes.length < 2)}
          <div class="grow"></div>${buttonNet('layout', 'Arrange', '', '', !g.nodes.length)}${buttonNet('undo', 'Undo', '', '', !state.undo.length)}
        </div>
        <div class="net-strip line between wrap">
          <small>${esc(hint)}</small>
          <select id="net-attribute" aria-label="Diagram labels">${opts(
            [
              ['pressure', 'Pressure'],
              ['liquid', 'Liquid rate'],
              ['gas', 'Free gas'],
            ],
            metric,
          )}</select>
        </div>
        <div class="net-scroll">
          <svg id="net-svg" viewBox="0 0 ${w} ${h}" style="min-width:${Math.round(w * 0.79)}px" role="group" aria-label="Editable surface network">
            ${diagram(g, solved, state.active, connecting, metric)}
          </svg></div>
        <div class="net-status ${failure || alerts.length || solved?.missing ? 'net-problem' : ''}" role="status">
          <strong>${failure ? 'Review network' : alerts.length ? alerts.length + ' limit checks exceeded' : solved.missing ? 'WHP checks incomplete' : 'Within entered limits'}</strong>
          <span>${esc(failure || solved.limiter + ' · ' + fmt(solved.utilization * 100, 1) + '%')}</span>
          ${notices.length ? `<details><summary>Review ${notices.length} messages</summary>${notices.map((t) => `<div>${esc(t)}</div>`).join('')}</details>` : ''}
        </div>
        </section>
        <section class="card net-inspector">${editor(g, state.active)}</section></div>
        ${sweepPanel(g, state.analysis)}${results(g, solved, state.tab)}${method}</div>`;
        lookup('.net-scroll').scrollTo(...scroll);
        lookup('.net-method').open = !!details;
        wireForms();
        wireCanvas();
        drawSweep(g, state.analysis, lookup('#net-chart'));
      }
      function focusElement(id) {
        const el = lookup(`[data-element="${id}"]`);
        el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      function pick(id) {
        const g = state.data;
        const target = item(g, id);
        if (!target || !ready()) return;
        if (connecting === null) {
          state.active = id;
          paint();
        } else {
          if (isPipe(target)) throw Error('Select a node for this connection.');
          if (!connecting) {
            if (target.type === 'sink') throw Error('An outlet can only receive flow.');
            if (g.pipes.some((p) => p.from === id)) throw Error('This node already has an outgoing pipe.');
            connecting = id;
            state.active = id;
            paint();
          } else {
            const pid = idFor(g.pipes, 'p');
            change((model) => model.pipes.push(N.makePipe(pid, connecting, id)), pid);
          }
        }
      }
      function wireCanvas() {
        const canvas = lookup('#net-svg');
        let drag;
        canvas.onpointerdown = guard((e) => {
          const group = e.target.closest('[data-element]');
          if (!group || e.button !== 0) return;
          const id = group.dataset.element;
          if (connecting !== null || id.startsWith('p')) return;
          const n = item(state.data, id);
          drag = { id, x: n.x, y: n.y, left: e.clientX, top: e.clientY, el: group };
          canvas.setPointerCapture(e.pointerId);
        });
        canvas.onpointermove = (e) => {
          if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
          const dx = e.clientX - drag.left,
            dy = e.clientY - drag.top;
          if (!drag.end && Math.hypot(dx, dy) < 4) return;
          const ratio = 1 / canvas.getScreenCTM().a;
          const bounds = canvas.viewBox.baseVal;
          drag.end = {
            x: Math.round(Math.min(bounds.width - 80, Math.max(80, drag.x + dx * ratio))),
            y: Math.round(Math.min(bounds.height - 65, Math.max(65, drag.y + dy * ratio))),
          };
          drag.el.setAttribute('transform', `translate(${drag.end.x} ${drag.end.y})`);
        };
        canvas.onpointercancel = () => {
          drag = null;
          renderDrawing();
        };
        canvas.onpointerup = guard((e) => {
          const d = drag;
          drag = null;
          if (d) {
            if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
            if (d.end) {
              if (!ready()) return renderDrawing();
              change((g) => Object.assign(item(g, d.id), d.end), d.id, true);
            } else pick(d.id);
          }
        });
        canvas.onclick = guard((e) => {
          const id = e.target.closest('[data-element]')?.dataset.element;
          if (id && (connecting !== null || id.startsWith('p') || e.detail === 0)) pick(id);
        });
        canvas.onkeydown = guard((e) => {
          const id = e.target.closest('[data-element]')?.dataset.element;
          if (id && ['Enter', ' '].includes(e.key)) {
            e.preventDefault();
            pick(id);
          }
        });
      }
      function wireForms() {
        const c = N.converter(state.data.units);
        const editor = lookup('#net-edit');
        if (editor) {
          lookup('[name=element]').onchange = guard((e) => {
            if (ready()) {
              connecting = null;
              pick(e.target.value);
              focusElement(state.active);
            } else e.target.value = state.active;
          });
          editor.oninput = () => {
            editing = true;
          };
          editor.onsubmit = guard((e) => {
            e.preventDefault();
            const values = obj(editor);
            change((g) => {
              const x = item(g, state.active);
              if (isPipe(x)) {
                x.from = values.from;
                x.to = values.to;
              } else x.name = values.name.trim();
              applyParams(x, isPipe(x) ? 'pipe' : x.type, values, c);
            });
          });
        }
        lookup('#net-units').onchange = guard((e) => {
          window.sfUnits.setMetric(e.target.value === 'metric');
        });
        lookup('#net-attribute').onchange = (e) => {
          metric = e.target.value;
          renderDrawing();
        };
        lookup('#net-scale').onsubmit = guard((e) => {
          e.preventDefault();
          if (ready())
            change(
              (g) => {
                g.scale = +obj(e.target).scale;
              },
              state.active,
              true,
            );
        });
      }
      function saveAs(copy) {
        const existing = copy ? null : state.project;
        modal(
          existing ? 'Save network' : 'Save a network snapshot',
          input(
            'name',
            'Network name',
            existing?.name || (state.project?.name || field().name) + ' · ' + (copy ? 'Copy' : 'Gathering'),
            'text',
            'required maxlength="90"',
          ) +
            '<p>Stores model geometry, copied well readings, fluid choices and limits in this field. Well records remain unchanged.</p>',
          'Save network',
          async (d) => {
            const name = d.name.trim();
            const saved = await window.ProjectStore.save(
              'network',
              name,
              state.data,
              existing?.id ?? null,
              existing?.version ?? null,
            );
            state.project = { id: saved.id, version: saved.version, name };
            state.dirty = false;
            if (current()) {
              paint();
              toast('Network saved');
            }
          },
        );
      }
      async function openProject() {
        const rows = await window.ProjectStore.list('network');
        if (!current()) return;
        if (!rows.length) return toast('No saved networks in this field.');
        modal(
          'Open a network',
          select(
            'id',
            'Saved snapshots',
            rows.map((r) => [r.id, `${r.name} · ${r.updated_at}`]),
            rows[0].id,
          ),
          'Open',
          async (d) => {
            const project = await window.ProjectStore.load(+d.id);
            if (!current()) return;
            reset(project.data, { id: project.id, version: project.version, name: project.name });
          },
        );
      }
      function loadWell() {
        const g = state.data,
          n = item(g, state.active);
        const available = db.wells.filter((w) => !g.nodes.some((a) => a.id !== n.id && a.wellId == w.id));
        modal(
          'Source data',
          select(
            'id',
            'Copy latest well report',
            [
              ['', 'Manual · detach current readings'],
              ...available.map((w) => [w.id, w.name + ' · ' + (w.day || 'No report')]),
            ],
            n.wellId,
          ) +
            `<p>Copies the latest reported calendar-day rates and WHP through ${esc(db.end)}. Confirm the free gas basis. Further model edits do not alter production reports.</p>`,
          'Apply source',
          (d) =>
            change((g) => {
              const target = item(g, n.id);
              if (d.id) Object.assign(target, N.wellValues(well(d.id)));
              else Object.assign(target, { wellId: 0, day: '' });
            }),
        );
      }
      function exportResults() {
        const { keys, rows } = readings(state.data, solved, state.tab);
        csv(
          'network-' + state.tab,
          rows.map((row) => Object.fromEntries(keys.map((k, i) => [k, row[i]]))),
          keys,
        );
      }
      function exportScenarios() {
        const c = N.converter(state.data.units);
        const convert = (unit, v) => (v == null ? null : c.show(unit, v));
        const keys = [
          'Scale %',
          'Source liquid ' + c.label('liquid'),
          'Peak WHP ' + c.label('pressure'),
          'Neural WHP ' + c.label('pressure'),
          'Peak use %',
          'Closest limit',
          'Status',
        ];
        const values = state.analysis.rows.map((r) => [
          r.scale,
          convert('liquid', r.liquid),
          convert('pressure', r.peak),
          convert('pressure', r.predicted),
          r.error ? null : r.utilization * 100,
          r.limiter,
          r.error || (r.meets ? 'Meets limits' : 'Exceeds limit'),
        ]);
        csv(
          'network-sweep',
          values.map((row) => Object.fromEntries(keys.map((k, i) => [k, row[i]]))),
          keys,
        );
      }
      box.onclick = guard(async (e) => {
        const clicked = e.target.closest('[data-net],[data-pick]');
        if (!clicked || clicked.disabled) return;
        const { net, pick: target } = clicked.dataset;
        if (net === 'export') return exportResults();
        if (net === 'exportSweep') return exportScenarios();
        if (!ready()) return;
        const g = state.data;
        if (target) {
          connecting = null;
          pick(target);
          focusElement(target);
          return;
        }
        if (net.startsWith('add-')) {
          const type = net.slice(4),
            id = idFor(g.nodes, 'n');
          const w =
            type === 'well'
              ? db.wells.find(
                  (w) => !g.nodes.some((n) => n.wellId == w.id) && w.day && w.status === 'Producing',
                )
              : null;
          const positions = [80, 285, 490, 695];
          const first = { well: 0, junction: 1, separator: 2, sink: 3 }[type];
          let x,
            y,
            i = 0;
          do {
            x = positions[(first + i) % 4];
            y = 70 + Math.floor(i / 4) * 140;
            i++;
          } while (g.nodes.some((n) => Math.abs(n.x - x) < 125 && Math.abs(n.y - y) < 115));
          change((data) => data.nodes.push(N.makeNode(id, type, x, y, w)), id);
          focusElement(id);
          return;
        }
        switch (net) {
          case 'new':
            if (discard())
              modal(
                'New network',
                select(
                  'start',
                  'Starting point',
                  [
                    ['empty', 'Empty canvas'],
                    ['wells', 'Up to three producing wells'],
                    ['example', 'Example with manual sources'],
                  ],
                  'empty',
                ),
                'Create',
                (d) => {
                  if (
                    d.start === 'wells' &&
                    !db.wells.some((w) => w.day && w.status === 'Producing' && +w.oil + +w.water + +w.gas > 0)
                  )
                    throw Error('No producing wells with nonzero reports. Choose a manual model.');
                  reset(d.start === 'empty' ? N.blank() : N.template(d.start === 'wells' ? db.wells : []));
                },
              );
            return;
          case 'open':
            if (discard()) await openProject();
            return;
          case 'save':
          case 'copy':
            if (canPersist) saveAs(net === 'copy');
            return;
          case 'wellSource':
            return loadWell();
          case 'fluids':
            return modal(
              'Fluid assumptions',
              `<p>All pipes share a temperature, density basis and viscosity set. SG is relative to water for liquids and air for gas.</p>
            <div class="pair">${parameterInputs(g.fluid, 'fluid', N.converter(g.units))}</div>`,
              'Apply fluids',
              (values) => change((data) => applyParams(data.fluid, 'fluid', values, N.converter(g.units))),
            );
          case 'connect':
            connecting = connecting === null ? '' : null;
            paint();
            return;
          case 'layout':
            return change(arrange, state.active, true);
          case 'delete': {
            const id = state.active;
            if (!confirm((window.opText || String)('Remove this element and its attached pipes?'))) return;
            const next = g.nodes.find((n) => n.id !== id)?.id || '';
            return change((data) => {
              data.nodes = data.nodes.filter((n) => n.id !== id);
              data.pipes = data.pipes.filter((p) => ![p.id, p.from, p.to].includes(id));
            }, next);
          }
          case 'undo': {
            const before = state.undo.pop();
            if (before) {
              Object.assign(state, before, { dirty: true, analysis: null });
              connecting = null;
              paint();
            }
            return;
          }
          case 'nodes':
          case 'pipes':
            state.tab = net;
            paint();
            return;
          case 'sweep': {
            state.analysis = N.sweep(
              g,
              window.FieldML?.predict ? (a, b, c) => window.FieldML.predict(a, b, c) : null,
            );
            paint();
            lookup('.net-comparison').scrollIntoView({ block: 'nearest' });
            return;
          }
          case 'hideSweep':
            state.analysis = null;
            paint();
            return;
          case 'applySweep': {
            const scale = state.analysis.best.scale;
            change(
              (data) => {
                data.scale = scale;
              },
              state.active,
              true,
            );
            lookup('.net-top').scrollIntoView({ block: 'nearest' });
            return;
          }
        }
      });
      paint();
    };
  })();
