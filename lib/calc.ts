import type { Series, FundFlow } from './data';

export const day = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);
export function points(s?: Series) {
  if (!s || !s.ok) return [] as { d: string; c: number; v: number | null }[];
  const out: { d: string; c: number; v: number | null }[] = [];
  s.t.forEach((t, i) => { const c = s.c[i]; if (c != null && isFinite(c)) out.push({ d: day(t), c, v: s.v?.[i] ?? null }); });
  // de-dup same date (keep last)
  const m = new Map<string, { d: string; c: number; v: number | null }>(); out.forEach((p) => m.set(p.d, p));
  const arr = Array.from(m.values());
  // drop a placeholder bar for a session that has not traded yet (same close as the day before, no volume)
  if (arr.length > 1) { const a = arr[arr.length - 1], b = arr[arr.length - 2]; if (a.c === b.c && !a.v) arr.pop(); }
  return arr;
}
export function closeOn(s: Series | undefined, d: string) {
  const p = points(s).filter((x) => x.d <= d); return p.length ? p[p.length - 1] : undefined;
}
export function lastPt(s?: Series) { const p = points(s); return p.length ? p[p.length - 1] : undefined; }
export function pct(a?: number, b?: number) { return a != null && b != null && b !== 0 ? (a / b - 1) * 100 : null; }
export function chg(s: Series | undefined, from: string, to: string) {
  const a = closeOn(s, to), b = closeOn(s, from); return a && b ? pct(a.c, b.c) : null;
}
export function flowSum(f: FundFlow | undefined, from: string, to: string) {
  if (!f || !f.ok || f.coverage !== 'daily') return null;
  let s = 0, n = 0; for (const x of f.daily) if (x.d > from && x.d <= to && x.flow != null) { s += x.flow; n++; }
  // No published days in the window is missing data, not a $0 flow.
  return n ? s : null;
}
/** Trading days in (from, to], from the S&P 500 / Nasdaq price calendar. */
export function tradingDays(P: Record<string, Series>, from: string, to: string) {
  const cal = points(P['^GSPC']).length ? points(P['^GSPC']) : points(P['QQQ']);
  return cal.filter((x) => x.d > from && x.d <= to).map((x) => x.d);
}
/** Strict window flow: the sum is only returned when every expected trading day is published. Otherwise value is null
 *  (never $0) and `have`/`missing` say what is and is not published. */
export function flowWindow(f: FundFlow | undefined, days: string[]) {
  const by = new Map<string, number>();
  if (f && f.ok) for (const x of f.daily) if (x.flow != null) by.set(x.d, x.flow);
  const have = days.filter((d) => by.has(d)); const missing = days.filter((d) => !by.has(d));
  const partial = have.reduce((s, d) => s + (by.get(d) as number), 0);
  return { value: days.length && !missing.length ? partial : null, have, missing, partial: have.length ? partial : null, byDay: by };
}
/** Sum only known values. Returns null when nothing was measured (do not treat as $0). */
export function sumKnown(vals: Array<number | null | undefined>): { sum: number; n: number; of: number } | null {
  const known = vals.filter((x): x is number => x != null && Number.isFinite(x));
  if (!known.length) return null;
  return { sum: known.reduce((a, b) => a + b, 0), n: known.length, of: vals.length };
}
/** Trading days in (from, to] that are after the latest published ETF-flow date. */
export function pendingFlowDays(price: Series | undefined, from: string, to: string, flowAsOf?: string | null) {
  if (!flowAsOf) return points(price).filter((x) => x.d > from && x.d <= to).map((x) => x.d);
  return points(price).filter((x) => x.d > from && x.d <= to && x.d > flowAsOf).map((x) => x.d);
}
export function publishedFlowDays(price: Series | undefined, from: string, to: string, flowAsOf?: string | null) {
  return points(price).filter((x) => x.d > from && x.d <= to && (!flowAsOf || x.d <= flowAsOf)).map((x) => x.d);
}
export function avgVolRatio(s: Series | undefined, from: string, to: string) {
  const p = points(s); const win = p.filter((x) => x.d > from && x.d <= to && x.v); const prior = p.filter((x) => x.d <= from && x.v).slice(-20);
  if (!win.length || !prior.length) return null;
  const a = win.reduce((q, x) => q + (x.v as number), 0) / win.length; const b = prior.reduce((q, x) => q + (x.v as number), 0) / prior.length;
  return a / b;
}
/** Find weekly windows (last trading day of each week) from a daily series */
export function weeks(s?: Series) {
  const p = points(s); const byWeek = new Map<string, { d: string; c: number }>();
  for (const x of p) { const dt = new Date(x.d + 'T00:00:00Z'); const mon = new Date(dt); mon.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7)); byWeek.set(mon.toISOString().slice(0, 10), x); }
  const arr = Array.from(byWeek.entries()).map(([mon, x]) => ({ mon, end: x.d, c: x.c }));
  return arr.map((w, i) => ({ ...w, start: i ? arr[i - 1].end : null, ret: i ? pct(w.c, arr[i - 1].c) : null }));
}
export function fmtUsd(m: number) { // input in USD millions
  if (Math.abs(m) >= 1e6) return `$${(m / 1e6).toFixed(2)}T`;
  if (Math.abs(m) >= 1e3) return `$${(m / 1e3).toFixed(0)}B`;
  return `$${m.toFixed(0)}M`;
}
export function fmtFlow(x: number | null) { // raw USD
  if (x == null) return 'n/a'; const a = Math.abs(x); const sg = x > 0 ? '+' : x < 0 ? '−' : '';
  if (a >= 1e9) return `${sg}$${(a / 1e9).toFixed(2)}B`; if (a >= 1e6) return `${sg}$${(a / 1e6).toFixed(0)}M`; return a === 0 ? '$0' : `${sg}$${(a / 1e3).toFixed(0)}K`;
}
export function fmtPct(x: number | null, dp = 1) { return x == null ? 'n/a' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(dp)}%`; }
export function fmtDate(d?: string | null) {
  if (!d) return 'n/a'; const dt = new Date(d + 'T12:00:00Z'); return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
export function fmtIST(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) + ' IST';
}
