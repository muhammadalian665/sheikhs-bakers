import { csvCell, rupees, toCsv } from './csv.js';

describe('CSV export helpers (AD-06)', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Johar Town, Lahore')).toBe('"Johar Town, Lahore"');
    expect(csvCell('2 lb "special"')).toBe('"2 lb ""special"""');
    expect(csvCell('line one\nline two')).toBe('"line one\nline two"');
  });

  it('neutralises text that a spreadsheet would run as a formula', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell('+923001234567')).toBe("'+923001234567");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('leaves numbers alone, including negatives', () => {
    expect(csvCell(-150)).toBe('-150');
    expect(csvCell(0)).toBe('0');
  });

  it('writes rupees with two decimals from paisa', () => {
    expect(rupees(215000)).toBe('2150.00');
    expect(rupees(1999)).toBe('19.99');
  });

  it('starts with a byte order mark and uses CRLF line endings', () => {
    const csv = toCsv(['a', 'b'], [[1, 'x']]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿a,b\r\n1,x\r\n');
  });
});
