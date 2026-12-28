'use client';
import type { AllData } from '@/lib/data';
import { FLOW_ETFS } from '@/lib/config';
import { points, pct, fmtPct, flowSum, fmtFlow, fmtDate } from '@/lib/calc';
import Info from './Info';

const COLS = [{ k: '1D', n: 1 }, { k: '1W', n: 5 }, { k: '1M', n: 21 }, { k: '3M', n: 63 }, { k: 'YTD', n: -1 }, { k: '1Y', n: 251 }];
function ret(s: any, n: number) {
  const p = points(s); if (p.length < 2) return null; const last = p[p.length - 1];
  if (n === -1) { const y = last.d.slice(0, 4); const b = [...p].reverse().find((x) => x.d < `${y}-01-01`); return b ? pct(last.c, b.c) : null; }
  if (n >= 250) { const tgt = new Date(new Date(last.d + 'T00:00:00Z').getTime() - 365 * 864e5).toISOString().slice(0, 10);
    const b = [...p].reverse().find((x) => x.d <= tgt) ?? (p[0].d <= new Date(new Date(tgt + 'T00:00:00Z').getTime() + 7 * 864e5).toISOString().slice(0, 10) ? p[0] : undefined); return b ? pct(last.c, b.c) : null; }
  return p.length > n ? pct(last.c, p[p.length - 1 - n].c) : null;
}
function color(v: number | null) {
  if (v == null) return '#f1f5f9'; const a = Math.min(1, Math.abs(v) / 12);
  return v >= 0 ? `rgba(21,128,61,${0.08 + a * 0.75})` : `rgba(220,38,38,${0.08 + a * 0.75})`;
}
export default function HeatTab({ data }: { data: AllData }) {
  const P = data.prices, F = data.flows;
  const etfRows = FLOW_ETFS.filter((e) => e.group === 'Abroad' || ['SPY', 'QQQ'].includes(e.t));
  const idxRows = (data.snapshot.slices as any[]).filter((s) => s.proxy && s.source !== 'us').map((s) => ({ t: s.proxy, label: s.label }));
  const lastF = Object.values(F).map((f) => f.asOf).filter(Boolean).sort().pop() as string;
  const d30 = new Date(new Date(lastF + 'T00:00:00Z').getTime() - 30 * 864e5).toISOString().slice(0, 10);
  const d7 = new Date(new Date(lastF + 'T00:00:00Z').getTime() - 7 * 864e5).toISOString().slice(0, 10);
  const cell = (k: string, v: number | null) => <td key={k} className="hm" style={{ background: color(v), color: v != null && Math.abs(v) > 7 ? '#fff' : '#0f172a' }}>{fmtPct(v)}</td>;
  return (
    <div className="tab-body">
      <h2>Country heatmap <Info text="Price changes over trading-day windows (1W = 5 trading days, 1M = 21, 3M = 63, 1Y = 251). Green is up, red is down; stronger colour = bigger move." /></h2>
      <p className="muted">US-listed country ETFs are priced in US dollars, so they include currency moves. Local indices are in their own currency.</p>
      <div className="cards2">
        <div className="card">
          <h3>Country ETFs (USD) with net flows <Info text="Flows: ETFIQ net creations/redemptions over the last 7 and 30 calendar days up to the latest flow date." /></h3>
          <div className="tbl-scroll"><table className="tbl hmt"><thead><tr><th>ETF</th><th>Market</th>{COLS.map((c) => <th key={c.k}>{c.k}</th>)}<th>Flow 7d</th><th>Flow 30d</th></tr></thead>
            <tbody>{etfRows.map((e) => (<tr key={e.t}><td><b>{e.t}</b></td><td className="small">{e.country ?? (e.t === 'SPY' ? 'US - S&P 500' : 'US - Nasdaq-100')}</td>{COLS.map((c) => cell(c.k, ret(P[e.t], c.n)))}
              {(() => { const f7 = flowSum(F[e.t], d7, lastF), f30 = flowSum(F[e.t], d30, lastF);
                const cls = (v: number | null) => v == null ? '' : v < 0 ? 'neg' : v > 0 ? 'pos' : '';
                return <><td className={cls(f7)}>{fmtFlow(f7)}</td><td className={cls(f30)}>{fmtFlow(f30)}</td></>; })()}</tr>))}</tbody></table></div>
          <p className="small muted">Prices: Yahoo Finance, refreshed hourly. Flows: ETFIQ through {fmtDate(lastF)}.</p>
        </div>
        <div className="card">
          <h3>Local indices (local currency) <Info text="The headline index of each exchange in the pie chart, from Yahoo Finance." /></h3>
          <div className="tbl-scroll"><table className="tbl hmt"><thead><tr><th>Index</th>{COLS.map((c) => <th key={c.k}>{c.k}</th>)}</tr></thead>
            <tbody>{[{ t: '^GSPC', label: 'US - S&P 500' }, { t: '^IXIC', label: 'US - Nasdaq Composite' }, ...idxRows].map((r) => (<tr key={r.t}><td className="small"><b>{r.label}</b> <span className="muted">{r.t}</span></td>{COLS.map((c) => cell(c.k, ret(P[r.t], c.n)))}</tr>))}</tbody></table></div>
        </div>
      </div>
    </div>
  );
}
