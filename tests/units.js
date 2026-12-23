'use strict';

// Run with node tests/units.js. PHP_BINARY may point at an alternate PHP CLI.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'public/assets/engineering.js'), 'utf8');
const ctx = {
  result: null,
  esc: String,
  icon: () => '',
  user: { id: 7 },
  localStorage: {
    getItem: (k) => ctx.localStorage[k],
    setItem: (k, v) => {
      ctx.localStorage[k] = v;
    },
  },
  $: () => null,
  csv: (name, rows, keys) => ({ name, rows, keys }),
};
const { units, equation, download } = vm.runInNewContext(
  source +
    `
  ({ units: EngineeringUnits, equation: engineeringEquation, download: (r, d) => {
    result = r;
    engineeringDisplay = d;
    return exportEngineering();
  } })
`,
  ctx,
);
const { schema, results } = JSON.parse(
  execFileSync(
    process.env.PHP_BINARY || 'php',
    [
      '-r',
      `
  require 'src/Engineering.php';
  $schema = Engineering::schema();
  foreach ($schema as $mode => $_) $results[$mode] = Engineering::run($mode);
  echo json_encode(compact('schema', 'results'), JSON_THROW_ON_ERROR);
`,
    ],
    { cwd: root, encoding: 'utf8' },
  ),
);
const plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b) => assert.ok(Math.abs(a - b) <= 1e-11 * Math.max(1, Math.abs(b)), a + ' ≠ ' + b);
const field = units.build(units.preset(false));
const metric = units.build(units.preset(true));
const mixed = units.build({
  psia: 'MPa abs',
  '°F': 'K',
  'STB/d': 'm³/h',
  STB: 'm³',
  '%': 'fraction',
  '%/yr': '1/yr',
});
assert.equal(metric('psia').unit, 'bara');
assert.equal(metric('psi').unit, 'bar');
assert.equal(mixed('STB/d/psi').unit, 'm³/h/MPa');
assert.equal(metric('ft MD').unit, 'm MD');
assert.equal(metric('psi/ft').unit, 'bar/m');
near(metric('psia').show(1000), 68.94757293168);
near(metric('°F').show(212), 100);
near(mixed('°F').show(32), 273.15);
near(metric('°F').base(0), 32);
near(metric('STB/d').show(1000), 158.987294928);
near(metric('STB/d/psi').show(1), 2.30591575842);
near(metric('psi/ft').show(1), 0.22620594793858);
near(metric('scf/STB').show(1), 0.178107606679);
near(metric('Mscf/d').show(1), 28.316846592);
near(metric('rb/Mscf').show(1), 0.00561458333333);
near(metric('acres').show(1), 0.40468564224);
near(metric('in').show(1), 25.4);
near(metric('ft/s').show(1), 0.3048);
near(mixed('%').show(30), 0.3);
near(mixed('%/yr').base(0.35), 35);
assert.equal(units.metrics([{ unit: 'psia', value: null }], metric)[0].value, null);
assert.equal(units.build({ psia: '<invalid>' })('psia').unit, 'psia');
units.save(units.preset(true));
assert.equal(units.load().psia, 'bara');
ctx.user.id = 9;
assert.equal(units.load().psia, undefined);
ctx.localStorage = undefined;
units.save({ psia: 'MPa abs' });
assert.equal(units.load().psia, 'MPa abs');
for (const key of Object.keys(units.definitions)) {
  for (const option of units.options(key)) {
    const d = units.build({ [key]: option })(key);
    assert.equal(d.unit, option);
    near(d.base(d.show(12.3456789)), 12.3456789);
  }
}

// Exercise the actual PHP schema and every chart/result shape, including
// unitless axes such as month, Reynolds number and gas Z.
assert.equal(Object.keys(schema).length, 7);
for (const [mode, { fields }] of Object.entries(schema)) {
  const raw = results[mode],
    snapshot = JSON.stringify(raw);
  assert.ok(units.dimensions(mode, fields).length >= 3);
  assert.deepEqual(plain(units.metrics(raw.metrics, field)), raw.metrics);
  assert.deepEqual(plain(units.rows(raw.rows, field)), raw.rows);
  const controls = Object.fromEntries(
    fields.map((f) => [f.key, { dataset: {}, previousElementSibling: {} }]),
  );
  const form = { elements: { namedItem: (k) => controls[k] } };
  let values = raw.inputs;
  for (const convert of [metric, mixed, field, metric]) {
    const html = equation(mode, convert);
    assert.match(html, /role="math"/);
    assert.match(html, /href="https:/);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/);
    units.fill(form, fields, values, convert);
    values = units.read(form, fields, convert);
    assert.deepEqual(plain(values), raw.inputs);
    for (const f of fields) {
      const input = controls[f.key];
      const before = input.value;
      assert.ok(+input.min <= +input.value && +input.value <= +input.max);
      assert.equal(input.previousElementSibling.textContent, convert(f.unit).unit);
      input.value = String(input.max);
      assert.equal(units.read(form, fields, convert)[f.key], f.max);
      input.value = String(input.min);
      assert.equal(units.read(form, fields, convert)[f.key], f.min);
      input.value = '';
      assert.equal(units.read(form, fields, convert)[f.key], '');
      input.value = before;
    }
    const rows = units.rows(raw.rows, convert);
    const dl = download(raw, convert);
    assert.equal(dl.name, mode);
    assert.deepEqual(plain(dl.keys), Object.keys(rows[0]));
    assert.deepEqual(plain(dl.rows), plain(rows));
    for (const [i, chart] of units.charts(raw.charts, convert).entries()) {
      const original = raw.charts[i];
      const axis = (label) => convert(label.match(/\(([^()]+)\)$/)?.[1] || '');
      const x = axis(original.xLabel),
        y = axis(original.yLabel);
      assert.ok(chart.xLabel.includes(x.unit) && chart.yLabel.includes(y.unit));
      chart.series.forEach((series, j) => {
        assert.equal(series.unit, y.unit);
        for (const [k, [a, b]] of series.points.entries()) {
          const [left, right] = original.series[j].points[k];
          near(x.base(a), left);
          near(y.base(b), right);
        }
      });
    }
  }
  if ('temp_f' in controls) {
    controls.temp_f.value = '80';
    near(units.read(form, fields, metric).temp_f, 176);
    controls.temp_f.value = '80.123456789012';
    const edited = units.read(form, fields, metric);
    units.fill(form, fields, edited, mixed);
    assert.deepEqual(plain(units.read(form, fields, mixed)), plain(edited));
  }
  assert.equal(JSON.stringify(raw), snapshot);
}
assert.match(equation('volumetrics', metric), /10000 A h/);
assert.match(equation('pvt', metric), /1\.8T \+ 32/);
assert.match(equation('decline', mixed), /8766 ∫/);
assert.equal(
  units.rows(results.nodal.rows, metric)[0]['Pressure margin (bar)'],
  metric('psi').show(results.nodal.rows[0]['Pressure margin (psi)']),
);
assert.equal(
  units.rows(results.vlp.rows, metric)[0]['Temperature (°C)'],
  metric('°F').show(results.vlp.rows[0]['Temperature (°F)']),
);
assert.equal(units.rows(results.decline.rows, metric)[1].Month, 1);
console.log('Engineering unit checks passed for all seven modules.');
