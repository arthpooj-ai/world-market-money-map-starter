'use client';
import type { ReactNode } from 'react';
import { fmtDate } from '@/lib/calc';
import { TF, PERIODS, shiftDate } from '@/lib/flowtf';
import { marketRows, balanceNodes } from './FlowsTfTab';
import { INS_PERIODS, EQ_RISK, EQ_BROAD, BD_SAFE, BD_RISK, scoreOf, narrative, tops, short, fmtM, LABEL_COLORS, type Row, type Score } from '@/lib/insights';
import Info from './Info';
import { BALANCE_TIP } from './FlowsTfTab';

const EQ_FORMULA = `Score = 100 × (net flow into risk buckets [${EQ_RISK.name}] − net flow into broad buckets [${EQ_BROAD.name}]) ÷ (sum of the absolute net flows of all equity buckets). Range −100 to +100. Labels: below −40 Fearful, −40 to −15 Cautious, −15 to +15 Neutral, +15 to +40 Risk-on, above +40 Aggressive. It is our own rule of thumb, not a published index.`;
const BD_FORMULA = `Score = 100 × (net flow into riskier bond buckets [${BD_RISK.name}] − net flow into safety buckets [${BD_SAFE.name}]) ÷ (sum of the absolute net flows of all bond buckets). Range −100 to +100. Labels: below −40 Fearful, −40 to −15 Cautious, −15 to +15 Neutral, +15 to +40 Risk-on, above +40 Aggressive. It is our own rule of thumb, not a published index.`;
const idx = (id: string) => PERIODS.findIndex((p) => p.id === id);
const sgn = (s: number | null) => (s == null ? 'n/a' : `${s > 0 ? '+' : s < 0 ? '−' : ''}${Math.abs(s)}`);

function Gauge({ sc, title, formula }: { sc: Score; title: string; formula: string }) {
  const W = 260, x0 = 14, x1 = W - 14, pos = sc.score == null ? null : x0 + ((sc.score + 100) / 200) * (x1 - x0);
  const zones: [number, number, string][] = [[-100, -40, '#b91c1c'], [-40, -15, '#ea580c'], [-15, 15, '#94a3b8'], [15, 40, '#22c55e'], [40, 100, '#0f766e']];
  const X = (v: number) => x0 + ((v + 100) / 200) * (x1 - x0);
  return (
    <div style={{ textAlign: 'center' }}>
      <div className="small muted">{title} <Info title="Sentiment score" text={formula} /></div>
      <div style={{ fontSize: 22, fontWeight: 700, color: LABEL_COLORS[sc.label] }}>{sc.label}{sc.partial ? '*' : ''}</div>
      <svg viewBox={`0 0 ${W} 44`} style={{ width: '100%', maxWidth: 280 }} role="img" aria-label={`${title} sentiment ${sc.label}`}>
        {zones.map(([a, b, c]) => <rect key={a} x={X(a)} y={16} width={X(b) - X(a) - 1.5} height={10} fill={c} opacity={0.75} rx={2} />)}
        {pos != null && <polygon points={`${pos - 6},8 ${pos + 6},8 ${pos},15`} fill="#0f172a" />}
        <text x={x0} y={40} fontSize={9} fill="#64748b">−100 fearful</text><text x={x1} y={40} fontSize={9} fill="#64748b" textAnchor="end">+100 aggressive</text>
      </svg>
      <div className="small">score <b>{sgn(sc.score)}</b></div>
    </div>
  );
}

/** Compact balanced from→to: ALL outflow buckets left, ALL inflow buckets right, plus a balancing node so left total === right total. */
function MiniFromTo({ rows, wi }: { rows: Row[]; wi: number }) {
  const B = balanceNodes(rows, wi);
  type N = { id: string; label: string; v: number; partial: boolean; kind: string };
  const grp = (arr: N[], side: 'l' | 'r'): N[] => arr.length <= 5 ? arr : [...arr.slice(0, 4), { id: '__other' + side, label: `${arr.length - 4} other buckets`, v: arr.slice(4).reduce((a, n) => a + n.v, 0), partial: arr.slice(4).some((n) => n.partial), kind: 'bucket' }];
  const outs = grp(B.left as N[], 'l'), ins = grp(B.right as N[], 'r');
  const rowH = 32, top = 26, n = Math.max(outs.length, ins.length, 1), H = n * rowH + top + 22;
  const maxV = Math.max(1, ...outs.map((r) => r.v), ...ins.map((r) => r.v));
  const bw = 40, W = 680, lx = 262, rx = W - 262;
  const yc = top + (n * rowH) / 2;
  const col = (k: string, side: 'l' | 'r') => (k === 'new' ? '#2563eb' : k === 'leave' ? '#d97706' : side === 'l' ? '#dc2626' : '#16a34a');
  const tcol = (k: string, side: 'l' | 'r') => (k === 'new' ? '#1d4ed8' : k === 'leave' ? '#b45309' : side === 'l' ? '#b91c1c' : '#15803d');
  const lab = (r: N) => (r.kind === 'bucket' && !r.id.startsWith('__') ? short(r.label) : r.kind === 'new' ? 'Net new money from outside tracked ETFs' : r.kind === 'leave' ? 'Net money leaving tracked ETFs' : r.label);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="Outflow and inflow buckets, balanced">
      <text x={lx} y={14} textAnchor="end" fontSize={12} fontWeight={700} fill="#b91c1c">Leaving · total {fmtM(B.leftTotal)}</text>
      <text x={rx} y={14} fontSize={12} fontWeight={700} fill="#15803d">Arriving · total {fmtM(B.rightTotal)}</text>
      {outs.map((r, i) => { const w = Math.max(2, (r.v / maxV) * bw), y = top + i * rowH; return (
        <g key={r.id}><path d={`M${lx},${y + 6 + (18 - Math.max(2, w / 4)) / 2} C${W / 2},${y + 12} ${W / 2},${yc} ${W / 2 - 6},${yc}`} fill="none" stroke={col(r.kind, 'l')} strokeOpacity={0.35} strokeWidth={Math.max(1.5, w / 5)} />
          <rect x={lx - w} y={y + 4} width={w} height={18} fill={col(r.kind, 'l')} opacity={0.8} rx={2} />
          <text x={lx - bw - 6} y={y + 10} textAnchor="end" fontSize={11} fill={tcol(r.kind, 'l')} fontWeight={600}>{lab(r)}</text>
          <text x={lx - bw - 6} y={y + 22} textAnchor="end" fontSize={11} fill={tcol(r.kind, 'l')}>{r.kind === 'new' ? fmtM(r.v) : fmtM(-r.v)}{r.partial ? '*' : ''}</text></g>); })}
      {ins.map((r, i) => { const w = Math.max(2, (r.v / maxV) * bw), y = top + i * rowH; return (
        <g key={r.id}><path d={`M${W / 2 + 6},${yc} C${W / 2},${yc} ${W / 2},${y + 12} ${rx},${y + 6 + (18 - Math.max(2, w / 4)) / 2}`} fill="none" stroke={col(r.kind, 'r')} strokeOpacity={0.35} strokeWidth={Math.max(1.5, w / 5)} />
          <rect x={rx} y={y + 4} width={w} height={18} fill={col(r.kind, 'r')} opacity={0.8} rx={2} />
          <text x={rx + bw + 6} y={y + 10} fontSize={11} fill={tcol(r.kind, 'r')} fontWeight={600}>{lab(r)}</text>
          <text x={rx + bw + 6} y={y + 22} fontSize={11} fill={tcol(r.kind, 'r')}>{fmtM(r.v)}{r.partial ? '*' : ''}</text></g>); })}
      <rect x={W / 2 - 6} y={yc - 14} width={12} height={28} rx={3} fill="#475569" />
      {!outs.length && <text x={lx} y={top + 16} textAnchor="end" fontSize={11} fill="#64748b">no flows</text>}
      {!ins.length && <text x={rx} y={top + 16} fontSize={11} fill="#64748b">no flows</text>}
      <text x={W / 2} y={H - 6} textAnchor="middle" fontSize={10} fill="#64748b">bucket out {fmtM(-B.totOut)} · bucket in {fmtM(B.totIn)} · {B.netTotal >= 0 ? `net new money ${fmtM(B.netTotal)}` : `net leaving ${fmtM(B.netTotal)}`}</text>
    </svg>
  );
}

function MoodChart({ eq, bd }: { eq: Score[]; bd: Score[] }) {
  const ids = ['6M', '3M', '1M', '1W']; const W = 640, H = 250, L = 44, R = 16, T = 14, B = 40;
  const X = (i: number) => L + (i * (W - L - R)) / (ids.length - 1), Y = (v: number) => T + ((100 - v) / 200) * (H - T - B);
  const series = [{ name: 'Equity', color: '#1d4ed8', s: eq }, { name: 'Bonds', color: '#0f766e', s: bd }];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label="Sentiment score over timeframes">
      {[-100, -40, -15, 0, 15, 40, 100].map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? '#94a3b8' : '#e5e7eb'} /><text x={L - 6} y={Y(v)} dy="0.35em" textAnchor="end" className="ch-t">{v}</text></g>)}
      <text x={W - R} y={Y(-40) + 12} textAnchor="end" fontSize={10} fill="#b91c1c">Fearful below −40</text>
      <text x={W - R} y={Y(40) - 6} textAnchor="end" fontSize={10} fill="#0f766e">Aggressive above +40</text>
      {ids.map((d, i) => <text key={d} x={X(i)} y={H - 16} textAnchor="middle" className="ch-t">{d}</text>)}
      {series.map((sr, si) => { const pts = ids.map((d, i) => ({ i, v: sr.s[idx(d)].score })).filter((p) => p.v != null) as { i: number; v: number }[]; return (
        <g key={sr.name}><polyline points={pts.map((p) => `${X(p.i)},${Y(p.v)}`).join(' ')} fill="none" stroke={sr.color} strokeWidth={2.4} />
          {pts.map((p) => <g key={p.i}><circle cx={X(p.i)} cy={Y(p.v)} r={4} fill={sr.color} /><text x={p.i === ids.length - 1 ? X(p.i) - 8 : X(p.i) + (si === 0 ? -8 : 8)} y={Y(p.v) + (si === 0 ? -8 : 16)} textAnchor={p.i === ids.length - 1 ? "end" : si === 0 ? "end" : "start"} fontSize={11} fontWeight={600} fill={sr.color}>{sgn(p.v)}</text></g>)}</g>); })}
    </svg>
  );
}

function MarketBlock({ market, rows, end, cross }: { market: 'equity' | 'bond'; rows: Row[]; end: string; cross: (wi: number) => { stocks: number | null; cash: number | null } }) {
  const risk = market === 'equity' ? EQ_RISK : BD_RISK, safe = market === 'equity' ? EQ_BROAD : BD_SAFE;
  const title = market === 'equity' ? 'Equity market' : 'Bond market';
  return (
    <div style={{ marginTop: 18 }}>
      <h3 style={{ fontSize: 18, borderBottom: '2px solid #e2e8f0', paddingBottom: 4 }}>{title}</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(540px, 1fr))', gap: 14 }}>
        {INS_PERIODS.map((pid) => { const wi = idx(pid); const sc = scoreOf(rows, wi, risk, safe); const nr = narrative(market, rows, wi, sc, cross(wi)); return (
          <div className="card" key={pid} style={{ padding: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><b>{PERIODS[wi].l}</b><span className="small muted">{fmtDate(shiftDate(end, PERIODS[wi]))} → {fmtDate(end)}</span></div>
            <MiniFromTo rows={rows} wi={wi} />
            <div className="small muted" style={{ marginTop: 2 }}>{(() => { const b = balanceNodes(rows, wi); return <>Rotation between buckets: {fmtM(b.rotation)} · {b.netTotal >= 0 ? <>Net new money from outside tracked ETFs: {fmtM(b.netTotal)}</> : <>Net money leaving tracked ETFs: {fmtM(b.netTotal)}</>}</>; })()} <Info title="Why left = right" text={BALANCE_TIP} /></div>
            <Gauge sc={sc} title="Investor mood" formula={market === 'equity' ? EQ_FORMULA : BD_FORMULA} />
            <div className="small" style={{ marginTop: 6 }}>{nr.sentences.map((s, i) => <p key={i} style={{ margin: '4px 0' }}>{s}</p>)}</div>
            <div style={{ display: 'flex', gap: 12, marginTop: 4 }} className="small"><span><i style={{ display: 'inline-block', width: 10, height: 10, background: '#dc2626', marginRight: 4 }} />net outflow</span><span><i style={{ display: 'inline-block', width: 10, height: 10, background: '#16a34a', marginRight: 4 }} />net inflow</span><span className="muted">* partial</span></div>
          </div>); })}
      </div>
    </div>
  );
}

export default function InsightsSection() {
  const end = TF.latestFlowDate;
  const eq = marketRows('equity', end), bd = marketRows('bond', end);
  const eqS = PERIODS.map((_, i) => scoreOf(eq, i, EQ_RISK, EQ_BROAD)), bdS = PERIODS.map((_, i) => scoreOf(bd, i, BD_RISK, BD_SAFE));
  const sum = (rs: Row[], i: number) => { const v = rs.map((r) => r.wins[i].flow).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const cross = (wi: number) => ({ stocks: sum(eq, wi), cash: bd.find((r) => r.id === 'cash')!.wins[wi].flow });
  const bondsEx = bd.filter((r) => r.id !== 'cash');

  const bullets = (market: 'equity' | 'bond', rows: Row[], sc: Score[]) => {
    const out: ReactNode[] = [];
    const w1 = idx('1W'), m1 = idx('1M'), m6 = idx('6M');
    const t1 = tops(rows, m1), tw = tops(rows, w1);
    const L = (a: Row[], wi: number) => a.slice(0, 3).map((r) => `${short(r.label)} (${fmtM(r.wins[wi].flow)}${r.wins[wi].status === 'partial' ? '*' : ''})`).join(', ');
    out.push(<>Over the last month, {market === 'equity' ? 'equity' : 'bond'} money left <b>{t1.outs.length ? L(t1.outs, m1) : 'no bucket'}</b> and went into <b>{t1.ins.length ? L(t1.ins, m1) : 'no bucket'}</b>.</>);
    out.push(<>Over the last week: left <b>{tw.outs.length ? L(tw.outs, w1) : 'no bucket'}</b>; arrived in <b>{tw.ins.length ? L(tw.ins, w1) : 'no bucket'}</b>.</>);
    const a = sc[m6].score, b = sc[w1].score;
    if (a != null && b != null) { const d = b - a; out.push(<>Mood: <b style={{ color: LABEL_COLORS[sc[w1].label] }}>{sc[w1].label}</b> over 1W (score {sgn(b)}) versus <b style={{ color: LABEL_COLORS[sc[m6].label] }}>{sc[m6].label}</b> over 6M (score {sgn(a)}). {Math.abs(d) < 10 ? 'The mood is broadly unchanged.' : d > 0 ? 'Risk appetite has risen from the 6-month picture to the 1-week picture.' : 'Risk appetite has fallen from the 6-month picture to the 1-week picture (more defensive).'}</>); }
    const s6 = tops(rows, m6); out.push(<>Over 6 months the biggest outflow was <b>{s6.outs.length ? `${short(s6.outs[0].label)} (${fmtM(s6.outs[0].wins[m6].flow)}${s6.outs[0].wins[m6].status === 'partial' ? '*' : ''})` : 'none'}</b> and the biggest inflow was <b>{s6.ins.length ? `${short(s6.ins[0].label)} (${fmtM(s6.ins[0].wins[m6].flow)}${s6.ins[0].wins[m6].status === 'partial' ? '*' : ''})` : 'none'}</b>.</>);
    return out;
  };

  return (
    <div className="card" id="insights" style={{ marginTop: 18 }}>
      <h2 style={{ fontSize: 22 }}>Timeframe insights: where money moved and what investors are feeling <Info text="Built from the same net ETF flows as the heatmap above. Charts show the top outflow and inflow buckets per timeframe; the mood score is a transparent rule described in its tooltip; the text is generated from the numbers by fixed rules." /></h2>
      <p className="muted small">Latest published flow date: <b>{fmtDate(end)}</b>. Equity and bonds are analysed separately. * = partial data (a fund missing recent days, or whole-month data used). Analysis, not financial advice; US-listed ETF flows only.</p>
      <div className="cards2">
        <div className="card" style={{ background: '#f8fafc' }}><h3>Equity: what&apos;s really happening</h3><ul className="list small">{bullets('equity', eq, eqS).map((b, i) => <li key={i}>{b}</li>)}</ul></div>
        <div className="card" style={{ background: '#f8fafc' }}><h3>Bonds: what&apos;s really happening</h3><ul className="list small">{bullets('bond', bd, bdS).map((b, i) => <li key={i}>{b}</li>)}
          <li>Cross-market, last month: stocks <b>{fmtM(cross(idx('1M')).stocks)}</b>, bonds excluding cash <b>{fmtM(sum(bondsEx, idx('1M')))}</b>, cash/T-bills <b>{fmtM(cross(idx('1M')).cash)}</b>.</li></ul></div>
      </div>
      <MarketBlock market="equity" rows={eq} end={end} cross={cross} />
      <MarketBlock market="bond" rows={bd} end={end} cross={cross} />
      <div className="card" style={{ marginTop: 18 }}>
        <h3>Cross-market strip: stocks vs bonds vs cash <Info text="Sum of net flows of the tracked buckets in each group for each timeframe. Stocks = the equity buckets; bonds = bond buckets excluding cash; cash = T-bill ETFs." /></h3>
        <table className="tbl"><thead><tr>{INS_PERIODS.map((p) => <th key={p}>{p}</th>)}</tr></thead><tbody>
          <tr><td>Stock ETF buckets</td><td /><>{INS_PERIODS.map((p) => <td key={p}>{fmtM(sum(eq, idx(p)))}</td>)}</></tr>
          <tr><td>Bond ETF buckets (ex cash)</td><td /><>{INS_PERIODS.map((p) => <td key={p}>{fmtM(sum(bondsEx, idx(p)))}</td>)}</></tr>
          <tr><td>Cash / T-bill ETFs</td><td /><>{INS_PERIODS.map((p) => <td key={p}>{fmtM(cross(idx(p)).cash)}</td>)}</></tr>
        </tbody></table>
      </div>
      <div className="card" style={{ marginTop: 18 }}>
        <h3>How the mood changed over time <Info text="Sentiment score (−100 fearful to +100 aggressive) for the 6M, 3M, 1M and 1W windows, plotted from the longest window to the shortest, for equity and bonds. Each point describes flows over that whole window, so it is not a daily series. A rising line means risk appetite improved in the more recent, shorter windows." /></h3>
        <MoodChart eq={eqS} bd={bdS} />
        <div className="small" style={{ display: 'flex', gap: 16 }}><span><i style={{ display: 'inline-block', width: 12, height: 3, background: '#1d4ed8', marginRight: 4, verticalAlign: 'middle' }} />Equity score</span><span><i style={{ display: 'inline-block', width: 12, height: 3, background: '#0f766e', marginRight: 4, verticalAlign: 'middle' }} />Bond score</span></div>
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>Analysis, not financial advice. Based on US-listed ETF flows only; Vanguard funds with monthly-only data are excluded. Sentiment labels are our own rule of thumb.</p>
    </div>
  );
}
