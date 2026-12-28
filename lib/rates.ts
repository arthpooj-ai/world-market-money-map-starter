import type { YieldRow } from './data';
export const KEYS: { k: keyof YieldRow; l: string }[] = [
  { k: 'm3', l: '3M' }, { k: 'y1', l: '1Y' }, { k: 'y2', l: '2Y' }, { k: 'y5', l: '5Y' }, { k: 'y7', l: '7Y' }, { k: 'y10', l: '10Y' }, { k: 'y20', l: '20Y' }, { k: 'y30', l: '30Y' },
];
/** Latest yield row on or before a date. */
export function rowOn(rows: YieldRow[], d: string) { for (let i = rows.length - 1; i >= 0; i--) if (rows[i].d <= d) return rows[i]; return undefined; }
/** Latest row strictly before a date. */
export function rowBefore(rows: YieldRow[], d: string) { for (let i = rows.length - 1; i >= 0; i--) if (rows[i].d < d) return rows[i]; return undefined; }
export const bpOf = (a?: number | null, b?: number | null) => (a != null && b != null ? Math.round((a - b) * 100) : null);
/** Difference of two values that are already in bp. */
export const dbp = (a?: number | null, b?: number | null) => (a != null && b != null ? a - b : null);
export const s2s10 = (r?: YieldRow) => (r ? bpOf(r.y10, r.y2) : null);
export const s3m10 = (r?: YieldRow) => (r ? bpOf(r.y10, r.m3) : null);
export function fmtBp(x: number | null, plus = true) { return x == null ? 'n/a' : `${x > 0 && plus ? '+' : x < 0 ? '−' : ''}${Math.abs(x)} bp`; }
/** Describe a move in the 2Y and 10Y yields (bp). Flattening: 10Y−2Y falls. Bull = long yields fall; bear = yields rise. */
export function classify(d2: number | null, d10: number | null): { label: string; text: string } {
  if (d2 == null || d10 == null) return { label: 'not measured', text: 'Not enough data to describe the curve move.' };
  const ds = d10 - d2;
  if (Math.abs(ds) < 2) return { label: 'parallel move', text: `Short and long yields moved about the same (2Y ${fmtBp(d2)}, 10Y ${fmtBp(d10)}), so the 2s/10s gap barely changed.` };
  if (ds < 0) {
    const bull = d10 < 0;
    return { label: bull ? 'bull flattening' : 'bear flattening', text: bull
      ? `Long yields fell more than short ones (10Y ${fmtBp(d10)} vs 2Y ${fmtBp(d2)}), so the curve flattened as bond buyers favoured longer maturities.`
      : `Short yields rose more than long ones (2Y ${fmtBp(d2)} vs 10Y ${fmtBp(d10)}), so the curve flattened: markets priced tighter policy.` };
  }
  const bear = d10 > 0;
  return { label: bear ? 'bear steepening' : 'bull steepening', text: bear
    ? `Long yields rose more than short ones (10Y ${fmtBp(d10)} vs 2Y ${fmtBp(d2)}), so the curve steepened.`
    : `Short yields fell more than long ones (2Y ${fmtBp(d2)} vs 10Y ${fmtBp(d10)}), so the curve steepened as markets priced easier policy.` };
}
