'use client';
import { fmtDate, fmtFlow } from '@/lib/calc';
import { TF, PERIODS, bucketWindow } from '@/lib/flowtf';
import { marketRows, HeatTable } from './FlowsTfTab';
import Info from './Info';

type Row = ReturnType<typeof marketRows>[number] & { cls: string; why: string };
const cl = (v: number | null | undefined) => (v == null ? 'muted' : v < 0 ? 'neg' : v > 0 ? 'pos' : '');
const MONTHS = [0.23, 1, 3, 6, 12, 36];
const CLS_COLOR: Record<string, string> = { 'Persistent inflow': '#15803d', 'Persistent outflow': '#dc2626', 'Rotation in': '#0369a1', 'Rotation out': '#b45309', Mixed: '#64748b', 'Not enough data': '#94a3b8' };

function read(rows: ReturnType<typeof marketRows>): Row[] {
  return rows.map((r) => {
    const vals = r.wins.map((w) => w.flow);
    const known = vals.filter((v) => v != null).length;
    const pos = vals.filter((v) => v != null && v > 0).length, neg = vals.filter((v) => v != null && v < 0).length;
    const s = (v: number | null) => (v == null ? 0 : Math.sign(v));
    const short = s(vals[0]) + s(vals[1]) + s(vals[2]), long = s(vals[3]) + s(vals[4]) + s(vals[5]);
    let cls = 'Mixed', why = `inflow in ${pos}, outflow in ${neg} of ${known} windows`;
    if (known < 4) { cls = 'Not enough data'; why = `${known} of 6 windows available`; }
    else if (pos >= 4 && neg <= 1) { cls = 'Persistent inflow'; why = `inflow in ${pos} of ${known} windows`; }
    else if (neg >= 4 && pos <= 1) { cls = 'Persistent outflow'; why = `outflow in ${neg} of ${known} windows`; }
    else if (short > 0 && long < 0) { cls = 'Rotation in'; why = 'short term (1W–3M) net inflow, long term (6M–3Y) net outflow'; }
    else if (short < 0 && long > 0) { cls = 'Rotation out'; why = 'short term (1W–3M) net outflow, long term (6M–3Y) net inflow'; }
    return { ...r, cls, why };
  });
}
const pace = (r: Row, i: number) => (r.wins[i].flow == null ? null : (r.wins[i].flow as number) / MONTHS[i]);
const fmtPace = (v: number | null) => (v == null ? 'n/a' : `${fmtFlow(v)}/mo`);

function Section({ m, title }: { m: 'equity' | 'bond'; title: string }) {
  const end = TF.latestFlowDate;
  const rows = read(marketRows(m, end));
  const leaving = rows.filter((r) => (r.wins[1].flow ?? 0) < 0).sort((a, b) => (a.wins[1].flow as number) - (b.wins[1].flow as number));
  const arriving = rows.filter((r) => (r.wins[1].flow ?? 0) > 0).sort((a, b) => (b.wins[1].flow as number) - (a.wins[1].flow as number));
  const by = (c: string) => rows.filter((r) => r.cls === c).map((r) => r.label.replace(/ \(.*\)$/, ''));
  const accel = rows.map((r) => { const p1 = pace(r, 1), p6 = pace(r, 3); return { r, p1, p6, ratio: p1 != null && p6 != null && p6 !== 0 ? p1 / p6 : null }; });
  const narrative: string[] = [];
  if (leaving.length) narrative.push(`Over the last month, money left ${leaving.slice(0, 3).map((r) => `${r.label.replace(/ \(.*\)$/, '')} (${fmtFlow(r.wins[1].flow)})`).join(', ')}.`);
  else narrative.push('Over the last month, no tracked bucket had a net outflow.');
  if (arriving.length) narrative.push(`It arrived in ${arriving.slice(0, 3).map((r) => `${r.label.replace(/ \(.*\)$/, '')} (${fmtFlow(r.wins[1].flow)})`).join(', ')}.`);
  else narrative.push('No tracked bucket had a net inflow over the last month.');
  const pin = by('Persistent inflow'), pout = by('Persistent outflow'), rin = by('Rotation in'), rout = by('Rotation out');
  if (pin.length) narrative.push(`Persistent inflows: ${pin.join(', ')}.`);
  if (pout.length) narrative.push(`Persistent outflows: ${pout.join(', ')}.`);
  if (rin.length) narrative.push(`Rotating in (recent inflow after longer-term outflow): ${rin.join(', ')}.`);
  if (rout.length) narrative.push(`Rotating out (recent outflow after longer-term inflow): ${rout.join(', ')}.`);
  const acc = accel.filter((a) => a.p1 != null && a.p6 != null && Math.sign(a.p1) === Math.sign(a.p6) && Math.abs(a.p1) > Math.abs(a.p6) * 1.5).map((a) => a.r.label.replace(/ \(.*\)$/, ''));
  const flip = accel.filter((a) => a.p1 != null && a.p6 != null && Math.sign(a.p1) !== Math.sign(a.p6) && a.p1 !== 0 && a.p6 !== 0).map((a) => a.r.label.replace(/ \(.*\)$/, ''));
  if (acc.length) narrative.push(`Pace is picking up (1-month monthly pace more than 1.5× the 6-month pace, same direction): ${acc.join(', ')}.`);
  if (flip.length) narrative.push(`Direction differs between the 1-month and 6-month pace: ${flip.join(', ')}.`);
  return (
    <div className="card">
      <h2 style={{ fontSize: 20 }}>{title}</h2>
      <div className="cards2">
        <div>
          <h3>Classification across timeframes <Info text="Rules (our convention): Persistent inflow = inflow in at least 4 of 6 windows and outflow in at most 1; Persistent outflow = the reverse. Rotation in = short-term windows (1W, 1M, 3M) net positive while long-term windows (6M, 1Y, 3Y) net negative; Rotation out = the reverse. Otherwise Mixed. Windows marked partial still count, with their published figures." /></h3>
          <table className="tbl"><thead><tr><th style={{ minWidth: 150 }}>Bucket</th><th style={{ minWidth: 120 }}>Read</th>{PERIODS.map((p) => <th key={p.id}>{p.id}</th>)}</tr></thead><tbody>
            {rows.map((r) => <tr key={r.id}><td className="small">{r.label}</td><td><b style={{ color: CLS_COLOR[r.cls] }}>{r.cls}</b><div className="small muted">{r.why}</div></td>
              {r.wins.map((w, i) => <td key={i} className={'small ' + cl(w.flow)}>{w.flow == null ? 'n/a' : fmtFlow(w.flow) + (w.status === 'partial' ? '*' : '')}</td>)}</tr>)}
          </tbody></table>
        </div>
        <div>
          <h3>Ranked by the last month (1M) <Info text="Sorted by net flow over the last month. The other windows are shown so you can see whether the move is new or long-running." /></h3>
          <div className="cards2">
            <div><b className="neg">Money leaving</b><ol className="list small">{leaving.length ? leaving.map((r) => <li key={r.id}>{r.label.replace(/ \(.*\)$/, '')}: <b className="neg">{fmtFlow(r.wins[1].flow)}</b><div className="muted">1W {fmtFlow(r.wins[0].flow)} · 3M {fmtFlow(r.wins[2].flow)} · 1Y {fmtFlow(r.wins[4].flow)}</div></li>) : <li className="muted">none</li>}</ol></div>
            <div><b className="pos">Money arriving</b><ol className="list small">{arriving.length ? arriving.map((r) => <li key={r.id}>{r.label.replace(/ \(.*\)$/, '')}: <b className="pos">{fmtFlow(r.wins[1].flow)}</b><div className="muted">1W {fmtFlow(r.wins[0].flow)} · 3M {fmtFlow(r.wins[2].flow)} · 1Y {fmtFlow(r.wins[4].flow)}</div></li>) : <li className="muted">none</li>}</ol></div>
          </div>
          <h3 style={{ marginTop: 10 }}>Is it accelerating? <Info text="Monthly pace = window flow ÷ months in the window (1W ≈ 0.23 months). Compares the last month's pace with the 6-month and 1-year average pace." /></h3>
          <table className="tbl"><thead><tr><th>Bucket</th><th>1M pace</th><th>6M pace</th><th>1Y pace</th></tr></thead><tbody>
            {rows.map((r) => <tr key={r.id}><td className="small">{r.label.replace(/ \(.*\)$/, '')}</td>{[1, 3, 4].map((i) => <td key={i} className={'small ' + cl(pace(r, i))}>{fmtPace(pace(r, i))}</td>)}</tr>)}
          </tbody></table>
        </div>
      </div>
      <div className="take" style={{ marginTop: 12 }}>
        <h3>Read of the flows ({title.toLowerCase()})</h3>
        {narrative.map((t, i) => <p key={i} className="small">{t}</p>)}
        <p className="small muted">Analysis, not advice. Estimate based on US-listed ETF flows only; Vanguard funds (VOO, BNDX) are monthly-only and excluded, and partial windows are marked *.</p>
      </div>
    </div>
  );
}

export default function AnalysisTab() {
  const end = TF.latestFlowDate;
  const eq = marketRows('equity', end), bd = marketRows('bond', end);
  const cash = bd.find((r) => r.id === 'cash')!;
  const bondsExCash = bd.filter((r) => r.id !== 'cash');
  const sum = (rs: typeof bd, i: number) => { const v = rs.map((r) => r.wins[i].flow).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  return (
    <div className="tab-body">
      <div className="head-row"><div>
        <h2>Where money is moving now (analysis) <Info text="Rules-based summary of net ETF flows across 1W, 1M, 3M, 6M, 1Y and 3Y, for equity and bond markets separately. Latest published flow date shown below." /></h2>
        <p className="muted">Latest published flow date: <b>{fmtDate(end)}</b>. Equity and bond markets are analysed separately.</p>
      </div></div>
      <Section m="equity" title="Equity market" />
      <Section m="bond" title="Bond market" />
      <div className="card">
        <h3>Cross-market: stocks vs bonds vs cash <Info text="Sum of net flows of the tracked buckets in each group per window. Stocks = the 12 equity buckets; bonds = bond buckets excluding cash; cash = T-bill ETFs. Partial buckets are included with their published figures." /></h3>
        <table className="tbl"><thead><tr><th /><th>{PERIODS.map((p) => p.id).join('') && ''}</th>{PERIODS.map((p) => <th key={p.id}>{p.id}</th>)}</tr></thead><tbody>
          <tr><td>Stock ETF buckets</td><td /><>{PERIODS.map((_, i) => <td key={i} className={cl(sum(eq, i))}>{fmtFlow(sum(eq, i))}</td>)}</></tr>
          <tr><td>Bond ETF buckets (ex cash)</td><td /><>{PERIODS.map((_, i) => <td key={i} className={cl(sum(bondsExCash, i))}>{fmtFlow(sum(bondsExCash, i))}</td>)}</></tr>
          <tr><td>Cash / T-bill ETFs</td><td /><>{PERIODS.map((_, i) => <td key={i} className={cl(cash.wins[i].flow)}>{fmtFlow(cash.wins[i].flow)}</td>)}</></tr>
        </tbody></table>
      </div>
    </div>
  );
}
