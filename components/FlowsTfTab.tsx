'use client';
import { useEffect, useState } from 'react';
import type { AllData } from '@/lib/data';
import { fmtDate, fmtFlow } from '@/lib/calc';
import { TF, PERIODS, EQ_LABELS, SECT_LABELS, BD_LABELS, ALL_LABELS, bucketWindow, shiftDate } from '@/lib/flowtf';
import CashSources from './CashSources';
import Info from './Info';
import ReturnsTab from './ReturnsTab';
import InsightsSection from './InsightsSection';
import PaceSection from './PaceChart';

export type Market = 'all' | 'equity' | 'sectors' | 'bond';
const LABELS: Record<Market, Record<string, string>> = { all: ALL_LABELS, equity: EQ_LABELS, sectors: SECT_LABELS, bond: BD_LABELS };
const cl = (v: number | null | undefined) => (v == null ? 'muted' : v < 0 ? 'neg' : v > 0 ? 'pos' : '');
const heat = (v: number | null, max: number) => { if (v == null) return { background: '#f1f5f9', color: '#64748b' }; const a = Math.min(1, Math.abs(v) / max) * 0.75 + 0.08; return { background: v >= 0 ? `rgba(22,163,74,${a})` : `rgba(220,38,38,${a})`, color: a > 0.5 ? '#fff' : '#0f172a' }; };
const pctS = (v: number | null) => (v == null ? '' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`);

export function marketRows(m: Market, end = TF.latestFlowDate) {
  const groups = TF.groups[m] ?? {};
  return Object.keys(groups).map((k) => ({ id: k, label: LABELS[m][k] ?? k, tickers: groups[k], wins: PERIODS.map((p) => bucketWindow(groups[k], p, end)) }));
}

type FNode = { id: string; label: string; v: number; partial: boolean; kind: 'bucket' | 'new' | 'leave' };
export const BALANCE_TIP = 'ETF flows are not a closed loop: money leaving one bucket does not have to arrive in another tracked bucket. New money enters the ETF market from outside (retirement contributions, savings, mutual-fund conversions, cash moving into ETFs), and money can leave ETFs entirely. So total inflows and total outflows usually differ. The balancing node ("Net new money (outside ETFs)" on the left, or "Net money leaving ETFs" on the right) makes the two sides add up to the same total. netTotal = sum(inflows) − sum(outflows).';

/** Nodes on each side, with the balancing node so left total === right total. */
export function balanceNodes(rows: { id: string; label: string; wins: { flow: number | null; status: string }[] }[], wi: number) {
  const outs: FNode[] = rows.filter((r) => r.wins[wi].flow != null && (r.wins[wi].flow as number) < 0).sort((a, b) => (a.wins[wi].flow as number) - (b.wins[wi].flow as number)).map((r) => ({ id: r.id, label: r.label, v: -(r.wins[wi].flow as number), partial: r.wins[wi].status === 'partial', kind: 'bucket' as const }));
  const ins: FNode[] = rows.filter((r) => r.wins[wi].flow != null && (r.wins[wi].flow as number) > 0).sort((a, b) => (b.wins[wi].flow as number) - (a.wins[wi].flow as number)).map((r) => ({ id: r.id, label: r.label, v: r.wins[wi].flow as number, partial: r.wins[wi].status === 'partial', kind: 'bucket' as const }));
  const totOut = outs.reduce((a, n) => a + n.v, 0), totIn = ins.reduce((a, n) => a + n.v, 0);
  const netTotal = totIn - totOut;
  const left = [...outs], right = [...ins];
  if (netTotal > 0) left.push({ id: '__new', label: 'Net new money from outside tracked ETFs', v: netTotal, partial: false, kind: 'new' });
  if (netTotal < 0) right.push({ id: '__leave', label: 'Net money leaving tracked ETFs', v: -netTotal, partial: false, kind: 'leave' });
  const leftTotal = left.reduce((a, n) => a + n.v, 0), rightTotal = right.reduce((a, n) => a + n.v, 0);
  return { left, right, totOut, totIn, netTotal, rotation: Math.min(totIn, totOut), leftTotal, rightTotal, balanced: Math.abs(leftTotal - rightTotal) < 1 };
}

export function BalanceSummary({ rows, wi }: { rows: ReturnType<typeof marketRows>; wi: number }) {
  const b = balanceNodes(rows, wi);
  return (
    <div className="balance-sum small">
      <span><b>Rotation between buckets:</b> {fmtFlow(b.rotation)}</span>
      {b.netTotal >= 0
        ? <span><b>Net new money from outside tracked ETFs:</b> <span className="pos">{fmtFlow(b.netTotal)}</span> <span className="muted">(Total inflows {fmtFlow(b.totIn)} = Total outflows {fmtFlow(b.totOut)} + Net new money from outside tracked ETFs {fmtFlow(b.netTotal)})</span></span>
        : <span><b>Net money leaving tracked ETFs:</b> <span className="neg">{fmtFlow(b.netTotal)}</span> <span className="muted">(Total outflows {fmtFlow(b.totOut)} = Total inflows {fmtFlow(b.totIn)} + Net money leaving {fmtFlow(-b.netTotal)})</span></span>}
      <span className="muted">Left total {fmtFlow(b.leftTotal)} = right total {fmtFlow(b.rightTotal)}</span>
      <Info title="Why add a balancing node?" text={BALANCE_TIP} />
    </div>
  );
}

/** Outflows on the left, inflows on the right, ribbon thickness scaled by dollars; a balancing node makes both sides equal. */
export function FromTo({ rows, wi, title }: { rows: ReturnType<typeof marketRows>; wi: number; title: string }) {
  const B = balanceNodes(rows, wi);
  const { left, right } = B;
  const m_all = rows.length === 8;
  const tot = Math.max(B.leftTotal, B.rightTotal, 1);
  const W = m_all ? 1060 : 980, rowH = 30, top = 44, n = Math.max(left.length, right.length, 1), H = Math.max(n * rowH + top + 34, 260), scale = (H - top - 34 - 6 * n) / tot * 0.9;
  const lx = m_all ? 370 : 300, rx = m_all ? 640 : 680;
  let yo = top; const oPos = left.map((r) => { const h = Math.max(2, r.v * scale); const y = yo; yo += h + 6; return { r, y, h }; });
  let yi = top; const iPos = right.map((r) => { const h = Math.max(2, r.v * scale); const y = yi; yi += h + 6; return { r, y, h }; });
  const spread = (pos: { y: number; h: number }[]) => { const ly = pos.map((p) => p.y + p.h / 2); for (let i = 1; i < ly.length; i++) ly[i] = Math.max(ly[i], ly[i - 1] + 16); const over = ly.length ? ly[ly.length - 1] - (H - 28) : 0; if (over > 0) { ly[ly.length - 1] -= over; for (let i = ly.length - 2; i >= 0; i--) ly[i] = Math.min(ly[i], ly[i + 1] - 16); } return ly; };
  const oLab = spread(oPos), iLab = spread(iPos);
  const fill = (k: FNode['kind'], side: 'l' | 'r') => (k === 'new' ? '#2563eb' : k === 'leave' ? '#d97706' : side === 'l' ? '#dc2626' : '#16a34a');
  const txt = (k: FNode['kind'], side: 'l' | 'r') => (k === 'new' ? '#1d4ed8' : k === 'leave' ? '#b45309' : side === 'l' ? '#dc2626' : '#15803d');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label={title}>
      <text x={lx} y={16} textAnchor="end" className="ch-t" fontWeight={700}>Money leaving (net outflow){B.netTotal > 0 ? ' + net new money' : ''}</text>
      <text x={rx} y={16} className="ch-t" fontWeight={700}>Money arriving (net inflow){B.netTotal < 0 ? ' + net money leaving' : ''}</text>
      <text x={lx} y={32} textAnchor="end" fontSize={11} fill="#475569">Left total {fmtFlow(B.leftTotal)}</text>
      <text x={rx} y={32} fontSize={11} fill="#475569">Right total {fmtFlow(B.rightTotal)}</text>
      {B.leftTotal > 0 && B.rightTotal > 0 && (() => {
        const els: React.ReactNode[] = [];
        const py = top + 10;
        let ao = 0;
        oPos.forEach((o, k) => { const h = o.h; const y0 = py + ao; ao += h; els.push(<path key={'o' + k} d={`M${lx + 4},${o.y} C${(lx + 480) / 2 + 60},${o.y} ${(lx + 480) / 2 + 60},${y0} 480,${y0} L480,${y0 + h} C${(lx + 480) / 2 + 60},${y0 + h} ${(lx + 480) / 2 + 60},${o.y + o.h} ${lx + 4},${o.y + o.h} Z`} fill={fill(o.r.kind, 'l')} opacity={o.r.kind === 'bucket' ? 0.22 : 0.3} />); });
        let ai = 0;
        iPos.forEach((i, k) => { const h = i.h; const y0 = py + ai; ai += h; els.push(<path key={'i' + k} d={`M500,${y0} C${(rx + 500) / 2 - 60},${y0} ${(rx + 500) / 2 - 60},${i.y} ${rx - 4},${i.y} L${rx - 4},${i.y + i.h} C${(rx + 500) / 2 - 60},${i.y + i.h} ${(rx + 500) / 2 - 60},${y0 + h} 500,${y0 + h} Z`} fill={fill(i.r.kind, 'r')} opacity={i.r.kind === 'bucket' ? 0.22 : 0.3} />); });
        els.push(<rect key="pool" x={480} y={py} width={20} height={Math.max(ao, 2)} fill="#475569" rx={3} />);
        return els;
      })()}
      {oPos.map((o, k) => <g key={o.r.id}><line x1={lx - 6} x2={lx} y1={oLab[k]} y2={o.y + o.h / 2} stroke="#cbd5e1" /><rect x={lx} y={o.y} width={8} height={o.h} fill={fill(o.r.kind, 'l')} rx={2} stroke={o.r.kind === 'new' ? '#1e3a8a' : 'none'} strokeDasharray={o.r.kind === 'new' ? '3 2' : undefined} /><text x={lx - 8} y={oLab[k]} dy="0.35em" textAnchor="end" fontSize={12} fill={o.r.kind === 'new' ? '#1d4ed8' : '#0f172a'} fontWeight={o.r.kind === 'new' ? 600 : 400}>{o.r.label} <tspan fill={txt(o.r.kind, 'l')} fontWeight={700}>{o.r.kind === 'new' ? fmtFlow(o.r.v) : fmtFlow(-o.r.v)}</tspan>{o.r.partial ? ' *' : ''}</text></g>)}
      {iPos.map((i, k) => <g key={i.r.id}><line x1={rx} x2={rx + 6} y1={i.y + i.h / 2} y2={iLab[k]} stroke="#cbd5e1" /><rect x={rx - 8} y={i.y} width={8} height={i.h} fill={fill(i.r.kind, 'r')} rx={2} stroke={i.r.kind === 'leave' ? '#92400e' : 'none'} strokeDasharray={i.r.kind === 'leave' ? '3 2' : undefined} /><text x={rx + 8} y={iLab[k]} dy="0.35em" fontSize={12} fill={i.r.kind === 'leave' ? '#b45309' : '#0f172a'} fontWeight={i.r.kind === 'leave' ? 600 : 400}><tspan fill={txt(i.r.kind, 'r')} fontWeight={700}>{fmtFlow(i.r.v)}</tspan> {i.r.label}{i.r.partial ? ' *' : ''}</text></g>)}
      {!left.length && <text x={lx - 8} y={top + 20} textAnchor="end" fontSize={12} fill="#64748b">no flows</text>}
      {!right.length && <text x={rx + 8} y={top + 20} fontSize={12} fill="#64748b">no flows</text>}
      <text x={W / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="#64748b">Bucket outflows {fmtFlow(-B.totOut)} · bucket inflows {fmtFlow(B.totIn)} · net {fmtFlow(B.netTotal)} across tracked buckets · both sides balanced</text>
    </svg>
  );
}

export function HeatTable({ rows, end }: { rows: ReturnType<typeof marketRows>; end: string }) {
  return (
    <div className="tbl-scroll"><table className="tbl"><thead><tr><th>Bucket</th>{PERIODS.map((p) => <th key={p.id}>{p.id}<br /><span className="small muted">from {fmtDate(shiftDate(end, p))}</span></th>)}</tr></thead><tbody>
      {rows.map((r) => { const mx = Math.max(1, ...r.wins.map((w) => Math.abs(w.flow ?? 0))); return (
        <tr key={r.id}><td>{r.label}{r.wins.some((w) => w.note) && <Info text={r.wins.map((w, i) => w.note ? `${PERIODS[i].id}: ${w.note}` : '').filter(Boolean).join(' | ') || 'All windows complete.'} />}</td>
          {r.wins.map((w, i) => <td key={i} style={heat(w.flow, mx)} title={w.note}>{w.flow == null ? 'n/a' : <>{fmtFlow(w.flow)}{w.status === 'partial' ? '*' : ''}{w.pct != null && <div className="small">{pctS(w.pct)} of AUM</div>}</>}</td>)}
        </tr>); })}
    </tbody></table></div>
  );
}

export default function FlowsTfTab({ data }: { data: AllData }) {
  const end = TF.latestFlowDate;
  const [view, setView] = useState<'flows' | 'returns'>('flows');
  const [m, setM] = useState<Market>('all');
  const [pid, setPid] = useState('1M');
  useEffect(() => { const q = new URLSearchParams(window.location.search).get('p'); if (q && PERIODS.some((x) => x.id === q)) setPid(q); }, []);
  const wi = PERIODS.findIndex((p) => p.id === pid);
  const rows = marketRows(m, end);
  if (view === 'returns') return (<div><div className="tab-body" style={{ paddingBottom: 0 }}><div className="seg"><button onClick={() => setView('flows')}>Money flows</button><button className="on">Price returns</button></div></div><ReturnsTab data={data} /></div>);
  return (
    <div className="tab-body">
      <div className="head-row">
        <div>
          <h2>Money flows by timeframe <Info title="Net fund flows" text="Net creations minus redemptions of each ETF: money that went into (+) or came out of (−) the fund, not price changes. Source: ETFIQ daily flows (free with attribution), extended past ETFIQ's last date with issuer shares-outstanding files. Longer windows use daily history where it reaches back far enough; otherwise monthly ETFIQ data (whole months), flagged partial (*)." /></h2>
          <p className="muted">Where money left and where it arrived, by bucket, over 1 week to 3 years. Latest published flow date: <b>{fmtDate(end)}</b>. % of AUM uses current fund assets (Yahoo Finance).</p>
        </div>
        <div className="seg"><button className="on">Money flows</button><button onClick={() => setView('returns')}>Price returns</button></div>
      </div>
      <div className="head-row">
        <div className="seg"><button className={`allpill${m === 'all' ? ' on' : ''}`} onClick={() => setM('all')}>All assets (cross-market)</button><button className={m === 'equity' ? 'on' : ''} onClick={() => setM('equity')}>Equity buckets</button><button className={m === 'sectors' ? 'on' : ''} onClick={() => setM('sectors')}>US sectors</button><button className={m === 'bond' ? 'on' : ''} onClick={() => setM('bond')}>Bond buckets</button></div>
        <div className="seg">{PERIODS.map((p) => <button key={p.id} className={pid === p.id ? 'on' : ''} onClick={() => setPid(p.id)}>{p.id}</button>)}</div>
      </div>
      <div className="card">
        <h3>From → to: {m === 'all' ? 'all asset classes (cross-market)' : m === 'bond' ? 'bond' : m === 'sectors' ? 'US sector' : 'equity'}{m === 'all' ? '' : ' buckets'}, {PERIODS[wi].l} ({fmtDate(shiftDate(end, PERIODS[wi]))} → {fmtDate(end)}) <Info text="Buckets with net outflows are on the left, buckets with net inflows on the right. Bar and ribbon thickness scale with dollars. A balancing node is added so the left and right totals are equal (see the summary line). The ribbons are an illustration of size, not a trace of individual dollars. * = partial (see heatmap notes). Buckets with no data are left out, never shown as $0." /></h3>
        <BalanceSummary rows={rows} wi={wi} />
        <FromTo rows={rows} wi={wi} title="From to chart" />
        {m === 'all' && <p className="small muted" style={{ margin: '6px 0 0' }}><b>Note:</b> Public ETF data measures simultaneous net creations and redemptions per asset class, not individual dollar-for-dollar links between sellers and buyers. Buckets: US equities = SPY, IVV, QQQ, QQQM, DIA; international equities = developed ex-US, Europe, Japan, UK, EM, China, India, Korea, Taiwan ETFs; foreign government &amp; EM bonds = IGOV, BWX, EMB. USO and DBC have ETFIQ history only from Oct 2026, so for 3M and longer the oil &amp; broad commodities bucket counts only PDBC and GSG and is marked partial (*).</p>}
        <div className="small balance-legend"><span><i style={{ background: '#dc2626' }} />bucket net outflow</span><span><i style={{ background: '#16a34a' }} />bucket net inflow</span><span><i style={{ background: '#2563eb' }} />net new money from outside tracked ETFs, added on the left when inflows exceed outflows</span><span><i style={{ background: '#d97706' }} />net money leaving tracked ETFs, added on the right when outflows exceed inflows</span></div>
      </div>
      {m === 'all' && <CashSources end={end} />}
      <div className="card">
        <h3>Net flows by bucket and timeframe <Info text="Green = net inflow, red = net outflow; the colour scale is per row. * = partial: a fund is missing recent days, or the window relies on whole-month data (QQQ, QQQM, KWEB have daily history only from 6 Oct 2026). 'n/a' = no usable data; never shown as 0. % of AUM = window flow ÷ current fund assets, so large and small buckets can be compared." /></h3>
        <HeatTable rows={rows} end={end} />
        <p className="small muted">* partial. VOO and BNDX (Vanguard) publish monthly only and are excluded rather than estimated. Flows are US-listed ETFs only.</p>
      </div>
      <PaceSection />
      <InsightsSection />
    </div>
  );
}
