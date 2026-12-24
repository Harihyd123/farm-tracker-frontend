import { UNASSIGNED } from './constants';

export function money(n: number): string {
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function days(n: number): string {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 1 });
}

export function today(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function thisMonth(): string {
  return today().slice(0, 7);
}

/** First and last date of a 'YYYY-MM' month. */
export function monthRange(ym: string): [string, string] {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return [`${ym}-01`, `${ym}-${String(last).padStart(2, '0')}`];
}

export function yearRange(year: number): [string, string] {
  return [`${year}-01-01`, `${year}-12-31`];
}

export function shortDate(d: string): string {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** A full timestamp (e.g. last login) in short local form. */
export function dateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function label(v: string | null | undefined): string {
  return v || UNASSIGNED;
}

export function sum<T>(rows: T[], pick: (r: T) => number): number {
  return rows.reduce((s, r) => s + pick(r), 0);
}
