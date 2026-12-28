'use client';
import { useMemo, useState } from 'react';
import type { AllData } from '@/lib/data';
import { fmtDate } from '@/lib/calc';
import Info from './Info';
import { SeriesChart, LegendDots } from './YieldCharts';

type Pt = [string, number];
const EQ: [string, string][] = [['SPY', 'S&P 500 (SPY)'], ['QQQ', 'Nasdaq-100 (QQQ)'], ['DIA', 'Dow Jones Industrial Average (DIA)'], ['EFA', 'Developed markets ex-US, EAFE (EFA)'], ['EEM', 'Emerging markets (EEM)'], ['MCHI', 'China (MCHI)'], ['INDA', 'India (INDA)'], ['EWJ', 'Japan (EWJ)'], ['EWU', 'United Kingdom (EWU)'], ['EZU', 'Eurozone (EZU)'], ['EWY', 'South Korea (EWY)']];
const BD: [string, string][] = [['AGG', 'US aggregate bond market (AGG)'], ['SHY', 'Short Treasuries, 1-3 yr (SHY)'], ['IEF', 'Intermediate Treasuries, 7-10 yr (IEF)'], ['TLT', 'Long Treasuries, 20+ yr (TLT)'], ['TIP', 'TIPS, inflation-protected (TIP)'], ['LQD', 'Investment-grade corporate (LQD)'], ['HYG', 'High-yield corporate (HYG)'], ['BNDX', 'International bonds, USD-hedged (BNDX)'], ['EMB', 'Emerging-market USD bonds (EMB)']];
const PERIODS = [{ id: '1W', l: '1 week', days: 7 }, { id: '1M', l: '1 month', months: 1 }, { id: '3M', l: '3 months', months: 3 }, { id: '6M', l: '6 months', months: 6 }, { id: '1Y', l: '1 year', months: 12 }, { id: '3Y', l: '3 years', months: 36 }] as { id: string; l: string; days?: number; months?: number }[];
const shift = (d: string, p: { days?: number; months?: number }) => { const x = new Date(d + 'T12:00:00Z'); if (p.days) x.setUTCDate(x.getUTCDate() - p.days); else x.setUTCMonth(x.getUTCMonth() - (p.months ?? 0)); return x.toISOString().slice(0, 10); };
/** Last observation on or before a date. */
const onOrBefore = <T extends { d: string }>(a: T[], d: string) => { let r: T | undefined; for (const x of a) { if (x.d <= d) r = x; else break; } return r; };
const pct = (a: number | null) => (a == null ? 'n/a' : `${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a).toFixed(1)}%`);
const bp = (a: number | null) => (a == null ? 'n/a' : `${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a)} bp`);
const cl = (v: number | null | undefined) => (v == null ? 'muted' : v < 0 ? 'neg' : v > 0 ? 'pos' : '');
const heat = (v: number | null, max: number) => { if (v == null) return { background: '#f1f5f9', color: '#64748b' }; const a = Math.min(1, Math.abs(v) / max) * 0.75 + 0.08; return { background: v >= 0 ? `rgba(22,163,74,${a})` : `rgba(220,38,38,${a})`, color: a > 0.5 ? '#fff' : '#0f172a' }; };

export default function ReturnsTab({ data }: { data: AllData }) {
  const R = data.returns as { asOf: string; yieldAsOf: string; series: Record<string, Pt[]>; yields: { d: string; y2: number | null; y10: number | null; y30: number | null }[] };
  const [pid, setPid] = useState('1M');
  const asOf = R.asOf;
  const ser = useMemo(() => Object.fromEntries(Object.entries(R.series).map(([t, a]) => [t, a.map(([d, v]) => ({ d, v }))])) as Record<string, { d: string; v: number }[]>, [R]);
  const ret = (t: string, p: typeof PERIODS[number]) => {
    const a = ser[t]; if (!a?.length) return { r: null as number | null, from: null as string | null };
    const end = onOrBefore(a, asOf); const start = shift(asOf, p);
    const base = onOrBefore(a, start);
    if (!end || !base || a[0].d > start) return { r: null, from: null };
    return { r: (end.v / base.v - 1) * 100, from: base.d };
  };
  const table = useMemo(() => [...EQ.map((e) => ({ t: e[0], l: e[1], g: 'Stocks' })), ...BD.map((e) => ({ t: e[0], l: e[1], g: 'Bonds' }))].map((f) => ({ ...f, vals: PERIODS.map((p) => ret(f.t, p)) })), [ser, asOf]);
  const yld = R.yields;
  const ychg = PERIODS.map((p) => {
    const end = onOrBefore(yld, asOf); const start = shift(asOf, p); const base = onOrBefore(yld, start);
    const d = (k: 'y2' | 'y10' | 'y30') => (end && base && end[k] != null && base[k] != null ? Math.round(((end[k] as number) - (base[k] as number)) * 100) : null);
    const sp = (r?: typeof end) => (r && r.y10 != null && r.y2 != null ? Math.round((r.y10 - r.y2) * 100) : null);
    const s1 = sp(base), s2 = sp(end);
    return { p, d2: d('y2'), d10: d('y10'), d30: d('y30'), spStart: s1, spEnd: s2, dsp: s1 != null && s2 != null ? s2 - s1 : null, from: base?.d ?? null };
  });
  const sel = PERIODS.find((p) => p.id === pid)!;
  const selIdx = PERIODS.indexOf(sel);
  const fromDate = table[0].vals[selIdx].from;

  const bars = table.map((f) => ({ ...f, r: f.vals[selIdx].r }));
  const known = bars.filter((b) => b.r != null) as (typeof bars[number] & { r: number })[];
  const maxAbs = Math.max(1, ...known.map((b) => Math.abs(b.r)));
  const avg = (g: string, i: number) => { const v = table.filter((f) => f.g === g).map((f) => f.vals[i].r).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  const line = (t: string) => { const a = ser[t] ?? []; const st = fromDate ?? shift(asOf, sel); const base = onOrBefore(a, st); return base ? a.filter((x) => x.d >= base.d && x.d <= asOf).map((x) => ({ d: x.d, v: (x.v / base.v) * 100 })) : []; };

  const take = PERIODS.map((p, i) => { const s = avg('Stocks', i), b = avg('Bonds', i); return { p, s, b, gap: s != null && b != null ? s - b : null }; });
  const spy = (i: number) => table.find((f) => f.t === 'SPY')!.vals[i].r, agg = (i: number) => table.find((f) => f.t === 'AGG')!.vals[i].r, tlt = (i: number) => table.find((f) => f.t === 'TLT')!.vals[i].r;

  return (
    <div className="tab-body">
      <div className="head-row">
        <div>
          <h2>Bonds vs stocks: returns <Info title="Total return" text="Returns use the adjusted close: dividends and coupons paid by the ETF are treated as reinvested, and splits are adjusted. So bond ETFs include their interest payments, not just price changes. Each period ends at the latest close and starts at the last trading day on or before the same date one week / month / ... earlier. If a fund has no data for the start date, the cell shows n/a, never 0." /></h2>
          <p className="muted">Total returns of stock and bond ETFs over 1 week to 3 years, as of the {fmtDate(asOf)} close. Source: Yahoo Finance adjusted closes (yfinance). Yields: US Treasury.</p>
        </div>
        <div className="seg" role="tablist" aria-label="Return period">{PERIODS.map((p) => <button key={p.id} className={pid === p.id ? 'on' : ''} onClick={() => setPid(p.id)}>{p.id}</button>)}</div>
      </div>

      <div className="kpi-strip">
        {take.map((x) => <div className="kpi" key={x.p.id}><span className="l">{x.p.l} <Info text={`Average total return of the 11 stock ETFs minus the average of the 9 bond ETFs, over ${x.p.l}. Positive = stocks did better.`} /></span>
          <span className={'k ' + cl(x.gap)}>{x.gap == null ? 'n/a' : `${x.gap > 0 ? '+' : x.gap < 0 ? '−' : ''}${Math.abs(x.gap).toFixed(1)} pp`}</span>
          <span className="small muted">stocks {pct(x.s)} · bonds {pct(x.b)}</span></div>)}
      </div>

      <div className="cards2">
        <div className="card">
          <h3>Returns over {sel.l}{fromDate ? ` (${fmtDate(fromDate)} → ${fmtDate(asOf)})` : ''} <Info text="Each bar is the total return of one ETF. Blue = stock ETFs, teal = bond ETFs. Bars to the left of zero are losses. Funds without data are left out rather than drawn as 0." /></h3>
          <div className="bars">
            {bars.map((b, i) => (
              <div key={b.t}>
                {(i === 0 || bars[i - 1].g !== b.g) && <div className="small muted" style={{ marginTop: 6 }}><b>{b.g}</b></div>}
                <div className="bar-row" style={{ gridTemplateColumns: '250px 1fr 80px' }}>
                  <span className="bar-l small">{b.l}</span>
                  <span className="bar-track" style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: 1, background: '#94a3b8' }} />
                    {b.r == null ? <span className="small muted" style={{ paddingLeft: 8 }}>n/a</span> : <span className="bar-fill" style={{ left: b.r >= 0 ? '50%' : `${50 - (Math.abs(b.r) / maxAbs) * 50}%`, width: `${Math.max(0.5, (Math.abs(b.r) / maxAbs) * 50)}%`, background: b.g === 'Stocks' ? '#1d4ed8' : '#0f766e' }} />}
                  </span>
                  <span className={'bar-v ' + cl(b.r)}>{pct(b.r)}</span>
                </div>
              </div>))}
          </div>
          <LegendDots items={[{ label: 'Stock ETFs', color: '#1d4ed8' }, { label: 'Bond ETFs', color: '#0f766e' }]} />
        </div>
        <div>
          <div className="card">
            <h3>Growth of $100 over {sel.l} <Info text="Value of $100 invested at the start of the selected period in SPY (S&P 500), AGG (US aggregate bonds) and TLT (long Treasuries), using adjusted closes so distributions are reinvested." /></h3>
            <SeriesChart from={fromDate ?? shift(asOf, sel)} unit="" decimals={1} lines={[{ name: 'SPY', color: '#1d4ed8', pts: line('SPY') }, { name: 'AGG', color: '#0f766e', pts: line('AGG') }, { name: 'TLT', color: '#7c3aed', pts: line('TLT') }]} />
            <LegendDots items={[{ label: 'SPY', color: '#1d4ed8' }, { label: 'AGG', color: '#0f766e' }, { label: 'TLT', color: '#7c3aed' }]} />
          </div>
          <div className="card" style={{ marginTop: 14 }}>
            <h3>Treasury yield change over each period <Info text="Change in the US Treasury par yield between the last observation on or before the period start and the latest close, in basis points (1 bp = 0.01 percentage point). Rising yields usually mean falling bond prices, most for long maturities. 2s/10s = 10Y minus 2Y." /></h3>
            <table className="tbl"><thead><tr><th>Period</th><th>2Y</th><th>10Y</th><th>30Y</th><th>2s/10s</th></tr></thead><tbody>
              {ychg.map((y) => <tr key={y.p.id}><td>{y.p.l}</td><td className={cl(y.d2)}>{bp(y.d2)}</td><td className={cl(y.d10)}>{bp(y.d10)}</td><td className={cl(y.d30)}>{bp(y.d30)}</td><td>{bp(y.dsp)}<span className="small muted"> ({y.spStart ?? 'n/a'} → {y.spEnd ?? 'n/a'})</span></td></tr>)}
            </tbody></table>
            <p className="small muted">Treasury data through {fmtDate(R.yieldAsOf)}.</p>
          </div>
        </div>
      </div>

      <div className="card">
        <h3>All funds × all periods (total return) <Info text="Green = gain, red = loss; darker = larger. The 3-year column shows the cumulative return and, in brackets, the annualised rate (the constant yearly return that compounds to the same result). Hover a fund name for what it holds." /></h3>
        <div className="tbl-scroll"><table className="tbl"><thead><tr><th>Fund</th>{PERIODS.map((p) => <th key={p.id}>{p.id}{p.id === '3Y' ? ' cumulative (annualised)' : ''}</th>)}</tr></thead><tbody>
          {table.map((f, i) => [(i === 0 || table[i - 1].g !== f.g) ? <tr key={f.g + 'h'}><td colSpan={7}><b>{f.g === 'Stocks' ? 'Stock ETFs' : 'Bond ETFs'}</b></td></tr> : null,
            <tr key={f.t}><td>{f.l} <Info text={`${f.l}. Total return from adjusted closes (distributions reinvested).`} /></td>
              {f.vals.map((v, j) => { const ann = j === 5 && v.r != null ? (Math.pow(1 + v.r / 100, 1 / 3) - 1) * 100 : null; return <td key={j} style={heat(v.r, j === 5 ? 60 : j >= 4 ? 40 : 15)}>{pct(v.r)}{j === 5 && v.r != null ? <span className="small"> ({pct(ann)}/yr)</span> : null}</td>; })}
            </tr>])}
        </tbody></table></div>
        <p className="small muted">Period start dates: {PERIODS.map((p, i) => `${p.id} from ${fmtDate(table[0].vals[i].from)}`).join(', ')}. As of {fmtDate(asOf)} close.</p>
      </div>

      <div className="card take">
        <h3>What this means</h3>
        {take.map((x, i) => <p key={x.p.id} className="small"><b>{x.p.l}:</b> {x.gap == null ? 'not enough data.' : <>stocks averaged {pct(x.s)}, bonds {pct(x.b)}; stocks {x.gap >= 0 ? 'beat' : 'trailed'} bonds by {Math.abs(x.gap).toFixed(1)} percentage points. SPY {pct(spy(i))}, AGG {pct(agg(i))}, TLT {pct(tlt(i))}; the 10-year yield changed {bp(ychg[i].d10)}.</>}</p>)}
        <p className="small muted">Past returns do not predict future returns. Analysis and education only, not financial advice.</p>
      </div>
    </div>
  );
}
