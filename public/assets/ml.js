'use strict';
// One hidden layer with fixed random features, plus a linear shortcut. Fit the
// output weights by ridge regression. The deterministic seed makes runs repeatable.
window.FieldML = (() => {
  function solve(a, b) {
    const n = b.length;
    for (let k = 0; k < n; k++) {
      let best = k;
      for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[best][k])) best = i;
      [a[k], a[best]] = [a[best], a[k]];
      [b[k], b[best]] = [b[best], b[k]];
      if (!Number.isFinite(a[k][k]) || Math.abs(a[k][k]) < 1e-12)
        throw Error('Unstable model. Review the inputs.');
      for (let i = k + 1; i < n; i++) {
        const f = a[i][k] / a[k][k];
        for (let j = k; j < n; j++) a[i][j] -= f * a[k][j];
        b[i] -= f * b[k];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) b[i] -= a[i][j] * b[j];
      b[i] /= a[i][i];
    }
    return b;
  }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const std = (values, m) => Math.sqrt(mean(values.map((v) => (v - m) ** 2))) || 1;
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  function predict(X, y, testRows) {
    const d = X[0]?.length,
      n = X.length;
    if (
      n < 2 ||
      !d ||
      d > 64 ||
      y.length !== n ||
      !y.every(Number.isFinite) ||
      ![...X, ...testRows].every((r) => r.length === d && r.every(Number.isFinite))
    )
      throw Error('Supply complete numeric examples with the same features.');
    const cols = X[0].map((_, i) => X.map((r) => r[i])),
      xm = cols.map(mean),
      xs = cols.map((c, i) => std(c, xm[i]));
    const ym = mean(y),
      ys = std(y, ym);
    let seed = 7349;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    };
    const hidden = Array.from({ length: Math.min(24, 6 + Math.floor(Math.sqrt(n))) }, () => [
      rnd(),
      ...xm.map(() => rnd() / Math.sqrt(d)),
    ]);
    const encode = (r) => {
      const v = [1, ...r.map((x, i) => Math.max(-8, Math.min(8, (x - xm[i]) / xs[i])))];
      return [...v, ...hidden.map((w) => Math.tanh(dot(w, v)))];
    };
    const size = 1 + d + hidden.length,
      A = Array.from({ length: size }, () => new Float64Array(size)),
      b = new Float64Array(size);
    for (let i = 0; i < n; i++) {
      const v = encode(X[i]);
      for (let j = 0; j < size; j++) {
        b[j] += (v[j] * (y[i] - ym)) / ys;
        for (let k = 0; k < size; k++) A[j][k] += v[j] * v[k];
      }
    }
    // Keep the direct linear path lightly regularized. Penalize nonlinear departures more strongly.
    for (let i = 1; i < size; i++) A[i][i] += (i <= d ? 0.000005 : 0.0005) * n;
    const w = solve(A, b);
    return testRows.map((r) => ym + ys * dot(w, encode(r)));
  }
  const mae = (a, b) => mean(a.map((v, i) => Math.abs(v - b[i])));
  function evaluate(X, y, baseline) {
    if (X.length < 12) throw Error('Select at least 12 complete training and evaluation pairs.');
    const split = Math.floor(X.length * 0.8);
    const actual = y.slice(split),
      fit = predict(X.slice(0, split), y.slice(0, split), X.slice(split));
    return { actual, fit, split, error: mae(actual, fit), baseline: mae(actual, baseline.slice(split)) };
  }
  function series(values) {
    // Never train a pair across an unreported period. Each prediction uses three observations.
    const X = [],
      y = [],
      base = [],
      at = [];
    for (let i = 3; i < values.length; i++) {
      const row = values.slice(i - 3, i);
      if (!row.every(Number.isFinite) || !Number.isFinite(values[i])) continue;
      X.push(row);
      y.push(values[i]);
      base.push(row[2]);
      at.push(i);
    }
    const result = evaluate(X, y, base);
    const last = values.slice(-3);
    const next = last.every(Number.isFinite) ? predict(X, y, [last])[0] : null;
    return { ...result, at: at.slice(result.split), next };
  }
  return { predict, evaluate, series };
})();

// Robust within-well outliers. Never replace cells or change approval state.
window.FieldML.reviewRows = function (rows, logs) {
  const groups = new Map();
  rows.forEach((r, i) => {
    const who = String(r.well_id || r.well || '');
    const entries = logs
      ? Object.entries(r.values || {})
      : ['oil', 'gas', 'water', 'gor', 'wcut', 'whp'].map((k) => [k, r[k]]);
    for (const [key, v] of entries) {
      if (!Number.isFinite(v)) continue;
      const group = JSON.stringify([who, key]);
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push({ i, key, v });
    }
  });
  const median = (values) => {
    values.sort((a, b) => a - b);
    const n = values.length;
    return (values[Math.floor(n / 2)] + values[Math.floor((n - 1) / 2)]) / 2;
  };
  const flags = [];
  for (const group of groups.values()) {
    if (group.length < 12) continue;
    const m = median(group.map((r) => r.v)),
      mad = median(group.map((r) => Math.abs(r.v - m)));
    if (!mad) continue;
    for (const r of group) {
      const score = (0.67449 * Math.abs(r.v - m)) / mad;
      if (score > 4.5) flags.push({ ...r, score });
    }
  }
  return flags.sort((a, b) => b.score - a.score);
};
// TF–IDF title vectors. Fit on the currently visible citation page.
window.FieldML.related = function (titles, seed) {
  const stop = new Set('and the for from with based using into study new case analysis'.split(' '));
  const df = new Map();
  const terms = titles.map((title) => {
    const t = new Map();
    for (const token of title.toLowerCase().match(/[\p{L}\d]{3,}/gu) || []) {
      if (stop.has(token)) continue;
      t.set(token, (t.get(token) || 0) + 1);
    }
    for (const k of t.keys()) df.set(k, (df.get(k) || 0) + 1);
    return t;
  });
  const vectors = terms.map((t) => {
    let norm = 0;
    for (const [k, n] of t) {
      const w = (1 + Math.log(n)) * Math.log((1 + terms.length) / (1 + df.get(k)));
      norm += w * w;
      t.set(k, w);
    }
    for (const [k, w] of t) t.set(k, w / (Math.sqrt(norm) || 1));
    return t;
  });
  return vectors
    .map((v, i) => ({ i, score: [...v].reduce((sum, [k, w]) => sum + w * (vectors[seed].get(k) || 0), 0) }))
    .filter((r) => r.i !== seed && r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
};
