import { formatCsv, parseCsv } from '../csv';

describe('parseCsv', () => {
  it('parses a plain header + one row', () => {
    expect(parseCsv('a,b,c\n1,2,3\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('handles CRLF line endings', () => {
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('handles UTF-8 BOM', () => {
    expect(parseCsv('﻿a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('handles quoted fields with embedded commas', () => {
    expect(parseCsv('a,b\n"x, y","z"\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'z'],
    ]);
  });

  it('handles "" escapes inside quotes', () => {
    expect(parseCsv('a,b\n"he said ""hi""","ok"\n')).toEqual([
      ['a', 'b'],
      ['he said "hi"', 'ok'],
    ]);
  });

  it('handles embedded newlines inside quotes', () => {
    expect(parseCsv('a,b\n"line1\nline2","ok"\n')).toEqual([
      ['a', 'b'],
      ['line1\nline2', 'ok'],
    ]);
  });

  it('keeps trailing empty cells from a trailing comma', () => {
    expect(parseCsv('a,b,c\n1,2,\n')[1]).toEqual(['1', '2', '']);
  });

  it('flushes the last row when EOF has no trailing newline', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('round-trips via formatCsv', () => {
    const rows = [
      ['a', 'b'],
      ['has "quotes"', 'has,comma'],
      ['multi\nline', ''],
    ];
    expect(parseCsv(formatCsv(rows))).toEqual(rows);
  });
});
