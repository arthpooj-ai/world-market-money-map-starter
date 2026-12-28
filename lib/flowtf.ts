import data from '@/data/flows_tf.json';

export type Fund = { status: string; name?: string; coverage?: string; etfiqAsOf?: string; daily: [string, number][]; span?: Record<string, number>; dailyFrom?: string | null; latest?: string | null; issuerExt?: string[]; monthly: [string, number][]; monthlyFrom?: string | null; aum?: number | null };
export const TF = data as unknown as { builtAtUtc: string; latestFlowDate: string; groups: { equity: Record<string, string[]>; sectors: Record<string, string[]>; bond: Record<string, string[]>; all?: Record<string, string[]> }; funds: Record<string, Fund> };

export const PERIODS = [
  { id: '1W', l: '1 week', days: 7, months: 0 }, { id: '1M', l: '1 month', days: 0, months: 1 }, { id: '3M', l: '3 months', days: 0, months: 3 },
  { id: '6M', l: '6 months', days: 0, months: 6 }, { id: '1Y', l: '1 year', days: 0, months: 12 }, { id: '3Y', l: '3 years', days: 0, months: 36 },
];
export type Period = typeof PERIODS[number];

export const EQ_LABELS: Record<string, string> = { us_large: 'US large cap (SPY, IVV)', us_tech: 'US tech / growth (QQQ, QQQM)', us_dow: 'US Dow / value (DIA)', dev_exus: 'Developed ex-US (EFA)', europe: 'Europe (EZU)', japan: 'Japan (EWJ)', uk: 'UK (EWU)', em: 'Emerging markets (EEM, IEMG)', china: 'China (MCHI, FXI, KWEB)', india: 'India (INDA)', korea: 'Korea (EWY)', taiwan: 'Taiwan (EWT)' };
export const SECT_LABELS: Record<string, string> = { XLK: 'Technology (XLK)', XLF: 'Financials (XLF)', XLE: 'Energy (XLE)', XLV: 'Health care (XLV)', XLI: 'Industrials (XLI)', XLY: 'Consumer discretionary (XLY)', XLP: 'Consumer staples (XLP)', XLU: 'Utilities (XLU)', XLB: 'Materials (XLB)', XLRE: 'Real estate (XLRE)', XLC: 'Communication services (XLC)' };
export const BD_LABELS: Record<string, string> = { cash: 'Cash / T-bills (BIL, SGOV, SHV)', short_tsy: 'Short Treasuries (SHY)', int_tsy: 'Intermediate Treasuries (IEF)', long_tsy: 'Long Treasuries (TLT)', agg: 'US aggregate (AGG)', ig: 'IG corporate (LQD)', hy: 'High yield (HYG, JNK)', tips: 'TIPS (TIP)', intl_em: 'International / EM bonds (EMB, IGOV)' };

export const ALL_LABELS: Record<string, string> = { us_eq: 'US equities (SPY, IVV, QQQ, QQQM, DIA)', intl_eq: 'International equities (developed ex-US, EM & countries)', us_tsy: 'US Treasuries (SHY, IEF, TLT)', us_credit: 'US corporate & aggregate bonds (AGG, LQD, HYG, JNK, TIP)', foreign_gov: 'Foreign government & EM bonds (IGOV, BWX, EMB)', cash: 'Cash / T-bill ETFs (BIL, SGOV, SHV)', cmdty_metals: 'Commodities: gold & silver (GLD, IAU, SLV)', cmdty_broad: 'Commodities: oil & broad (USO, DBC, PDBC, GSG)' };
const pad = (n: number) => String(n).padStart(2, '0');
export function shiftDate(d: string, p: Period) {
  const x = new Date(d + 'T12:00:00Z');
  if (p.days) x.setUTCDate(x.getUTCDate() - p.days); else { const day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() - p.months); x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate())); }
  return x.toISOString().slice(0, 10);
}
const nextMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${pad(mo + 1)}`; };
const ym = (d: string) => d.slice(0, 7);

export type FundWin = { t: string; flow: number | null; status: 'ok' | 'partial' | 'na'; basis: string; note: string; aum: number | null };

/** Net flow of one fund over (start, end]. Daily rows when the daily history reaches back to the start; otherwise monthly rows (whole months) plus the daily tail, flagged partial. */
export function fundWindow(t: string, p: Period, end: string): FundWin {
  const f = TF.funds[t]; const start = shiftDate(end, p);
  if (!f || f.status !== 'ok') return { t, flow: null, status: 'na', basis: '', note: 'no data', aum: null };
  const aum = f.aum ?? null;
  if (!f.daily.length) return { t, flow: null, status: 'na', basis: '', note: 'monthly data only (Vanguard); not comparable with the daily windows', aum };
  const daily = f.daily.filter(([d]) => d <= end);
  const latest = daily.length ? daily[daily.length - 1][0] : null;
  const tail = latest && latest < end ? `; latest published ${latest}, newer days pending` : '';
  if (f.dailyFrom && f.dailyFrom <= start) {
    const rows = daily.filter(([d]) => d > start);
    if (!rows.length) return { t, flow: null, status: 'na', basis: '', note: 'no daily rows in window', aum };
    const sum = rows.reduce((a, [, v]) => a + v, 0);
    const spanning = rows.filter(([d]) => f.span?.[d]).length;
    return { t, flow: sum, status: tail ? 'partial' : 'ok', basis: 'daily', note: (tail ? tail.slice(2) : '') + (spanning ? `${tail ? '; ' : ''}${spanning} row(s) cover more than one session` : ''), aum };
  }
  // monthly path
  const monthly = new Map(f.monthly);
  if (!f.monthlyFrom || f.monthlyFrom > ym(start)) return { t, flow: null, status: 'na', basis: '', note: 'history does not reach the start of this window', aum };
  let m = ym(start); const months: string[] = [];
  while (m < ym(end)) { months.push(m); m = nextMonth(m); }
  const miss = months.filter((x) => !monthly.has(x));
  if (miss.length) return { t, flow: null, status: 'na', basis: '', note: `monthly data missing for ${miss.join(', ')}`, aum };
  const msum = months.reduce((a, x) => a + (monthly.get(x) as number), 0);
  const dec = daily.filter(([d]) => ym(d) === ym(end)).reduce((a, [, v]) => a + v, 0);
  return { t, flow: msum + dec, status: 'partial', basis: 'monthly', note: `daily history starts ${f.dailyFrom}; uses whole months ${months[0]} to ${months[months.length - 1]} plus daily ${ym(end)}, so it includes days before ${start}${tail}`, aum };
}

export type BucketWin = { flow: number | null; status: 'ok' | 'partial' | 'na'; n: number; of: number; pct: number | null; funds: FundWin[]; note: string };
export function bucketWindow(tickers: string[], p: Period, end: string): BucketWin {
  const funds = tickers.map((t) => fundWindow(t, p, end));
  const counted = funds.filter((f) => f.flow != null);
  const usable = tickers.filter((t) => TF.funds[t]?.daily.length);
  if (!counted.length) return { flow: null, status: 'na', n: 0, of: usable.length, pct: null, funds, note: funds.map((f) => `${f.t}: ${f.note}`).join('; ') };
  const flow = counted.reduce((a, f) => a + (f.flow as number), 0);
  const partial = counted.length < usable.length || counted.some((f) => f.status === 'partial');
  const aumOk = counted.every((f) => f.aum);
  const aum = aumOk ? counted.reduce((a, f) => a + (f.aum as number), 0) : null;
  const notes = funds.filter((f) => f.status !== 'ok').map((f) => `${f.t}: ${f.status === 'na' ? 'not counted, ' : 'partial, '}${f.note}`);
  const skipped = tickers.filter((t) => !TF.funds[t]?.daily.length);
  return { flow, status: partial ? 'partial' : 'ok', n: counted.length, of: usable.length, pct: aum ? (flow / aum) * 100 : null, funds, note: [...notes, ...(skipped.length ? [`${skipped.join(', ')} excluded (monthly only)`] : [])].join('; ') };
}

export type Cls = 'Persistent inflow' | 'Persistent outflow' | 'Rotation in' | 'Rotation out' | 'Mixed' | 'Not enough data';
/** Rules-based read across timeframes. Short term = 1W, 1M, 3M; long term = 6M, 1Y, 3Y. */
export function classify(vals: (number | null)[]): { cls: Cls; why: string } {
  const known = vals.filter((v) => v != null).length;
  if (known < 4) return { cls: 'Not enough data', why: `${known} of 6 windows available` };
  const pos = vals.filter((v) => v != null && v > 0).length, neg = vals.filter((v) => v != null && v < 0).length;
  const sgn = (v: number | null) => (v == null ? 0 : Math.sign(v));
  const short = [sgn(vals[0]), sgn(vals[1]), sgn(vals[2])].reduce((a: number, b) => a + b, 0), long = [sgn(vals[3]), sgn(vals[4]), sgn(vals[5])].reduce((a: number, b) => a + b, 0);
  if (pos >= 4 && pos > neg && neg <= 1) return { cls: 'Persistent inflow', why: `inflow in ${pos} of ${known} windows` };
  if (neg >= 4 && neg > pos && pos <= 1) return { cls: 'Persistent outflow', why: `outflow in ${neg} of ${known} windows` };
  if (short > 0 && long < 0) return { cls: 'Rotation in', why: 'short-term (1W–3M) net inflow while long-term (6M–3Y) net outflow' };
  if (short < 0 && long > 0) return { cls: 'Rotation out', why: 'short-term (1W–3M) net outflow while long-term (6M–3Y) net inflow' };
  return { cls: 'Mixed', why: `inflow in ${pos}, outflow in ${neg} of ${known} windows` };
}
