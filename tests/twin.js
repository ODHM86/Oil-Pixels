'use strict';

// The same browser code is evaluated in isolation, without a network or DOM.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assets = (file) => fs.readFileSync(path.resolve(__dirname, '../public/assets', file), 'utf8');
const context = vm.createContext({ window: {} });
vm.runInContext(assets('ml.js'), context);
vm.runInContext(assets('twin.js'), context);
const M = vm.runInContext('TwinModel', context);
const predict = context.window.FieldML.predict;
const near = (actual, expected) =>
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= 1e-8 * Math.max(1, Math.abs(expected)),
    [actual, 'should equal', expected].join(' '),
  );
assert.equal(typeof context.window.openTwin, 'function');
const w = {
  id: 1,
  pr: '3000',
  pi: '2.5',
  md: '5000',
  day: '2026-12-15',
  hours: '12',
  oil: '400',
  water: '100',
  gas: '300',
};
const prod = M.defaults('production', w);
near(prod.wcut, 20);
near(prod.gor, 750);
near(M.initial(w).q, 1000);
assert.equal(M.initial(w).report, w.day);
for (const changed of [{ hours: 0 }, { day: null }, { oil: 9000 }]) {
  const base = M.initial({ ...w, ...changed });
  near(base.q, 1500);
  assert.equal(base.report, null);
}
const rates = M.simulate('production', w, prod);
assert.equal(rates.length, 121);
assert.equal(rates[30].t, 900);
assert.equal(rates.at(-1).t, 3600);
near(rates[30].values.liquid, 1000);
near(rates[42].values.liquid, 2250 - 1250 / Math.E); // one response time
near(rates.at(-1).values.liquid, 2250 - 1250 * Math.exp(-45 / 6));
for (const { values: v } of rates) {
  near(v.liquid, v.oil_stbd + v.water_bbld);
  near(v.wcut, 20);
  near(v.gor, 750);
  near(v.liquid, 2.5 * (3000 - v.pwf_psia));
}
const zeroOil = M.properties('production', { oil_stbd: 0, water_bbld: 30, gas_mscfd: 5 });
near(zeroOil.wcut, 100);
assert.equal(zeroOil.gor, null);
assert.equal(M.properties('production', { oil_stbd: 0, water_bbld: 0 }).wcut, null);
assert.equal(M.properties('production', null).liquid, undefined);
const d = M.defaults('drilling', w);
const drill = M.simulate('drilling', w, d);
near(drill[30].values.md_ft, 5000 + 42 / 4);
near(drill[40].values.rop_ft_h, 48);
near(drill[50].values.rop_ft_h, 54);
near(drill.at(-1).values.md_ft, 5000 + 42 / 4 + 48 / 6 + (54 * 35) / 60);
// Independent work / volume calculation in SI, including axial loading.
const workPerHour =
  d.wob_klbf * 4448.22161526 * d.rop_ft_h * 0.3048 + 2 * Math.PI * d.rpm * 60 * d.torque_lbft * 1.35581794833;
const volumePerHour = Math.PI * ((d.bit_in * 0.0254) / 2) ** 2 * d.rop_ft_h * 0.3048;
near(drill[0].values.mse * M.field.mse[3], workPerHour / volumePerHour / 1e6);
assert.equal(M.properties('drilling', { ...d, rop_ft_h: 0 }).mse, null);
near(M.properties('drilling', { ...d, rpm: 0 }).mse, 18000 / ((Math.PI * 8.5 ** 2) / 4));
assert.throws(() => M.simulate('drilling', w, { ...d, bit_in: 0 }), /allowed range/);
assert.throws(() => M.simulate('production', w, { ...prod, tau: 0 }), /allowed range/);
assert.throws(() => M.simulate('production', w, { ...prod, gor: NaN }), /allowed range/);
assert.throws(() => M.validate('other', {}), /Unknown/);
for (const [mode, fields] of Object.entries(M.ranges)) {
  for (const [k, [low, high]] of Object.entries(fields)) {
    const scale = M.field[k][3];
    for (const bound of [low, high]) {
      const rounded = Number((scale * bound).toPrecision(11));
      near(M.validate(mode, { ...M.defaults(mode, w), [k]: rounded / scale })[k], bound);
    }
  }
}
const history = M.replay([w, { ...w, day: '2026-12-13', whp: '233.6' }]);
assert.ok(history[0].t < history[1].t);
near(history[0].values.whp_psia, 233.6);
assert.equal(history[1].values.whp_psia, null);
near(history[1].values.liquid, 500); // Daily records stay on calendar-day basis.
assert.ok(M.gap(...history, 'history'));
assert.ok(!M.gap(rates[0], rates[1], 'model'));
assert.ok(M.gap({ t: 100 }, { t: 131 }, 'gateway'));
const last = { t: 100, quality: 'good' };
assert.equal(M.status(null, 110, false)[1], 'Gateway disabled');
assert.equal(M.status(null, 110, true)[1], 'Waiting for data');
assert.equal(M.status(last, 130, true)[0], 'online');
assert.equal(M.status(last, 131, true)[1], 'Stale signal');
for (const quality of ['bad', 'uncertain'])
  assert.equal(M.status({ ...last, quality }, 101, true)[0], 'warn');
const short = Array(31).fill(1);
assert.equal(M.assess(short, predict), null);
assert.equal(M.assess([...short, null, ...short], predict), null);
const flat = M.assess([...short, 7], () => {
  throw Error('Flat history should skip fitting');
});
assert.ok(flat.flat && flat.flag && !flat.useNet);
const values = Array.from({ length: 100 }, (_, i) => 100 + 10 * Math.sin((i * Math.PI) / 2));
const clean = M.assess(values, predict);
const spike = M.assess([...values.slice(0, -1), 1000], predict);
assert.ok(clean.useNet && clean.mae < clean.baseline);
assert.ok(!clean.flag && spike.flag);
near(clean.estimate, spike.estimate);
near(clean.mae, spike.mae);
const worse = M.assess(values, (x, y, tests) => {
  assert.equal(x.length, 88);
  assert.equal(y.length, 88);
  assert.equal(tests.length, 9);
  return tests.map(() => 999);
});
assert.ok(!worse.useNet);
near(worse.estimate, values.at(-2));
assert.equal(
  M.assess(values, () => Array(9).fill(Infinity)),
  null,
);

// A stop is instantaneous at t=900 s and cannot alter the baseline. In the
// drilling model the entire interval ending at t=900 s is still included.
const stopped = M.simulate('production', w, { ...prod, halt: true });
near(stopped[29].values.liquid, rates[29].values.liquid);
for (const row of stopped.slice(30)) {
  for (const k of ['oil_stbd', 'gas_mscfd', 'water_bbld', 'liquid']) near(row.values[k], 0);
  near(row.values.pwf_psia, +w.pr);
  assert.equal(row.values.wcut, null);
  assert.equal(row.values.gor, null);
}
assert.equal(M.validate('production', { ...prod, halt: 'true' }).halt, undefined);
const paused = M.simulate('drilling', w, { ...d, halt: true });
near(paused[29].values.rop_ft_h, d.rop_ft_h);
for (const row of paused.slice(30)) {
  near(row.values.md_ft, drill[30].values.md_ft);
  for (const k of ['wob_klbf', 'torque_lbft', 'rpm', 'rop_ft_h']) near(row.values[k], 0);
  assert.equal(row.values.mse, null);
}

// No future observations in the initial exercise or second checkpoint.
const exercise = vm.runInContext('TwinExercise', context);
const first = exercise.generate(0), second = exercise.generate(1), completed = exercise.generate(2);
assert.equal(first.length, 41);
assert.equal(second.length, 81);
assert.equal(completed.length, 121);
assert.equal(exercise.result(first, 0), null);
exercise.compare(first, (x, y, tests) => {
  assert.equal(x.length, 17);
  assert.equal(y.length, 17);
  near(y.at(-1), first.at(-1).values.rop_ft_h);
  near(tests[0][0], first.at(-1).values.rop_ft_h);
  return [y.at(-1)];
});
assert.ok(['Lower', 'Steady', 'Higher'].includes(exercise.compare(first, predict)));
assert.equal(exercise.compare(first, () => [Infinity]), null);
assert.equal(exercise.compare(first, () => { throw Error('No model'); }), null);
assert.equal(exercise.result(second, 0).outcome, 'Lower');
assert.equal(exercise.result(second, 1), null);
assert.equal(exercise.result(completed, 1).outcome, 'Higher');
assert.deepEqual(completed.slice(0, first.length), first);
assert.deepEqual(completed.slice(0, second.length), second);
completed.forEach((sample, i) => {
  assert.equal(sample.quality, 'synthetic');
  assert.equal(sample.t, i * 3);
  assert.ok(Number.isFinite(sample.values.mse));
  if (i) near(sample.values.md_ft - completed[i - 1].values.md_ft,
    (sample.values.rop_ft_h + completed[i - 1].values.rop_ft_h) / 2400);
});

// The fallback scene, renderer and tests share the same per-phase gates.
const scene = vm.runInContext('TwinScene', context);
const flags = (v, valid) => JSON.parse(JSON.stringify(scene.flows(v, valid)));
const off = { oil: false, gas: false, water: false, feed: false, spin: false };
assert.deepEqual(flags(rates[0].values, false), off);
assert.deepEqual(flags(drill[0].values, false), off);
assert.deepEqual(flags(null, true), off);
assert.deepEqual(flags(stopped.at(-1).values, true), off);
assert.deepEqual(flags(drill[0].values, true), { ...off, spin: true });
assert.deepEqual(flags(zeroOil, true), { ...off, feed: true, gas: true, water: true });
assert.deepEqual(flags(rates[0].values, true), { ...off, feed: true, gas: true, oil: true, water: true });
for (const [mode, source] of [['production', 'model'], ['production', 'gateway'], ['drilling', 'training']]) {
  const svg = scene.draw(mode, source);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|<script/);
  const labels = [...svg.matchAll(/data-tw-tag="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(labels.length >= 4);
  assert.ok(labels.every((k) => M.channels(mode, source).includes(k)));
}

// The procedural rig works without assets, third-party 3D libraries or a DOM.
// Validate vertex layout, channel mapping and camera orientation independently.
vm.runInContext(assets('twin3d.js'), context);
const rig = vm.runInContext('TwinOffshore', context);
for (const mode of ['production', 'drilling']) {
  const data = rig.mesh(mode);
  assert.ok(data.length > 0 && data.length % 24 === 0 && data.every(Number.isFinite));
  const phases = new Set();
  for (let i = 0; i < data.length; i += 8) phases.add(data[i + 6]);
  assert.deepEqual([...phases].sort(), mode === 'drilling' ? [0, 5] : [0, 1, 2, 3, 4]);
}
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
for (const view of ['home', 'floor', 'plant', 'deck']) {
  for (const aspect of [.7, 1.7778]) {
    const { up, look, right, eye, focal } = rig.basis(rig.preset(view), aspect);
    for (const axis of [up, look, right]) near(dot(axis, axis), 1);
    near(dot(up, right), 0);
    near(dot(up, look), 0);
    near(dot(look, right), 0);
    near(focal[1] / focal[0], aspect);
    assert.ok(eye[1] > 0 && eye.every(Number.isFinite));
  }
}
console.log('Twin checks passed for modeling, units, scenario stops, telemetry quality, decision replay, 3D geometry and cameras.');

// Gas missing from a daily report is different from a reported zero.
const gasRows=M.replay([{...w,gas:null},{...w,gas:0}]);
assert.equal(gasRows[0].values.gas_mscfd,0);
assert.equal(gasRows[0].values.gor,0);
assert.equal(gasRows[1].values.gas_mscfd,null);
assert.equal(gasRows[1].values.gor,null);
assert.equal(M.defaults('production',{...w,gas:null}).gor,800);
const sites=vm.runInContext('TwinSites',context);
for(const env of ['pad','shelf','deep']){
  for(const mode of ['production','drilling']){
    for(const source of ['gateway','model']){
      const parts=sites.parts(env,mode,source);
      assert.equal(parts.length,6);
      const svg=sites.draw(env,parts);
      assert.equal((svg.match(/data-part=/g)||[]).length,6);
      assert.doesNotMatch(svg,/NaN|undefined/);
      for(const p of parts){
        assert.ok(M.channels(mode,source).includes(p.key));
        for(const level of ['overview','facility','component']){
          const [x,y,w,h]=sites.bounds(p,level).split(' ').map(Number);
          assert.ok(x>=0&&y>=0&&x+w<=800&&y+h<=380);
          assert.ok(x<=p.x&&x+w>=p.x&&y<=p.y-p.h&&y+h>=p.y-p.h);
        }
      }
    }
  }
}
assert.equal(sites.state('gas_mscfd',gasRows[1],true,{}),'missing');
assert.equal(sites.state('gas_mscfd',gasRows[0],true,{}),'present');
assert.equal(sites.state('gas_mscfd',gasRows[0],true,{gas_mscfd:{low:1}}),'warn');
assert.equal(sites.state('gas_mscfd',{quality:'bad'},false,{}),'bad');
console.log('Passed twin site maps, channel binding, focus, quality and missing-gas checks.');
