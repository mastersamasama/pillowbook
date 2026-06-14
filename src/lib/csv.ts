// Minimal RFC-4180-ish CSV reader/writer. Handles quoted fields, "" escapes,
// embedded newlines, embedded commas, and a leading UTF-8 BOM. The legacy
// Book-Catalogue Android export uses CRLF line endings, double-quoted fields
// for every cell, and `""` for inner quotes; this parser handles all three.

export function parseCsv(text: string): string[][] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const len = text.length;
  for (let i = 0; i < len; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
          continue;
        }
        inQuotes = false;
        continue;
      }
      field += c;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      continue;
    }
    if (c === ',') {
      row.push(field);
      field = '';
      continue;
    }
    if (c === '\r') continue;
    if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      continue;
    }
    field += c;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Serialise a single cell with mandatory double-quoting (matches the legacy export). */
function encodeCell(v: string): string {
  return '"' + v.replace(/"/g, '""') + '"';
}

export function formatCsv(rows: string[][]): string {
  return rows.map((r) => r.map(encodeCell).join(',')).join('\r\n');
}
