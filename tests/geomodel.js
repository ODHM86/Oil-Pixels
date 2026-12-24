'use strict';

// Run with node tests/geomodel.js. The calculation path uses the same spreadsheet
// reader, neural regression and reservoir kernel as the browser wizard.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ctx = vm.createContext({ window: {}, sig: (n) => String(n) });
for (const name of ['sheets', 'ml', 'geomodel']) {
  const file = path.join(__dirname, '../public/assets', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
}
const K = vm.runInContext('GeoKernel', ctx);
const V = vm.runInContext('GeoView', ctx);
function close(value, expected, tolerance = 1e-9) {
  assert.ok(
    Number.isFinite(value) && Math.abs(value - expected) <= tolerance * Math.max(Math.abs(expected), 1),
    'Expected ' + expected + ', received ' + value,
  );
}
const cfg = {
  ...K.defaults(),
  horizons: 'X,Y,top,base\n0,0,1000,1010\n100,0,1000,1010\n0,100,1000,1010\n100,100,1000,1010',
  rocks: 'x,y,depth,phi,k,sw\n50,50,1005,0.2,100,.25',
  nx: 2,
  ny: 2,
  nz: 1,
  i: 1,
  j: 1,
  k: 1,
  days: 1,
  steps: 1,
  mu: 1,
  ct: 0.0002,
  pi: 3,
  initial: 200,
  bhp: 100,
};
const grid = K.grid(cfg);
assert.equal(grid.cells.length, 4);
close(grid.pv, 20000);
close(grid.hcpv, 15000);
close(grid.cells[0].x, 25);
close(grid.cells[3].y, 75);
close(grid.cells[3].top, 1000);
close(grid.cells[0].dz, 10);

// An independent one-step solution on a uniform 2 by 2 grid. Project the
// corner well onto the four eigenvectors of the square cell graph.
const t = ((9.869233e-16 * 86400 * 1e5) / 0.001) * 100 * 10;
const s = (5000 * cfg.ct) / cfg.days;
const a = 1 / s,
  b = 1 / (s + 2 * t),
  c = 1 / (s + 4 * t);
const response = [(a + 2 * b + c) / 4, (a - c) / 4, (a - c) / 4, (a - 2 * b + c) / 4];
const q = (cfg.pi * (cfg.initial - cfg.bhp)) / (1 + cfg.pi * response[0]);
const step = K.simulate(grid, cfg);
assert.equal(step.frames.length, 2);
for (let index = 0; index < 4; index++) {
  close(step.frames[0][index], 200);
  close(step.frames[1][index], 200 - q * response[index]);
}
close(step.series[1].rate_m3_d, q);
close(step.series[1].cumulative_m3, q);
close(step.series[1].balance_m3, 0);
close(step.series[1].mean_bar, 200 - q / (grid.pv * cfg.ct));
for (const change of [{ pi: 0 }, { bhp: 200 }]) {
  const still = K.simulate(grid, { ...cfg, ...change, days: 365, steps: 20 });
  for (const r of still.series) {
    close(r.mean_bar, 200);
    close(r.cumulative_m3, 0);
    close(r.rate_m3_d, 0);
  }
}

// With Kv = 0, the two layers cannot exchange fluid. The lower, uncompleted
// layer must remain at initial pressure, irrespective of lateral flow above.
const layered = K.grid({ ...cfg, nz: 2 });
const iso = K.simulate(layered, { ...cfg, kvkh: 0, steps: 6 });
const coupled = K.simulate(layered, { ...cfg, kvkh: 0.1, steps: 6 });
for (let i = 4; i < 8; i++) {
  close(iso.frames.at(-1)[i], cfg.initial);
  assert.ok(coupled.frames.at(-1)[i] < cfg.initial);
}

// Cross-check unit conversions, header mapping, Excel percentages and
// TWT conversion with a velocity deliberately different from 2,000 m/s.
const twt = K.grid({
  ...cfg,
  surface: 'twt',
  velocity: 2500,
  horizons: cfg.horizons.replaceAll('1000,1010', '800,808'),
  rocks: 'Sw;PHIE;TVD;Easting;Northing;PERM\n25%;20%;1005;50;50;100',
});
close(twt.pv, grid.pv);
close(twt.hcpv, grid.hcpv);
close(twt.cells[1].top, 1000);
const ft = (x) => x / 0.3048;
const feet = K.grid({
  ...cfg,
  length: 'ft',
  porosity: 'percent',
  saturation: 'percent',
  horizons: [
    'x,y,top,base',
    ...[
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ].map((xy) => [...xy, 1000, 1010].map(ft).join(',')),
  ].join('\n'),
  rocks: ['x,y,depth,phi,k,sw', [ft(50), ft(50), ft(1005), 20, 100, 25].join(',')].join('\n'),
});
close(feet.pv, grid.pv);
close(feet.hcpv, grid.hcpv);
close(feet.cells[1].x, grid.cells[1].x);
const mixed = K.grid({ ...cfg, rocks: 'x,y,depth,phi,k,sw\n0,25,1005,.15,10,0\n50,25,1005,.25,1000,.5' });
close(mixed.cells[0].perm, 100); // geometric mean of 10 and 1,000
close(mixed.cells[0].phi, 0.2);
close(mixed.cells[0].sw, 0.25);
const pinned = K.grid({ ...cfg, rocks: 'x,y,depth,phi,k,sw\n25,25,1005,.15,15,.2\n50,25,1005,.25,1000,.5' });
close(pinned.cells[0].perm, 15);
close(pinned.cells[0].phi, 0.15);

const demo = K.defaults();
const original = K.grid(demo);
const run = K.simulate(original, demo);
assert.equal(original.cells.length, 768);
assert.equal(run.series.length, 25);
assert.equal(run.well, 279);
for (let i = 1; i < run.series.length; i++) {
  const row = run.series[i],
    previous = run.series[i - 1];
  assert.ok(row.mean_bar < previous.mean_bar && row.rate_m3_d < previous.rate_m3_d);
  close(row.cumulative_m3, previous.cumulative_m3 + (row.day - previous.day) * row.rate_m3_d);
  close(row.cumulative_m3, demo.ct * original.pv * (demo.initial - row.mean_bar));
  assert.ok(Math.abs(row.balance_m3) < 1e-6);
  assert.ok(run.frames[i].every((p) => p >= demo.bhp && p <= demo.initial));
}
for (const plan of [true, false]) {
  const svg = V.block(original, 'pressure', 1, plan, run, run.series.length - 1);
  assert.match(svg, /Pressure · layer 2/);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
}
const rows = demo.rocks.split('\n').map((row) => row.split(','));
rows[1][4] = '';
const gapped = { ...demo, rocks: rows.map((r) => r.join(',')).join('\n') };
assert.throws(() => K.grid(gapped), /blank/);
const filled = K.grid({ ...gapped, method: 'neural' });
assert.equal(filled.estimated, 1);
const training = original.points.slice(1).map((p) => p.b);
assert.ok(
  filled.points[0].estimated &&
    filled.points[0].b >= Math.min(...training) &&
    filled.points[0].b <= Math.max(...training),
);
close(filled.points[1].b, original.points[1].b);
const tooFew = rows
  .slice(0, 13)
  .map((r) => r.join(','))
  .join('\n');
assert.throws(() => K.grid({ ...demo, rocks: tooFew, method: 'neural' }), /12 measured/);
for (const [bad, err] of [
  [{ nx: 24, ny: 24, nz: 8 }, /4,096/],
  [{ nz: 1.5 }, /integer/],
  [{ horizons: cfg.horizons.replace('1010', '990') }, /thickness/],
  [{ horizons: 'x,y,top,base\n0,0,1,2\n1,1,1,2\n2,2,1,2' }, /line/],
  [{ horizons: cfg.horizons + '\n0,0,1000,1010' }, /Repeated/],
  [{ rocks: cfg.rocks.replace('1005', '1011') }, /outside/],
  [{ rocks: cfg.rocks.replace('50,50', '101,50') }, /rectangle/],
  [{ rocks: cfg.rocks.replace('0.2', '85%') }, /porosity/],
  [{ rocks: cfg.rocks.replace('phi,k', 'phi,phi') }, /column/],
  [{ rocks: cfg.rocks.replace('100,', '0,') }, /permeability/],
  [{ rocks: cfg.rocks + '\n50,50,1005,.3,10,.1' }, /Repeated/],
  [{ method: 'bogus' }, /policy/],
])
  assert.throws(() => K.grid({ ...cfg, ...bad }), err);
for (const bad of [{ bhp: 201 }, { i: 0 }, { steps: 73 }, { mu: 0 }, { ct: 0 }]) {
  assert.throws(() => K.simulate(grid, { ...cfg, ...bad }));
}
console.log(
  'Passed geomodel input, unit, gridding, neural estimates, pressure benchmark, isolation and material-balance checks.',
);
