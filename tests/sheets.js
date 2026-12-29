'use strict';
// Run using Node 20+. Use the bundled parser for both BIFF8 and OOXML fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const base = path.resolve(__dirname, '../public/assets');
const XLSX = require(path.join(base, 'vendor/xlsx.full.min.js'));
const source = (f) => fs.readFileSync(path.join(base, f), 'utf8');
const browser = { window: {}, TextDecoder, Uint8Array };
vm.runInNewContext(source('sheets.js'), browser);
const { parse, read } = browser.window.SheetFiles;
const fixture = (content, name) => ({
  name,
  size: content.length,
  arrayBuffer: async () => content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength),
});
async function invoke(data) {
  let message;
  const self = {
    postMessage: (v) => {
      message = v;
    },
  };
  vm.runInNewContext(source('workbook.js'), { self, importScripts: () => {}, XLSX });
  await self.onmessage({ data });
  if (message.error) throw Error(message.error);
  return structuredClone(message.result);
}
async function test() {
  assert.equal(XLSX.version, '0.20.3');
  assert.deepEqual(structuredClone(parse('\ufeffWell;Notes\r\n"ABC,01";"Line 1\r\n""Line 2"""\r\n')), [
    ['Well', 'Notes'],
    ['ABC,01', 'Line 1\n"Line 2"'],
  ]);
  assert.deepEqual(structuredClone(parse('A\tB\tC\n1\t\t3')), [
    ['A', 'B', 'C'],
    ['1', '', '3'],
  ]);
  assert.throws(() => parse('a,b\n1,"2'), /closing quote/);
  assert.throws(() => parse('a,'.repeat(256)), /256 columns/);
  const file = fixture(Buffer.from('\ufeffWell,Date\nα,2026-12-22', 'utf16le'), 'readings.csv');
  assert.equal((await read(file))[0].rows[1][0], 'α');
  await assert.rejects(() => read({ ...file, size: 16 * 1024 * 1024 }), /15 MiB/);
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Well', 'Date', 'Wcut (%)'],
    [123, 45292, 0.175],
  ]);
  sheet.A2.z = '00000';
  sheet.B2.z = 'yyyy-mm-dd';
  sheet.C2.z = '0.0%';
  XLSX.utils.book_append_sheet(book, sheet, 'Oil');
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([
      ['GR', 'RHOB'],
      [87, 2.42],
    ]),
    'Log',
  );
  for (const type of ['xlsx', 'xls']) {
    const bytes = XLSX.write(book, { bookType: type, type: 'buffer' });
    const sheets = await invoke({ file: fixture(bytes, 'test.' + type) });
    assert.deepEqual(sheets[0].rows[1], ['00123', '2024-01-01', '17.5%']);
    assert.equal(sheets[1].name, 'Log');
    assert.deepEqual(sheets[1].rows[1], ['87', '2.42']);
  }
  const result = await invoke({
    rows: [
      ['Well', 'Qo'],
      ['=Example', 15],
    ],
  });
  const wb = XLSX.read(result, { type: 'array' });
  assert.equal(wb.Sheets['Oil Pixels'].A2.t, 's');
  assert.equal(wb.Sheets['Oil Pixels'].B2.v, 15);
  console.log('Passed Excel, CSV, date, percentage, Unicode and workbook export checks.');
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
