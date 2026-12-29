import india from '@/data/india.json';
import trend from '@/data/india_trend.json';

export const INDIA = india as any;
export const INDIA_TREND = trend as any;

export const PERIODS = ['1W', '1M', '3M', '6M', '1Y', '3Y'] as const;
export type PeriodId = typeof PERIODS[number];

export function fmtCr(v: number | null | undefined, usd = false, fx?: number | null, signed = true) {
  if (v == null || !Number.isFinite(v)) return 'n/a';
  let x = v;
  let prefix = '₹';
  let suffix = ' Cr';
  if (usd) {
    if (!fx) return 'n/a';
    x = (v * 1e7) / fx; // crore INR -> USD
    prefix = '$';
    suffix = '';
    const a = Math.abs(x);
    const sg = !signed ? (x < 0 ? '−' : '') : x > 0 ? '+' : x < 0 ? '−' : '';
    if (a >= 1e9) return `${sg}${prefix}${(a / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `${sg}${prefix}${(a / 1e6).toFixed(1)}M`;
    return `${sg}${prefix}${a.toFixed(0)}`;
  }
  const a = Math.abs(x);
  const sg = !signed ? (x < 0 ? '−' : '') : x > 0 ? '+' : x < 0 ? '−' : '';
  if (a >= 1e5) return `${sg}${prefix}${(a / 1e5).toFixed(2)} lakh Cr`;
  return `${sg}${prefix}${a.toLocaleString('en-IN', { maximumFractionDigits: 0 })}${suffix}`;
}
export const fmtCrAbs = (v: number | null | undefined, usd = false, fx?: number | null) => fmtCr(v, usd, fx, false);

export function fmtLevel(v: number | null | undefined, d = 2) {
  if (v == null || !Number.isFinite(v)) return 'n/a';
  return v.toLocaleString('en-IN', { maximumFractionDigits: d });
}

export function catNet(month: any, names: string[]) {
  const want = names.map((x) => x.toLowerCase());
  let s = 0, n = 0;
  for (const c of month?.categories ?? []) {
    if (want.includes(String(c.name || '').toLowerCase()) && c.net != null) { s += c.net; n++; }
  }
  return n ? s : null;
}

export function amfiWindow(months: any[], names: string[], n: number) {
  if (!months?.length) return { flow: null as number | null, status: 'na', note: 'AMFI monthly file pending' };
  if (n === 0) return { flow: null, status: 'na', note: 'AMFI category flows are monthly; 1W is n/a' };
  if (months.length < n) return { flow: null, status: 'na', note: `only ${months.length} published AMFI months` };
  const win = months.slice(-n);
  const vals = win.map((m) => catNet(m, names));
  if (vals.some((v) => v == null)) return { flow: null, status: 'na', note: 'category missing' };
  return { flow: (vals as number[]).reduce((a, b) => a + b, 0), status: 'ok', note: `${win[0].month} → ${win[win.length - 1].month}` };
}

export const ALL_BUCKETS = [
  { id: 'large', label: 'Large Cap funds', names: ['Large Cap Fund'], color: '#1d4ed8' },
  { id: 'mid', label: 'Mid Cap funds', names: ['Mid Cap Fund'], color: '#0e7490' },
  { id: 'small', label: 'Small Cap funds', names: ['Small Cap Fund'], color: '#7c3aed' },
  { id: 'gilt', label: 'G-Secs / Gilt funds', names: ['Gilt Fund', '10-year Constant Maturity Gilt Fund'], color: '#0369a1' },
  { id: 'corp', label: 'Corporate debt funds', names: ['Corporate Bond Fund'], color: '#b45309' },
  { id: 'liquid', label: 'Liquid / Overnight cash', names: ['Liquid Fund', 'Overnight Fund'], color: '#0f766e' },
  { id: 'gold', label: 'Gold ETFs (AMFI)', names: ['Gold ETF'], color: '#ca8a04' },
  { id: 'silver', label: 'Silver ETFs (AMFI)', names: ['Silver ETF'], color: '#64748b' },
];

export function monthsFor(pid: PeriodId) {
  return { '1W': 0, '1M': 1, '3M': 3, '6M': 6, '1Y': 12, '3Y': 36 }[pid];
}

export function classify(vals: (number | null)[]) {
  const known = vals.filter((v) => v != null) as number[];
  const pos = known.filter((v) => v > 0).length, neg = known.filter((v) => v < 0).length;
  if (known.length < 3) return { cls: 'Not enough data', why: `${known.length} windows available` };
  if (pos >= 3 && neg <= 1) return { cls: 'Persistent inflow', why: `inflow in ${pos} of ${known.length} windows` };
  if (neg >= 3 && pos <= 1) return { cls: 'Persistent outflow', why: `outflow in ${neg} of ${known.length} windows` };
  const short = Math.sign(vals[0] ?? 0) + Math.sign(vals[1] ?? 0);
  const long = Math.sign(vals[3] ?? 0) + Math.sign(vals[4] ?? 0);
  if (short > 0 && long < 0) return { cls: 'Rotation in', why: 'recent inflow after longer-term outflow' };
  if (short < 0 && long > 0) return { cls: 'Rotation out', why: 'recent outflow after longer-term inflow' };
  return { cls: 'Mixed', why: `inflow in ${pos}, outflow in ${neg} of ${known.length} windows` };
}
