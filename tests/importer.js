'use strict';

// No runtime dependencies. Core import rules, independent of the browser and PHP.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const window = { addEventListener() {} };
const asset = (name) => fs.readFileSync(path.resolve(__dirname, '../public/assets', name), 'utf8');
const model = vm.runInNewContext(asset('sheets.js') + '\n' + asset('importer.js') + '\nImportModel;', {
  window,
});
const production = 'production',
  logs = 'logs';
const compile = (kind, headers, rows, overrides = {}) => {
  const columns = headers.map((h) => model.column(kind, h));
  const result = model.prepare(kind, columns, rows, {
    policy: 'upsert',
    field: 1,
    fixedWell: '',
    logName: 'Open hole',
    nullValue: '',
    ...overrides,
  });
  return JSON.parse(JSON.stringify(result));
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
const { parse } = window.SheetFiles;
const [headers, ...data] = parse(
  'Well\tDate\tQo\tQg\tQw\tGOR\tWcut\tWHP\tHours\tNotes\r\nA-1\t2026-12-01\t800\t720\t200\t900\t20%\t0\t24\t"line 1\nline 2"\r\n',
);
assert.ok(model.headerLikely(production, headers));
assert.equal(model.headerLikely(production, data[0]), false);
assert.deepEqual(compile(production, headers, data).payload.rows, [
  {
    well: 'A-1',
    day: '2026-12-01',
    oil: 800,
    gas: 720,
    water: 200,
    gor: 900,
    wcut: 20,
    whp: 0,
    hours: 24,
    notes: 'line 1\nline 2',
  },
]);
assert.equal(model.address(0), 'A');
assert.equal(model.address(26), 'AA');
assert.equal(model.address(255), 'IV');
assert.deepEqual(
  compile(production, model.templates.production, [
    ['Well A', '2026-01-01', '200', '40', '0', '200', '0', '9', '91', 'Test'],
  ]).payload.rows[0],
  {
    well: 'Well A',
    day: '2026-01-01',
    oil: 200,
    gas: 40,
    water: 0,
    gor: 200,
    wcut: 0,
    hours: 9,
    whp: 91,
    notes: 'Test',
  },
);
const [u, ...v] = parse(
  'Date;Oil (m3/d);Gas [Sm³/d];Qw (m³/d);Wcut (fraction);GOR (Sm3/m3);WHP bar(a);hours (min);Unknown\n' +
    '45292;0.158987294928;28.316846592;0.158987294928;0.5;0.17810760667903525;1;60;A-1\n',
);
const report = compile(production, u, v, { fixedWell: 77 }).payload.rows[0];
assert.equal(report.day, '2024-01-01');
assert.equal(report.well_id, 77);
for (const key of ['oil', 'gas', 'water', 'hours', 'gor']) close(report[key], 1);
close(report.whp, 14.503773773);
assert.equal(report.wcut, 50);
const bad = compile(
  production,
  ['Well', 'Date', 'Qo'],
  [[], ['A', '2026-01-01', 'NaN'], [], ['A', 'Yesterday', '1']],
);
assert.deepEqual(bad.indices, [1, 3]);
assert.deepEqual(
  bad.errors.map((x) => x.column),
  [2, 1],
);
assert.throws(() => compile(production, ['Well', 'Date', 'Qo', 'oil'], []), /only once/);
assert.throws(() => compile(production, ['Date', 'Qo'], []), /well column/);
assert.throws(() => compile(production, ['Well', 'Date', 'Qo'], [], { fixedWell: 7 }), /Ignore/);
const dates = [model.column(production, 'Date'), model.column(production, 'Qo')];
dates[0].unit = 'DD/MM/YYYY';
assert.equal(
  model.prepare(production, dates, [['25/12/2026', '2']], { fixedWell: 5 }).payload.rows[0].day,
  '2026-12-25',
);
const log = compile(
  logs,
  ['MD (m)', 'RHOB (g/cm3)', 'G_R [API]', 'R-test (ohm.m)'],
  [
    ['304.8', '-999.25', '13', '-4e-6'],
    ['305', '-999.25', '', ''],
    ['305.2', '2.5', '', '0'],
  ],
  { fixedWell: 8, nullValue: '-999.25' },
);
assert.deepEqual(log.indices, [0, 2]);
assert.deepEqual(log.payload.units, { RHOB: 'g/cm3', G_R: 'API', 'R-TEST': 'ohm.m' });
close(log.payload.rows[0].depth, 1000);
assert.deepEqual(log.payload.rows[0].values, { G_R: 13, 'R-TEST': -0.000004 });
assert.deepEqual(log.payload.rows[1].values, { RHOB: 2.5, 'R-TEST': 0 });
assert.throws(() => compile(logs, ['MD', 'GR'], [], { fixedWell: 7 }), /unit/);
assert.throws(() => compile(logs, ['MD', 'GR (API)', 'gr (API)'], [], { fixedWell: 7 }), /only once/);
assert.throws(() => compile(logs, model.templates.logs, Array(5001).fill(['A', '1', '0'])), /5,000/);
assert.equal(
  compile(logs, model.templates.logs, Array(5000).fill(['A', '1', '0'])).payload.rows.length,
  5000,
);

const percentages = compile(logs, ['Depth', 'NPHI (v/v)', 'PHIT (%)'], [['2000', '16%', '20%']], {
  fixedWell: 8,
});
assert.deepEqual(percentages.payload.rows[0].values, { NPHI: 0.16, PHIT: 20 });
assert.equal(compile(logs, ['MD', 'GR (API)'], [['500', '5%']], { fixedWell: 7 }).errors[0].column, 1);
assert.equal(
  compile(production, ['Date', 'Wcut (fraction)'], [['2026-01-09', '20%']], { fixedWell: 7 }).payload.rows[0]
    .wcut,
  20,
);
assert.equal(
  compile(production, ['Date', 'Wcut (fraction)'], [['2026-01-09', '0.2']], { fixedWell: 7 }).payload.rows[0]
    .wcut,
  20,
);
assert.deepEqual(compile(production, ['Well ID', 'Date', 'Qo'], [['7', '2026-03-10', '5']]).payload.rows[0], {
  well_id: '7',
  day: '2026-03-10',
  oil: 5,
});
const wells = new Map([['a-1', 7]]);
assert.equal(
  model.batchKey({ well: 'A-1', day: '2025-01-01' }, wells),
  model.batchKey({ well_id: '007', day: '2025-01-01' }, wells),
);
assert.equal(
  model.batchKey({ well: 'A-1', depth: 500.0001 }, wells),
  model.batchKey({ well_id: 7, depth: 500.0003 }, wells),
);
for (const curveCount of [0, 1, 10, 11, 24, 56, 100]) {
  const kind = curveCount ? logs : production;
  const columns = Array(curveCount).fill({ key: 'curve' });
  const size = 49999;
  let first = 0;
  for (let i = 0; first < size; i++) {
    const b = model.batchPlan(kind, columns, size, first);
    assert.equal(b.index, i);
    assert.equal(b.first, first);
    assert.ok(b.end > b.first && b.end <= size && b.limit <= 5000);
    assert.equal(b.limit % 50, 0);
    assert.ok(b.limit * curveCount <= 50000);
    assert.equal(model.batchPlan(kind, columns, size, b.end - 1).index, i);
    if (b.end === size) assert.equal(b.count, i + 1);
    first = b.end;
  }
}
assert.equal(model.batchPlan(production, [], 50000).count, 10);
assert.equal(model.batchPlan(production, [], 5000).count, 1);
assert.equal(model.batchPlan(production, [], 5001, 5000).first, 5000);
assert.equal(
  compile(logs, ['MD', 'GR (API)'], [['500', '-999']], { fixedWell: 8, nullValue: '-999', allowEmpty: true })
    .payload.rows.length,
  0,
);
assert.throws(
  () => compile(logs, ['MD', 'GR (API)'], [['500', '-999']], { fixedWell: 8, nullValue: '-999' }),
  /at least one row/,
);
console.log('Spreadsheet mapping, unit conversion, date formats, sparse updates and batch checks passed.');
// Automatic mapping does not assign physical quantities based on magnitude.
const guessed=model.autoMap(['Nombre del pozo','Fecha de producción','Petróleo (BPD)','Qw (m³/d)','No asignado'],
  [['OP-1','15/03/2027','3','0','456']]);
assert.equal(guessed.map(c=>c.key).join(','),'well,day,oil,water,');
assert.equal(guessed[1].unit,'DD/MM/YYYY');
assert.equal(guessed[3].unit,'m³/d');
const conflicts=model.autoMap(['Gas','Qg','Oil'],[]);
assert.ok(conflicts[0].conflict && conflicts[1].conflict);
const inferred=model.autoMap(['','',''],[['W','2026-01-01',1],['W','2026-01-02',2]],new Map([['w',1]]));
assert.equal(inferred.map(c=>c.key).join(','),'well,day,');
const noGas=compile(production,['Pozo','Fecha','Aceite','Agua'],[['OP-2','2026-01-01','12','3']]);
assert.ok(!('gas' in noGas.payload.rows[0]));
const many=Array.from({length:5099},()=>[]);
many[2][1]='001';
model.fillColumn(many,1,2,5098);
assert.equal(many[0][1],undefined);
assert.equal(many[5098][1],'001');
assert.throws(()=>model.fillColumn(many,1,5,5099));
console.log('Optional gas, Spanish headers, ambiguity checks and multi-page literal fill passed.');
