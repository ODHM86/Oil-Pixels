'use strict';
window.SheetFiles = (() => {
  // Choose the most common separator in the first logical record, outside quotes.
  function parse(raw) {
    const s = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (!s) return [];
    const counts = { '\t': 0, ',': 0, ';': 0 };
    let quoted = false;
    for (const c of s.trimStart()) {
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === '\n') break;
      if (c in counts) counts[c]++;
    }
    const sep = counts['\t'] ? '\t' : counts[';'] > counts[','] ? ';' : ',';
    const rows = [];
    let row = [],
      value = '',
      done = false,
      cells = 0;
    quoted = false;
    for (let i = 0; i <= s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (i === s.length) throw Error('Check the closing quote in row ' + (rows.length + 1) + '.');
        if (c !== '"') value += c;
        else if (s[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          done = true;
        }
      } else if (c === sep || c === '\n' || i === s.length) {
        if (i === s.length && s[i - 1] === '\n') break;
        row.push(value);
        if (row.length > 256 || ++cells > 1000000)
          throw Error('Split the sheet into at most 256 columns and 1 million cells.');
        value = '';
        done = false;
        if (c !== sep) {
          rows.push(row);
          row = [];
          if (rows.length > 50001) throw Error('Open up to 50,000 data rows at a time.');
        }
      } else if (!value && c === '"' && !done) quoted = true;
      else if (done && c.trim())
        throw Error('Unexpected text after a quoted cell in row ' + (rows.length + 1) + '.');
      else if (!done) value += c;
    }
    return rows;
  }
  function excel(message) {
    return new Promise((resolve, reject) => {
      const worker = new Worker('assets/workbook.js?v=1.3.0');
      const finish = (error, result) => {
        worker.terminate();
        clearTimeout(timeout);
        if (error) reject(Error(error));
        else resolve(result);
      };
      const timeout = setTimeout(
        () => finish('Workbook timed out. Split large sheets or save as CSV.'),
        30000,
      );
      worker.onerror = () => finish('Could not open the workbook. Check its format or save as CSV.');
      worker.onmessage = ({ data }) => finish(data.error, data.result);
      worker.postMessage(message);
    });
  }
  async function read(file) {
    if (!file.size || file.size > 15 * 1024 * 1024) throw Error('Choose a nonempty file up to 15 MiB.');
    if (/\.xlsx?$/i.test(file.name)) return excel({ file });
    if (!/\.(?:csv|tsv|txt)$/i.test(file.name))
      throw Error('Choose an Excel workbook (.xlsx or .xls), CSV or TSV file.');
    const buf = await file.arrayBuffer(),
      bytes = new Uint8Array(buf);
    const encoding =
      bytes[0] === 255 && bytes[1] === 254
        ? 'utf-16le'
        : bytes[0] === 254 && bytes[1] === 255
          ? 'utf-16be'
          : 'utf-8';
    let text;
    try {
      text = new TextDecoder(encoding, { fatal: true }).decode(buf);
    } catch {
      throw Error('Save the file as UTF-8 CSV and try again.');
    }
    return [{ name: file.name, rows: parse(text) }];
  }
  async function download(name, rows, format = 'xlsx') {
    if (format === 'csv') {
      const [headers, ...data] = rows;
      return csv(
        name,
        data.map((v) => Object.fromEntries(headers.map((h, i) => [h, v[i]]))),
        headers,
      );
    }
    const result = await excel({ rows });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([result], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    );
    link.download = name + '.xlsx';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  }
  function template(kind, format = 'xlsx') {
    const name = db.wells[0]?.name || 'CR-101H';
    const rows =
      kind === 'logs'
        ? [
            ['Well', 'Depth (ft)', 'GR (API)', 'RHOB (g/cm3)', 'NPHI (v/v)', 'RT (ohm.m)'],
            [name, 5000, 65, 2.42, 0.16, 17],
            [name, 5000.5, 61, 2.38, 0.18, 18],
            [name, 5001, 54, 2.35, 0.21, 23],
          ]
        : [
            [
              'Well',
              'Date',
              'Qo (STB/d)',
              'Qg (Mscf/d)',
              'Qw (bbl/d)',
              'GOR (scf/STB)',
              'Wcut (%)',
              'Hours',
              'WHP (psia)',
              'Notes',
            ],
            [name, addDay(db.end, 1), 800, 720, 200, 900, 20, 24, 345, 'Example'],
            [name, addDay(db.end, 2), 810, 729, 190, 900, 19, 24, 340, 'Example'],
          ];
    return download('stratafield-' + kind + '-template', rows, format).catch(error);
  }
  return { parse, read, download, template };
})();
