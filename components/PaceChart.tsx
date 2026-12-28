'use client';
import { useState } from 'react';
import { TF, PERIODS, EQ_LABELS, SECT_LABELS, BD_LABELS, ALL_LABELS } from '@/lib/flowtf';
import { marketRows } from './FlowsTfTab';
import Info from './Info';

type Market = 'all' | 'equity' | 'sectors' | 'bond';
const ORDER = ['3Y', '1Y', '6M', '3M', '1M', '1W'];
const MONTHS: Record<string, number> = { '3Y': 36, '1Y': 12, '6M': 6, '3M': 3, '1M': 1, '1W': 1 / 4.33 };
const COLORS = ['#1d4ed8', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2', '#be185d', '#4d7c0f'];
const SHORT: Record<string, string> = {
  us_large: 'US large cap', us_tech: 'US tech / growth', us_dow: 'US Dow / value', dev_exus: 'Developed ex-US', europe: 'Europe', japan: 'Japan', uk: 'UK', em: 'Emerging markets', china: 'China', india: 'India', korea: 'Korea', taiwan: 'Taiwan',
  XLK: 'Technology (XLK)', XLF: 'Financials (XLF)', XLE: 'Energy (XLE)', XLV: 'Health care (XLV)', XLI: 'Industrials (XLI)', XLY: 'Discretionary (XLY)', XLP: 'Staples (XLP)', XLU: 'Utilities (XLU)', XLB: 'Materials (XLB)', XLRE: 'Real estate (XLRE)', XLC: 'Comm. services (XLC)',
  cash: 'Cash / T-bills', short_tsy: 'Short Treasuries', int_tsy: 'Interm. Treasuries', long_tsy: 'Long Treasuries', agg: 'US aggregate', ig: 'IG corporate', hy: 'High yield', tips: 'TIPS', intl_em: 'Intl / EM bonds',
  us_eq: 'US equities', intl_eq: 'International equities', us_tsy: 'US Treasuries', us_credit: 'US corporate & aggregate', foreign_gov: 'Foreign govt & EM bonds', cmdty_metals: 'Gold & silver', cmdty_broad: 'Oil & broad commodities',
};
void EQ_LABELS; void ALL_LABELS; void SECT_LABELS; void BD_LABELS;
export const PACE_TIP = 'Monthly pace ($B/mo) = window net flow ÷ months in the window: 3Y ÷ 36, 1Y ÷ 12, 6M ÷ 6, 3M ÷ 3, 1M ÷ 1, 1W × 4.33 (a week is about 1/4.33 of a month). % of AUM / month = window net flow ÷ current bucket assets (Yahoo Finance) ÷ months in the window. This puts a 3-year total and a 1-week total on the same per-month scale so they can be compared. Shown: the 6 buckets with the largest average absolute monthly pace across the six windows.';
export type PaceStatus = 'Accelerating in' | 'Slowing' | 'Reversing out' | 'Reversing in' | 'Outflows easing' | 'Outflows deepening' | 'Not enough data';
/** Recent pace = average of 1M and 1W monthly pace; longer pace = average of 6M and 1Y monthly pace. */
export function paceStatus(p: Record<string, number | null>): { s: PaceStatus; why: string } {
  const avg = (ids: string[]) => { const v = ids.map((i) => p[i]).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const r = avg(['1M', '1W']), l = avg(['6M', '1Y']);
  if (r == null || l == null) return { s: 'Not enough data', why: 'recent or longer pace missing' };
  if (l >= 0 && r >= 0) return r >= l ? { s: 'Accelerating in', why: 'recent inflow pace at or above the longer-term pace' } : { s: 'Slowing', why: 'still inflow, but recent pace below the longer-term pace' };
  if (l >= 0 && r < 0) return { s: 'Reversing out', why: 'longer-term inflow, recent outflow' };
  if (l < 0 && r >= 0) return { s: 'Reversing in', why: 'longer-term outflow, recent inflow' };
  return Math.abs(r) < Math.abs(l) ? { s: 'Outflows easing', why: 'still outflow, but at a slower pace than before' } : { s: 'Outflows deepening', why: 'outflow at a faster pace than before' };
}
const PILL: Record<PaceStatus, { bg: string; fg: string }> = {
  'Accelerating in': { bg: '#dcfce7', fg: '#166534' }, 'Slowing': { bg: '#fef9c3', fg: '#854d0e' }, 'Reversing out': { bg: '#fee2e2', fg: '#991b1b' }, 'Reversing in': { bg: '#dbeafe', fg: '#1e40af' },
  'Outflows easing': { bg: '#ffedd5', fg: '#9a3412' }, 'Outflows deepening': { bg: '#fecaca', fg: '#7f1d1d' }, 'Not enough data': { bg: '#f1f5f9', fg: '#475569' },
};

export function PaceBlock({ m, title }: { m: Market; title: string }) {
  const [mode, setMode] = useState<'usd' | 'pct'>('usd');
  const rows = marketRows(m, TF.latestFlowDate);
  const wi = (id: string) => PERIODS.findIndex((p) => p.id === id);
  const data = rows.map((r) => {
    const usd: Record<string, number | null> = {}, pct: Record<string, number | null> = {}, part: Record<string, boolean> = {};
    for (const id of ORDER) { const w = r.wins[wi(id)]; usd[id] = w.flow == null ? null : w.flow / 1e9 / MONTHS[id]; pct[id] = w.pct == null ? null : w.pct / MONTHS[id]; part[id] = w.status === 'partial'; }
    const vals = ORDER.map((id) => usd[id]).filter((x): x is number => x != null);
    const score = vals.length ? vals.reduce((a, b) => a + Math.abs(b), 0) / vals.length : -1;
    return { id: r.id, label: SHORT[r.id] ?? r.label, usd, pct, part, score, st: paceStatus(usd) };
  });
  const top = [...data].sort((a, b) => b.score - a.score).slice(0, m === 'all' ? 8 : 6).map((d, i) => ({ ...d, color: COLORS[i] }));
  const val = (d: typeof top[number], id: string) => (mode === 'usd' ? d.usd[id] : d.pct[id]);
  const all = top.flatMap((d) => ORDER.map((id) => val(d, id))).filter((x): x is number => x != null);
  const mx = Math.max(...all, 0), mn = Math.min(...all, 0);
  const W = 980, H = 380, L = 70, R = 170, Tp = 24, Bt = 40;
  const span = mx - mn || 1;
  const X = (i: number) => L + (i * (W - L - R)) / (ORDER.length - 1);
  const Y = (v: number) => Tp + ((mx - v) / span) * (H - Tp - Bt);
  const ticks = Array.from({ length: 5 }, (_, i) => mn + (span * i) / 4);
  const fmtV = (v: number) => mode === 'usd' ? `${v > 0 ? '+' : v < 0 ? '−' : ''}$${Math.abs(v) >= 10 ? Math.abs(v).toFixed(0) : Math.abs(v).toFixed(1)}B` : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%`;
  return (
    <div className="pace-block">
      <div className="head-row" style={{ marginBottom: 4 }}>
        <h4 style={{ margin: 0 }}>{title} <Info title="Monthly flow pace" text={PACE_TIP} /></h4>
        <div className="seg small"><button className={mode === 'usd' ? 'on' : ''} onClick={() => setMode('usd')}>Monthly pace ($B/mo)</button><button className={mode === 'pct' ? 'on' : ''} onClick={() => setMode('pct')}>% of AUM / month</button></div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label={`${title} monthly flow pace`}>
        {ticks.map((t, i) => <g key={i}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke="#e5e7eb" /><text x={L - 8} y={Y(t)} dy="0.35em" textAnchor="end" fontSize={11} fill="#475569">{fmtV(t)}</text></g>)}
        {mn < 0 && mx > 0 && <line x1={L} x2={W - R} y1={Y(0)} y2={Y(0)} stroke="#64748b" strokeWidth={1.4} />}
        {ORDER.map((id, i) => <text key={id} x={X(i)} y={H - 16} textAnchor="middle" fontSize={13} fontWeight={700} fill="#0f172a">{id}</text>)}
        {top.map((d) => { const pts = ORDER.map((id, i) => ({ i, v: val(d, id) })).filter((p) => p.v != null) as { i: number; v: number }[]; return (
          <g key={d.id}><polyline points={pts.map((p) => `${X(p.i)},${Y(p.v)}`).join(' ')} fill="none" stroke={d.color} strokeWidth={2.4} />
            {pts.map((p) => <circle key={p.i} cx={X(p.i)} cy={Y(p.v)} r={4} fill={d.color}><title>{`${d.label} ${ORDER[p.i]}: ${fmtV(p.v)}${mode === 'usd' ? '/mo' : ' of AUM/mo'}${d.part[ORDER[p.i]] ? ' (partial)' : ''}`}</title></circle>)}</g>); })}
      </svg>
      <div className="pace-legend" aria-label="Legend">{top.map((d) => <span key={d.id}><i style={{ background: d.color }} />{d.label}</span>)}<span className="muted">{mode === 'usd' ? '$B per month' : '% of AUM per month'} · above 0 = net inflow, below 0 = net outflow</span></div>
      <div className="tbl-scroll"><table className="tbl pace-tbl"><thead><tr><th>Bucket</th>{ORDER.map((id) => <th key={id}>{id}</th>)}<th>Status <Info title="Status rules" text="Recent pace = average of the 1M and 1W monthly pace. Longer pace = average of the 6M and 1Y monthly pace. Accelerating in: both inflow, recent ≥ longer. Slowing: both inflow, recent < longer. Reversing out: longer inflow, recent outflow. Reversing in: longer outflow, recent inflow. Outflows easing / deepening: both outflow, recent smaller / larger than longer. Our rule of thumb, not a forecast." /></th></tr></thead><tbody>
        {[...data].sort((a, b) => b.score - a.score).map((d) => <tr key={d.id}><td>{d.label}</td>{ORDER.map((id) => { const v = mode === 'usd' ? d.usd[id] : d.pct[id]; return <td key={id} style={{ color: v == null ? '#64748b' : v > 0 ? '#15803d' : v < 0 ? '#b91c1c' : undefined }}>{v == null ? 'n/a' : fmtV(v)}{v != null && d.part[id] ? '*' : ''}</td>; })}
          <td><span className="pace-pill" style={{ background: PILL[d.st.s].bg, color: PILL[d.st.s].fg }} title={d.st.why}>{d.st.s}</span></td></tr>)}
      </tbody></table></div>
    </div>
  );
}

export default function PaceSection({ compact }: { compact?: boolean }) {
  const [m, setM] = useState<Market>('equity');
  return (
    <div className="card" id="pace" style={{ marginTop: 18 }}>
      <div className="head-row">
        <div>
          <h3 style={{ margin: 0 }}>Trend at a glance: monthly flow pace (3Y → 1Y → 6M → 3M → 1M → 1W) <Info title="Why per month?" text={PACE_TIP} /></h3>
          <p className="muted small" style={{ margin: '4px 0 0' }}>Every window is converted to a per-month pace, so the long-term and short-term flows can be compared on one scale. Read left to right to see whether money is speeding up, slowing or reversing. * = partial window.</p>
        </div>
        {compact && <div className="seg small">{(['equity', 'sectors', 'bond'] as Market[]).map((k) => <button key={k} className={m === k ? 'on' : ''} onClick={() => setM(k)}>{k === 'equity' ? 'Equity' : k === 'sectors' ? 'US sectors' : 'Bonds'}</button>)}</div>}
      </div>
      {compact ? <PaceBlock m={m} title={m === 'equity' ? 'Equity buckets' : m === 'sectors' ? 'US sector buckets' : 'Bond buckets'} /> : (<>
        <PaceBlock m="all" title="All assets (cross-market)" />
        <PaceBlock m="equity" title="Equity buckets" />
        <PaceBlock m="sectors" title="US sector buckets" />
        <PaceBlock m="bond" title="Bond buckets" />
      </>)}
    </div>
  );
}
