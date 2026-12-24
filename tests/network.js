'use strict';

// Run with node tests/network.js. No server, database or external packages required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const N = require('../public/assets/network.js');
const engine = { window: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../public/assets/ml.js'), 'utf8'), engine);
const { predict } = engine.window.FieldML;

let checks = 0;
function near(value, expected, tolerance = 1e-9) {
  assert.ok(Number.isFinite(value) && Math.abs(value - expected) <= tolerance, value + ' ≠ ' + expected);
  checks++;
}
function check(value, message) {
  assert.ok(value, message);
  checks++;
}
function rejects(f, regex) {
  assert.throws(f, regex);
  checks++;
}

const units = N.converter('metric');
near(units.show('pressure', 100), 6.894757293168);
near(units.show('temp', 32), 0);
near(units.show('gas', 1), 28.316846592);
near(units.show('liquid', 42), 6.677466386976);
for (const key of [
  'temp',
  'diameter',
  'length',
  'pressure',
  'liquid',
  'gas',
  'velocity',
  'viscosity',
  'drop',
]) {
  near(units.read(key, units.show(key, 33.617)), 33.617);
}
near(N.friction(0, 0), 0);
near(N.friction(1000, 0.001), 0.064);
near(N.friction(100000, 0.0002), 0.01899475272468);
near(N.friction(3000, 0), (0.032 + N.friction(4000, 0)) / 2);

// Independently calculate fully developed laminar water pressure loss in SI.
const psi = 6894.757293168;
const pipe = { ...N.makePipe('p1', 'n1', 'n2', 4), length: 1000, rise: 25, k: 10 };
const fluid = { ...N.blank().fluid, waterSG: 1, waterMu: 200 };
const D = 0.1016,
  A = (Math.PI * D ** 2) / 4,
  L = 304.8;
const Q = (100 * 0.158987294928) / 86400,
  u = Q / A;
const poiseuille = (128 * 0.2 * L * Q) / (Math.PI * D ** 4);
const fittings = (10 * 1000 * u ** 2) / 2;
const lift = 1000 * 9.80665 * 7.62;
const water = { oil: 0, water: 100, gas: 0 };
const direct = N.traverse(pipe, water, 110, fluid);
near(direct.friction, (poiseuille + fittings) / psi);
near(direct.static, lift / psi);
near(direct.inlet, 110 + (poiseuille + fittings + lift) / psi);
near(direct.speed, u / 0.3048);
near(direct.peak, direct.inlet);
near(direct.gasFraction, 0);
const descent = N.traverse({ ...pipe, rise: -25 }, water, 110, fluid);
near(descent.static, -lift / psi);
near(descent.peak, 110);

// Isothermal gas-only, constant viscosity, zero elevation. With pQ constant,
// Re is constant and the exact solution integrates the p dp pressure term.
const gasFlow = (800 * 28.316846592) / 86400;
const mass = gasFlow * 1.225 * fluid.gasSG;
const pv = (gasFlow * 14.7 * psi * fluid.z * (fluid.temp + 459.67)) / 519.67;
const re = (mass * D) / (A * fluid.gasMu * 0.001);
const f = 0.25 / Math.log10(0.0018 / 4 / 3.7 + 5.74 / re ** 0.9) ** 2;
const exact = Math.sqrt((100 * psi) ** 2 + (((f * L) / D + pipe.k) * mass * pv) / A ** 2) / psi;
const gas = N.traverse({ ...pipe, rise: 0 }, { oil: 0, water: 0, gas: 800 }, 100, fluid);
near(gas.inlet, exact, 0.0001);
near(gas.gasFraction, 1);
near(gas.speed, pv / (100 * psi * A * 0.3048));

const data = N.template();
const baseline = N.solve(data);
near(baseline.feed.oil, 2700);
near(baseline.out.water, 660);
near(baseline.removed, 1692);
near(baseline.out.gas, 108);
near(baseline.out.gas + baseline.removed, baseline.feed.gas);
near(baseline.nodes.n5.inlet - baseline.nodes.n5.outlet, 8);
near(baseline.pipes.p4.outlet, baseline.nodes.n5.inlet);
near(baseline.pipes.p5.inlet, baseline.nodes.n5.outlet);
for (const p of Object.values(baseline.pipes)) near(p.inlet - p.outlet, p.friction + p.static);
const shuffled = structuredClone(data);
shuffled.nodes.reverse();
shuffled.pipes.reverse();
near(N.solve(shuffled).peak, baseline.peak);
near(N.solve(data, 50).feed.oil, 1350);
check(N.solve(data, 50).peak < baseline.peak, 'Lower input decreases WHP in this uphill case');
near(data.scale, 100);
const well = {
  id: 9,
  day: '2026-01-01',
  status: 'Producing',
  name: 'W1',
  oil: '15',
  water: '5',
  gas: '12',
  whp: null,
};
const linked = N.template([well]);
near(linked.nodes[0].wellId, 9);
near(N.solve(linked).feed.oil, 15);
check(N.solve(linked).missing, 'Absent pressure budget must be disclosed');
rejects(() => N.sweep(linked, predict), /WHP budget/);
rejects(() => N.solve(N.template([well, well])), /already in the network/);

const constrained = N.template();
constrained.nodes.find((n) => n.type === 'separator').capacity = 3360;
const sweep = N.sweep(constrained, predict);
near(sweep.rows.length, 146);
near(sweep.best.scale, 100);
near(sweep.estimate, 16);
check(Number.isFinite(sweep.mae) && sweep.mae < 0.5, 'Small withheld error on this smooth synthetic case');
check(!N.solve(constrained, 101).warnings.every((s) => !s.includes('liquid load')), 'Separator constraint');
near(N.sweep(constrained, (x, y, p) => p.map(() => 1e9)).best.scale, 100);
near(N.sweep(constrained).best.scale, 100);
const tooTight = N.template();
Object.assign(tooTight.pipes[0], { pmax: 10, vmax: 0.1 });
tooTight.nodes[0].whp = 40;
const warnings = N.solve(tooTight).warnings;
for (const title of ['speed', 'pressure', 'required WHP'])
  check(
    warnings.some((v) => v.includes(title)),
    title,
  );
check(!N.sweep(tooTight).best, 'No feasible scale for an impossible pressure limit');

rejects(() => N.solve(N.blank()), /source well/);
rejects(() => N.solve(data, 0), /1–300/);
for (const [mutate, message] of [
  [(g) => g.pipes.pop(), /downstream pipe|incoming pipe/],
  [
    (g) => {
      g.pipes.at(-1).to = 'n4';
    },
    /Loop detected/,
  ],
  [
    (g) => {
      g.pipes[1].from = 'n1';
    },
    /already has/,
  ],
  [
    (g) => {
      g.pipes[1].to = 'n1';
    },
    /different downstream/,
  ],
  [
    (g) => {
      g.pipes[0].rise = 9000;
    },
    /Elevation change/,
  ],
  [
    (g) => {
      g.pipes[0].diameter = 0;
    },
    /diameter/,
  ],
  [
    (g) => {
      g.pipes[0].roughness = 0.4;
    },
    /relative roughness/,
  ],
  [
    (g) => {
      g.nodes[0].oil = NaN;
    },
    /Oil/,
  ],
  [
    (g) => {
      g.nodes[0].id = 'n1"';
    },
    /identity/,
  ],
  [
    (g) => {
      g.nodes[0].id = g.nodes[1].id;
    },
    /identity/,
  ],
  [
    (g) => {
      g.nodes.filter((n) => n.type === 'well').forEach((n) => Object.assign(n, { oil: 0, water: 0, gas: 0 }));
    },
    /nonzero/,
  ],
  [
    (g) => {
      g.nodes.filter((n) => n.type === 'well').forEach((n) => Object.assign(n, { oil: 0, water: 0 }));
      g.nodes.find((n) => n.type === 'separator').efficiency = 100;
    },
    /side stream/,
  ],
]) {
  const g = N.template();
  mutate(g);
  rejects(() => N.solve(g), message);
}
console.log('Passed ' + checks + ' surface network checks.');
