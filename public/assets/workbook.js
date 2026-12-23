'use strict';
// A same-origin worker keeps workbook parsing and writing off the UI thread.
importScripts('vendor/xlsx.full.min.js');
function textValue(cell, date1904) {
  if (!cell) return '';
  if (cell.t === 'e') return '#ERROR!';
  if (cell.v == null) return cell.f ? '#NO CACHED VALUE!' : '';
  if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
    const d = XLSX.SSF.parse_date_code(cell.v, { date1904 });
    if (d) return [d.y, String(d.m).padStart(2, '0'), String(d.d).padStart(2, '0')].join('-');
  }
  if (cell.t === 'n' && cell.z && /%/.test(cell.z.replace(/"[^"]*"|\\./g, '')))
    return String(Number((cell.v * 100).toPrecision(15))) + '%';
  if (cell.t === 'n' && /^0{2,}$/.test(cell.z)) return String(cell.v).padStart(cell.z.length, '0');
  return String(cell.v);
}
self.onmessage = async ({ data }) => {
  try {
    if (data.rows) {
      const wb = XLSX.utils.book_new(),
        sheet = XLSX.utils.aoa_to_sheet(data.rows);
      sheet['!cols'] = data.rows[0].map((h) => ({ wch: Math.max(15, String(h).length + 3) }));
      XLSX.utils.book_append_sheet(wb, sheet, 'StrataField');
      const result = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
      self.postMessage({ result }, [result]);
      return;
    }
    const book = XLSX.read(await data.file.arrayBuffer(), {
      type: 'array',
      cellNF: true,
      cellHTML: false,
      cellText: false,
      bookVBA: false,
      bookFiles: false,
      bookDeps: false,
      sheetRows: 50002,
    });
    const date1904 = !!book.Workbook?.WBProps?.date1904;
    const result = [];
    let cells = 0;
    for (const [i, name] of book.SheetNames.entries()) {
      if (book.Workbook?.Sheets?.[i]?.Hidden) continue;
      const sheet = book.Sheets[name];
      if (!sheet?.['!ref']) continue;
      const { s, e } = XLSX.utils.decode_range(sheet['!fullref'] || sheet['!ref']);
      cells += (e.r - s.r + 1) * (e.c - s.c + 1);
      if (e.c - s.c >= 256 || e.r >= 50001 || cells > 1000000)
        throw Error(
          'Split the workbook into up to 50,000 data rows per sheet, 256 columns and 1 million cells in total.',
        );
      const rows = [];
      for (let r = s.r; r <= e.r; r++) {
        const row = [];
        for (let c = s.c; c <= e.c; c++)
          row.push(textValue(sheet[XLSX.utils.encode_cell({ r, c })], date1904));
        rows.push(row);
      }
      result.push({ name, rows });
    }
    if (!result.length) throw Error('No visible sheets containing data.');
    self.postMessage({ result });
  } catch (e) {
    self.postMessage({ error: e.message || 'Unreadable workbook. Save an unencrypted copy.' });
  }
};
