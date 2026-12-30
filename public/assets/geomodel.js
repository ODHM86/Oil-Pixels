'use strict';

// Geometry and the solver use SI lengths, bar, days, mD and reservoir m³.
// Keep the numerical kernel independent from the plotting and database code.
const GeoKernel = (() => {
  const defaults = () => {
    const horizons = ['x,y,top,base'],
      rocks = ['x,y,depth,phi,k,sw'];
    for (let j = 0; j <= 4; j++)
      for (let i = 0; i <= 5; i++) {
        const top = Math.round(2120 + 5 * i - 54 * Math.sin(0.7 * i) * Math.sin(0.78 * j) + 6 * j);
        const h = 56 + Math.round(11 * Math.cos(0.94 * i + 0.2 * j) + 5 * j);
        horizons.push([i * 300, j * 250, top, top + h].join(','));
        if (j % 2 === 0 && (i === 0 || i === 2 || i === 5)) {
          for (let k = 0; k < 4; k++) {
            const phi = 0.147 + 0.038 * Math.sin(i + 0.8 * j + 0.2 * k) + 0.044 * Math.sin(1.3 * k);
            const perm = Math.round(Math.exp(22 * phi + 1.68 + 0.25 * Math.cos(i + k)));
            rocks.push(
              [
                i * 300,
                j * 250,
                top + (h * (k + 0.5)) / 4,
                phi.toFixed(3),
                perm,
                (0.43 - 0.9 * phi).toFixed(3),
              ].join(','),
            );
          }
        }
      }
    return {
      schema: 1,
      horizons: horizons.join('\n'),
      rocks: rocks.join('\n'),
      length: 'm',
      surface: 'depth',
      velocity: 2800,
      porosity: 'fraction',
      saturation: 'fraction',
      method: 'idw',
      nx: 16,
      ny: 12,
      nz: 4,
      pi: 12,
      i: 8,
      j: 6,
      k: 2,
      kvkh: 0.1,
      initial: 248,
      bhp: 165,
      mu: 1.8,
      ct: 0.00014,
      days: 365,
      steps: 24,
    };
  };
  function numberOf(v, label, min, max, int = false) {
    if (
      (typeof v !== 'string' && typeof v !== 'number') ||
      !String(v).trim() ||
      !Number.isFinite(+v) ||
      +v < min ||
      +v > max ||
      (int && !Number.isInteger(+v))
    )
      throw Error(`${label} requires ${int ? 'an integer' : 'a number'} between ${min} and ${max}.`);
    return +v;
  }
  const aliases = {
    x: ['x', 'easting'],
    y: ['y', 'northing'],
    top: ['top', 'ztop', 'toptwt'],
    base: ['base', 'bottom', 'zbase', 'basetwt'],
    depth: ['depth', 'z', 'md', 'tvd', 'tvdss'],
    phi: ['phi', 'phie', 'porosity', 'phit'],
    k: ['k', 'perm', 'permeability', 'kh'],
    sw: ['sw', 'water saturation', 'watersaturation', 'swi'],
  };
  const names = (rock) => (rock ? ['x', 'y', 'depth', 'phi', 'k', 'sw'] : ['x', 'y', 'top', 'base']);
  function columns(rows, rock) {
    const list = rows.filter((row) => row.some((v) => String(v).trim() !== ''));
    if (list.length < 2 || list.length > 2001) throw Error('Use one header and 1–2,000 data rows per input.');
    const header = list[0].map((v) => String(v).trim().toLowerCase().split(/[([]/)[0].trim());
    const indices = names(rock).map((key) => {
      const matches = header.map((v, i) => (aliases[key].includes(v) ? i : -1)).filter((i) => i >= 0);
      if (matches.length !== 1)
        throw Error(`Expected one “${key}” column. Use the header ${names(rock).join(', ')}.`);
      return matches[0];
    });
    return list.slice(1).map((row) => indices.map((i) => String(row[i] ?? '').trim()));
  }
  function toText(rows, rock) {
    const records = columns(rows, rock);
    if (records.some((row) => row.some((v) => /[\t,;\r\n"]/.test(v))))
      throw Error('Use decimal points with no thousands separators.');
    return [names(rock), ...records].map((row) => row.join(',')).join('\n');
  }
  function read(text, rock) {
    if (typeof text !== 'string' || text.length > 480000)
      throw Error('Use a smaller interval or a maximum of 480,000 characters per input.');
    return columns(window.SheetFiles.parse(text), rock);
  }
  function weights(points, x, y, f = 0) {
    let total = 0,
      a = 0,
      b = 0,
      c = 0;
    for (const p of points) {
      const d2 = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.f - f) ** 2;
      if (d2 === 0) return [p.a, p.b, p.c];
      const w = 1 / d2;
      a += p.a * w;
      b += p.b * w;
      c += p.c * w;
      total += w;
    }
    return [a / total, b / total, c / total];
  }
  function unique(points) {
    const seen = new Set();
    points.forEach((p, i) => {
      const key = [p.x, p.y, p.f].join('|');
      if (seen.has(key)) throw Error(`Repeated location on row ${i + 2}. Combine repeated samples first.`);
      seen.add(key);
    });
  }
  function structure(config) {
    if (!['m', 'ft'].includes(config.length) || !['depth', 'twt'].includes(config.surface))
      throw Error('Select the survey units.');
    const scale = config.length === 'ft' ? 0.3048 : 1;
    const z =
      config.surface === 'depth' ? scale : numberOf(config.velocity, 'Average velocity', 100, 12000) / 2000;
    const picks = read(config.horizons, false).map(([x, y, a, b], r) => {
      const n = (v, s) => numberOf(v, `Horizon row ${r + 2} · ${s}`, -1e8, 1e8);
      const top = n(a, 'top') * z,
        base = n(b, 'base') * z;
      if (top < 0 || base > 30000 || base - top < 0.1)
        throw Error(
          `Horizon row ${r + 2} needs nonnegative top depth, base ≤30,000 m and at least 0.1 m thickness.`,
        );
      return { x: n(x, 'x') * scale, y: n(y, 'y') * scale, f: 0, a: top, b: base, c: 0 };
    });
    unique(picks);
    const xs = picks.map((p) => p.x),
      ys = picks.map((p) => p.y);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys),
      width = x1 - x0,
      height = y1 - y0;
    if (Math.min(width, height) < 1 || Math.max(width, height) > 200000)
      throw Error('Pick extents in X and Y must each span 1 m to 200 km.');
    const [a, b] = picks;
    if (!b || !picks.some((p) => Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) > 1e-8))
      throw Error('Supply at least three horizon points that do not all lie along one line.');
    return { picks, x0, x1, y0, y1, width, height, scale };
  }
  function controls(config, geo) {
    const { x0, y0, x1, y1, width, height, scale, picks } = geo;
    const phiDiv = config.porosity === 'percent' ? 100 : 1,
      swDiv = config.saturation === 'percent' ? 100 : 1;
    if (!['idw', 'neural'].includes(config.method)) throw Error('Select a permeability gap policy.');
    if (
      !['fraction', 'percent'].includes(config.porosity) ||
      !['fraction', 'percent'].includes(config.saturation)
    )
      throw Error('Select the porosity and water saturation units.');
    const points = read(config.rocks, true).map(([sx, sy, sz, sp, sk, ss], r) => {
      const n = (v, s, lo = -1e8, hi = 1e8) => numberOf(v, `Rock row ${r + 2} · ${s}`, lo, hi);
      const x = n(sx, 'x') * scale,
        y = n(sy, 'y') * scale,
        z = n(sz, 'depth') * scale;
      if (x < x0 || x > x1 || y < y0 || y > y1)
        throw Error(`Rock row ${r + 2} lies outside the survey rectangle.`);
      const [top, base] = weights(picks, x, y);
      const f = (z - top) / (base - top);
      if (f < -1e-7 || f > 1 + 1e-7)
        throw Error(
          `Depth in rock row ${r + 2} is outside the interpreted top and base (${(top / scale).toFixed(2)} to ${(base / scale).toFixed(2)} ${config.length}).`,
        );
      // SheetFiles preserves explicit percentage formatting, e.g. 16.5%.
      // The selector applies to bare numbers only, never a second time.
      const fraction = (v, label, divisor, lo, hi) => {
        if (v.endsWith('%')) {
          v = v.slice(0, -1).trim();
          divisor = 100;
        }
        return n(v, label, lo * divisor, hi * divisor) / divisor;
      };
      return {
        x: (x - x0) / width,
        y: (y - y0) / height,
        f,
        a: fraction(sp, 'porosity', phiDiv, 0.001, 0.8),
        b: sk === '' ? null : Math.log10(n(sk, 'permeability (mD)', 0.001, 1e5)),
        c: fraction(ss, 'water saturation', swDiv, 0, 1),
      };
    });
    unique(points);
    const measured = points.filter((p) => p.b !== null),
      gaps = points.filter((p) => p.b === null);
    if (gaps.length) {
      if (config.method !== 'neural')
        throw Error('Some K values are blank. Add measurements or select neural gap filling.');
      if (measured.length < 12) throw Error('Provide at least 12 measured K values for the neural estimate.');
      if (!window.FieldML?.predict)
        throw Error('The local learning engine is unavailable. Supply measured K for every row.');
      const features = (p) => [p.a, p.c, p.f];
      const predict = window.FieldML.predict(
        measured.map(features),
        measured.map((p) => p.b),
        gaps.map(features),
      );
      const min = Math.min(...measured.map((p) => p.b)),
        max = Math.max(...measured.map((p) => p.b));
      gaps.forEach((p, i) => {
        if (!Number.isFinite(predict[i])) throw Error('Neural gap filling failed. Check the training data.');
        p.b = Math.max(min, Math.min(max, predict[i]));
        p.estimated = true;
      });
    }
    return { points, estimated: gaps.length };
  }
  function grid(config) {
    const geo = structure(config),
      { points, estimated } = controls(config, geo);
    const { width, height, x0, y0, picks } = geo;
    const nx = numberOf(config.nx, 'X cells', 2, 24, true),
      ny = numberOf(config.ny, 'Y cells', 2, 24, true),
      nz = numberOf(config.nz, 'Layers', 1, 8, true);
    if (nx * ny * nz > 4096) throw Error('Reduce the resolution to 4,096 cells or fewer.');
    const dx = width / nx,
      dy = height / ny,
      cells = [];
    let pv = 0,
      hcpv = 0;
    const surface = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) surface.push(weights(picks, x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy));
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const [top, base] = surface[j * nx + i],
            dz = (base - top) / nz;
          const [phi, logK, sw] = weights(points, (i + 0.5) / nx, (j + 0.5) / ny, (k + 0.5) / nz);
          const pore = dx * dy * dz * phi;
          cells.push({
            i: i + 1,
            j: j + 1,
            k: k + 1,
            x: x0 + (i + 0.5) * dx,
            y: y0 + (j + 0.5) * dy,
            top: top + dz * k,
            dz,
            phi,
            perm: 10 ** logK,
            sw,
            pv: pore,
          });
          pv += pore;
          hcpv += pore * (1 - sw);
        }
    return { cells, nx, ny, nz, dx, dy, pv, hcpv, geo, points, estimated };
  }

  // Matrix-free Jacobi-preconditioned conjugate gradients for an SPD system.
  function solve(p, storage, diag, edges, well, pi, bhp) {
    const n = p.length,
      d = new Float64Array(n),
      r = new Float64Array(n),
      ad = new Float64Array(n);
    function apply(x, y) {
      for (let m = 0; m < n; m++) y[m] = storage[m] * x[m];
      y[well] += pi * x[well];
      for (let e = 0; e < edges.length; e += 3) {
        const i = edges[e],
          j = edges[e + 1],
          f = edges[e + 2] * (x[i] - x[j]);
        y[i] += f;
        y[j] -= f;
      }
    }
    apply(p, ad);
    let rho = 0;
    for (let m = 0; m < n; m++) {
      r[m] = storage[m] * p[m] + (m === well ? pi * bhp : 0) - ad[m];
      d[m] = r[m] / diag[m];
      rho += r[m] * d[m];
    }
    const tol = Math.max(rho * 1e-21, 1e-23);
    for (let it = 0; it < 750; it++) {
      if (rho <= tol) return it;
      apply(d, ad);
      let denom = 0;
      for (let m = 0; m < n; m++) denom += ad[m] * d[m];
      const alpha = rho / denom;
      let next = 0;
      for (let m = 0; m < n; m++) {
        p[m] += alpha * d[m];
        r[m] -= alpha * ad[m];
        next += (r[m] * r[m]) / diag[m];
      }
      if (!Number.isFinite(next)) break;
      for (let m = 0; m < n; m++) d[m] = r[m] / diag[m] + (next / rho) * d[m];
      rho = next;
    }
    throw Error('Pressure solution did not converge. Reduce grid resolution or shorten the time step.');
  }
  function simulate(g, s) {
    const { nx, ny, nz, dx, dy, cells, pv } = g;
    const i = numberOf(s.i, 'Producer I', 1, nx, true),
      j = numberOf(s.j, 'Producer J', 1, ny, true),
      k = numberOf(s.k, 'Producer K', 1, nz, true);
    const well = (k - 1) * nx * ny + (j - 1) * nx + i - 1;
    const p0 = numberOf(s.initial, 'Initial pressure', 1, 2000),
      bhp = numberOf(s.bhp, 'Bottomhole pressure', 0.1, p0);
    const pi = numberOf(s.pi, 'PI', 0, 1e5),
      mu = numberOf(s.mu, 'Viscosity', 0.01, 1e4),
      ct = numberOf(s.ct, 'Compressibility', 1e-7, 0.02);
    const ratio = numberOf(s.kvkh, 'Vertical ratio', 0, 10);
    const days = numberOf(s.days, 'Days', 0.1, 36500),
      steps = numberOf(s.steps, 'Steps', 1, 72, true),
      dt = days / steps;
    const storage = Float64Array.from(cells, (c) => (c.pv * ct) / dt);
    const pressure = new Float64Array(cells.length).fill(p0),
      diag = storage.slice();
    const edges = [],
      factor = (9.869233e-16 * 1e5 * 86400) / (0.001 * mu);
    for (let m = 0; m < cells.length; m++) {
      const a = cells[m];
      const add = (n, resistance) => {
        const t = (2 * factor) / (resistance(a) + resistance(cells[n]));
        edges.push(m, n, t);
        diag[m] += t;
        diag[n] += t;
      };
      if (a.i < nx) add(m + 1, (c) => dx / (dy * c.dz * c.perm));
      if (a.j < ny) add(m + nx, (c) => dy / (dx * c.dz * c.perm));
      if (a.k < nz && ratio > 0) add(m + nx * ny, (c) => c.dz / (dx * dy * c.perm * ratio));
    }
    diag[well] += pi;
    let cumulative = 0;
    const frames = [pressure.slice()],
      series = [
        { day: 0, mean_bar: p0, cell_bar: p0, rate_m3_d: pi * (p0 - bhp), cumulative_m3: 0, balance_m3: 0 },
      ];
    for (let step = 1; step <= steps; step++) {
      solve(pressure, storage, diag, edges, well, pi, bhp);
      let depletion = 0;
      for (let m = 0; m < cells.length; m++) {
        const p = pressure[m];
        if (!Number.isFinite(p) || p < bhp - 1e-6 || p > p0 + 1e-6)
          throw Error('Pressure bounds exceeded. Check units and grid quality.');
        depletion += cells[m].pv * (p0 - p);
      }
      const rate = Math.max(0, pi * (pressure[well] - bhp));
      cumulative += rate * dt;
      const balance = ct * depletion - cumulative;
      if (Math.abs(balance) > 1e-5 * Math.max(cumulative, 1))
        throw Error('Material balance failed. Check units and shorten the time step.');
      frames.push(pressure.slice());
      series.push({
        day: step * dt,
        mean_bar: p0 - depletion / pv,
        cell_bar: pressure[well],
        rate_m3_d: rate,
        cumulative_m3: cumulative,
        balance_m3: balance,
      });
    }
    return { series, frames, well };
  }
  return { defaults, structure, controls, grid, simulate, columns, toText, names, numberOf, weights };
})();

// The mesh and solver always use metres, bar and reservoir cubic metres.
// Project only the edited inputs, rendered values and downloads. Source
// sheets have an independent length declaration and are never rewritten.
function geoProjection(metric) {
  const foot = 0.3048, barrel = 0.158987294928, psiInBar = 6894.757293168 / 1e5;
  const conversion = {
    length: ['m', 'ft', 1/foot],
    velocity: ['m/s', 'ft/s', 1/foot],
    pressure: ['bar abs', 'psia', 1/psiInBar],
    volume: ['m³', 'rb', 1/barrel],
    rate: ['m³/d', 'rb/d', 1/barrel],
    pi: ['m³/d/bar', 'rb/d/psi', psiInBar/barrel],
    ct: ['1/bar', '1/psi', psiInBar],
  };
  const unit = (key) => conversion[key][metric?0:1];
  const scale = (key) => metric ? 1 : conversion[key][2];
  const show = (key,value) => value === '' ? '' : value * scale(key);
  const read = (key,value) => value === '' ? '' : value / scale(key);
  const csv = (name,key) => name + '_' + unit(key).replaceAll('³','3').replaceAll(/[ /]/g,'_');
  function history(rows) {
    return rows.map((r) => ({
      day:r.day,
      [csv('mean','pressure')]:show('pressure',r.mean_bar),
      [csv('cell','pressure')]:show('pressure',r.cell_bar),
      [csv('rate','rate')]:show('rate',r.rate_m3_d),
      [csv('cumulative','volume')]:show('volume',r.cumulative_m3),
      [csv('balance','volume')]:show('volume',r.balance_m3),
    }));
  }
  return {unit,show,read,csv,history};
}

const GeoView = (() => {
  const metrics = {
    top: ['Top depth', 'm'],
    dz: ['Thickness', 'm'],
    phi: ['Porosity', '%'],
    perm: ['Permeability', 'mD'],
    sw: ['Water saturation', '%'],
    pv: ['Pore volume', 'm³'],
    pressure: ['Pressure', 'bar abs'],
  };
  const palette = [
    [23, 64, 102],
    [24, 123, 146],
    [68, 180, 155],
    [167, 206, 125],
    [240, 201, 90],
    [217, 105, 62],
  ];
  function color(t, dim = 1) {
    const s = Math.max(0, Math.min(1, t)) * (palette.length - 1);
    const k = Math.min(Math.floor(s), palette.length - 2);
    return (
      'rgb(' +
      palette[k].map((v, i) => Math.round((v + (palette[k + 1][i] - v) * (s - k)) * dim)).join(',') +
      ')'
    );
  }
  function preview(geo) {
    const nx = 16,
      ny = 12,
      nz = 1,
      dx = geo.width / nx,
      dy = geo.height / ny,
      cells = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = geo.x0 + (i + 0.5) * dx,
          y = geo.y0 + (j + 0.5) * dy;
        const [top, base] = GeoKernel.weights(geo.picks, x, y);
        cells.push({ i: i + 1, j: j + 1, k: 1, x, y, top, dz: base - top });
      }
    return { nx, ny, nz, dx, dy, cells, geo };
  }
  function block(g, property, layer, plan, run, frame, units = geoProjection(true)) {
    const { nx, ny, nz, cells } = g,
      N = nx * ny;
    const values = cells.map((c, i) =>
      property === 'pressure'
        ? run.frames[frame][i]
        : ['phi', 'sw'].includes(property)
          ? 100 * c[property]
          : c[property],
    );
    const lo = Math.min(...values),
      hi = Math.max(...values);
    const quantity = {top:'length',dz:'length',pv:'volume',pressure:'pressure'}[property];
    const unit = quantity ? units.unit(quantity) : metrics[property][1];
    const displayed = (v) => sig(quantity ? units.show(quantity,v) : v);
    const scale = (v) =>
      hi === lo ? 0.5 : property === 'perm' ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo);
    const points = [],
      labels = [];
    const cell = (x, y, z) => x + y * nx + z * N;
    const depthMin = Math.min(...cells.map((c) => c.top)),
      depthMax = Math.max(...cells.map((c) => c.top + c.dz));
    function vertex(i, j, k) {
      let total = 0,
        n = 0;
      for (let x = i - 1; x <= i; x++)
        for (let y = j - 1; y <= j; y++)
          if (x >= 0 && x < nx && y >= 0 && y < ny) {
            const c = cells[cell(x, y, 0)];
            total += c.top + k * c.dz;
            n++;
          }
      const z = (total / n - depthMin) / (depthMax - depthMin);
      return plan
        ? [36 + (600 * i) / nx, 32 + 310 * (1 - j / ny)]
        : [40 + (360 * i) / nx + (234 * j) / ny, 138 + (120 * i) / nx - (112 * j) / ny + 106 * z];
    }
    function face(index, vertices, shade = 1) {
      const c = cells[index];
      const title = `I ${c.i} · J ${c.j} · K ${c.k} · ${displayed(values[index])} ${unit}`;
      const pts = vertices.map((p) => p.map((a) => a.toFixed(2)).join(',')).join(' ');
      points.push(
        `<polygon data-geo-cell="${index}" points="${pts}" fill="${color(scale(values[index]), shade)}"><title>${title}</title></polygon>`,
      );
    }
    for (let j = ny - 1; j >= 0; j--)
      for (let i = 0; i < nx; i++) {
        face(cell(i, j, layer), [
          vertex(i, j, layer),
          vertex(i + 1, j, layer),
          vertex(i + 1, j + 1, layer),
          vertex(i, j + 1, layer),
        ]);
      }
    if (!plan)
      for (let k = layer; k < nz; k++) {
        for (let i = 0; i < nx; i++)
          face(
            cell(i, 0, k),
            [vertex(i, 0, k), vertex(i + 1, 0, k), vertex(i + 1, 0, k + 1), vertex(i, 0, k + 1)],
            0.8,
          );
        for (let j = 0; j < ny; j++)
          face(
            cell(nx - 1, j, k),
            [vertex(nx, j, k), vertex(nx, j + 1, k), vertex(nx, j + 1, k + 1), vertex(nx, j, k + 1)],
            0.64,
          );
      }
    function pin(x, y, well) {
      labels.push(
        `<circle cx="${x}" cy="${y}" r="${well ? 6 : 3}" fill="${well ? '#b52536' : '#103043'}" stroke="white" stroke-width="1.5" />`,
      );
    }
    if (plan) {
      const { geo } = g;
      const controls =
        g.points || geo.picks.map((p) => ({ x: (p.x - geo.x0) / geo.width, y: (p.y - geo.y0) / geo.height }));
      for (const p of controls) pin(36 + 600 * p.x, 32 + 310 * (1 - p.y), false);
    }
    if (run && Math.floor(run.well / N) === layer) {
      const c = cells[run.well],
        a = vertex(c.i - 1, c.j - 1, layer),
        b = vertex(c.i, c.j, layer);
      pin((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, true);
    }
    return `<svg class="geo-block" viewBox="0 0 678 388" role="img" aria-label="${metrics[property][0]} · layer ${layer + 1}">
      <g stroke="#fff" stroke-width=".65" stroke-opacity=".48">${points.join('')}</g><g pointer-events="none">${labels.join('')}</g>
      <text x="36" y="376">I → X · J → Y · K ↓ depth</text><text x="638" y="376" text-anchor="end">${plan ? (g.points ? '● Rock controls' : '● Horizon picks') : 'Axes scaled separately'}</text>
      </svg><div class="geo-scale"><small>${displayed(lo)}</small><i style="background:linear-gradient(90deg,${palette.map((_, i) => color(i / (palette.length - 1))).join(',')})"></i><small>${displayed(hi)} ${unit}${property === 'perm' ? ' · log' : ''}</small></div>`;
  }
  return { metrics, block, preview };
})();

window.openGeomodel = async function openGeomodel(turn) {
  const K = GeoKernel,
    A = GeoView;
  const content = $('#content');
  const steps = ['Seismic horizons', 'Petrophysics', 'Grid', 'Simulation'];
  const project = 'geomodel',
    fieldId = db.field;
  let cfg = K.defaults(),
    projectId = null,
    version = null,
    projectName = 'Synthetic dome',
    dirty = false,
    stage = 0;
  let mesh = null,
    run = null,
    property = 'top',
    plan = false,
    layer = 0,
    frame = 0,
    busy = false;
  const store = () => fieldId && window.ProjectStore;
  const active = () => turn === requestId && content.isConnected;
  const act = (key, text, cls = '', glyph = '') =>
    `<button type="button" data-geo="${key}" class="${cls}">${glyph ? icon(glyph) : ''}${esc(text)}</button>`;
  let units = geoProjection(!!window.sfUnits?.metric);
  const dimensions = { initial:'pressure', bhp:'pressure', velocity:'velocity', pi:'pi', ct:'ct' };
  const num = (k, title) => {
    const q = dimensions[k];
    if (!q) return number(k,title,cfg[k],'required');
    const shown = cfg[k] === '' ? '' : +units.show(q,cfg[k]).toPrecision(12);
    return number(k, title+' · '+units.unit(q), shown, 'required');
  };
  function capture(input) {
    const k = input.name, q = dimensions[k];
    cfg[k] = q ? units.read(q,input.value) : input.value;
    invalidate();
  }
  const quantity = (k,v) => sig(units.show(k,v))+' '+units.unit(k);
  const choice = (k, label, options) => select(k, label, options, cfg[k]);
  const chooseUnits = [
    ['fraction', 'Fraction'],
    ['percent', 'Percent'],
  ];
  const pair = (...labels) => `<div class="pair">${labels.join('')}</div>`;
  const summary = (items) =>
    `<div class="geo-stats">${items.map(([name, value]) => `<div><small>${esc(name)}</small><b>${esc(value)}</b></div>`).join('')}</div>`;
  const isRock = () => stage === 1;
  function sourcePane(rock) {
    const sample = rock ? 'rocks' : 'horizons';
    return `<p>${
      rock
        ? 'Provide TVD below the same datum as the horizons. K is horizontal permeability in mD. Explicit % signs override the source unit selectors.'
        : 'Use interpreted seismic picks on a projected XY grid. Depths increase down from a shared datum. Declare the file units below. The workspace switch converts views and leaves source numbers intact.'
    }</p>
      ${
        rock
          ? pair(
              choice('porosity', 'Porosity', chooseUnits),
              choice('saturation', 'Water saturation', chooseUnits),
            ) +
            choice('method', 'Missing K values', [
              ['idw', 'Require measurements'],
              ['neural', 'Neural gap filling'],
            ])
          : pair(
              choice('length', 'Source XYZ units', [
                ['m', 'Metres'],
                ['ft', 'Feet'],
              ]),
              choice('surface', 'Top and base', [
                ['depth', 'Depth'],
                ['twt', 'Two-way time · ms'],
              ]),
            ) + (cfg.surface === 'twt' ? num('velocity', 'Constant average velocity') : '')
      }
      <label>${rock ? 'Rock controls · ' + cfg.length : 'Horizon picks'}<textarea spellcheck="false" name="${sample}" maxlength="480000" rows="8" aria-label="${rock ? 'Rock controls' : 'Horizon picks'}">${esc(cfg[sample])}</textarea></label>
      <small>${K.names(rock).join(' · ')} · up to 2,000 rows</small>
      <input type="file" id="geoUpload" accept=".csv,.tsv,.txt,.xls,.xlsx" hidden>
      <div class="line wrap geo-source">${act('file', 'Import file', '', 'upload')}${act('example', 'Example CSV', 'link')}
      ${rock && db.wells.length ? act('logs', 'Use well logs', 'link', 'logs') : ''}</div>
      <details><summary>${rock ? 'Interpolation and neural estimates' : 'Depth conversion and coverage'}</summary>
      ${
        rock
          ? '<p>Each cell uses inverse squared distance in normalized X, Y and stratigraphic depth. K is interpolated as log₁₀(K). If enabled, the local neural model fills blank K using porosity, Sw and relative depth. At least 12 measured values are required. Validate estimates independently.</p>'
          : '<p>For two-way time in ms, Z = velocity × time / 2,000, in the length unit of the velocity input. Interpolation uses 1/d² weights. The rectangular extent can extend outside the picks. Plan view shows the actual control points.</p>'
      }</details>`;
  }
  function controlsPane() {
    if (stage < 2) return sourcePane(isRock());
    if (stage === 2)
      return `<p>Divide the survey rectangle into cells. Each column follows the local top and base.</p>
      ${pair(num('nx', 'I · cells along X'), num('ny', 'J · cells along Y'))}
      ${num('nz', 'K · layers from top')}
      <p>2–24 cells per lateral axis, 1–8 layers and up to 4,096 cells in total.</p>
      <details><summary>Volumes and assumptions</summary><p>PV = Σ Δx Δy Δz φ. Hydrocarbon pore volume = Σ PVᵢ (1 − Swᵢ). These are in-place reservoir volumes. No net-to-gross correction, faults or contact model.</p></details>`;
    return `<p>Single-phase depletion with one producing cell at fixed bottomhole pressure and closed boundaries.</p>
      <div class="geo-ijk">${num('i', 'I · 1–' + mesh.nx)}${num('j', 'J · 1–' + mesh.ny)}${num('k', 'K · 1–' + mesh.nz)}</div>
      ${pair(
        num('initial', 'Initial p'),
        num('bhp', 'BHP'),
        num('pi', 'PI'),
        num('mu', 'Viscosity · cP'),
        num('ct', 'Total ct'),
        num('kvkh', 'Kv / Kh'),
        num('days', 'Duration · days'),
        num('steps', 'Time steps'),
      )}
      <p>Rates and volumes refer to reservoir conditions. No surface shrinkage is applied.</p>
      <details><summary>Governing equation</summary><p>PVᵢ cₜ (pᵢⁿ⁺¹ − pᵢⁿ) / Δt = Σ Tᵢⱼ (pⱼⁿ⁺¹ − pᵢⁿ⁺¹) − qᵢ.</p>
      <p>q = PI × (p<sub>cell</sub> − BHP). Backward Euler, two-point flux, no gravity, fixed rock and fluid properties. Sw affects volumes only. Verify resolution and time-step sensitivity.</p></details>`;
  }
  function invalidate() {
    dirty = true;
    run = null;
    frame = 0;
    if (stage < 3) mesh = null;
    $('#geoDisplay', content).innerHTML = empty(
      stage === 3
        ? 'Inputs changed. Run the simulation again.'
        : 'Inputs changed. Update the preview or continue to the next step.',
    );
    $('#geoIssue', content).hidden = true;
    if ($('#geoState', content)) $('#geoState', content).textContent = 'Unsaved changes';
  }
  function issue(e) {
    if (!active()) return;
    const box = $('#geoIssue', content);
    if (box) {
      box.textContent = e.message;
      box.hidden = false;
    } else error(e);
  }
  function build() {
    mesh = stage === 0 ? A.preview(K.structure(cfg)) : K.grid(cfg);
    if (stage === 2)
      for (const [key, n] of [
        ['i', mesh.nx],
        ['j', mesh.ny],
        ['k', mesh.nz],
      ])
        if (+cfg[key] > n) cfg[key] = Math.ceil(n / 2);
    layer = Math.min(layer, mesh.nz - 1);
  }
  function draw() {
    if (!active()) return;
    $('#geoIssue', content).hidden = true;
    if (!mesh) build();
    const { geo, nx, ny, nz, pv, hcpv, estimated, points } = mesh;
    const available = Object.keys(A.metrics).filter((k) =>
      stage === 0 ? ['top', 'dz'].includes(k) : k !== 'pressure' || run,
    );
    if (!available.includes(property)) property = stage === 0 ? 'top' : 'phi';
    const status =
      stage === 0
        ? summary([
            ['Picks', fmt(geo.picks.length)],
            ['X span', quantity('length',geo.width)],
            ['Y span', quantity('length',geo.height)],
          ])
        : summary([
            ['Cells', fmt(mesh.cells.length)],
            ['PV', quantity('volume',pv)],
            ['HC pore volume', quantity('volume',hcpv)],
          ]);
    const plot = run
      ? `<div class="geo-chart card"><div class="cap wrap"><h2>Depletion history</h2>${act('series', 'History CSV', '', 'download')}</div>
      <div class="geo-legend"><span>Mean pressure</span><span>Producing cell</span><span>Rate</span></div><div id="geoHistory" class="chart"></div></div>`
      : '';
    const record = run?.series[frame];
    $('#geoDisplay', content).innerHTML = `<section class="card geo-result">
      <div class="cap wrap"><h2>${stage === 0 ? 'Structure preview' : `${nx} × ${ny} × ${nz} grid`}</h2>
        <div class="line wrap">${act('view', plan ? '3D block' : 'Plan view')}${stage ? act('grid', 'Grid CSV', '', 'download') : ''}</div></div>
      ${status}
      ${
        stage
          ? `<small class="geo-caption">${fmt(points.length)} rock controls · ${fmt(estimated)} neural K estimates ·
        Δx ${quantity('length',mesh.dx)} · Δy ${quantity('length',mesh.dy)}</small>`
          : ''
      }
      <div class="geo-select line wrap">${select(
        'geoProperty',
        'Property',
        available.map((k) => [k, A.metrics[k][0]]),
        property,
      )}
      ${
        nz > 1
          ? select(
              'geoLayer',
              'Top layer',
              Array.from({ length: nz }, (_, k) => [k, 'K = ' + (k + 1)]),
              layer,
            )
          : ''
      }
      ${
        run
          ? select(
              'geoFrame',
              'Time',
              run.series.map((r, k) => [k, fmt(r.day, 3) + ' d']),
              frame,
            )
          : ''
      }</div>
      <div class="geo-model">${A.block(mesh, property, layer, plan, run, frame, units)}</div>
      <div class="geo-cell" id="geoCell">Point to a cell to inspect its values.${run ? ` Producer at I ${Number(cfg.i)}, J ${Number(cfg.j)}, K ${Number(cfg.k)}.` : ''}</div>
      ${
        record
          ? summary([
              ['Mean', quantity('pressure',record.mean_bar)],
              ['Rate', quantity('rate',record.rate_m3_d)],
              ['Produced', quantity('volume',record.cumulative_m3)],
            ]) +
            `<small class="geo-caption">Day ${sig(record.day)} · Material balance residual ${units.show('volume',record.balance_m3).toExponential(2)} ${units.unit('volume')}</small>`
          : ''
      }
      </section>${plot}`;
    if (run) {
      const el = $('#geoHistory', content);
      const lines = [
        ['mean_bar', 'Mean pressure', '#097c6b'],
        ['cell_bar', 'Producing cell', '#466fbe'],
        ['rate_m3_d', 'Rate', '#d77927'],
      ].map(([key, label, color], idx) => ({
        label,
        color,
        unit: units.unit(idx === 2 ? 'rate' : 'pressure'),
        right: idx === 2,
        points: run.series.map((r) => [r.day, units.show(idx === 2 ? 'rate' : 'pressure',r[key])]),
      }));
      el.redraw = () => chart(el, lines, { xLabel: 'Elapsed days', yLabel: units.unit('pressure'), rightLabel: units.unit('rate') });
      el.redraw();
    }
  }
  function inspect(index) {
    if (!mesh) return;
    const c = mesh.cells[index];
    const items = [
      `I ${c.i} · J ${c.j} · K ${c.k}`,
      `X ${quantity('length',c.x)}`,
      `Y ${quantity('length',c.y)}`,
      `Top ${quantity('length',c.top)}`,
      `Δz ${quantity('length',c.dz)}`,
    ];
    if (stage) items.push(`φ ${fmt(c.phi * 100, 2)}%`, `K ${sig(c.perm)} mD`, `Sw ${fmt(c.sw * 100, 2)}%`);
    if (run) items.push(`P ${quantity('pressure',run.frames[frame][index])}`);
    $('#geoCell', content).textContent = items.join(' · ');
  }
  function render() {
    if (!active()) return;
    content.innerHTML =
      heading(
        act('reset', 'New example') +
          (store() ? act('load', 'Open project', '', 'cases') : '') +
          (canWrite() && store() ? act('save', 'Save project', 'primary', 'plus') : ''),
        'From interpreted seismic picks to a single-phase reservoir model.',
      ) +
      `<div class="geo"><div class="geo-stepbar">${steps.map((name, i) => `<button type="button" data-geo="step${i}" aria-current="${i === stage ? 'step' : 'false'}"><span>${i + 1}</span>${name}</button>`).join('')}</div>
      <div class="geo-title line wrap"><strong${projectId ? ' translate="no"' : ''}>${esc(projectName)}</strong><small id="geoState">${dirty ? 'Unsaved changes' : projectId ? 'Saved project' : 'Synthetic inputs'}</small><small>Screening model · verify with calibrated field data</small></div>
      <div class="geo-layout">
      <section class="card geo-options"><h2>${steps[stage]}</h2>
        <div id="geoInputs">${controlsPane()}</div><p id="geoIssue" role="alert" hidden></p>
        <div class="line wrap geo-next">${stage ? act('back', 'Back') : ''}
        ${stage === 3 ? act('run', 'Run simulation', 'primary', 'run') : act('build', stage === 2 ? 'Build grid' : 'Preview') + act('next', stage === 2 ? 'Simulation' : 'Next', 'primary reverse', 'arrow')}</div>
      </section><div id="geoDisplay"></div></div></div>`;
    try {
      draw();
    } catch (e) {
      issue(e);
    }
  }

  function go(next) {
    if (stage === next) return;
    if (next === 1) K.structure(cfg);
    // Invalid cell counts must remain editable after returning to the rock step.
    if (next === 2) K.controls(cfg, K.structure(cfg));
    if (next === 3) {
      mesh = K.grid(cfg);
      for (const [key, n] of [
        ['i', mesh.nx],
        ['j', mesh.ny],
        ['k', mesh.nz],
      ])
        if (+cfg[key] > n) cfg[key] = Math.ceil(n / 2);
    } else mesh = null;
    if (next !== 3) run = null;
    stage = next;
    property = stage === 0 ? 'top' : stage === 2 ? 'perm' : 'phi';
    frame = 0;
    layer = 0;
    render();
  }
  async function simulate() {
    if (!mesh || stage !== 3) return;
    const btn = $('[data-geo="run"]', content);
    btn.disabled = true;
    btn.textContent = 'Solving…';
    await new Promise((resolve) => setTimeout(resolve, 25));
    if (!active() || !btn.isConnected) return;
    try {
      run = K.simulate(mesh, cfg);
      property = 'pressure';
      layer = Number(cfg.k) - 1;
      frame = run.series.length - 1;
      plan = true;
      dirty = true;
      render();
    } finally {
      btn.disabled = false;
      btn.textContent = 'Run simulation';
    }
  }
  function exportGrid() {
    if (!mesh?.points) throw Error('Build the grid first.');
    const rows = mesh.cells.map((c, n) => ({
      i: c.i,
      j: c.j,
      k: c.k,
      [units.csv('x','length')]:units.show('length',c.x),
      [units.csv('y','length')]:units.show('length',c.y),
      [units.csv('top','length')]:units.show('length',c.top),
      [units.csv('base','length')]:units.show('length',c.top + c.dz),
      [units.csv('dx','length')]:units.show('length',mesh.dx),
      [units.csv('dy','length')]:units.show('length',mesh.dy),
      [units.csv('dz','length')]:units.show('length',c.dz),
      phi_fraction: c.phi,
      kh_md: c.perm,
      sw_fraction: c.sw,
      [units.csv('pore','volume')]:units.show('volume',c.pv),
      [units.csv('hc_pore','volume')]:units.show('volume',c.pv*(1-c.sw)),
      ...(run ? { day: run.series[frame].day, [units.csv('pressure','pressure')]:units.show('pressure',run.frames[frame][n]) } : {}),
    }));
    csv('geomodel-grid', rows, Object.keys(rows[0]));
  }
  async function loadFile(file) {
    const rock = isRock(),
      area = $('[name="' + (rock ? 'rocks' : 'horizons') + '"]', content);
    const sheets = await window.SheetFiles.read(file);
    if (!active() || !area?.isConnected) return;
    if (!sheets.length) throw Error('The file contains no visible worksheets.');
    const apply = (index) => {
      if (!active() || !area.isConnected) return;
      const text = K.toText(sheets[index].rows, rock);
      if (text.length > 480000) throw Error('Use a smaller input table.');
      area.value = text;
      cfg[area.name] = text;
      invalidate();
      try {
        draw();
      } catch (e) {
        issue(e);
      }
    };
    if (sheets.length === 1) apply(0);
    else
      modal(
        'Select a worksheet',
        select(
          'sheet',
          'Worksheet',
          sheets.map((s, i) => [i, s.name]),
          0,
        ),
        'Use worksheet',
        async (d) => apply(Number(d.sheet)),
      );
  }
  function sampleLogs() {
    const structure = K.structure(cfg);
    let logs = [],
      revision = 0;
    modal(
      'Add well log controls',
      `<p>For a vertical well only. Convert MD to depth from the survey datum with one constant offset. Correct for deviation outside the wizard.</p>
      ${select('well_id', 'Well', wellOpts(), db.wells[0].id)}<div id="geoLogForm"></div>`,
      'Apply controls',
      async (d) => {
        const log = logs[+d.set];
        if (!log || !d.phi || !d.sw) throw Error('Choose a log with porosity and saturation curves.');
        if (new Set([d.phi, d.sw, d.perm].filter(Boolean)).size !== (d.perm ? 3 : 2))
          throw Error('Choose different curves for each property.');
        if (!d.perm && (cfg.method !== 'neural' || d.action !== 'append'))
          throw Error('Supply a K curve, or enable neural estimates and append to measured controls.');
        const { rows, count } = await api('logSamples', {
          field: fieldId,
          well_id: +d.well_id,
          log_name: log.log_name,
          from_depth: +(units.read('length',+d.from)/0.3048).toFixed(3),
          to_depth: +(units.read('length',+d.to)/0.3048).toFixed(3),
          limit: 2000,
        });
        if (count > 2000) throw Error('Narrow the interval to 2,000 depths or fewer.');
        const entries =
          d.action === 'append' && cfg.rocks.trim()
            ? K.columns(window.SheetFiles.parse(cfg.rocks), true)
            : [];
        const before = entries.length;
        for (const row of rows) {
          const phi = row.values[d.phi],
            sw = row.values[d.sw],
            perm = row.values[d.perm];
          if (!Number.isFinite(phi) || !Number.isFinite(sw)) continue;
          const depth = Number(((row.depth * 0.3048) / structure.scale + Number(d.offset)).toFixed(7));
          entries.push([
            d.x,
            d.y,
            depth,
            phi * (d.phiUnit === 'percent' ? 0.01 : 1) * (cfg.porosity === 'percent' ? 100 : 1),
            Number.isFinite(perm) ? perm * Number(d.permScale) : '',
            sw * (d.swUnit === 'percent' ? 0.01 : 1) * (cfg.saturation === 'percent' ? 100 : 1),
          ]);
        }
        if (entries.length === before)
          throw Error('No paired porosity and saturation readings in this interval.');
        const rocks = [K.names(true), ...entries].map((row) => row.join(',')).join('\n');
        K.controls({ ...cfg, rocks }, structure);
        if (!active()) return;
        cfg.rocks = rocks;
        invalidate();
        render();
        toast(`Applied ${entries.length - before} of ${count} depths with paired measurements.`);
      },
    );
    const current = $('#geoLogForm', panel);
    function logInputs(index) {
      const log = logs[index];
      const curves = Object.keys(log.units),
        pairs = curves.map((k) => [k, k + ' · ' + log.units[k]]);
      const find = (re) => curves.find((k) => re.test(k)) || '';
      const pct = (k) =>
        ['%', 'pct', 'percent'].includes((log.units[k] || '').toLowerCase()) ? 'percent' : 'fraction';
      const phi = find(/^(PHIE|PHIT|PHI|POROSITY)$/i),
        sw = find(/^(SW|SWI|SWT)$/i),
        perm = find(/^(K|PERM|KH|PERMEABILITY)$/i);
      $('#geoLogControls', panel).innerHTML =
        pair(
          number('from', 'From MD · '+units.unit('length'), +units.show('length',log.min_depth*0.3048).toFixed(7)),
          number('to', 'Through MD · '+units.unit('length'), +units.show('length',log.max_depth*0.3048).toFixed(7)),
          number('x', 'X · ' + cfg.length, '', 'required'),
          number('y', 'Y · ' + cfg.length, '', 'required'),
        ) +
        number('offset', 'Add to converted MD · ' + cfg.length, 0, 'required') +
        pair(
          select('phi', 'Porosity', [['', 'Select'], ...pairs], phi),
          select('phiUnit', 'Source unit', chooseUnits, pct(phi)),
          select('sw', 'Water saturation', [['', 'Select'], ...pairs], sw),
          select('swUnit', 'Source unit', chooseUnits, pct(sw)),
          select('perm', 'Permeability', [['', 'No curve'], ...pairs], perm),
          select(
            'permScale',
            'Source unit',
            [
              [1, 'mD'],
              [1000, 'D'],
            ],
            log.units[perm] === 'D' ? 1000 : 1,
          ),
        ) +
        select(
          'action',
          'Existing rock controls',
          [
            ['replace', 'Replace'],
            ['append', 'Append'],
          ],
          'replace',
        );
    }
    const fetchLogs = guard(async () => {
      const n = ++revision;
      logs = [];
      current.innerHTML = '<p>Reading log sets…</p>';
      const response = await api('wellLogs', { field: fieldId, well_id: +$('[name=well_id]', panel).value });
      if (!current.isConnected || n !== revision) return;
      logs = response.logs;
      if (!logs.length) {
        current.innerHTML = empty('No log sets on this well.');
        return;
      }
      current.innerHTML =
        select(
          'set',
          'Log set',
          logs.map((l, k) => [k, l.log_name]),
          0,
        ) + '<div id="geoLogControls"></div>';
      $('[name=set]', panel).onchange = (e) => logInputs(+e.target.value);
      logInputs(0);
    });
    $('[name=well_id]', panel).onchange = fetchLogs;
    fetchLogs();
  }
  function saveProject() {
    if (!store() || !canWrite()) return;
    // A new survey may not have rock measurements yet. Permit the first
    // two steps to be saved without trying to mesh the remaining inputs.
    if (stage === 0) K.structure(cfg);
    else if (stage === 1) K.controls(cfg, K.structure(cfg));
    else {
      const valid = K.grid(cfg);
      if (stage === 3) K.simulate(valid, cfg);
    }
    modal(
      'Save geomodel',
      input('name', 'Project name', projectName, 'text', 'required maxlength="90"') +
        (projectId
          ? select(
              'mode',
              'Save mode',
              [
                ['update', 'Update current project'],
                ['new', 'Save as a copy'],
              ],
              'update',
            )
          : '') +
        '<p>Saves the input tables and model settings. The grid and pressure history are recomputed when opened.</p>',
      'Save project',
      async (d) => {
        const update = projectId && d.mode === 'update';
        const data = { ...cfg, stage, ran: !!run };
        const result = await window.ProjectStore.save(
          project,
          d.name,
          data,
          update ? projectId : null,
          update ? version : null,
        );
        if (!active()) return;
        projectId = result.id;
        version = result.version;
        projectName = d.name;
        dirty = false;
        render();
        toast('Geomodel saved.');
      },
    );
  }
  function mayReplace() {
    return !dirty || confirm((window.opText || String)('Replace your unsaved geomodel inputs?'));
  }
  async function loadProject() {
    if (!store()) return;
    const list = await window.ProjectStore.list(project);
    if (!active()) return;
    if (!list.length) return toast('No geomodels saved in this field yet.');
    modal(
      'Open geomodel',
      select(
        'id',
        'Saved project',
        list.map((p) => [p.id, p.name + ' · ' + p.updated_at]),
        list[0].id,
      ),
      'Open',
      async (d) => {
        if (!mayReplace()) return;
        const item = await window.ProjectStore.load(+d.id);
        if (!active()) return;
        const data = item.data;
        if (data?.schema !== 1) throw Error('Unsupported geomodel version.');
        const next = K.defaults();
        for (const key of Object.keys(next)) next[key] = data[key];
        const stageId = K.numberOf(data.stage, 'Step', 0, 3, true);
        if (stageId === 0) K.structure(next);
        if (stageId === 1) K.controls(next, K.structure(next));
        const computed = stageId >= 2 ? K.grid(next) : null;
        const history = data.ran && stageId === 3 ? K.simulate(computed, next) : null;
        projectId = item.id;
        version = item.version;
        projectName = item.name;
        cfg = next;
        stage = stageId;
        run = history;
        mesh = stage === 0 ? null : computed;
        dirty = false;
        property = run ? 'pressure' : stage ? 'phi' : 'top';
        frame = run ? run.series.length - 1 : 0;
        layer = run ? Number(cfg.k) - 1 : 0;
        plan = !!run;
        render();
      },
    );
  }
  const execute = async (key) => {
    if (!active() || busy) return;
    if (key === 'file') {
      const file = $('#geoUpload', content);
      file.value = '';
      file.click();
      return;
    }
    busy = true;
    try {
      if (/^step[0-3]$/.test(key)) return go(Number(key.slice(-1)));
      switch (key) {
        case 'view':
          plan = !plan;
          return draw();
        case 'next':
          return go(stage + 1);
        case 'back':
          return go(stage - 1);
        case 'build':
          return draw();
        case 'run':
          return await simulate();
        case 'grid':
          return exportGrid();
        case 'series': {
          const history = units.history(run.series);
          return csv('geomodel-history', history, Object.keys(history[0]));
        }
        case 'logs':
          return sampleLogs();
        case 'load':
          return await loadProject();
        case 'save':
          return saveProject();
        case 'example': {
          const rock = isRock();
          const rows = window.SheetFiles.parse(K.defaults()[rock ? 'rocks' : 'horizons']);
          return window.SheetFiles.download(
            'geomodel-' + (rock ? 'rock' : 'horizons') + '-metric-fractions',
            rows,
            'csv',
          );
        }
        case 'reset':
          if (!mayReplace()) return;
          cfg = K.defaults();
          projectId = version = mesh = run = null;
          projectName = 'Synthetic dome';
          dirty = plan = false;
          stage = frame = layer = 0;
          property = 'top';
          return render();
      }
    } catch (e) {
      issue(e);
    } finally {
      busy = false;
    }
  };
  content.addEventListener('click', (e) => {
    const action = e.target.closest('[data-geo]')?.dataset.geo;
    const cell = e.target.closest('[data-geo-cell]')?.dataset.geoCell;
    if (cell !== undefined) inspect(+cell);
    if (action) execute(action);
  });
  content.addEventListener('pointerover', (e) => {
    const cell = e.target.closest('[data-geo-cell]')?.dataset.geoCell;
    if (cell !== undefined) inspect(+cell);
  });
  content.addEventListener('input', (e) => {
    if (e.target.closest('#geoInputs') && e.target.name) {
      capture(e.target);
    }
  });
  content.addEventListener('change', async (e) => {
    const target = e.target;
    try {
      if (target.id === 'geoUpload' && target.files.length) await loadFile(target.files[0]);
      else if (target.closest('#geoInputs') && target.name) {
        capture(target);
        if (target.name === 'surface') $('#geoInputs', content).innerHTML = controlsPane();
      } else if (target.closest('#geoDisplay')) {
        if (target.name === 'geoProperty') property = target.value;
        if (target.name === 'geoLayer') layer = +target.value;
        if (target.name === 'geoFrame') frame = +target.value;
        draw();
      }
    } catch (e) {
      issue(e);
    }
  });
  watchModelUnits(() => {
    if (!active()) return;
    units = geoProjection(!!window.sfUnits.metric);
    // Input events write canonical values immediately. Preserve partially
    // edited sheets and avoid rebuilding or rerunning a simulation on switch.
    if (stage === 3 || (stage === 0 && cfg.surface === 'twt'))
      $('#geoInputs', content).innerHTML = controlsPane();
    if (mesh && $('#geoDisplay .geo-result',content)) draw();
  });
  render();
};
