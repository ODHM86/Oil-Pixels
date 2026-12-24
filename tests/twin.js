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
console.log(
  'Twin checks passed for flow, drilling energy and depth, units, replay, signal freshness and held-out neural review.',
);
