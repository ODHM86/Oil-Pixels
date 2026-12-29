'use strict';
// Dependency-free dialog test. The mock API records browser requests.
// tests/modules.php exercises the server interpreter and database separately.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const file = (name) => readFileSync(join(__dirname, '../public', name), 'utf8');
const samples = ['production-check', 'well-drawdown', 'pore-volume']
  .map((id) => JSON.parse(file('samples/' + id + '.opmodule.json')));
const { inputs, outputs } = samples[0];
const results = outputs.map((f, i) => ({ ...f, value: [360, 500, 20][i] }));
const tick = () => new Promise((resolve) => setImmediate(resolve));

async function open(installer) {
  const requests = [];
  let start, nodes;
  const host = {
    get innerHTML() { return this.html; },
    set innerHTML(value) { nodes = {}; this.html = value; },
    isConnected: true, dataset: {}, setAttribute() {}, removeAttribute() {},
  };
  const find = (selector) => {
    if (selector === '.sm-run' && !host.html.includes('class="sm-run"')) return null;
    return nodes[selector] ||= {
      focus() {}, scrollIntoView() {}, replaceChildren() {}, dataset: {},
      previousElementSibling: {}, isConnected: true, matches: (s) => s === selector,
    };
  };
  const api = async (action, data) => {
    assert.equal(action, 'modules');
    requests.push(data);
    switch (data.op) {
      case 'list': return { samples, installed: [], offers: [], sections: ['production'], units: ['STB/d'] };
      case 'preview': return { module: JSON.parse(data.source), results, newer: true, digest: 'checked', previous: '' };
      case 'run': return { results };
      case 'install': return { ok: true };
      default: throw Error('Unexpected API operation');
    }
  };
  const ctx = {
    api, confirm: () => true, toast() {}, page: 'production', user: { installer, guest: !installer, name: 'Author' },
    document: { createElement: () => host, addEventListener: (event, cb) => { start = cb; } },
    panel: { replaceChildren() {}, showModal() {}, addEventListener() {}, setAttribute() {} },
    fetch: async (url) => ({ ok: true, json: async () => JSON.parse(file(url)) }),
    esc: (s) => String(s).replaceAll('<','&lt;'), window: {sfUnits: {metric: false}},
    title: String, sig: (n) => +n.toPrecision(6), opts: () => '', guard: (fn) => fn, $: find,
  };
  vm.runInNewContext(file('assets/engineering.js') + '\n' + file('assets/modules.js'), ctx);
  await start({ target: { closest: (s) => s === '[data-act="modules"]' } });
  const check = () => assert.equal(find('[role=alert]').textContent, undefined);
  const click = async (id, index=0) => {
    assert.ok(host.html.includes('data-sm="' + id + '"'), 'Missing action ' + id);
    host.onclick({ target: { closest: () => ({ dataset: { sm: id, index } }) } });
    await tick();
    check();
  };
  const submit = async (selector) => {
    host.onsubmit({ target: find(selector), preventDefault() {} });
    await tick();
    check();
  };
  const units = (value) => host.onchange({ target: { matches: () => true, value } });
  return { host, find, click, submit, requests, units };
}

(async () => {
  const guest = await open(false);
  assert.doesNotMatch(guest.host.html, /Install or update|Own modules development/);
  await guest.click('catalog');
  assert.match(guest.host.html, /Try example/);
  assert.doesNotMatch(guest.host.html, /Reservoir pore volume/);
  await guest.click('filter');
  assert.match(guest.host.html, /Reservoir pore volume/);
  await guest.click('demo');
  const field = (key) => guest.find('[data-value="' + key + '"]');
  guest.units('metric');
  assert.ok(Math.abs(+field('qo').value - 63.5949179712) < 1e-9);
  await guest.submit('.sm-run');
  const sent = guest.requests.at(-1);
  assert.equal(sent.sample, true);
  assert.equal(sent.version, samples[0].version);
  assert.deepEqual({ ...sent.values }, Object.fromEntries(inputs.map((i) => [i.key,i.default])));
  assert.match(guest.find('.sm-results').innerHTML, /Sm³\/d/);
  guest.units('field');
  assert.match(guest.find('.sm-results').innerHTML, /360 Mscf\/d/);
  field('qo').value = '275';
  guest.units('metric');
  guest.units('field');
  assert.equal(+field('qo').value, 275);
  const admin = await open(true);
  await admin.click('author');
  const editor = admin.find('textarea');
  const draft = JSON.parse(editor.value);
  assert.equal(draft.author, 'Author');
  assert.deepEqual(draft.sections, ['production']);
  draft.name = '<test>';
  editor.value = JSON.stringify(draft);
  await admin.submit('.sm-author');
  assert.match(admin.host.html, /&lt;test>/);
  assert.doesNotMatch(admin.host.html, /<test>/);
  await admin.click('install');
  const installed = admin.requests.find((r) => r.op === 'install');
  assert.equal(installed.digest, 'checked');
  assert.equal(installed.previous, '');
  assert.equal(installed.confirm, true);
  assert.equal(installed.source, editor.value);
  console.log('Module permissions, catalog, conversions, editor, review and installation requests passed.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
