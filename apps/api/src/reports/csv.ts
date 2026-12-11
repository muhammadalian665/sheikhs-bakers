/**
 * CSV for Excel and Google Sheets (AD-06).
 *
 * Cells starting with = + - @ (or a tab/CR) are prefixed with an apostrophe
 * so a spreadsheet never runs text a customer typed as a formula
 * (CSV/formula injection, OWASP).
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text: string;
  if (value instanceof Date) text = value.toISOString();
  else if (typeof value === 'string') text = value;
  else if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') text = String(value);
  else text = JSON.stringify(value);
  if (typeof value === 'string' && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  // Byte order mark so Excel opens UTF-8 (e.g. "×", Urdu names) correctly
  return '﻿' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Integer paisa as rupees with two decimals, e.g. 215000 → "2150.00". */
export function rupees(paisa: number): string {
  return (paisa / 100).toFixed(2);
}
