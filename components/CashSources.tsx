'use client';
import { TF, PERIODS, shiftDate } from '@/lib/flowtf';
import { fmtFlow, fmtDate } from '@/lib/calc';
import { marketRows, balanceNodes } from './FlowsTfTab';
import { POOLS, poolWindow, type PoolWin } from '@/lib/cashsrc';
import Info from './Info';

const ORDER = ['3Y', '1Y', '6M', '3M', '1M', '1W'];
const per = (id: string) => PERIODS.find((p) => p.id === id)!;

function Cell({ w }: { w: PoolWin }) {
  if (w.value == null) return <td className="muted" title={w.note}>{w.note.includes('(monthly)') ? 'n/a (monthly)' : w.note.includes('(quarterly)') ? 'n/a (quarterly)' : 'n/a'}</td>;
  return <td title={w.note} style={{ color: w.value > 0 ? '#15803d' : w.value < 0 ? '#b91c1c' : undefined, fontWeight: 600 }}>{fmtFlow(w.value)}{w.status === 'partial' ? '*' : ''}</td>;
}

export default function CashSources({ end }: { end: string }) {
  const rows = marketRows('all', end);
  const etf = ORDER.map((id) => { const wi = PERIODS.findIndex((p) => p.id === id); const b = balanceNodes(rows, wi); const partial = rows.some((r) => r.wins[wi].status !== 'ok'); return { id, net: b.netTotal, partial }; });
  const poolWins = POOLS.map((p) => ({ p, wins: ORDER.map((id) => poolWindow(p, per(id), end)) }));
  // bars for the selected? show all windows in small multiples: one column per window
  const W = 1000, colW = W / ORDER.length, H = 250, top = 26, bot = 22;
  return (
    <div className="card" id="cash-sources" style={{ marginTop: 18 }}>
      <h3 style={{ marginTop: 0 }}>Where does &apos;new money&apos; actually come from? (Official Fed &amp; ICI data) <Info title="How to read this table" text="Each row is the published change in a cash or liquidity pool over the same windows as the ETF flows. These are official published figures only. They are shown side by side with the balancing amount 'Net new money from outside tracked ETFs' and are NOT claimed to be the source of it: public data does not trace individual dollars between pools and ETFs. n/a (monthly) / n/a (quarterly) = the window is shorter than the series' reporting cadence. * = the nearest published observation is older than the window edge, or later months are not yet published." /></h3>
      <p className="muted small">Real, published figures only: changes in official cash and liquidity pools across 3Y → 1W, next to the net new money from outside the tracked ETFs in the all-asset chart. ETF windows end {fmtDate(end)}; each pool uses its own latest published observation on or before the window edges (dates in cell tooltips). Pools overlap (M2 includes deposits and retail money funds), so rows must not be added together.</p>
      <div className="tbl-scroll"><table className="tbl cash-tbl"><thead><tr><th>Pool / series</th><th>Series ID · cadence</th><th>Latest observation</th>{ORDER.map((id) => <th key={id}>{id}<br /><span className="small muted">from {fmtDate(shiftDate(end, per(id)))}</span></th>)}</tr></thead><tbody>
        <tr style={{ background: '#eff6ff' }}><td><b>Net new money from outside tracked ETFs</b> <Info title="Balancing amount" text="Total net inflows minus total net outflows across the eight all-asset buckets in the chart above. Positive = more money entered the tracked ETFs than left them." /></td><td className="small">ETFIQ + issuer files · daily</td><td className="small">{fmtDate(end)}</td>
          {etf.map((e) => <td key={e.id} style={{ color: e.net > 0 ? '#1d4ed8' : '#b45309', fontWeight: 700 }}>{fmtFlow(e.net)}{e.partial ? '*' : ''}</td>)}</tr>
        {poolWins.map(({ p, wins }) => (
          <tr key={p.id}><td>{p.label} <Info title={p.meta.name} text={p.tip} /></td><td className="small"><a href={p.meta.url} target="_blank" rel="noreferrer">{p.sid}</a> · {p.meta.cadence}<div className="muted">{p.meta.unit}</div></td><td className="small">{p.latest ? fmtDate(p.latest) : 'n/a'}</td>
            {wins.map((w, i) => <Cell key={i} w={w} />)}</tr>
        ))}
      </tbody></table></div>
      <div className="pace-legend" aria-label="Legend" style={{ marginTop: 8 }}><span><i style={{ background: '#2563eb', height: 10 }} />Net new money from outside tracked ETFs</span>{POOLS.map((p, i) => <span key={p.id}><i style={{ background: BAR[i], height: 10 }} />{p.label}</span>)}<span className="muted">* partial · n/a = not available for that window</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="Cash pools and net new money by window">
        {ORDER.map((id, ci) => {
          const vals: { label: string; v: number | null; na: string; color: string; partial: boolean }[] = [{ label: 'ETF net new', v: etf[ci].net, na: '', color: '#2563eb', partial: etf[ci].partial }, ...poolWins.map(({ p, wins }, i) => ({ label: p.label, v: wins[ci].value, na: wins[ci].note, color: BAR[i], partial: wins[ci].status === 'partial' }))];
          const mx = Math.max(1, ...vals.map((x) => Math.abs(x.v ?? 0)));
          const x0 = ci * colW + 8, bw = (colW - 16) / vals.length - 3;
          const zero = top + (H - top - bot) * 0.62, up = zero - top - 12, dn = H - bot - zero - 12;
          return (
            <g key={id}>
              <text x={ci * colW + colW / 2} y={16} textAnchor="middle" fontSize={13} fontWeight={700}>{id}</text>
              <line x1={x0} x2={ci * colW + colW - 8} y1={zero} y2={zero} stroke="#94a3b8" />
              {vals.map((x, k) => { const bx = x0 + k * (bw + 3); if (x.v == null) return <text key={k} x={bx + bw / 2} y={zero - 4} textAnchor="middle" fontSize={8.5} fill="#94a3b8">n/a</text>; const h = (Math.abs(x.v) / mx) * (x.v >= 0 ? up : dn); return (
                <g key={k}><rect x={bx} y={x.v >= 0 ? zero - h : zero} width={bw} height={Math.max(h, 1)} fill={x.color} opacity={0.85}><title>{`${x.label} ${id}: ${fmtFlow(x.v)}${x.partial ? '*' : ''}`}</title></rect>
                </g>); })}
              {ci > 0 && <line x1={ci * colW} x2={ci * colW} y1={8} y2={H - 6} stroke="#e2e8f0" />}
            </g>
          );
        })}
      </svg>
      <p className="small muted">Bars are scaled within each window (each column has its own scale) so small and large windows can both be read; compare exact values in the table. Personal saving: cumulative sum of BEA SAAR ÷ 12 over the months whose month-end falls inside the window. FDHBFIN is a holdings change (includes valuation effects), not purchases. FRED series retrieved {CS_DATE}. Analysis only, not financial advice.</p>
    </div>
  );
}
const BAR = ['#0f766e', '#7c3aed', '#a855f7', '#c084fc', '#0891b2', '#ca8a04', '#475569'];
function shortUsd(v: number) { const a = Math.abs(v); const s = v < 0 ? '−' : '+'; if (a >= 1e12) return `${s}$${(a / 1e12).toFixed(2)}T`; if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(a >= 1e11 ? 0 : 1)}B`; if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(0)}M`; return `${s}$${a.toFixed(0)}`; }
import { CS } from '@/lib/cashsrc';
const CS_DATE = CS.builtAtUtc.slice(0, 10);
