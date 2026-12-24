'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
global.window = {};
require('../public/assets/ml.js');
const ml = window.FieldML;
const X = Array.from({ length: 80 }, (_, i) => [i / 5, Math.sin(i)]),
  y = X.map(([x, v]) => 2 * x + v);
const predicted = ml.predict(X, y, X);
assert.deepEqual(predicted, ml.predict(X, y, X));
assert.ok(predicted.every((v, i) => Math.abs(v - y[i]) < 0.1));
assert.throws(() => ml.predict([[NaN], [1]], [1, 2], [[1]]));
assert.throws(() => ml.predict([[1], [2]], [1, 2], [[1, 2]]));
assert.deepEqual(ml.predict([[0], [0]], [7, 7], [[0]]), [7]);
const history = Array.from({ length: 120 }, (_, i) => 50 + Math.sin(i * 0.1) * 10);
const a = ml.series(history);
history[119] = 500;
assert.deepEqual(a.fit, ml.series(history).fit, 'Last held-out target excluded from fit');
history[115] = null;
assert.ok(!ml.series(history).at.includes(116), 'Missing day must break features');
const flags = ml.reviewRows(
  Array.from({ length: 50 }, (_, i) => ({ well: 'w', oil: i === 9 ? 500 : i % 5 })),
  false,
);
assert.equal(flags.length, 1);
assert.equal(flags[0].i, 9);
assert.equal(ml.related(['Geology reservoir', 'Reservoir production', 'Data logs'], 0)[0].i, 1);
const sample = (n) =>
  fs
    .readFileSync(__dirname + '/../public/samples/' + n + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((r) => r.split(','));
const eia = sample('eia-oil'),
  seg = sample('seg-logs');
assert.equal(eia.length, 1281);
assert.equal(seg.length, 471);
assert.ok(Number.isFinite(ml.series(eia.map((r) => +r[1])).next));
const target = seg.map((r) => +r[5]);
assert.ok(
  Number.isFinite(
    ml.evaluate(
      seg.map((r) => [+r[2], +r[3], +r[4], +r[6]]),
      target,
      [target[0], ...target.slice(0, -1)],
    ).error,
  ),
);
console.log('Passed neural fit, holdout, gaps, outliers, similarity and public data checks.');
