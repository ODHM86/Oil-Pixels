'use strict';

// Independent calculation layer. All internal values use named field-unit channels.
const TwinModel = (() => {
  const field = {
    oil_stbd: ['Oil rate', 'STB/d', 'm³/d', 0.158987294928],
    water_bbld: ['Water rate', 'bbl/d', 'm³/d', 0.158987294928],
    gas_mscfd: ['Gas rate', 'Mscf/d', 'Sm³/d', 28.316846592],
    liquid: ['Liquid rate', 'STB/d', 'm³/d', 0.158987294928],
    wcut: ['Water cut', '%', '%', 1],
    gor: ['Gas/oil ratio', 'scf/STB', 'Sm³/m³', 0.028316846592 / 0.158987294928],
    whp_psia: ['Wellhead pressure', 'psia', 'bara', 0.06894757293168],
    pwf_psia: ['Flowing BHP', 'psia', 'bara', 0.06894757293168],
    md_ft: ['Measured depth', 'ft', 'm', 0.3048],
    wob_klbf: ['Weight on bit', 'klbf', 'kN', 4.44822161526],
    rpm: ['Rotary speed', 'rpm', 'rpm', 1],
    torque_lbft: ['Torque', 'lbf·ft', 'kN·m', 0.00135581794833],
    rop_ft_h: ['Penetration rate', 'ft/h', 'm/h', 0.3048],
    bit_in: ['Bit diameter', 'in', 'mm', 25.4],
    mse: ['Specific energy', 'psi', 'MPa', 0.006894757293168],
    step: ['Drawdown', '% of Pr', '% of Pr', 1],
    tau: ['Response time', 'min', 'min', 1],
    ropTarget: ['Final ROP', 'ft/h', 'm/h', 0.3048],
  };
  const ranges = {
    production: { step: [0, 99], wcut: [0, 100], gor: [0, 100000], tau: [0.1, 60] },
    drilling: {
      wob_klbf: [0, 1000],
      rpm: [0, 5000],
      torque_lbft: [0, 1e7],
      bit_in: [0.1, 100],
      rop_ft_h: [0, 10000],
      ropTarget: [0, 10000],
    },
  };
  const channels = (mode, source) =>
    mode === 'production'
      ? [
          'oil_stbd',
          'gas_mscfd',
          'water_bbld',
          'wcut',
          source === 'model' ? 'pwf_psia' : 'whp_psia',
          'liquid',
          'gor',
        ]
      : ['rop_ft_h', 'mse', 'md_ft', 'rpm', 'wob_klbf', 'torque_lbft', 'bit_in'];
  function properties(mode, r) {
    if (!r) return {};
    if (mode === 'production') {
      const q = r.oil_stbd + r.water_bbld;
      return {
        ...r,
        liquid: q,
        wcut: q > 0 ? (100 * r.water_bbld) / q : null,
        gor: r.oil_stbd > 0 && Number.isFinite(r.gas_mscfd) ? (1000 * r.gas_mscfd) / r.oil_stbd : null,
      };
    }
    const area = (Math.PI * r.bit_in ** 2) / 4;
    return {
      ...r,
      mse:
        r.rop_ft_h > 0 && area > 0
          ? (1000 * r.wob_klbf + (120 * Math.PI * r.rpm * r.torque_lbft) / r.rop_ft_h) / area
          : null,
    };
  }
  function defaults(mode, w) {
    if (mode === 'drilling')
      return { wob_klbf: 18, rpm: 95, torque_lbft: 6000, bit_in: 8.5, rop_ft_h: 42, ropTarget: 54 };
    const q = +w.oil + +w.water;
    const cut = q > 0 ? (100 * w.water) / q : 20;
    const gor = +w.oil > 0 && w.gas != null ? Math.min(100000, (1000 * w.gas) / w.oil) : 800;
    return { step: 30, wcut: cut, gor, tau: 6 };
  }
  function validate(mode, inputs) {
    if (!Object.hasOwn(ranges, mode)) throw Error('Unknown scenario mode.');
    const clean = {};
    for (const [key, [lo, hi]] of Object.entries(ranges[mode])) {
      const v = inputs?.[key];
      // Allow roundoff at a bound after a metric value is formatted for editing.
      const epsilon = 1e-10 * Math.max(1, hi);
      if (!Number.isFinite(v) || v < lo - 1e-10 || v > hi + epsilon)
        throw Error('Check the allowed range for ' + field[key][0].toLowerCase() + '.');
      clean[key] = Math.min(hi, Math.max(lo, v));
    }
    // Old twin-v1 payloads omit halt. Reject truthy strings from edited files.
    if (inputs.halt === true) clean.halt = true;
    return clean;
  }
  function initial(w) {
    const reported = w.day && +w.hours > 0 ? ((+w.oil + +w.water) * 24) / +w.hours : null;
    const max = +w.pr * +w.pi;
    return reported !== null && reported >= 0 && reported <= max
      ? { q: reported, report: w.day }
      : { q: max * 0.2, report: null };
  }
  // Each deterministic scenario contains a 15-minute baseline and a 45-minute transient.
  function simulate(mode, w, inputs) {
    const c = validate(mode, inputs);
    const start = initial(w).q,
      target = (w.pr * w.pi * (c.step ?? 0)) / 100;
    let md = +w.md,
      last = c.rop_ft_h;
    return Array.from({ length: 121 }, (_, i) => {
      const t = i * 30;
      const elapsed = Math.max(0, t - 900) / 60;
      // A simulated stop is instantaneous at the end of the 15th minute.
      // Preserve the preceding full drilling interval at its baseline ROP.
      const halted = c.halt && t >= 900;
      let values;
      if (mode === 'production') {
        const q = halted ? 0 : target + (start - target) * Math.exp(-elapsed / c.tau);
        const oil = q * (1 - c.wcut / 100);
        values = {
          oil_stbd: oil,
          water_bbld: q - oil,
          gas_mscfd: (oil * c.gor) / 1000,
          pwf_psia: Math.max(0, w.pr - q / w.pi),
        };
      } else {
        const rop = halted ? 0 : c.rop_ft_h + (c.ropTarget - c.rop_ft_h) * Math.min(1, elapsed / 10);
        if (i) md += (halted && t === 900 ? last : (rop + last) / 2) / 120;
        last = rop;
        values = {
          md_ft: md,
          rop_ft_h: rop,
          wob_klbf: halted ? 0 : c.wob_klbf,
          rpm: halted ? 0 : c.rpm,
          torque_lbft: halted ? 0 : c.torque_lbft,
          bit_in: c.bit_in,
        };
      }
      return { t, quality: 'model', values: properties(mode, values) };
    });
  }
  function replay(rows) {
    return rows
      .slice(0, 120)
      .reverse()
      .map((r) => ({
        t: Date.parse(r.day + 'T00:00:00Z') / 1000,
        quality: 'report',
        values: properties('production', {
          oil_stbd: +r.oil,
          water_bbld: +r.water,
          gas_mscfd: r.gas == null ? null : +r.gas,
          whp_psia: r.whp == null ? null : +r.whp,
        }),
      }));
  }
  function status(latest, now, enabled) {
    if (!enabled) return ['offline', 'Gateway disabled'];
    if (!latest) return ['offline', 'Waiting for data'];
    if (now - latest.t > 30) return ['warn', 'Stale signal'];
    if (latest.quality !== 'good') return ['warn', 'Quality · ' + latest.quality];
    return ['online', 'Live · read only'];
  }
  function assess(values, predict) {
    // drawReview inserts a missing value at each long gap and excludes poor quality.
    const xs = values.slice(-120);
    const lo = xs.findLastIndex((v) => !Number.isFinite(v));
    const good = xs.slice(lo + 1);
    if (good.length < 32) return null;
    const history = good.slice(0, -1);
    const flat = Math.max(...history) - Math.min(...history) < 1e-9;
    const x = [],
      y = [];
    for (let i = 3; i < good.length; i++) {
      x.push(good.slice(i - 3, i));
      y.push(good[i]);
    }
    const holdout = 8;
    const train = x.length - holdout - 1;
    const tests = x.slice(train);
    const out = flat ? tests.map(() => history[0]) : predict(x.slice(0, train), y.slice(0, train), tests);
    if (out.length !== tests.length || !out.every(Number.isFinite)) return null;
    const expected = out.at(-1);
    const baseline =
      tests.slice(0, -1).reduce((s, a, j) => s + Math.abs(a.at(-1) - y[train + j]), 0) / holdout;
    const mae = out.slice(0, -1).reduce((s, v, j) => s + Math.abs(v - y[train + j]), 0) / holdout;
    const useNet = !flat && mae < baseline;
    const selected = useNet ? expected : history.at(-1);
    const tolerance = Math.max(4 * Math.min(baseline, mae), 0.02 * Math.abs(selected), 1e-6);
    return {
      estimate: selected,
      mae,
      baseline,
      useNet,
      flat,
      train,
      tolerance,
      flag: Math.abs(good.at(-1) - selected) > tolerance,
    };
  }
  function gap(a, b, source) {
    const span = source === 'history' ? 86400 : 30;
    return !a || b.t <= a.t || b.t - a.t > span;
  }
  return {
    field,
    ranges,
    properties,
    channels,
    defaults,
    simulate,
    validate,
    replay,
    status,
    assess,
    gap,
    initial,
  };
})();

// Fictional, deterministic drilling exercise. Only generate through the next
// unanswered checkpoint so CSV, charts, review model and slider see the same
// observation window. Learner predictions never change the script.
const TwinExercise = (() => {
  const stops = [40, 80];
  const steps = 20;
  const duration = 120;
  function generate(answerCount) {
    const limit = stops[answerCount] ?? duration;
    let md = 8460, last = 0;
    return Array.from({ length: limit + 1 }, (_, i) => {
      const progress = (a, b) => Math.max(0, Math.min(1, (i - a) / (b - a)));
      const transition = progress(33, 59) - progress(76, 97);
      const torque = 5800 + 1800 * (progress(27, 48) - progress(69, 91)) + 40 * Math.sin(i / 3);
      const rop = 52 - 23 * transition + .9 * Math.sin(i / 2);
      if (i) md += (last + rop) / 2 / 1200; // 3 seconds in hours
      last = rop;
      return {
        quality: 'synthetic', t: 3 * i,
        values: TwinModel.properties('drilling', { md_ft: md, wob_klbf: 18, rpm: 95,
          torque_lbft: torque, rop_ft_h: rop, bit_in: 8.5 }),
      };
    });
  }
  // Allow a ±5% band for a practically unchanged penetration rate.
  function direction(before, after) {
    return after > before * 1.05 ? 'Higher' : after < before * .95 ? 'Lower' : 'Steady';
  }
  // Fit the one-minute comparison before revealing the next sample. Each
  // label ends on or before the decision time. No operator answer enters fit.
  function compare(rows, predict) {
    if (!predict || rows.length < steps + 6) return null;
    const features = (i) => {
      const now = rows[i].values, prior = rows[i - 4].values;
      return [now.rop_ft_h, now.rop_ft_h - prior.rop_ft_h,
        now.torque_lbft, now.torque_lbft - prior.torque_lbft];
    };
    const x = [], y = [];
    for (let i = 4; i + steps < rows.length; i++) {
      x.push(features(i));
      y.push(rows[i + steps].values.rop_ft_h);
    }
    try {
      const estimate = predict(x, y, [features(rows.length - 1)])[0];
      return Number.isFinite(estimate) && estimate >= 0 ? direction(rows.at(-1).values.rop_ft_h, estimate) : null;
    } catch {
      return null;
    }
  }
  function result(rows, index) {
    const a = rows[stops[index]], b = rows[stops[index] + steps];
    if (!a || !b) return null;
    const before = a.values.rop_ft_h, after = b.values.rop_ft_h;
    return { before, after, outcome: direction(before, after) };
  }
  return { stops, steps, duration, generate, result, compare };
})();

// Original axonometric overview. Build geometry once per asset/source, then
// update only its channel state. Device geometry is illustrative, never a tag.
const TwinScene = (() => {
  const repeats = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const oil = '#53efbc', gas = '#ffb453', water = '#4cb4ff', rig = '#ffd170';
  const finish = (id, a, b, c, d) =>
    `<linearGradient id="tw-${id}"><stop stop-color="${a}"/><stop offset=".26" stop-color="${b}"/>
      <stop offset=".7" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></linearGradient>`;

  // A local skew projection keeps the same vanishing directions across skids.
  function skid(x, y, width, depth, height, color = '#57788c') {
    const a = width * 0.18, b = depth * 0.36;
    return `<g transform="translate(${x} ${y})" stroke="#8dafbf" stroke-width=".65">
      <path d="M0 0l${width} ${a}v${height}l-${width} -${a}z" fill="${color}"/>
      <path d="M${width} ${a}l${depth} -${b}v${height}l-${depth} ${b}z" fill="#173244"/>
      <path d="M0 0l${depth} -${b} ${width} ${a} -${depth} ${b}z" fill="#9eb6be"/></g>`;
  }
  function pipe(d, flow, color, diameter = 8) {
    return `<g fill="none" stroke-linejoin="round">
      <path d="${d}" stroke="#071722" stroke-width="${diameter + 3}"/>
      <path d="${d}" stroke="#41647a" stroke-width="${diameter}"/>
      <path d="${d}" stroke="#bbd1da" stroke-width="${diameter / 1.8}" transform="translate(0 -.8)"/>
      <path d="${d}" stroke="#102e3f" stroke-width="${diameter * .68}"/>
      <path d="${d}" class="twFlow twF-${flow}" stroke="${color}" stroke-width="${diameter * .52}"/></g>`;
  }
  function valve(x, y) {
    return `<g transform="translate(${x} ${y})">
      <path d="M-10 -6L10 6V-6L-10 6Z" fill="url(#tw-metal)" stroke="#193a4f"/>
      <path d="M0 0V-15" stroke="#d2e2e5" stroke-width="3"/>
      <g fill="none" stroke="#fd744d" stroke-width="2">
        <ellipse cy="-16" rx="10" ry="3.6"/><path d="M-9 -16H9M-5 -19L5 -13"/></g></g>`;
  }
  function pump(x, y) {
    return `<g transform="translate(${x} ${y})">
      ${skid(-27, -1, 53, 12, 6)}
      <path d="M-17 -25L23 -17V6L-17 -1Z" fill="#23898a" stroke="#113044"/>
      ${repeats(6, (i) => `<path d="M${i * 5 - 10} ${i - 23}v21" stroke="#87d2c1" stroke-width="2"/>`)}
      <ellipse cx="23" cy="-6" rx="9" ry="12" fill="#134459" stroke="#58b5b1" stroke-width="3"/>
      <circle cx="23" cy="-6" r="3" fill="#dce6ea"/></g>`;
  }
  function tank(x, y, radius, height, color, name) {
    return `<g transform="translate(${x} ${y})">
      <ellipse cy="3" rx="${radius + 6}" ry="15" fill="#102633"/>
      <path d="M-${radius} 0V-${height}h${radius * 2}V0a${radius} 12 0 0 1 -${radius * 2} 0Z" fill="url(#tw-metal)" stroke="#344b5d"/>
      ${repeats(3, (i) => `<path d="M-${radius} -${(height * i) / 3}a${radius} 12 0 0 0 ${radius * 2} 0" stroke="#294960" opacity=".6" fill="none"/>`)}
      <path d="M-${radius} -${height - 8}a${radius} 12 0 0 0 ${radius * 2} 0" stroke="${color}" stroke-width="5" fill="none"/>
      <ellipse cy="-${height}" rx="${radius}" ry="12" fill="#bbd1d6" stroke="#deeff1"/>
      <ellipse cy="-${height}" rx="${radius / 3.5}" ry="4" fill="#456579"/>
      <text x="-6" y="-17" text-anchor="middle" fill="#0c3247" font-size="10.5" font-weight="800">${name}</text>
      <g transform="translate(${radius - 13} -${height}) skewY(-22)" stroke="#b0c9d2" fill="none">
        <path d="M0 ${height + 8}V-2Q4 -9 8 -2V${height + 8}" stroke-width="1.7"/>
        ${repeats(Math.floor(height / 5) + 2, (i) => `<path d="M0 ${i * 5}h8"/>`)}</g></g>`;
  }
  function geology() {
    return `<path fill="#06141f" opacity=".66" d="M26 275L513 358L787 269L301 178Z"/>
      <g stroke-width="1.1" stroke="#385364">
        <path fill="#3c566a" d="M30 167L518 255V349L30 261Z"/>
        <path fill="#243f54" d="M518 255L771 164V258L518 349Z"/>
        <path fill="#836d58" d="M30 195Q130 200 224 230T410 242L518 275V302Q397 258 330 268T150 235L30 213Z"/>
        <path fill="#574e48" d="M518 275 Q580 283 630 238T771 181V208Q687 216 643 256T518 302Z"/>
        <path fill="#305263" d="M30 232Q135 249 246 275T421 286L518 316V340L30 254Z"/>
        <path fill="#226968" d="M30 239Q103 261 168 258T348 292L518 327V346L30 260Z"/>
        <path fill="#164d56" d="M518 327Q637 296 663 268T771 235V257L518 346Z"/>
        <path d="M30 167L518 255L771 164V258L518 349L30 261Z" fill="url(#tw-grain)"/>
        <path fill="url(#tw-deck)" stroke="#7392a3" d="M30 167L283 76L771 164L518 255Z"/>
        <path fill="url(#tw-mesh)" d="M30 167L283 76L771 164L518 255Z"/>
        <path fill="none" d="M43 166L282 81L756 164L516 250Z" stroke="#7998a3"/>
      </g>
      <path d="M180 161V281Q194 294 208 282V166" stroke="#9eb2be" stroke-width="2" fill="#102032"/>
      <ellipse cx="194" cy="163" rx="14" ry="5" fill="#234e62" stroke="#668293"/>
      ${repeats(4, (i) => `<path d="M174 ${261 + 6 * i}h9m22 0h9" stroke="#8eb4b8" stroke-width="2"/>`)}`;
  }
  function production() {
    return `${skid(447, 123, 113, 33, 6)}${pump(499, 122)}
      ${pipe('M398 66V49L494 66V103', 'gas', gas)}
      ${pipe('M523 116L553 121L623 96', 'gas', gas)}
      ${valve(449, 58)}
      ${tank(673, 157, 40, 66, water, 'WATER')}
      ${tank(568, 187, 43, 70, oil, 'OIL')}
      ${pipe('M398 147V178L506 198L546 184', 'oil', oil)}
      ${valve(480, 194)}
      ${pipe('M398 171V187L516 209L606 177L642 183L668 174V158', 'water', water)}
      ${valve(586, 184)}
      ${skid(349, 166, 65, 42, 7)}
      <g stroke="#344b5d">
        <path d="M378 146V165M418 146V172" stroke-width="7"/>
        <rect x="366" y="63" width="64" height="99" rx="23" fill="url(#tw-metal)"/>
        <ellipse cx="398" cy="71" rx="22" ry="6" fill="#c2d4de"/>
        <rect x="380" y="86" width="36" height="60" rx="6" fill="#1b384e" stroke-width="2"/>
        <path d="M385 92H411V105H385Z" fill="${gas}"/><path d="M385 106H411V126H385Z" fill="${oil}"/>
        <path d="M385 127H411V141H385Z" fill="${water}"/>
        ${repeats(8, (i) => `<path d="M417 ${91 + i * 7}h5"/>`)}
        <path d="M368 83q30 11 60 0M368 145q30 11 60 0" fill="none"/>
      </g>
      ${pipe('M194 279V112L263 124V151L333 164L369 151V123', 'feed', '#99f6e7', 11)}
      ${pump(299, 163)}
      ${valve(238, 120)}
      <g stroke="#16354a">
        <rect x="183" y="78" width="22" height="82" rx="3" fill="url(#tw-blue)"/>
        <rect x="147" y="104" width="78" height="15" rx="2" fill="url(#tw-blue)"/>
        <path d="M148 111h-12m0 -10v20" stroke="#f57955" stroke-width="4"/>
        ${repeats(5, (i) => `<rect x="178" y="${82 + i * 18}" width="32" height="6" rx="2" fill="url(#tw-metal)"/>`)}
        <path d="M194 78V66" stroke="#c2d3dc" stroke-width="4"/>
        <circle cx="194" cy="61" r="11" fill="#e0eaf0" stroke-width="2"/>
        <path d="M194 62l5 -6" stroke-width="2"/>
        <rect x="184" y="227" width="20" height="23" rx="4" fill="url(#tw-blue)"/>
        <path d="M187 240l7 -8 7 8m-14 7 7 -8 7 8" stroke="#d6efee" fill="none" stroke-width="2"/>
      </g>`;
  }
  function drilling() {
    const leg = (i) => 14 + i * 6;
    const lattice = (dx, dy) => `<g transform="translate(${194 + dx} ${28 + dy})" stroke="#ecc369" fill="none">
      <path d="M-44 120L-14 0H14L44 120" stroke-width="4"/>
      ${repeats(5, (i) => `<path stroke-width="1.55" d="M-${leg(i)} ${24 * i}H${leg(i)}L-${leg(i + 1)} ${24 * (i + 1)}H${leg(i + 1)}L-${leg(i)} ${24 * i}"/>`)}
      </g>`;
    return `${skid(336, 131, 175, 83, 8)}
      ${skid(405, 88, 92, 61, 51, '#20667a')}
      ${repeats(4, (i) => `<path d="M${416 + i * 20} ${102 + i * 3.6}l14 2v12l-14 -2Z" fill="#b8e5e9"/>`)}
      ${repeats(3, (i) => skid(555 + i * 34, 156 - i * 12, 74, 29, 32, '#297775'))}
      ${pipe('M194 155L299 174L368 149V121L559 156', 'fixed', water)}
      ${pump(365, 139)}
      ${pipe('M365 122L254 102V45L194 35', 'fixed', water, 5)}
      ${valve(309, 113)}
      ${skid(321, 195, 137, 34, 7)}
      ${repeats(6, (i) => `<path d="M${303 + i * 6} ${188 - i * 2}l165 30" stroke="#203d57" stroke-width="6"/>
        <path d="M${303 + i * 6} ${187 - i * 2}l165 30" stroke="#a1bccb" stroke-width="3"/>`)}
      ${skid(130, 143, 92, 36, 22)}
      ${lattice(16, -6)}${lattice(-9, 3)}
      ${skid(159, 25, 48, 24, 7, '#eaab4c')}
      <path d="M194 31v48" stroke="#0e202a" stroke-width="3"/>
      <rect x="183" y="74" width="22" height="27" fill="url(#tw-blue)" stroke="#cfdee8" rx="3"/>
      ${pipe('M194 101V269', 'spin', rig, 10)}
      <path d="M186 268H202V276L198 282H190L186 276Z" fill="url(#tw-metal)" stroke="#ffbf46" stroke-width="2"/>
      <path d="M189 274l5 6 5 -6" fill="none" stroke="#485f6b" stroke-width="2"/>`;
  }
  function draw(mode, source) {
    const drill = mode === 'drilling';
    const pressure = source === 'model' ? 'pwf_psia' : 'whp_psia';
    const tags = drill
      ? [[28, 47, 182, 79, 'rpm', 'Rotary', rig], [37, 292, 190, 278, 'rop_ft_h', 'Bit', oil],
        [285, 30, 204, 84, 'torque_lbft', 'Top drive', water], [536, 241, 210, 234, 'md_ft', 'Depth', '#d6dfff']]
      : [[26, 35, 184, 59, 'liquid', 'Wellhead', '#a1f1e3'], [267, 10, 445, 58, 'gas_mscfd', 'Gas', gas],
        [430, 228, 540, 183, 'oil_stbd', 'Oil', oil], [625, 36, 674, 88, 'water_bbld', 'Water', water],
        [26, 290, 182, source === 'model' ? 248 : 110, pressure, source === 'model' ? 'Bottomhole' : 'Pressure', '#d6dfff']];
    return `<svg viewBox="0 0 800 370" role="group" aria-label="${drill ? 'Drilling rig' : 'Production site'} cutaway. Select a label to inspect its signal.">
      <defs>
        ${finish('metal', '#688395', '#eff8fa', '#8ba4b4', '#405b70')}
        ${finish('blue', '#196184', '#62b1cf', '#20678d', '#163953')}
        ${finish('deck', '#233f50', '#334e5d', '#335469', '#1b3b50')}
        <pattern id="tw-mesh" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="matrix(1 .18 -1 .36 0 0)">
          <path d="M0 28V0H28" stroke="#91b3c2" opacity=".23" fill="none"/></pattern>
        <pattern id="tw-grain" width="13" height="11" patternUnits="userSpaceOnUse">
          <path d="M1 2h2M6 8h5" stroke="#bad5e1" opacity=".17"/></pattern>
      </defs>
      <g aria-hidden="true">${geology()}${drill ? drilling() : production()}</g>
      ${tags.map(([x, y, px, py, k, title, color]) => `<g role="button" tabindex="0" class="twSceneTag" data-tw-tag="${k}">
        <path d="M${x + 62} ${y + 22}L${px} ${py}" stroke="${color}" opacity=".74" fill="none" stroke-dasharray="3 3"/>
        <circle cx="${px}" cy="${py}" r="3.4" fill="${color}" stroke="#112b3e" stroke-width="1.5"/>
        <rect x="${x}" y="${y}" width="130" height="44" fill="#0a1d2b" stroke="${color}" rx="7"/>
        <text x="${x + 10}" y="${y + 16}" font-size="12" fill="${color}">${title}</text>
        <text data-tw-read="${k}" x="${x + 10}" y="${y + 34}" fill="#f5fafc" font-size="13" font-weight="600">—</text>
      </g>`).join('')}</svg>`;
  }
  // Each phase moves only for positive rates. Rotation follows measured RPM.
  function flows(values, valid) {
    const v = valid && values ? values : {};
    const phases = [v.oil_stbd, v.gas_mscfd, v.water_bbld];
    return { oil: phases[0] > 0, gas: phases[1] > 0, water: phases[2] > 0,
      feed: phases.some((n) => n > 0), spin: v.rpm > 0 };
  }
  return { draw, flows };
})();


// Schematic cross sections. Part IDs are local to this drawing, never plant
// asset IDs. Every trend is the chosen well's existing channel at the cursor.
const TwinSites = (() => {
  const names = {rig:'Offshore rig · 3D',pad:'Onshore pad',shelf:'Shallow water',deep:'Deepwater'};
  const repeat = (n,f) => Array.from({length:n},(_,i)=>f(i)).join('');
  const line = (d,c,w=2) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
  const rect = (x,y,w,h,c,r=0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const metal='url(#twSteel)',red='#e36e3b',gold='#ffc459',steel='#9cb6c3',ink='#143245',cream='#d7e7e7',teal='#13a697';
  const translate=(x,y,body,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
  function pipe(d,phase='feed'){
    const c={oil:'#53efbc',gas:'#ffb453',water:'#4cb4ff',feed:'#b3ede6',spin:gold}[phase];
    return line(d,'#163043',9)+line(d,steel,5)+`<path class="twFlow twF-${phase}" d="${d}" fill="none" stroke="${c}" stroke-width="4"/>`;
  }
  const rail=(x,y,n)=>translate(x,y,line(`M0 0h${12*n}M0 -6h${12*n}`,gold,1.5)+repeat(n+1,i=>line(`M${12*i} 5v-12`,gold,1.6)));
  function tower(){
    return line('M-32 0L-14 -114H14L32 0M-18 -90H18M-24 -60H24M-28 -30H28',cream,4)+
      line('M-32 0L28 -30L-24 -60L18 -90L-14 -114M32 0L-28 -30L24 -60L-18 -90L14 -114',red,3)+
      rect(-19,-120,38,7,red)+rail(-18,-124,3)+rect(-38,-8,76,8,teal)+
      line('M0 -112V-65',gold,3)+rect(-8,-65,16,18,gold,2)+pipe('M0 -47V4','spin');
  }
  function tank(){
    return rect(-29,-61,58,61,metal,4)+`<ellipse cy="-60" rx="29" ry="6" fill="${cream}"/>`+
      rect(-29,-48,58,5,teal)+rect(-29,-11,58,5,teal)+rect(-6,-71,12,6,steel)+
      line('M-19 0v-64M-11 0v-64',ink,1.3)+repeat(9,i=>line(`M-19 ${-4-i*7}h8`,ink,1.5));
  }
  function separator(){
    return rect(-31,-22,7,22,steel)+rect(22,-22,7,22,steel)+rect(-55,-48,110,40,metal,20)+
      rect(-36,-48,5,40,teal)+rect(31,-48,5,40,teal)+line('M-9 -49v-10h23v11',gold,4)+
      rect(-16,-34,32,11,ink,3)+rect(-12,-31,24,2,teal);
  }
  function tree(){
    return rect(-24,-5,48,5,steel)+rect(-8,-58,16,54,metal)+
      repeat(4,i=>rect(-13,-52+13*i,26,4,gold,1))+rect(-30,-31,60,11,teal,2)+
      rect(-35,-34,6,17,red)+rect(29,-34,6,17,red)+rect(-12,-64,24,9,red,1);
  }
  function pump(){
    return rect(-38,-6,76,6,ink)+rect(-34,-29,44,23,teal,4)+repeat(6,i=>rect(-31+6*i,-28,2,19,steel))+
      rect(8,-35,23,29,metal,5)+rect(7,-38,25,5,red)+rect(13,-43,13,5,steel);
  }
  function bop(){
    return rect(-34,-4,68,4,gold)+line('M-26 -4V-64H26V-4',gold,3)+rect(-10,-80,20,80,metal)+
      repeat(3,i=>rect(-19,-58+i*18,38,14,red,2)+rect(-8,-58+i*18,16,14,ink));
  }
  const rig = () => rect(-71,-18,142,18,ink)+rect(-74,-22,148,7,red)+rail(-72,-27,12)+translate(0,-22,tower());
  const topsides=()=>rect(-65,-30,130,30,cream)+rect(-70,-34,140,6,teal)+rect(-46,-54,70,20,cream)+
    repeat(5,i=>rect(-37+12*i,-48,8,7,ink))+repeat(8,i=>rect(-54+14*i,-21,10,9,ink))+line('M0 -54v-32',gold,2);
  const ship=()=>`<path d="M-123 -31H120L93 0H-106Z" fill="#bc4a33"/>`+
    rect(-119,-30,235,12,ink)+rail(-114,-36,19)+translate(56,-37,topsides(),.72)+
    translate(-59,-38,tank(),.62)+translate(-17,-38,tank(),.62);
  const flare=()=>line('M0 0L84 -74L25 0Z M19 -16l12 2 -1 -12 13 1 1 -13 10 1',gold,4)+line('M84 -74l5 -10',steel,6);
  const manifold=()=>line('M-40 -28H40M-40 -8H40',steel,8)+repeat(4,i=>translate(-32+i*21,-18,
    rect(-4,-21,8,39,metal)+rect(-7,-26,14,7,gold)+rect(-6,-5,12,9,teal)));
  const mud=()=>rect(-47,-31,94,31,teal,2)+rail(-48,-36,8)+repeat(4,i=>rect(-42+23*i,-25,16,18,ink,1));
  // x,y is the equipment base. Tags remain attached when zooming the viewBox.
  function parts(site,mode,source){
    const pressure=source==='model'?'pwf_psia':'whp_psia';
    const drill=mode==='drilling';
    const part=(title,x,y,art,p,d,h=40,size=1)=>({title,x,y,art,key:drill?d:p,h,size});
    if(site==='pad')return [
      part('Land rig',117,213,tower,pressure,'rpm',110,1.18),
      part('Mud tanks',125,309,mud,'water_bbld','torque_lbft',28),
      part('Wellhead tree',265,211,tree,'liquid','wob_klbf',48),
      part('Three-phase separator',432,205,separator,'gas_mscfd','mse',42),
      part('Tank battery',653,201,()=>tank()+translate(64,0,tank()),'oil_stbd','md_ft',57),
      part('Injection pump',547,307,pump,'water_bbld','rop_ft_h',33)
    ];
    if(site==='shelf')return [
      part('Jack-up rig',155,191,rig,pressure,'rpm',125),
      part('Conductor pipes',190,322,()=>repeat(3,i=>rect(-20+i*16,-130,7,130,metal)),'liquid','md_ft',69),
      part('Riser clamps',420,326,()=>rect(-6,-128,12,128,metal)+repeat(4,i=>rect(-10,-115+i*29,20,7,red)),pressure,'wob_klbf',57),
      part('Three-phase separator',478,171,separator,'wcut','mse',38),
      part('Export pump',586,171,pump,'oil_stbd','torque_lbft',32),
      part('Flare boom',699,173,()=>translate(-51,0,flare()),'gas_mscfd','rop_ft_h',43)
    ];
    return [
      part('Drillship',137,140,()=>ship()+translate(-38,-63,tower(),.53),pressure,'rpm',72,.88),
      part('Marine riser',150,260,()=>rect(-4,-123,8,123,metal)+repeat(4,i=>rect(-6,-115+i*29,12,9,gold)),pressure,'md_ft',51),
      part('Subsea BOP',150,335,bop,'liquid','wob_klbf',44),
      part('Subsea tree',345,335,tree,'wcut','mse',49),
      part('Export manifold',541,331,manifold,'gas_mscfd','torque_lbft',39),
      part('Production vessel',645,138,ship,'oil_stbd','rop_ft_h',68)
    ];
  }
  function background(site){
    const ground=site==='pad',sea=site==='deep'?129:218;
    return `<defs><linearGradient id="twSteel"><stop stop-color="#688395"/><stop offset=".34" stop-color="#eff8fa"/>
      <stop offset=".8" stop-color="#a1b7bf"/><stop offset="1" stop-color="#526474"/></linearGradient>
      <linearGradient id="twSea" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#19798b"/><stop offset="1" stop-color="#09233b"/></linearGradient>
      <linearGradient id="twSky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#436986"/><stop offset="1" stop-color="#add9e7"/></linearGradient>
      </defs>`+rect(0,0,800,380,'url(#twSky)')+
      (ground?`<path d="M0 123L90 103L128 113L222 103L264 65L324 65L375 111L446 119L524 82L594 74L665 107L728 88L800 113V380H0Z" fill="#a37757"/>
        <path d="M0 148L82 132L161 156L261 120L390 132L481 109L608 147L800 108V380H0Z" fill="#cc9967"/>
        <path d="M0 206L147 142H689L800 216V380H0Z" fill="#8d7f70"/>
        <path d="M0 244H800M313 244L207 380" stroke="#ac9981" stroke-width="39" fill="none"/>`+
        pipe('M117 196H265V182H384')+pipe('M475 179H653V155','oil')+pipe('M432 189V281H540','water')+
        rect(48,212,268,7,ink)+rect(362,204,141,7,ink)+rect(601,201,160,7,ink):
        rect(0,sea,800,380-sea,'url(#twSea)')+
        repeat(24,i=>line(`M${i*35-10} ${sea+3+(i%4)*4}l17 0 4 -1`,'#89dbdf',1.5))+
        `<path d="M0 313Q80 305 160 322T380 325T595 319T800 317V380H0Z" fill="#4c6976"/>`+
        (site==='shelf'?repeat(2,i=>translate(99+i*96,325,rect(-5,-249,10,249,metal)+repeat(7,j=>rect(-7,-25-j*34,14,5,gold))))+
          rect(344,172,342,26,ink)+rect(340,170,350,8,red)+rail(346,164,28)+
          repeat(3,i=>translate(357+i*142,324,line('M0 0V-127',steel,11)))+
          line('M357 195L499 324L641 195M357 324L499 195L641 324',steel,5)+
          pipe('M190 185H421V151H430')+pipe('M515 153H562','oil')+pipe('M598 156H648','gas'):
          pipe('M150 320H345V304H541V290Q651 288 653 129','feed')+
          line('M345 299Q489 179 593 139',gold,3)+line('M539 305Q719 286 724 135',steel,3)));
  }
  function draw(site,items){
    return `<svg class="twFieldMap" viewBox="0 0 800 380" role="group" aria-label="${names[site]}">
      <g aria-hidden="true">${background(site)}</g>${items.map(({title,x,y,h,art,size},i)=>
        `<g data-part="${i}" role="button" tabindex="0" aria-label="${title}">
          <title>${title}</title>${translate(x,y,art(),size)}
          <circle cx="${x}" cy="${y-h}" r="18" fill="none" stroke="white" stroke-width="2" class="twRing"/>
          <circle cx="${x}" cy="${y-h}" r="14" class="twMarker" stroke="#0b2031" stroke-width="2"/>
          <text x="${x}" y="${y-h+5}" fill="#071d30" text-anchor="middle" font-size="15" font-weight="700">${i+1}</text>
        </g>`).join('')}</svg>`;
  }
  function bounds(item,focus){
    if(focus==='overview')return '0 0 800 380';
    const width=focus==='facility'?520:320,height=width*.475;
    const x=Math.max(0,Math.min(800-width,item.x-width/2));
    const y=Math.max(0,Math.min(380-height,item.y-item.h*.75-height/2));
    return [x,y,width,height].join(' ');
  }
  function state(key,r,current,limits){
    if(r?.quality==='bad')return 'bad';
    const v=r?.values[key],range=limits[key]||{};
    if(!current || !Number.isFinite(v))return 'missing';
    if((Number.isFinite(range.low)&&v<range.low)||(Number.isFinite(range.high)&&v>range.high))return 'warn';
    return 'present';
  }
  return {names,parts,draw,bounds,state};
})();


if (typeof window !== 'undefined')
  window.openTwin = async function (turn) {
    const M = TwinModel,
      fid = +db.field,
      content = $('#content');
    // A jump from Alerts is single use and is limited to this field.
    const initialWell = well(window.opTwinWell);
    delete window.opTwinWell;
    if (!db.wells.length) {
      content.innerHTML = heading(addBtn()) + empty('Add a well to view its drilling and production twin.');
      return;
    }
    const alive = () => turn === requestId && content.isConnected && !!user;
    let w = initialWell || db.wells[0],
      mode = 'production',
      source = w.day ? 'history' : 'model',
      metric = !!window.sfUnits?.metric,
      plot = 'line',
      speed = 1,
      signal = 'oil_stbd';
    let controls = M.defaults(mode, w),
      rows = [],
      cursor = 0,
      configured = false,
      clock = 0,
      clockRead = 0;
    let offshore = null, environment='rig', focused=0, mapLevel='overview';
    const answers = [];
    let generation = 0,
      playTimer,
      feedTimer,
      timeoutTimer,
      playing = false,
      disconnected = false,
      loading = false;
    const undo = [];
    const plots = [['line', 'Line'], ['area', 'Area'], ['bar', 'Bar'], ['scatter', 'Scatter']];
    let limits = {},
      analysis = null,
      analysisKey = '',
      loadError = '';
    const unit = (k) => M.field[k][metric ? 2 : 1],
      label = (k) => M.field[k][0];
    const scale = (k) => (metric ? M.field[k][3] : 1);
    const shown = (k, v) => (Number.isFinite(v) ? v * scale(k) : null);
    const value = (k, v) => (Number.isFinite(v) ? sig(shown(k, v)) : '—');
    const precision = (n) => Number(n.toPrecision(11));
    const practice = () => source === 'training';
    const model = () => source === 'model',
      gateway = () => source === 'gateway';
    const stamp = (r) =>
      practice() ? '+' + r.t + ' s' : model()
        ? `+${fmt(r.t / 60, 1)} min`
        : new Date(r.t * 1000)
            .toISOString()
            .slice(0, source === 'history' ? 10 : 19)
            .replace('T', ' ') + (gateway() ? ' UTC' : '');
    const keys = () => M.channels(mode, source);
    const active = () => rows[cursor];
    const elapsed = () => Math.max(0, Math.floor((performance.now() - clockRead) / 1000));
    const opNames = { production: 'Production', drilling: 'Drilling' };
    const sourceNames = { history: 'Daily reports', model: 'Simulator', training: 'Decision replay', gateway: 'PLC gateway' };
    const get = (s) => $(s, content);
    const validTurn = (n) => alive() && n === generation;
    function stop() {
      offshore?.dispose();
      offshore = null;
      playing = false;
      clearTimeout(playTimer);
      clearTimeout(feedTimer);
      clearInterval(timeoutTimer);
      generation++;
    }
    // Only the view changes. The active well, playback position, scenario
    // draft, review bands and gateway subscription survive preset changes.
    function displaySite() {
      const site=get('#twEquipment');
      offshore?.dispose();
      offshore=null;
      site.classList.toggle('twMapMode',environment!=='rig');
      if(environment==='rig'){
        site.innerHTML=TwinScene.draw(mode,source);
        if(typeof TwinOffshore!=='undefined'){
          try{offshore=TwinOffshore.mount(site,mode);}catch{offshore=null;}
        }
        for(const b of $$('[data-tw-tag]',site)){
          b.onclick=()=>selectSignal(b.dataset.twTag);
          b.onkeydown=e=>{
            if(e.key!=='Enter' && e.key!==' ')return;
            e.preventDefault();selectSignal(b.dataset.twTag);
          };
        }
        return;
      }
      const items=TwinSites.parts(environment,mode,source);
      focused=Math.max(0,items.findIndex(item=>item.key===signal));
      site.innerHTML=`<div class="twMapToolbar">
          <b>${TwinSites.names[environment]}</b>
          <div class="twMapControls">
          <button type="button" data-level="overview">Overview</button>
          <button type="button" data-level="facility">Facility</button>
          <button type="button" data-level="component">Component</button>
          ${document.fullscreenEnabled?'<button type="button" id="twMapFull" aria-label="Toggle fullscreen">⛶</button>':''}
          </div></div>
          <div class="twMapViewport">${TwinSites.draw(environment,items)}</div>
          <div class="twParts">${items.map((part,i)=>`<button type="button" data-map-item="${i}">
            <b>${i+1}</b><span>${part.title}</span></button>`).join('')}</div>
          <div class="twMapDetail">
            <div class="twMapValues"><b id="twPart"></b><span id="twGauge"></span><b id="twMeasurement"></b>
              <span id="twMapState"></span><small id="twAt"></small></div>
            <small>${practice()?'Illustrative equipment · Select a signal to plot':'Illustration only. Values describe the selected well, not individual equipment.'}</small>
            <details id="twMapChecks"><summary>Signal review</summary><div></div></details>
            ${practice()?'':`<details id="twJobs"><summary>Completed work for this well</summary><div></div></details>`}
          </div>`;
      for(const b of $$('[data-part],[data-map-item]',site)){
        const n=+(b.dataset.part??b.dataset.mapItem);
        b.onclick=()=>{focused=n;selectSignal(items[n].key);};
        if(b.matches('g'))b.onkeydown=e=>{
          if(e.key!=='Enter' && e.key!==' ')return;
          e.preventDefault();focused=n;selectSignal(items[n].key);
        };
      }
      for(const b of $$('[data-level]',site))b.onclick=()=>{
        mapLevel=b.dataset.level;equipment(active());
      };
      if(get('#twMapFull'))get('#twMapFull').onclick=guard(async()=>{
        const stage=get('.twStage');
        if(document.fullscreenElement===stage)await document.exitFullscreen();
        else await stage.requestFullscreen();
      });
      const jobs=get('#twJobs');
      if(jobs)jobs.ontoggle=guard(async()=>{
        if(!jobs.open)return;
        const body=$('div',jobs),n=generation;
        body.textContent='Loading…';
        const boards=await ProjectStore.list('enterprise');
        if(!validTurn(n)||!body.isConnected)return;
        if(!boards.length){body.textContent='No saved operations dashboards.';return;}
        const latest=await ProjectStore.load(boards[0].id);
        if(!validTurn(n)||!body.isConnected)return;
        const {payload,run_id}=latest.data;
        if(latest.kind!=='enterprise'||(await Enterprise.identity(payload,fid))!==run_id)
          throw Error('Dashboard identity mismatch.');
        if(!validTurn(n)||!body.isConnected)return;
        const snapshot=Enterprise.validate(JSON.parse(payload),fid);
        const orders=snapshot.orders.filter(o=>o.well_id===+w.id && o.status==='done')
          .sort((a,b)=>b.closed.localeCompare(a.closed)).slice(0,5);
        body.innerHTML=`<small>Latest dashboard</small> <b translate="no">${esc(latest.name)} · v${latest.version}</b>`+
          (orders.length?orders.map(o=>`<div translate="no">${o.closed} · WO-${o.id} · ${esc(o.title)}</div>`).join(''):
            '<small>No completed work for this well on that dashboard.</small>');
      });
    }
    function mapReadout(r,current){
      const items=TwinSites.parts(environment,mode,source);
      if(items[focused].key!==signal){
        const match=items.findIndex(item=>item.key===signal);
        if(match>=0)focused=match;
      }
      const part=items[focused],selected=part.key===signal;
      const states={bad:'Bad quality',missing:'Unavailable',warn:'Outside review range',present:'Reading available'};
      const site=get('#twEquipment');
      for(const item of $$('[data-part],[data-map-item]',site)){
        const n=+(item.dataset.part??item.dataset.mapItem);
        item.setAttribute('aria-pressed',String(selected && n===focused));
        item.dataset.state=TwinSites.state(items[n].key,r,current,limits);
      }
      for(const b of $$('[data-level]',site))b.setAttribute('aria-pressed',String(mapLevel===b.dataset.level));
      $('.twFieldMap',site).setAttribute('viewBox',TwinSites.bounds(part,mapLevel));
      get('#twPart').textContent=selected?part.title:'Well signal';
      get('#twGauge').textContent=label(signal);
      get('#twMeasurement').textContent=value(signal,r?.values[signal])+' '+unit(signal);
      const quality=TwinSites.state(signal,r,current,limits);
      get('#twMapState').dataset.state=quality;
      get('#twMapState').textContent=states[quality];
      get('#twAt').textContent=r?stamp(r):'No current sample';
      // Signal review is restricted to samples revealed at this cursor.
      const checks=get('#twMapChecks > div');
      const flags=get('#twEvents');
      if(checks.dataset.signal!==signal||checks.dataset.sample!==String(r?.t)||checks.textContent!==flags.textContent){
        checks.dataset.signal=signal;checks.dataset.sample=r?.t;
        checks.replaceChildren(...Array.from(flags.childNodes,node=>node.cloneNode(true)));
      }
    }

    function setPage() {
      if (!keys().includes(signal)) signal = keys()[0];
      content.innerHTML =
        heading(
          `<button id="twGuide">${icon('help')} Gateway guide</button><button id="twExport">${icon('download')} CSV</button>`,
          'Surveillance and remote scenario review · ' + field().name,
        ) +
        `<div id="twWorkspace">
      <section class="card twBar">
        <div class="twSwitch" role="group" aria-label="Operation">${Object.entries(opNames)
          .map(
            ([k, label]) =>
              `<button type="button" data-tw-mode="${k}" aria-pressed="${mode === k}">${label}</button>`,
          )
          .join('')}</div>
        ${select('twWell', 'Well', wellOpts(), w.id)}
        ${select(
          'twSource',
          'Data source',
          Object.entries(sourceNames).filter(([k]) => mode === 'production' ? k !== 'training' : k !== 'history'),
          source,
        )}
        ${select(
          'twUnits',
          'Units',
          [
            ['field', 'Field'],
            ['metric', 'Metric'],
          ],
          metric ? 'metric' : 'field',
        )}
        ${select('twSite','Site map',Object.entries(TwinSites.names),environment)}
        <div id="twStatus" role="status"></div>
      </section>
      <div id="twMessage"></div>
      <section class="card twStage" aria-label="Wellsite viewer">
        <div class="twOverview">
          <div id="twEquipment"></div>
          <div class="twReadings">
            <div><small>${sourceNames[source]} · ${opNames[mode]}</small>
              <h2${practice()?'':' translate="no"'}>${practice() ? 'Training rig' : esc(w.name)}</h2><p id="twMotion"></p></div>
            <div>${keys().map((k) => `<button type="button" data-tw-tag="${k}">
              <span>${label(k)}</span><strong data-tw-read="${k}">—</strong></button>`).join('')}</div>
            <small>Illustrative equipment · Select a signal to plot</small>
          </div>
        </div>
        <div id="twTime"></div><div id="twDecision"></div>
      </section>
      <div id="twStats" class="twStats"></div>
      <div class="twLayout">
        <div class="twStack">
          <section class="card twMain">
            <div class="cap wrap"><h2>Signal history</h2><select id="twSignal" aria-label="Trend signal">${opts(
              keys().map((k) => [k, label(k) + ' · ' + unit(k)]),
              signal,
            )}</select><select id="twPlot" aria-label="Plot type">${opts(plots, plot)}</select></div>
            <div id="twTrend" class="chart"></div>
          </section>
          <section class="card twWatch">
            <div class="cap wrap"><h2>Signal review</h2><small id="twCount"></small></div>
            <div id="twInference"></div>
            <form id="twLimits" class="twForm"></form>
            <div id="twEvents"></div>
          </section>
        </div>
        <div class="twStack">
          <section class="card twRemote">
            <div class="cap wrap"><h2>Remote operations</h2><span>Simulation only</span></div>
            <div id="twPanel"></div>
          </section>
          <section class="card twShared"><div class="cap"><h2>Shared scenarios</h2></div>
            <div class="twInner"><select id="twProjects" aria-label="Saved scenarios"><option value="">Loading…</option></select>
            <small>Load an input set for this field. Scenarios recalculate with the current well properties.</small></div>
          </section>
        </div>
      </div>
      <details class="card twNotes"><summary>Equations, units and limitations</summary>${explain()}</details>
    </div>`;
      displaySite();
      get('[name=twSite]').onchange=e=>{
        environment=e.target.value;mapLevel='overview';
        displaySite();equipment(active());
      };
      get('[name=twWell]').disabled = practice();
      get('[name=twWell]').onchange = guard(async (e) => {
        w = well(e.target.value);
        reset();
        await refreshSource();
      });
      get('[name=twUnits]').onchange = guard(changeUnits);
      get('[name=twSource]').onchange = guard(async (e) => {
        source = e.target.value;
        reset();
        await refreshSource();
      });
      $$('[data-tw-mode]', content).forEach(
        (b) =>
          (b.onclick = guard(async () => {
            if (mode === b.dataset.twMode) return;
            mode = b.dataset.twMode;
            if (source !== 'gateway') source = mode === 'drilling' ? 'model' : w.day ? 'history' : 'model';
            reset();
            await refreshSource();
          })),
      );
      for (const b of $$('.twReadings [data-tw-tag]', content))
        b.onclick = () => selectSignal(b.dataset.twTag);
      get('#twPlot').onchange = (e) => {
        plot = e.target.value;
        drawTrend(rows.slice(0, cursor + 1));
      };
      get('#twSignal').onchange = (e) => selectSignal(e.target.value);
      get('#twProjects').onchange = guard(async (e) => {
        const id = +e.target.value;
        if (id) await loadScenario(id);
      });
      get('#twGuide').onclick = guide;
      get('#twExport').onclick = download;
      renderPanel();
      configureLimits();
      listScenarios(generation).catch((e) => {
        if (alive() && get('#twProjects')) get('#twProjects').innerHTML = opts([['', e.message]]);
      });
    }
    function reset() {
      answers.length = 0;
      undo.length = 0;
      limits = {};
      signal = keys()[0];
      controls = M.defaults(mode, w);
      cursor = 0;
    }
    function selectSignal(k) {
      if (!keys().includes(k)) return;
      signal = k;
      get('#twSignal').value = k;
      configureLimits();
      draw();
    }
    function changeUnits(e) {
      // Retain unsubmitted edits. Switching units must not silently run a scenario,
      // clear a review band or restart the gateway connection.
      const inputForm = get('#twInputs'),
        rangeForm = get('#twLimits');
      const dirty = inputForm && !get('#twUnsaved').hidden;
      const rangeDirty = rangeForm.dataset.dirty === 'true';
      const drafts = [];
      for (const [form, names] of [
        [inputForm, Object.keys(M.ranges[mode])],
        [rangeForm, ['low', 'high']],
      ]) {
        if (!form) continue;
        for (const key of names) {
          const input = form.elements[key];
          if (!input.checkValidity()) {
            e.target.value = metric ? 'metric' : 'field';
            input.reportValidity();
            return;
          }
          const channel = form === rangeForm ? signal : key;
          drafts.push([
            form === rangeForm ? '#twLimits' : '#twInputs',
            key,
            channel,
            input.value === '' ? null : input.valueAsNumber / scale(channel),
          ]);
        }
      }
      metric = e.target.value === 'metric';
      if (window.sfUnits?.metric !== metric) window.sfUnits?.setMetric(metric);
      get('#twSignal').innerHTML = opts(
        keys().map((k) => [k, label(k) + ' · ' + unit(k)]),
        signal,
      );
      renderPanel();
      configureLimits();
      for (const [selector, key, channel, v] of drafts)
        get(selector).elements[key].value = v == null ? '' : precision(shown(channel, v));
      if (dirty) get('#twUnsaved').hidden = false;
      if (rangeDirty) rangeForm.dataset.dirty = 'true';
      if (model() && (dirty || rangeDirty)) get('#twUndo').disabled = false;
      draw();
    }
    function guide() {
      const channels =
        mode === 'production'
          ? 'oil_stbd, water_bbld, gas_mscfd, whp_psia'
          : 'md_ft, wob_klbf, rpm, torque_lbft, rop_ft_h, bit_in';
      modal(
        'Read-only PLC gateway',
        `<p>Configure your approved historian or OT gateway to forward observations to <code>/telemetry.php</code> over HTTPS. Credentials stay on the gateway and server.</p>
      <h3>Selected asset</h3><p>Field ${fid} · Well ID ${w.id} · ${esc(w.name)} · ${mode}</p>
      <h3>Required channels in field units</h3><p>${channels}</p>
      <p>Use UTC sample times, one aligned snapshot per stream, at most once per second. See <code>docs/twin.md</code> for the schema and quality flags. Oil Pixels polls every five seconds and marks the last reading stale after thirty seconds.</p>
      <p>Simulated controls have no command path to equipment. Use your site's dedicated safeguards and alarm system.</p>`,
      );
    }
    function explain() {
      return `<div>${
        mode === 'production'
          ? `<p><b>q<sub>L</sub> = q<sub>o</sub> + q<sub>w</sub></b> · Water cut = 100 q<sub>w</sub>/q<sub>L</sub> · GOR = 1,000 q<sub>g</sub>/q<sub>o</sub> in scf/STB for gas in Mscf/d. A zero denominator leaves a gap.</p>
       <p><b>Model target q* = J P<sub>r</sub> d / 100</b> for drawdown d (%), reservoir pressure P<sub>r</sub> (psia) and constant liquid productivity J (STB/d/psi). At 15 min the target changes. For time t in minutes since the step, q<sub>L</sub> = q* + (q₀ − q*) exp(−t / τ) and P<sub>wf</sub> = P<sub>r</sub> − q<sub>L</sub>/J. Prescribed water cut and GOR partition the phases. Bottomhole pressure is not wellhead pressure.</p>
       <p>Daily reports show calendar-day volumes per day. The simulator uses the latest reported liquid scaled to 24 producing hours if it is consistent with the assumed PI. Otherwise q₀ uses 20% drawdown. This first-order screening model omits multiphase tubing flow, lift physics and pressure transients.</p>`
          : `<p><b>Mechanical specific energy = (1,000 W + 120 π N T / R) / A</b> in psi, where W is weight on bit (klbf), N rotary speed (rpm), T torque (lbf·ft), R penetration rate (ft/h) and A = π D² / 4 for bit diameter D (in). At zero penetration, MSE is undefined. Surface torque includes friction and can misrepresent bit energy.</p>
       <p><b>Depth increment = (R₁ + R₂) Δt / 2</b> for Δt in hours. The scenario starts at the well's measured depth. At 15 min, ROP ramps linearly to the final rate over ten minutes. This kinematic exercise assumes constant weight, torque and speed. It does not predict rock response or well control.</p>`
      }
       <p>The optional simulated stop at 15 minutes replaces the ramp or drawdown response. Production sets all rates to zero and P<sub>wf</sub> to P<sub>r</sub> immediately, ignoring buildup. Drilling holds depth and zeros ROP, weight, torque and speed. Motion illustrates positive rates or RPM only. Equipment positions, tank levels and well geometry are schematic.</p>
       <p>Field units drive the formulas. Metric display uses 1 bbl = 0.1589873 m³, 1 ft = 0.3048 m and 1 psi = 6.894757 kPa. Standard gas volumes preserve the same reference conditions.</p>
       <p>Signal review trains a local neural network on earlier observations, using three preceding readings to estimate the next one. It compares eight held-out errors with persistence, which repeats the previous reading. The latest observation is excluded from fitting and comparison. Review flags are advisory. No automatic equipment actions occur.</p>
       <p>Methods and references are in <code>docs/twin.md</code>.</p></div>`;
    }
    async function listScenarios(n) {
      const saved = await window.ProjectStore.list('twin');
      if (!validTurn(n)) return;
      get('#twProjects').innerHTML = opts([
        ['', saved.length ? 'Load a scenario…' : 'No scenarios saved'],
        ...saved.map((r) => [r.id, r.name]),
      ], undefined, true);
    }
    async function loadScenario(id) {
      const n = generation;
      const record = await window.ProjectStore.load(id);
      if (!validTurn(n)) return;
      const d = record.data;
      if (
        (record.kind && record.kind !== 'twin') ||
        !d ||
        d.type !== 'twin-v1' ||
        !Number.isInteger(d.well_id) ||
        !well(d.well_id) ||
        !Object.hasOwn(M.ranges, d.mode)
      )
        throw Error('This scenario has no matching model or well in this field.');
      const clean = M.validate(d.mode, d.inputs);
      w = well(d.well_id);
      mode = d.mode;
      environment=Object.hasOwn(TwinSites.names,d.environment)?d.environment:'rig';
      mapLevel='overview';
      source = 'model';
      reset();
      controls = clean;
      signal = keys().includes(d.signal) ? d.signal : keys()[0];
      metric = d.metric === true;
      plot = plots.some(([k]) => k === d.plot) ? d.plot : 'line';
      if (window.sfUnits?.metric !== metric) window.sfUnits?.setMetric(metric);
      for (const k of keys()) {
        const { low, high } = d.limits?.[k] || {};
        if (
          (low === null || Number.isFinite(low)) &&
          (high === null || Number.isFinite(high)) &&
          (low == null || high == null || low < high)
        )
          limits[k] = { low, high };
      }
      await refreshSource();
      toast('Loaded ' + record.name);
    }
    function saveScenario() {
      if (!canWrite() || !model()) return;
      if (!applyInputs(false, true)) return;
      const d = { type: 'twin-v1', mode, environment, well_id: +w.id, inputs: controls, signal, metric, limits, plot };
      const n = generation;
      modal(
        'Save simulation',
        input('name', 'Scenario name', w.name + ' · ' + opNames[mode], 'text', 'required maxlength="80"') +
          '<p>Saves the simulated inputs and review bands for this field. No commands are issued.</p>',
        'Save scenario',
        async (data) => {
          if (!validTurn(n) || !model()) throw Error('Reopen the current well before saving.');
          await window.ProjectStore.save('twin', data.name, d);
          if (validTurn(n)) {
            toast('Scenario saved');
            await listScenarios(n);
          }
        },
      );
    }
    // Commit immutable input and review snapshots together. A save counts as
    // one edit even when both forms contain changes. Database records are
    // append-only here. Undo restores this tab's working scenario.
    function commit(next, bands) {
      if (model() && JSON.stringify([next, bands]) !== JSON.stringify([controls, limits])) {
        undo.push({ controls, limits });
        if (undo.length > 20) undo.shift();
      }
      controls = next;
      limits = bands;
    }
    function undoEdit() {
      if (!get('#twUnsaved').hidden || get('#twLimits').dataset.dirty === 'true') {
        renderPanel();
        configureLimits();
        return;
      }
      const previous = undo.pop();
      if (!previous) return;
      controls = previous.controls;
      limits = previous.limits;
      renderPanel();
      configureLimits();
      calculate();
    }
    function applyInputs(toggle = false, save = false) {
      const form = get('#twInputs');
      if (!form?.reportValidity()) return false;
      const d = obj(form);
      const inputs = Object.fromEntries(Object.keys(M.ranges[mode]).map((k) => [k, +d[k] / scale(k)]));
      inputs.halt = toggle ? !controls.halt : controls.halt;
      const next = M.validate(mode, inputs);
      const bands = save ? readLimits() : limits;
      if (!bands) return false;
      commit(next, bands);
      if (save) configureLimits();
      renderPanel();
      if (get('#twLimits').dataset.dirty === 'true') get('#twUndo').disabled = false;
      calculate();
      return true;
    }
    function calculate() {
      rows = M.simulate(mode, w, controls);
      cursor = rows.length - 1;
      playing = false;
      clearTimeout(playTimer);
      analysisKey = '';
      draw();
    }
    function renderPanel() {
      const fieldPanel = get('#twPanel');
      if (!model()) {
        fieldPanel.innerHTML = `<p>${practice() ? 'This synthetic exercise is independent of the selected well.' : gateway() ? 'Monitor site observations from an approved gateway.' : 'Replay archived volumes without editing production.'} Switch to a separate simulation to try what-if changes. No equipment commands are available.</p>
      <button class="wide" id="twTry">${icon('run')} Open simulator</button>`;
        get('#twTry').onclick = guard(async () => {
          source = 'model';
          reset();
          await refreshSource();
        });
        return;
      }
      const l = (k, v) => precision(v * scale(k));
      const base = M.initial(w);
      const description =
        mode === 'production'
          ? `Starting liquid ${fmt(shown('liquid', base.q), 1)} ${unit('liquid')} · ${base.report ? 'Scaled from ' + esc(base.report) : 'Assumed 20% drawdown'}`
          : `Start ${fmt(shown('md_ft', +w.md), 1)} ${unit('md_ft')} MD · Prescribed ROP ramp`;
      const action = mode === 'production' ? 'shut-in' : 'drilling stop';
      fieldPanel.innerHTML = `<p>${description}</p>
      <form id="twInputs"><div class="pair">${Object.entries(M.ranges[mode])
        .map(([k, [lo, hi]]) =>
          number(
            k,
            (k === 'rop_ft_h' ? 'Initial ROP' : label(k)) + ' · ' + unit(k),
            l(k, controls[k]),
            `required min="${l(k, lo)}" max="${l(k, hi)}"`,
          ),
        )
        .join('')}</div>
      <small id="twUnsaved" hidden>Inputs changed. Run the scenario to refresh results.</small>
      <div class="line wrap"><button class="primary grow">${icon('run')} Run scenario</button>
      <button type="button" id="twUndo" ${undo.length ? '' : 'disabled'}>Undo</button>
      ${canWrite() ? '<button type="button" id="twSave">Save</button>' : ''}</div>
      <button type="button" class="wide" id="twHalt" aria-pressed="${!!controls.halt}">
        ${controls.halt ? 'Remove' : 'Simulate'} ${action} at 15 min</button></form>
      ${mode==='production' && w.gas==null?'<small>No reported gas. Simulator GOR is an assumption.</small>':''}
      <small>Illustrative local model · No controller writes</small>`;
      get('#twHalt').onclick = guard(() => applyInputs(true));
      get('#twUndo').onclick = undoEdit;
      get('#twInputs').oninput = () => {
        get('#twUndo').disabled = false;
        get('#twUnsaved').hidden = false;
      };
      get('#twInputs').onsubmit = guard((e) => {
        e.preventDefault();
        applyInputs();
      });
      if (get('#twSave')) get('#twSave').onclick = guard(saveScenario);
    }
    function configureLimits() {
      const current = limits[signal] || {};
      const form = get('#twLimits');
      const control = (key, title) =>
        number(
          key,
          title + ' · ' + unit(signal),
          current[key] == null ? '' : precision(shown(signal, current[key])),
          'placeholder="Optional"',
        );
      form.innerHTML =
        control('low', 'Review below') + control('high', 'Review above') + '<button>Apply range</button>';
      form.dataset.dirty = 'false';
      form.oninput = () => {
        form.dataset.dirty = 'true';
        if (model()) get('#twUndo').disabled = false;
      };
      form.onsubmit = guard((e) => {
        e.preventDefault();
        const bands = readLimits();
        if (!bands) return;
        commit(controls, bands);
        form.dataset.dirty = 'false';
        if (model()) get('#twUndo').disabled = !undo.length && get('#twUnsaved').hidden;
        draw();
      });
    }
    function readLimits() {
      const form = get('#twLimits');
      if (!form.reportValidity()) return false;
      const d = obj(form);
      const read = (k) => (d[k] === '' ? null : +d[k] / scale(signal));
      const low = read('low'),
        high = read('high');
      if (low !== null && high !== null && low >= high) throw Error('Enter a lower minimum than maximum.');
      if ([low, high].some((v) => v !== null && (!Number.isFinite(v) || Math.abs(v) > 1e15)))
        throw Error('Review threshold is outside the supported range.');
      const next = { ...limits };
      if (low === null && high === null) delete next[signal];
      else next[signal] = { low, high };
      return next;
    }
    function equipment(r) {
      const current = !!r && !loading && !disconnected &&
        (!gateway() || M.status(r, clock + elapsed(), configured)[0] === 'online');
      const flow = TwinScene.flows(r?.values, current);
      if(environment!=='rig')mapReadout(r,current);
      offshore?.update(flow, label(signal), value(signal, r?.values[signal]) + ' ' + unit(signal),
        current ? stamp(r) : 'No current sample');
      const site = get('#twEquipment');
      for (const [name, active] of Object.entries(flow)) site.classList.toggle('twOn-' + name, active);
      for (const tag of $$('[data-tw-tag]', content)) {
        const k = tag.dataset.twTag;
        tag.setAttribute('aria-pressed', String(signal === k));
        const readout = tag.querySelector('[data-tw-read]');
        const text = value(k, r?.values[k]) + ' ' + unit(k);
        readout.textContent = text;
        if (tag.matches('g')) {
          // Large values may exceed a compact SVG label. Full precision remains
          // available on the larger, always-visible readings panel.
          readout.setAttribute('font-size', String(Math.min(13, 182 / text.length)));
          tag.setAttribute('aria-label', 'Plot ' + label(k) + ' · ' + text);
        }
      }
      get('#twMotion').textContent = !current
        ? (loading ? 'Loading…' : r ? 'Last sample · Motion suspended' : 'Waiting for readings')
        : model() && controls.halt && r.t >= 900
          ? (mode === 'production' ? 'Simulated shut-in' : 'Simulated drilling stop')
          : mode === 'production'
            ? (flow.feed ? 'Phase flow indicated' : 'No positive rates')
            : (flow.spin ? 'Rotation indicated' : 'No positive RPM');
    }
    function download() {
      const fields = keys();
      const headers = fields.map((k) => label(k) + ' (' + unit(k) + ')');
      const time = model() || practice() ? 'Elapsed (s)' : 'Sample UTC';
      const data = (practice() ? rows.slice(0, cursor + 1) : rows).map((r) => ({
        Source: sourceNames[source],
        Well: practice() ? 'Training rig' : w.name,
        Quality: r.quality,
        [time]: model() || practice() ? r.t : new Date(r.t * 1000).toISOString(),
        ...Object.fromEntries(fields.map((k, i) => [headers[i], shown(k, r.values[k])])),
      }));
      csv('twin-' + source + '-' + mode, data, ['Source', 'Well', 'Quality', time, ...headers]);
    }
    function showStatus() {
      const current = active();
      const [style, text] = loading
        ? ['offline', 'Loading…']
        : disconnected
          ? ['warn', 'Connection lost']
          : gateway()
            ? M.status(current, clock + elapsed(), configured)
            : practice() ? ['model', 'Synthetic exercise']
            : [model() ? 'model' : 'offline', model() ? 'Simulation' : 'Historical'];
      get('#twStatus').innerHTML = `<span class="twFlag tw-${style}">${text}</span>`;
      let note = '';
      if (loadError) note = loadError;
      else if (gateway()) {
        const age = current
          ? `Last sample ${fmt(Math.max(0, clock + elapsed() - current.t))} s ago. ${stamp(current)}. `
          : '';
        note =
          (configured ? 'Read-only feed · Polling every 5 s. ' : 'Gateway disabled for this field. ') +
          age +
          (style === 'warn' ? 'Review signal freshness and quality. ' : '') +
          'Site alarms remain authoritative.';
      } else if (practice()) note = 'Synthetic drilling exercise · 3 s intervals · Predict the next minute at each checkpoint. No operating actions.';
      else if (model()) note = 'One-hour scenario · 30 s steps · Changes at minute 15 are simulated only.';
      else note = 'Most recent 120 reports through ' + date(db.end, true) + ' · Recorded daily volumes.';
      get('#twMessage').className = style === 'warn' ? 'twWarning' : '';
      get('#twMessage').textContent = note;
    }
    function drawStats(data) {
      const palette = ['#078979', '#cf7928', '#3a78d1', '#7757c0'];
      get('#twStats').innerHTML = keys()
        .slice(0, 4)
        .map((k, i) => {
          const points = [];
          data.slice(-24).forEach((r, i, tail) => {
            if (i && M.gap(tail[i - 1], r, source)) points.push(null);
            points.push(shown(k, r.values[k]));
          });
          return `<button type="button" class="card twTile" data-tw-key="${k}" aria-pressed="${k === signal}" style="--accent:${palette[i]}">
        <span>${label(k)}</span><strong>${value(k, active()?.values[k])} <small>${unit(k)}</small></strong>
        ${spark(points, palette[i], 'tw' + k)}</button>`;
        })
        .join('');
      $$('[data-tw-key]', content).forEach((b) => (b.onclick = () => selectSignal(b.dataset.twKey)));
    }
    function drawTrend(data) {
      const el = get('#twTrend');
      el.onpointermove = el.onpointerleave = el.redraw = null;
      if (!data.length) {
        el.innerHTML = empty(
          loading
            ? 'Loading samples…'
            : gateway()
              ? 'No gateway samples for this stream. Check the gateway guide or use the simulator.'
              : 'No daily reports through the selected end date.',
        );
        return;
      }
      const t0 = data[0].t;
      const step = model() ? 60 : gateway() || practice() ? 1 : 86400;
      const points = [];
      data.forEach((r, i) => {
        if (i && M.gap(data[i - 1], r, source)) points.push(null);
        const v = shown(signal, r.values[signal]);
        points.push(v == null ? null : [(r.t - t0) / step, v]);
      });
      const lines = [{ label: label(signal), unit: unit(signal), color: '#008875', points }];
      const { low, high } = limits[signal] || {};
      if (data.length > 1 && points.some(Boolean)) {
        for (const [boundary, v] of [
          ['Low', low],
          ['High', high],
        ]) {
          if (Number.isFinite(v)) {
            const z = shown(signal, v);
            lines.push({
              label: boundary,
              unit: unit(signal),
              color: '#bf7028',
              points: [
                [0, z],
                [(data.at(-1).t - t0) / step, z],
              ],
            });
          }
        }
      }
      const title = practice() ? 'Elapsed seconds' : model()
        ? 'Elapsed minutes'
        : (gateway() ? 'Seconds from ' : 'Days from ') + stamp(data[0]);
      el.redraw = () =>
        chart(el, lines, { type: plot, zero: false, xLabel: title, yLabel: label(signal) + ' · ' + unit(signal) });
      el.redraw();
    }
    function drawTime() {
      const el = get('#twTime'),
        r = active();
      if (!r) {
        el.replaceChildren();
        return;
      }
      if (gateway()) {
        el.innerHTML = `<small>${rows.length} observations · ${esc(stamp(r))} · ${esc(r.quality)} quality</small>`;
        return;
      }
      if (!get('#twSlider')) {
        el.innerHTML = `<button id="twPlay" type="button">Replay</button>
          <button id="twPrev" type="button" aria-label="Previous sample">‹</button>
          <input id="twSlider" type="range" min="0" aria-label="Review sample">
          <button id="twNext" type="button" aria-label="Next sample">›</button>
          <select id="twSpeed" aria-label="Replay speed">${opts([.5, 1, 2, 4].map((s) => [s, s + '×']), speed)}</select>
          ${model() ? '<button id="twStep" type="button">15 min</button>' : ''}
          <button id="twEnd" type="button">Latest</button><small id="twStamp"></small>`;
        const seek = (index) => {
          playing = false;
          clearTimeout(playTimer);
          cursor = Math.max(0, Math.min(rows.length - 1, index));
          draw();
        };
        get('#twSlider').oninput = (e) => seek(+e.target.value);
        get('#twPrev').onclick = () => seek(cursor - 1);
        get('#twNext').onclick = () => seek(cursor + 1);
        get('#twEnd').onclick = () => seek(rows.length - 1);
        if (model()) get('#twStep').onclick = () => seek(30);
        get('#twSpeed').onchange = (e) => { speed = +e.target.value; };
        get('#twPlay').onclick = () => {
          playing = !playing;
          clearTimeout(playTimer);
          if (playing && cursor === rows.length - 1) cursor = 0;
          const n = generation;
          const tick = () => {
            if (!validTurn(n) || !playing) return;
            cursor = Math.min(rows.length - 1, cursor + 1);
            if (cursor === rows.length - 1) playing = false;
            draw();
            if (playing) playTimer = setTimeout(tick, 350 / speed);
          };
          draw();
          if (playing) playTimer = setTimeout(tick, 350 / speed);
        };
      }
      get('#twPrev').disabled = cursor === 0;
      get('#twNext').disabled = cursor >= rows.length - 1;
      get('#twEnd').disabled = cursor >= rows.length - 1;
      if (practice()) get('#twEnd').textContent = answers.length < TwinExercise.stops.length ? 'Checkpoint' : 'End';
      get('#twSlider').max = rows.length - 1;
      get('#twSlider').value = cursor;
      get('#twPlay').disabled = rows.length < 2;
      get('#twPlay').textContent = playing ? 'Pause' : cursor === rows.length - 1 ? 'Replay' : 'Play';
      get('#twStamp').textContent = stamp(r) + ' · ' + (cursor + 1) + ' / ' + rows.length;
    }
    function decision() {
      const exercise = TwinExercise, step = answers.length, panel = get('#twDecision');
      const here = cursor === exercise.stops[step];
      const next = step < exercise.stops.length;
      const choices = ['Lower', 'Steady', 'Higher'];
      const outcomes = answers.map(({ answer, forecast }, index) => {
        if (cursor < exercise.stops[index] + exercise.steps) return '';
        const r = exercise.result(rows, index);
        return `<div><b>${index + 1} · ${answer === r.outcome ? 'Correct' : 'Review'}</b>
          · Your prediction ${answer.toLowerCase()} · Local network ${forecast?.toLowerCase() || 'unavailable'} · ROP ${value('rop_ft_h', r.before)} → ${value('rop_ft_h', r.after)}
          ${unit('rop_ft_h')} (${r.outcome.toLowerCase()})</div>`;
      }).join('');
      panel.innerHTML = `<div>${outcomes}
          <b>${here ? 'Checkpoint ' + (step + 1) + ' of 2 · Predict ROP one minute ahead'
            : next ? 'Replay to the next checkpoint to make a prediction.' : 'Predictions complete · Review the remaining samples.'}</b>
          ${here ? '<small>Review torque and penetration rate. Steady means within ±5%.</small>' : ''}
        </div><div class="line wrap">
        ${here ? choices.map((choice) => `<button type="button" data-pick="${choice}">${choice}</button>`).join('') : ''}
        <button type="button" id="twRestart">Restart case</button></div>`;
      const reveal = (index) => {
        playing = false;
        clearTimeout(playTimer);
        rows = exercise.generate(answers.length);
        cursor = index;
        draw();
      };
      for (const button of $$('[data-pick]', panel)) button.onclick = () => {
        answers.push({ answer: button.dataset.pick, forecast: exercise.compare(rows, window.FieldML?.predict) });
        reveal(cursor + exercise.steps);
      };
      get('#twRestart').onclick = () => {
        answers.length = 0;
        reveal(0);
      };
    }
    function drawReview(data) {
      const checks = [],
        range = limits[signal] || {},
        series = [];
      const r = active();
      const latest = gateway() ? M.status(r, clock + elapsed(), configured)[0] : 'online';
      data.forEach((point, i) => {
        if (i && M.gap(data[i - 1], point, source)) series.push(null);
        const v = point.values[signal];
        series.push(v);
        if (point.quality === 'bad' || point.quality === 'uncertain')
          checks.push([stamp(point), 'Quality · ' + point.quality]);
        else if (Number.isFinite(v)) {
          const low = Number.isFinite(range.low) && v < range.low;
          const high = Number.isFinite(range.high) && v > range.high;
          if (low || high)
            checks.push([
              stamp(point),
              (low ? 'Below range' : 'Above range') + ' · ' + value(signal, v) + ' ' + unit(signal),
            ]);
        }
      });
      let result = '';
      if (disconnected || latest !== 'online') result = 'Waiting for current, good-quality observations.';
      else if (playing) result = 'Pause playback to evaluate the selected point.';
      else if (!window.FieldML?.predict) result = 'Local model unavailable.';
      else {
        // A late gateway reading can change the training window without changing its last timestamp.
        const key = signal + ':' + JSON.stringify(series);
        if (key !== analysisKey) {
          try {
            analysis = M.assess(series, (x, y, q) => window.FieldML.predict(x, y, q));
          } catch {
            analysis = null;
          }
          analysisKey = key;
        }
        if (!analysis)
          result = 'Requires 32 consecutive usable samples. A gap or quality issue restarts the window.';
        else {
          const a = analysis;
          const method = a.flat ? 'Constant history' : a.useNet ? 'Neural estimate' : 'Persistence estimate';
          const metrics = a.flat
            ? 'History was flat.'
            : `8-point mean absolute error · Neural ${value(signal, a.mae)} / persistence ${value(signal, a.baseline)} ${unit(signal)}`;
          result = `<b>${method} · ${value(signal, a.estimate)} ${unit(signal)}</b>
           <span>${a.flag ? 'Review deviation' : 'Inside the review band'} · ±${value(signal, a.tolerance)} ${unit(signal)}</span>
           <small>${metrics}</small>`;
          if (a.flag)
            checks.push([
              stamp(r),
              'Estimated deviation · ' + value(signal, r.values[signal] - a.estimate) + ' ' + unit(signal),
            ]);
        }
      }
      if (disconnected || latest === 'warn')
        checks.push(['Now', disconnected ? 'Connection lost' : 'Stale or poor quality']);
      get('#twInference').innerHTML = `<strong>Model check</strong><div>${result}</div>`;
      get('#twCount').textContent = fmt(checks.length) + ' review flags';
      get('#twEvents').innerHTML = checks.length
        ? table(
            ['Time', 'Latest flags · ' + label(signal)],
            checks
              .slice(-5)
              .reverse()
              .map(([t, msg]) => `<tr><td>${esc(t)}</td><td>${esc(msg)}</td></tr>`)
              .join(''),
          )
        : '<small>Set optional review thresholds for this signal. These are local indicators, separate from site alarms.</small>';
    }
    function draw() {
      if (!alive()) return;
      const data = rows.slice(0, cursor + 1);
      get('#twExport').disabled = !rows.length;
      showStatus();
      drawStats(data);
      drawTrend(data);
      drawTime();
      drawReview(data);
      equipment(active());
      if (practice()) decision();
    }
    async function refreshSource() {
      stop();
      const n = generation;
      rows = [];
      analysisKey = '';
      analysis = null;
      loadError = '';
      loading = !model();
      disconnected = false;
      configured = false;
      setPage();
      if (practice()) {
        loading = false;
        rows = TwinExercise.generate(0);
        cursor = rows.length - 1;
        draw();
        return;
      }
      if (model()) {
        rows = M.simulate(mode, w, controls);
        cursor = rows.length - 1;
        draw();
        return;
      }
      draw();
      if (!gateway()) {
        try {
          const result = await api('production', {
            field: fid,
            well: +w.id,
            start: '1900-01-01',
            end: db.end,
            export: true,
          });
          if (!validTurn(n)) return;
          rows = M.replay(result.rows);
          cursor = Math.max(0, rows.length - 1);
        } catch (e) {
          if (!validTurn(n)) return;
          loadError = e.message;
          disconnected = true;
        }
        loading = false;
        draw();
        return;
      }
      const poll = async () => {
        if (!validTurn(n)) return;
        if (!document.hidden) {
          try {
            const result = await api('telemetry', { field: fid, well_id: +w.id, mode });
            if (!validTurn(n)) return;
            loadError = '';
            disconnected = false;
            configured = result.enabled;
            clock = result.now;
            clockRead = performance.now();
            rows = result.rows.map((r) => ({ ...r, values: M.properties(mode, r.values) }));
            cursor = Math.max(0, rows.length - 1);
          } catch (e) {
            if (!validTurn(n)) return;
            disconnected = true;
            loadError = 'Polling failed. ' + e.message + ' Retaining the last observations.';
          }
          loading = false;
          draw();
        }
        feedTimer = setTimeout(poll, 5000);
      };
      let last = '';
      timeoutTimer = setInterval(() => {
        if (!validTurn(n)) {
          clearInterval(timeoutTimer);
          return;
        }
        if (!document.hidden) {
          showStatus();
          const status = get('#twStatus').textContent;
          if (status !== last) {
            drawReview(rows);
            equipment(active());
          }
          last = status;
        }
      }, 1000);
      await poll();
    }
    // Keep only one subscription across route changes. Validate local drafts
    // before switching, even when the event came from the workspace selector.
    const subscription = new AbortController();
    window.addEventListener('sf-before-render', () => {
      stop();
      subscription.abort();
    }, { once: true, signal: subscription.signal });
    window.addEventListener('sf-units', () => {
      if (!alive()) return subscription.abort();
      if (window.sfUnits.metric === metric) return;
      const target = get('[name=twUnits]');
      target.value = window.sfUnits.metric ? 'metric' : 'field';
      changeUnits({ target });
      if (window.sfUnits.metric !== metric) window.sfUnits.setMetric(metric);
    }, { signal: subscription.signal });
    await refreshSource();
  };
