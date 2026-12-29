'use client';
import { useEffect, useState } from 'react';
import EditionSwitch from '../EditionSwitch';
import Info from '../Info';
import Pie, { Slice } from '../Pie';
import { fmtDate } from '@/lib/calc';
import { ALL_BUCKETS, INDIA, INDIA_TREND, PERIODS, amfiWindow, classify, fmtCr, fmtCrAbs, fmtLevel, monthsFor, type PeriodId } from '@/lib/india';

const TABS = [
  { id: 'size', l: 'India market size' },
  { id: 'flow', l: 'Who is moving the market' },
  { id: 'bond', l: 'Bonds, G-Sec & RBI' },
  { id: 'tf', l: 'Money flows by timeframe' },
  { id: 'now', l: 'Where money is moving now' },
  { id: 'trend', l: 'Trend & Conclusion' },
  { id: 'methods', l: 'Methods & sources' },
];
const COLORS = ['#1d4ed8', '#0e7490', '#7c3aed', '#b45309', '#0f766e', '#be185d', '#ca8a04', '#0369a1', '#15803d', '#c2410c', '#4338ca', '#64748b', '#0891b2', '#a16207', '#e11d48', '#65a30d', '#9333ea', '#475569', '#0f172a', '#78716c'];

function Pending({ reason }: { reason?: string }) {
  return <div className="pending-banner small"><b>pending</b>{reason ? ` — ${reason}` : ''}</div>;
}

function Freshness() {
  const s = INDIA.sources as any[];
  const latest = (id: string) => s.find((x) => x.id === id)?.latest || (s.find((x) => x.id === id)?.status === 'pending' ? 'pending' : 'n/a');
  return (
    <section className="fresh" aria-label="Data freshness and sources">
      <div className="fresh-h"><b>Data freshness &amp; sources</b> <Info title="How to read this strip" text="Last refreshed is when the India pipeline last ran (IST). Each source shows the latest published date. Missing sources stay pending or n/a, never ₹0. * marks a partial window." /></div>
      <div className="fresh-grid">
        <div className="fresh-item"><span className="fresh-k">Last refreshed</span><span className="fresh-v">{INDIA.builtAtIST}</span></div>
        <div className="fresh-item"><span className="fresh-k">NSE / BSE daily</span><span className="fresh-v">{latest('nse_allIndices')}</span><span className="fresh-s">FII/DII {latest('nse_fiidii')}</span></div>
        <div className="fresh-item"><span className="fresh-k">NSDL FPI</span><span className="fresh-v">daily {latest('nsdl_daily')}</span><span className="fresh-s">fortnightly {latest('nsdl_fortnight')}</span></div>
        <div className="fresh-item"><span className="fresh-k">AMFI monthly</span><span className="fresh-v">{latest('amfi_monthly')}</span><span className="fresh-s">NAV {INDIA.amfi?.nav?.goldEtfs?.[0]?.date ?? latest('amfi_nav')}</span></div>
        <div className="fresh-item"><span className="fresh-k">RBI WSS</span><span className="fresh-v">{latest('rbi_wss')}</span><span className="fresh-s">fortnightly deposits</span></div>
        <div className="fresh-item"><span className="fresh-k">FBIL G-Sec</span><span className="fresh-v">{latest('fbil_gsec')}</span></div>
      </div>
      <div className="fresh-src"><span className="fresh-k">Sources</span>{['NSE', 'NSDL FPI', 'AMFI', 'RBI', 'FBIL', 'Yahoo Finance', 'BIS/SEBI debt snapshot'].map((x) => <span className="fresh-badge" key={x}>{x}</span>)}</div>
      <div className="fresh-note">Missing data is shown as pending or n/a, never ₹0. Analysis only, not SEBI-registered investment advice.</div>
    </section>
  );
}

function SizeTab({ usd, fx }: { usd: boolean; fx: number | null }) {
  const [mode, setMode] = useState<'size' | 'sector'>('size');
  const [active, setActive] = useState<string | null>(null);
  const sectors = INDIA.factsheets?.nifty500?.sectors ?? [];
  const slices: Slice[] = sectors.map((s: any, i: number) => ({ id: s.name, label: s.name, value: s.weight, color: COLORS[i % COLORS.length], sub: `Nifty 500 factsheet ${INDIA.factsheets.nifty500.asOf}`, desc: 'Published sector weight of the Nifty 500, not a rupee market-cap.' }));
  const idx = INDIA.nseIndices?.indices ?? {};
  const mcap = INDIA.marketCap;
  return (
    <div className="tab-body">
      <div className="head-row">
        <div>
          <h2>India market size <Info title="What this tab shows" text="NSE total market capitalisation is the published rupee total. The requested non-overlapping rupee pie (Nifty 50, Next 50, Midcap 150, Smallcap 250, rest of NSE/BSE) needs free-float market-cap totals that were not machine-readable on this run, so those slices stay pending. The sector toggle uses published Nifty 500 factsheet weights." /></h2>
          <p className="muted">NSE listed market cap and Nifty index levels. Figures in {usd ? 'USD' : '₹ crore'} where a rupee amount exists.</p>
        </div>
        <div className="seg"><button className={mode === 'size' ? 'on' : ''} onClick={() => setMode('size')}>Market-cap tiers</button><button className={mode === 'sector' ? 'on' : ''} onClick={() => setMode('sector')}>Nifty 500 by sector</button></div>
      </div>
      <div className="kpi-strip">
        <div className="kpi"><span className="l">NSE total market cap <Info text="NSE pre-open totalmarketcap, converted from rupees to ₹ crore. Source and timestamp on the card." /></span><span className="k">{mcap?.status === 'ok' ? (usd && fx ? `$${((mcap.inr) / fx / 1e12).toFixed(2)}T` : `₹${(mcap.crore / 1e5).toFixed(2)} lakh Cr`) : 'pending'}</span><span className="muted small">{mcap?.asOf}</span></div>
        {['nifty50', 'next50', 'midcap150', 'smallcap250', 'nifty500'].map((k) => (
          <div className="kpi" key={k}><span className="l">{idx[k]?.name ?? k}</span><span className="k">{fmtLevel(idx[k]?.last)}</span><span className="muted small">{idx[k]?.percentChange != null ? `${idx[k].percentChange}%` : 'n/a'} · {INDIA.nseIndices?.asOf}</span></div>
        ))}
      </div>
      {mode === 'size' && (
        <div className="card">
          <h3>Non-overlapping rupee pie <Info text="A pie needs published market-cap totals for each tier. Index levels cannot be used as sizes. Yahoo quote marketCap returned 401 from this environment, and Nifty factsheets did not yield a rupee free-float total in extracted text." /></h3>
          <Pending reason={INDIA.sizeSlices?.reason} />
          <table className="tbl" style={{ marginTop: 12 }}><thead><tr><th>Slice</th><th>Market cap</th><th>Index level</th><th>Source</th></tr></thead>
            <tbody>
              {[['Nifty 50', 'nifty50'], ['Nifty Next 50', 'next50'], ['Nifty Midcap 150', 'midcap150'], ['Nifty Smallcap 250', 'smallcap250'], ['Rest of NSE/BSE', '']].map(([lab, k]) => (
                <tr key={lab}><td>{lab}</td><td className="pending">pending</td><td>{k ? fmtLevel(idx[k]?.last) : 'n/a'}</td><td className="small">{k ? `NSE allIndices ${INDIA.nseIndices?.asOf}` : 'Would be NSE total minus the four tiers, once those totals are published'}</td></tr>
              ))}
            </tbody></table>
        </div>
      )}
      {mode === 'sector' && (
        <div className="card grid-pie">
          <div>
            <h3>Nifty 500 sector weights <Info text="Weights from the NSE Indices Nifty 500 factsheet. These are percentages of the index, not rupee market caps." /></h3>
            {slices.length ? <Pie slices={slices} total={slices.reduce((a, s) => a + s.value, 0)} onHover={setActive} active={active} aria="Nifty 500 sector weights" center="Nifty 500" totalLabel="sector weights" format={(v) => `${v.toFixed(2)}%`} /> : <Pending reason="Nifty 500 factsheet sectors pending" />}
          </div>
          <div className="legend">{slices.map((s) => <div className={`lg-row${active === s.id ? ' act' : ''}`} key={s.id}><span className="sw" style={{ background: s.color }} /><span className="lg-l">{s.label}</span><span className="lg-v">{s.value.toFixed(2)}%</span></div>)}</div>
        </div>
      )}
    </div>
  );
}

function Spillover() {
  const s = INDIA.spillover;
  const cell = (lab: string, v: number | null, asOf: string | null, src: string, tip: string) => (
    <div className="kpi"><span className="l">{lab} <Info text={tip} /></span><span className="k">{v == null ? 'n/a' : fmtLevel(v, 3)}</span><span className="muted small">{asOf ? fmtDate(asOf) : 'pending'} · {src}</span></div>
  );
  return (
    <div className="card">
      <h3>Global spillover strip <Info text="Four market prices plus the US 10Y minus India 10Y spread. Used as context above India flow charts. Not a forecast." /></h3>
      <div className="kpi-strip">
        {cell('USD/INR', s.usdinr.value, s.usdinr.asOf, s.usdinr.source, 'Yahoo Finance USDINR=X last close.')}
        {cell('US 10Y', s.us10y.value, s.us10y.asOf, s.us10y.source, 'Yahoo Finance ^TNX, percent.')}
        {cell('India 10Y G-Sec', s.india10y.value, s.india10y.asOf, s.india10y.source, 'FBIL 10-year par yield, semi-annual YTM.')}
        {cell('Brent crude', s.brent.value, s.brent.asOf, s.brent.source, 'Yahoo Finance BZ=F, USD per barrel.')}
        {cell('US10Y − India10Y', s.us10MinusIndia10.value, null, 'computed from the two published yields', s.us10MinusIndia10.note)}
      </div>
    </div>
  );
}

function FlowTab({ usd, fx }: { usd: boolean; fx: number | null }) {
  const nse = Array.isArray(INDIA.fiiDii?.nseLatest) ? INDIA.fiiDii.nseLatest : [];
  const nsdl = INDIA.fiiDii?.nsdlDaily;
  const oi = INDIA.participantOi?.rows ?? [];
  const lastOi = oi[oi.length - 1];
  const nifty = INDIA.yahoo?.nifty50?.series ?? [];
  const mid = INDIA.yahoo?.smallcap?.series ?? [];
  return (
    <div className="tab-body">
      <div className="head-row"><div>
        <h2>Who is moving the market <Info title="FII vs DII vs Retail" text="NSE provisional cash-market FII/FPI and DII net flows, shown next to NSDL custodian-confirmed FPI. Retail/HNI is pending because no official daily retail series is published. Pair cash FII with FII index-futures long/short from NSE participant-wise open interest." /></h2>
        <p className="muted">Latest published cash session. A Nifty drop with DII buying and FII selling is domestic absorption; both selling is broad selling.</p>
      </div></div>
      <Spillover />
      <div className="cards3">
        {nse.map((r: any) => (
          <div className="card" key={r.category}><h3>{r.category} <Info text="NSE fiidiiTradeReact provisional cash market, ₹ crore." /></h3>
            <div className={`k ${r.net < 0 ? 'neg' : 'pos'}`}>{fmtCr(r.net, usd, fx)}</div>
            <p className="small muted">Buy {fmtCrAbs(r.buy, usd, fx)} · Sell {fmtCrAbs(r.sell, usd, fx)} · {fmtDate(r.date)}</p></div>
        ))}
        <div className="card"><h3>Retail / HNI <Info text={INDIA.retail?.reason} /></h3><div className="k pending">pending</div><p className="small muted">{INDIA.retail?.reason}</p></div>
      </div>
      <div className="card">
        <h3>NSDL confirmed FPI, {nsdl?.asOf ? fmtDate(nsdl.asOf) : 'pending'} <Info text="Custodian-confirmed daily FPI. Equity net can differ from NSE provisional FII because of timing and coverage." /></h3>
        {nsdl?.status === 'ok' ? <p>Equity net investment: <b className={nsdl.equityNetCr < 0 ? 'neg' : 'pos'}>{fmtCr(nsdl.equityNetCr, usd, fx)}</b> · NSDL Latest.aspx</p> : <Pending reason={nsdl?.reason} />}
      </div>
      <div className="card">
        <h3>FII index futures long / short <Info text="NSE participant-wise open interest. Long/short ratio = Future Index Long ÷ Future Index Short for client type FII. Extra B." /></h3>
        {lastOi ? <p>On {fmtDate(lastOi.d)}: long {fmtLevel(lastOi.indexFutLong, 0)} · short {fmtLevel(lastOi.indexFutShort, 0)} · ratio <b>{fmtLevel(lastOi.longShortRatio, 2)}</b>. Source: NSE fao_participant_oi archive.</p> : <Pending reason="participant OI pending" />}
        <div className="tbl-scroll"><table className="tbl"><thead><tr><th>Date</th><th>FII index fut long</th><th>Short</th><th>Long/short</th></tr></thead>
          <tbody>{oi.slice(-10).reverse().map((r: any) => <tr key={r.d}><td>{fmtDate(r.d)}</td><td>{fmtLevel(r.indexFutLong, 0)}</td><td>{fmtLevel(r.indexFutShort, 0)}</td><td>{fmtLevel(r.longShortRatio, 2)}</td></tr>)}</tbody></table></div>
      </div>
      <div className="card">
        <h3>Nifty 50 and Nifty Smallcap vs latest FII/DII day <Info text="Price change is not a flow. Overlay helps see whether a drop lined up with foreign selling." /></h3>
        <p className="small">Nifty 50 last {fmtLevel(INDIA.nseIndices?.indices?.nifty50?.last)} ({INDIA.nseIndices?.indices?.nifty50?.percentChange}%) · Smallcap 250 {fmtLevel(INDIA.nseIndices?.indices?.smallcap250?.last)} ({INDIA.nseIndices?.indices?.smallcap250?.percentChange}%) · Midcap 150 {fmtLevel(INDIA.nseIndices?.indices?.midcap150?.last)} · Yahoo history through {INDIA.yahoo?.nifty50?.asOf}. Smallcap Yahoo series points: {mid.length}; Nifty points: {nifty.length}.</p>
      </div>
      <PrimaryCard usd={usd} fx={fx} />
    </div>
  );
}

function PrimaryCard({ usd, fx }: { usd: boolean; fx: number | null }) {
  const p = INDIA.primary;
  const rows = Array.isArray(p?.raw) ? p.raw : [];
  return (
    <div className="card">
      <h3>Primary market drain <Info text="Extra A. Current NSE IPO/OFS issues. Issue size is shares offered, not rupee proceeds, unless a price band is published. QIP and block deals stay pending when no daily total is published." /></h3>
      {p?.status === 'ok' ? (
        <div className="tbl-scroll"><table className="tbl"><thead><tr><th>Company</th><th>Type</th><th>Price band</th><th>Shares offered</th><th>Window</th></tr></thead>
          <tbody>{rows.map((r: any) => <tr key={r.symbol}><td>{r.companyName}</td><td>{r.issueType}</td><td>{r.issuePrice}</td><td>{r.noOfSharesOffered ?? r.issueSize}</td><td>{r.issueStartDate} → {r.issueEndDate}</td></tr>)}</tbody></table></div>
      ) : <Pending reason={p?.reason} />}
      <p className="small muted">OFS total: {p?.ofs?.status === 'pending' ? 'pending' : 'see issues'} · QIP: pending · promoter blocks: pending. Source: {p?.url}</p>
    </div>
  );
}

function BondTab() {
  const g = INDIA.fbil?.gsec;
  const want = [0.25, 2, 5, 10, 30];
  const curve = (g?.tenors ?? []).filter((t: any) => want.some((w) => Math.abs(t.tenorYears - w) < 1e-9));
  const tb = INDIA.fbil?.tbill;
  const t91 = (tb?.rows ?? []).find((r: any) => r.tenorName === '3 Months');
  const rbi = INDIA.rbi;
  const amfi = INDIA.amfi?.months ?? [];
  const last = amfi[amfi.length - 1];
  const debtCats = ['Overnight Fund', 'Liquid Fund', 'Short Term Fund', 'Gilt Fund', 'Corporate Bond Fund', 'Credit Risk Fund'];
  return (
    <div className="tab-body">
      <div className="head-row"><div>
        <h2>Indian bond, G-Sec &amp; RBI liquidity <Info text="FBIL par yields and T-bill rates, RBI repo and WSS deposits, AMFI debt-fund flows. AAA spreads and CCIL stock splits stay pending when unpublished." /></h2>
        <p className="muted">Yields in percent. Debt-fund flows in ₹ crore from the latest AMFI month.</p>
      </div></div>
      <div className="kpi-strip">
        <div className="kpi"><span className="l">Repo rate</span><span className="k">{rbi.repo?.repo != null ? `${rbi.repo.repo.toFixed(2)}%` : 'pending'}</span><span className="muted small">RBI homepage {rbi.repo?.asOf}</span></div>
        <div className="kpi"><span className="l">91D / 3M T-bill</span><span className="k">{t91 ? `${t91.rate}%` : 'n/a'}</span><span className="muted small">FBIL {tb?.asOf}</span></div>
        <div className="kpi"><span className="l">10Y G-Sec</span><span className="k">{INDIA.spillover.india10y.value != null ? `${INDIA.spillover.india10y.value}%` : 'n/a'}</span><span className="muted small">FBIL {INDIA.spillover.india10y.asOf}</span></div>
        <div className="kpi"><span className="l">Net LAF</span><span className="k pending">pending</span><span className="muted small">{rbi.laf?.reason}</span></div>
        <div className="kpi"><span className="l">AAA spread</span><span className="k pending">pending</span></div>
      </div>
      <div className="card">
        <h3>G-Sec yield curve <Info text="FBIL par yield, semi-annual YTM. Tenors requested: 91D T-bill, 2Y, 5Y, 10Y, 30Y. 91D comes from the FBIL T-bill curve (3 Months)." /></h3>
        {g?.status === 'ok' ? (
          <table className="tbl"><thead><tr><th>Tenor</th><th>YTM semi-annual</th><th>Source date</th></tr></thead>
            <tbody>
              <tr><td>91D / 3M T-bill</td><td>{t91 ? `${t91.rate}%` : 'n/a'}</td><td>{tb?.asOf}</td></tr>
              {curve.map((t: any) => <tr key={t.tenorYears}><td>{t.tenorYears}Y</td><td>{t.ytmSemi}%</td><td>{g.asOf}</td></tr>)}
            </tbody></table>
        ) : <Pending reason={g?.reason} />}
      </div>
      <div className="cards2">
        <div className="card"><h3>Debt market size <Info text="BIS government securities and SEBI corporate bonds from the committed global bond snapshot. G-Sec / SDL / T-bill split is pending without a CCIL/RBI stock file." /></h3>
          <p>Government securities: {INDIA.debtSize?.govtInrT != null ? `₹${INDIA.debtSize.govtInrT} lakh crore` : 'n/a'} · BIS {INDIA.debtSize?.asOfGovt}</p>
          <p>Corporate bonds: {INDIA.debtSize?.corpInrT != null ? `₹${INDIA.debtSize.corpInrT} lakh crore` : 'n/a'} · SEBI snapshot</p>
          <Pending reason={INDIA.debtSize?.gsecSplit?.reason} />
        </div>
        <div className="card"><h3>RBI WSS deposits <Info text="Scheduled commercial bank deposits. Demand ≈ CASA (current + savings). Time = term deposits. Figures ₹ crore." /></h3>
          {rbi.wss?.status === 'ok' ? <>
            <p>Aggregate deposits: <b>₹{fmtLevel(rbi.wss.aggregateDepositsCr, 0)} Cr</b></p>
            <p>Demand (CASA): ₹{fmtLevel(rbi.wss.demandDepositsCr, 0)} Cr · Time: ₹{fmtLevel(rbi.wss.timeDepositsCr, 0)} Cr</p>
            <p className="small muted">Outstanding as on {rbi.wss.asOf}. {rbi.wss.note}</p>
          </> : <Pending reason={rbi.wss?.reason} />}
        </div>
      </div>
      <div className="card">
        <h3>AMFI debt fund flows, {last?.month ?? 'pending'} <Info text="Net inflow/outflow and AUM from the AMFI monthly report. Latest published month is the default window." /></h3>
        {last ? <table className="tbl"><thead><tr><th>Category</th><th>Mobilised</th><th>Redeemed</th><th>Net</th><th>AUM</th><th>Redemption ratio</th></tr></thead>
          <tbody>{(last.categories ?? []).filter((c: any) => debtCats.includes(c.name)).map((c: any) => (
            <tr key={c.name}><td>{c.name}</td><td>{fmtCrAbs(c.mobilized)}</td><td>{fmtCrAbs(c.redeemed)}</td><td className={c.net < 0 ? 'neg' : 'pos'}>{fmtCr(c.net)}</td><td>{fmtCrAbs(c.aum)}</td><td>{c.mobilized ? `${((c.redeemed / c.mobilized) * 100).toFixed(1)}%` : 'n/a'}</td></tr>
          ))}</tbody></table> : <Pending reason="AMFI monthly pending" />}
      </div>
    </div>
  );
}

function TfTab({ usd, fx }: { usd: boolean; fx: number | null }) {
  const [pid, setPid] = useState<PeriodId>('1M');
  const months = INDIA.amfi?.months ?? [];
  const n = monthsFor(pid);
  const rows = ALL_BUCKETS.map((b) => ({ ...b, win: amfiWindow(months, b.names, n) }));
  const fii = INDIA.fiiDii?.nseLatest;
  return (
    <div className="tab-body">
      <div className="head-row"><div>
        <h2>Money flows by timeframe <Info text="Default All-Asset India view uses AMFI category net flows. 1W is n/a because AMFI is monthly. Windows use published months only; missing months are not interpolated. FII net is shown beside the chart from NSE/NSDL." /></h2>
        <p className="muted">Latest AMFI month: <b>{INDIA.amfi?.latest ?? 'pending'}</b>. Default window is the latest published month, not an empty pending day.</p>
      </div>
        <div className="seg">{PERIODS.map((p) => <button key={p} className={pid === p ? 'on' : ''} onClick={() => setPid(p)}>{p}</button>)}</div>
      </div>
      <Spillover />
      <div className="card">
        <h3>All-asset India view, {pid} <Info text="From→to uses AMFI net flows. Balancing node: Net new domestic/foreign money when inflows exceed outflows, or Net money leaving when outflows exceed inflows, so left equals right." /></h3>
        <FromToIndia rows={rows} usd={usd} fx={fx} />
      </div>
      <div className="card">
        <h3>Heatmap: bucket × timeframe <Info text="AMFI net flow. 1W = n/a (monthly cadence). * would mark a partial window; missing stays n/a." /></h3>
        <div className="tbl-scroll"><table className="tbl hmt"><thead><tr><th>Bucket</th>{PERIODS.map((p) => <th key={p}>{p}</th>)}</tr></thead>
          <tbody>{ALL_BUCKETS.map((b) => <tr key={b.id}><td>{b.label}</td>{PERIODS.map((p) => { const w = amfiWindow(months, b.names, monthsFor(p)); return <td key={p} className="hm">{w.flow == null ? 'n/a' : fmtCr(w.flow, usd, fx)}</td>; })}</tr>)}</tbody></table></div>
      </div>
      <div className="card">
        <h3>Monthly pace (₹ Cr / month) <Info text="Window flow divided by months in the window. 1W is n/a." /></h3>
        <table className="tbl"><thead><tr><th>Bucket</th>{PERIODS.map((p) => <th key={p}>{p}</th>)}</tr></thead>
          <tbody>{ALL_BUCKETS.map((b) => <tr key={b.id}><td>{b.label}</td>{PERIODS.map((p) => { const m = monthsFor(p); const w = amfiWindow(months, b.names, m); return <td key={p}>{w.flow == null || !m ? 'n/a' : fmtCr(w.flow / m, usd, fx)}</td>; })}</tr>)}</tbody></table>
      </div>
      <SectorRotation />
      <CashIndia />
      <InsightsIndia />
      <SipCard />
    </div>
  );
}

function FromToIndia({ rows, usd, fx }: { rows: any[]; usd: boolean; fx: number | null }) {
  const known = rows.filter((r) => r.win.flow != null);
  const outs = known.filter((r) => r.win.flow < 0);
  const ins = known.filter((r) => r.win.flow > 0);
  const totOut = -outs.reduce((a, r) => a + r.win.flow, 0);
  const totIn = ins.reduce((a, r) => a + r.win.flow, 0);
  const net = totIn - totOut;
  if (!known.length) return <Pending reason="No AMFI bucket has a published net flow for this window." />;
  return (
    <div>
      <div className="balance-sum small">
        <span>Inflows {fmtCr(totIn, usd, fx)}</span>
        <span>Outflows {fmtCr(-totOut, usd, fx)}</span>
        {net >= 0 ? <span>Net new domestic/foreign money {fmtCr(net, usd, fx)}</span> : <span>Net money leaving {fmtCr(net, usd, fx)}</span>}
      </div>
      <div className="cards2">
        <div><b>Leaving</b>{outs.map((r) => <div key={r.id} className="bar-row"><span>{r.label}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${Math.min(100, (Math.abs(r.win.flow) / Math.max(totOut, totIn, 1)) * 100)}%`, background: '#dc2626' }} /></div><span className="neg">{fmtCr(r.win.flow, usd, fx)}</span></div>)}
          {net > 0 && <div className="bar-row"><span>Net new domestic/foreign money</span><div /><span className="pos">{fmtCr(net, usd, fx)}</span></div>}
        </div>
        <div><b>Arriving</b>{ins.map((r) => <div key={r.id} className="bar-row"><span>{r.label}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${Math.min(100, (r.win.flow / Math.max(totOut, totIn, 1)) * 100)}%`, background: '#16a34a' }} /></div><span className="pos">{fmtCr(r.win.flow, usd, fx)}</span></div>)}
          {net < 0 && <div className="bar-row"><span>Net money leaving</span><div /><span className="neg">{fmtCr(net, usd, fx)}</span></div>}
        </div>
      </div>
    </div>
  );
}

function SectorRotation() {
  const idx = INDIA.nseIndices?.indices ?? {};
  const keys = [['bank', 'Nifty Bank'], ['psubank', 'Nifty PSU Bank'], ['it', 'Nifty IT'], ['auto', 'Nifty Auto'], ['pharma', 'Nifty Pharma'], ['fmcg', 'Nifty FMCG'], ['energy', 'Nifty Energy'], ['metal', 'Nifty Metal'], ['realty', 'Nifty Realty'], ['infra', 'Nifty Infra'], ['consumption', 'Nifty Consumption']];
  const nifty = idx.nifty50?.perChange30d;
  return (
    <div className="card">
      <h3>Nifty sector rotation <Info text="Relative strength = sector 30-day percent change minus Nifty 50 30-day percent change, from NSE allIndices. NSDL fortnightly sector FPI is pending on this run. AMFI sectoral/thematic fund flows are monthly. Delivery % is the NSE EQ median, not a sector split." /></h3>
      <p className="small muted">NSDL fortnightly sector flows: {INDIA.fiiDii?.fortnight?.status === 'ok' ? 'loaded' : 'pending'}. Median delivery {INDIA.delivery?.medianDelivPct != null ? `${INDIA.delivery.medianDelivPct.toFixed(1)}%` : 'n/a'} on {INDIA.delivery?.asOf}.</p>
      <table className="tbl"><thead><tr><th>Sector</th><th>Level</th><th>30d %</th><th>Relative strength vs Nifty 50</th></tr></thead>
        <tbody>{keys.map(([k, lab]) => { const x = idx[k]; const rs = x?.perChange30d != null && nifty != null ? x.perChange30d - nifty : null; return <tr key={k}><td>{lab}</td><td>{fmtLevel(x?.last)}</td><td>{x?.perChange30d != null ? `${x.perChange30d}%` : 'n/a'}</td><td>{rs == null ? 'n/a' : `${rs > 0 ? '+' : ''}${rs.toFixed(2)} pp`}</td></tr>; })}</tbody></table>
      <p className="small">AMFI sectoral equity net, latest month: {fmtCr((INDIA.amfi?.months ?? []).at(-1)?.categories?.find((c: any) => c.name === 'Sectoral Fund' && c.section === 'Equity Schemes')?.net)} · Thematic: {fmtCr((INDIA.amfi?.months ?? []).at(-1)?.categories?.find((c: any) => c.name === 'Thematic Fund')?.net)}</p>
    </div>
  );
}

function CashIndia() {
  const w = INDIA.rbi?.wss;
  const last = (INDIA.amfi?.months ?? []).at(-1);
  const liquidAum = last ? ['Liquid Fund', 'Overnight Fund'].reduce((a, n) => a + (last.categories.find((c: any) => c.name === n)?.aum ?? 0), 0) : null;
  return (
    <div className="card">
      <h3>Where new Indian cash comes from <Info text="RBI WSS deposits, AMFI liquid/overnight AUM, NSDL FPI. M3, currency with the public, SIP book and windows shorter than the series cadence show n/a." /></h3>
      <table className="tbl"><thead><tr><th>Pool</th><th>Latest</th><th>Cadence</th><th>1W</th><th>1M</th></tr></thead>
        <tbody>
          <tr><td>SCB aggregate deposits</td><td>{w?.aggregateDepositsCr != null ? `₹${fmtLevel(w.aggregateDepositsCr, 0)} Cr` : 'pending'}</td><td>fortnightly</td><td>n/a</td><td>n/a (level, not a monthly flow)</td></tr>
          <tr><td>CASA / demand deposits</td><td>{w?.demandDepositsCr != null ? `₹${fmtLevel(w.demandDepositsCr, 0)} Cr` : 'pending'}</td><td>fortnightly</td><td>n/a</td><td>n/a</td></tr>
          <tr><td>Term deposits</td><td>{w?.timeDepositsCr != null ? `₹${fmtLevel(w.timeDepositsCr, 0)} Cr` : 'pending'}</td><td>fortnightly</td><td>n/a</td><td>n/a</td></tr>
          <tr><td>M3</td><td>pending</td><td>fortnightly</td><td>n/a</td><td>n/a</td></tr>
          <tr><td>Currency with the public</td><td>pending</td><td>fortnightly</td><td>n/a</td><td>n/a</td></tr>
          <tr><td>AMFI SIP book</td><td>pending</td><td>monthly</td><td>n/a</td><td>pending</td></tr>
          <tr><td>Liquid + overnight AUM</td><td>{liquidAum != null ? fmtCrAbs(liquidAum) : 'n/a'}</td><td>monthly</td><td>n/a</td><td>{last?.month}</td></tr>
          <tr><td>FPI equity net (NSDL daily)</td><td>{fmtCr(INDIA.fiiDii?.nsdlDaily?.equityNetCr)}</td><td>daily</td><td>see flow tab</td><td>n/a (month history pending)</td></tr>
        </tbody></table>
    </div>
  );
}

function InsightsIndia() {
  const months = INDIA.amfi?.months ?? [];
  const last = months.at(-1);
  const mid = last?.categories?.find((c: any) => c.name === 'Mid Cap Fund')?.net;
  const small = last?.categories?.find((c: any) => c.name === 'Small Cap Fund')?.net;
  const large = last?.categories?.find((c: any) => c.name === 'Large Cap Fund')?.net;
  const liquid = last ? (last.categories.find((c: any) => c.name === 'Liquid Fund')?.net ?? 0) + (last.categories.find((c: any) => c.name === 'Overnight Fund')?.net ?? 0) : null;
  const gold = last?.categories?.find((c: any) => c.name === 'Gold ETF')?.net;
  const vix = INDIA.nseIndices?.indices?.vix?.last;
  const oi = (INDIA.participantOi?.rows ?? []).at(-1);
  let score: number | null = null;
  if (mid != null && small != null && large != null && liquid != null && gold != null) {
    const risk = (mid + small) - large;
    const safe = liquid + gold;
    const denom = Math.abs(mid) + Math.abs(small) + Math.abs(large) + Math.abs(liquid) + Math.abs(gold) || 1;
    score = Math.round(100 * (risk - safe) / denom);
  }
  const label = score == null ? 'Not enough data' : score < -40 ? 'Fearful' : score < -15 ? 'Cautious' : score < 15 ? 'Neutral' : score < 40 ? 'Risk-on' : 'Aggressive';
  return (
    <div className="cards2">
      <div className="card"><h3>Equity psychology <Info title="Sentiment formula" text="Score = 100 × ((Mid+Small − Large) − (Liquid+Gold)) / sum of absolute nets of those buckets, using the latest AMFI month. Labels: Fearful < −40, Cautious < −15, Neutral < 15, Risk-on < 40, else Aggressive. India VIX and FII futures ratio are shown beside the score and do not change the formula." /></h3>
        <div className="k">{label}</div>
        <p className="small">Score {score == null ? 'n/a' : score} · India VIX {fmtLevel(vix)} · FII fut L/S {fmtLevel(oi?.longShortRatio, 2)}</p>
        <p className="small muted">Latest AMFI month {last?.month}: large {fmtCr(large)}, mid {fmtCr(mid)}, small {fmtCr(small)}.</p>
      </div>
      <div className="card"><h3>Debt / liquidity psychology <Info text="Compares gilt + corporate debt fund nets with liquid/overnight nets in the latest AMFI month." /></h3>
        <p>Gilt {fmtCr(last?.categories?.find((c: any) => c.name === 'Gilt Fund')?.net)} · Corporate {fmtCr(last?.categories?.find((c: any) => c.name === 'Corporate Bond Fund')?.net)} · Liquid+Overnight {fmtCr(liquid)}</p>
      </div>
    </div>
  );
}

function SipCard() {
  const last = (INDIA.amfi?.months ?? []).at(-1);
  const names = ['Mid Cap Fund', 'Small Cap Fund', 'Sectoral Fund', 'Thematic Fund', 'Large Cap Fund'];
  return (
    <div className="card">
      <h3>SIP vs lump-sum / redemptions <Info text="Extra C. AMFI monthly report publishes funds mobilised and redemptions by category. A separate SIP vs lump-sum split is pending because the SIP book file was not found. Redemption ratio = redeemed ÷ mobilised." /></h3>
      <Pending reason={INDIA.amfi?.sip?.reason} />
      {last && <table className="tbl"><thead><tr><th>Category</th><th>Mobilised</th><th>Redeemed</th><th>Net</th><th>Redemption ratio</th></tr></thead>
        <tbody>{names.map((n) => { const c = last.categories.find((x: any) => String(x.name).toLowerCase() === n.toLowerCase()); return <tr key={n}><td>{n}</td><td>{fmtCrAbs(c?.mobilized)}</td><td>{fmtCrAbs(c?.redeemed)}</td><td>{fmtCr(c?.net)}</td><td>{c?.mobilized ? `${((c.redeemed / c.mobilized) * 100).toFixed(1)}%` : 'n/a'}</td></tr>; })}</tbody></table>}
    </div>
  );
}

function NowTab() {
  const months = INDIA.amfi?.months ?? [];
  const rows = ALL_BUCKETS.map((b) => {
    const vals = PERIODS.map((p) => amfiWindow(months, b.names, monthsFor(p)).flow);
    return { ...b, vals, ...classify(vals) };
  });
  return (
    <div className="tab-body">
      <h2>Where money is moving now <Info text="Each AMFI bucket is classified from its 1W–3Y nets. 1W is n/a (monthly). Persistent inflow/outflow, rotation in/out, or mixed. Investor-group retail stays pending." /></h2>
      <div className="card"><table className="tbl"><thead><tr><th>Bucket</th><th>Class</th><th>Why</th><th>Latest 1M</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td>{r.label}</td><td>{r.cls}</td><td className="small">{r.why}</td><td>{fmtCr(r.vals[1])}</td></tr>)}</tbody></table></div>
      <div className="cards2">
        <div className="card"><h3>Leaving (latest month)</h3>{rows.filter((r) => (r.vals[1] ?? 0) < 0).sort((a, b) => (a.vals[1] as number) - (b.vals[1] as number)).map((r) => <div key={r.id}>{r.label}: <span className="neg">{fmtCr(r.vals[1])}</span></div>)}</div>
        <div className="card"><h3>Arriving (latest month)</h3>{rows.filter((r) => (r.vals[1] ?? 0) > 0).sort((a, b) => (b.vals[1] as number) - (a.vals[1] as number)).map((r) => <div key={r.id}>{r.label}: <span className="pos">{fmtCr(r.vals[1])}</span></div>)}</div>
      </div>
      <div className="card"><h3>Investor groups</h3>
        <p>FII/FPI NSE {fmtDate(INDIA.fiiDii?.nseLatest?.[1]?.date)}: {fmtCr(INDIA.fiiDii?.nseLatest?.find((x: any) => x.category?.includes('FII'))?.net)}</p>
        <p>DII NSE: {fmtCr(INDIA.fiiDii?.nseLatest?.find((x: any) => x.category === 'DII')?.net)}</p>
        <p>Retail/HNI: <span className="pending">pending</span></p>
      </div>
    </div>
  );
}

function TrendTabIndia() {
  const llm = INDIA_TREND.llm;
  const rows = INDIA_TREND.tables?.rows ?? [];
  return (
    <div className="tab-body">
      <h2>Trend &amp; Conclusion <Info text="Walks 3Y to 1W across market-cap tiers, sectors and debt/gold/cash using computed tables only. Groq writes the prose only when GROQ_API_KEY is set at refresh time." /></h2>
      {llm?.status !== 'ok' && <div className="pending-banner"><b>summary not generated — add GROQ_API_KEY</b><div className="small">{llm?.reason}</div></div>}
      {llm?.status === 'ok' && <div className="trend-concl"><div className="trend-concl-k">Conclusion: where money is flowing right now</div><p>{llm.output?.conclusion}</p><p className="small">{llm.output?.trend_summary}</p></div>}
      <div className="card"><table className="tbl"><thead><tr><th>Bucket</th>{['3Y', '1Y', '6M', '3M', '1M', '1W'].map((p) => <th key={p}>{p}</th>)}</tr></thead>
        <tbody>{rows.map((r: any) => <tr key={r.id}><td>{r.label}</td>{['3Y', '1Y', '6M', '3M', '1M', '1W'].map((p) => <td key={p}>{r.cells[p]?.flow == null ? 'n/a' : fmtCr(r.cells[p].flow)}{r.cells[p]?.status === 'partial' ? '*' : ''}</td>)}</tr>)}</tbody></table></div>
    </div>
  );
}

function MethodsTabIndia() {
  return (
    <div className="tab-body">
      <h2>Methods &amp; sources</h2>
      <div className="card"><table className="tbl"><thead><tr><th>Source</th><th>Cadence</th><th>Latest</th><th>Status</th><th>Notes</th></tr></thead>
        <tbody>{(INDIA.sources as any[]).map((s) => <tr key={s.id}><td><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></td><td>{s.cadence}</td><td>{s.latest || 'n/a'}</td><td className={s.status === 'ok' ? 'pos' : 'pending'}>{s.status}</td><td className="small">{s.reason || s.lag || ''}</td></tr>)}</tbody></table></div>
      <div className="card"><ul className="list small">
        <li>Refresh is on demand: <code>python3 pipeline/refresh.py --india-only</code>. No scheduled jobs.</li>
        <li>AMFI category flows are monthly. 1W windows are n/a, not interpolated.</li>
        <li>Vanguard-style exclusions on the World edition still apply there. India uses AMFI category totals, which include the industry, not a single ETF share-count.</li>
        <li>Analysis only, not SEBI-registered investment advice.</li>
      </ul></div>
    </div>
  );
}

export default function IndiaDashboard() {
  const [tab, setTab] = useState('size');
  const [usd, setUsd] = useState(false);
  useEffect(() => { const h = window.location.hash.slice(1); if (TABS.some((t) => t.id === h)) setTab(h); }, []);
  const fx = INDIA.fx?.usdinr ?? null;
  const go = (id: string) => { setTab(id); history.replaceState(null, '', '#' + id); };
  return (
    <main>
      <header className="top">
        <div className="brand"><span className="logo" aria-hidden>₹</span>
          <div><div className="title">India Market Money Map <span className="muted">Nifty Edition</span></div><div className="sub">Data refreshed {INDIA.builtAtIST} · analysis only, not SEBI-registered investment advice</div></div></div>
        <EditionSwitch />
        <div className="seg small"><button className={!usd ? 'on' : ''} onClick={() => setUsd(false)}>₹ Crore</button><button className={usd ? 'on' : ''} onClick={() => setUsd(true)}>USD</button></div>
        <nav className="tabs">{TABS.map((t) => <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>{t.l}</button>)}</nav>
      </header>
      <Freshness />
      {tab === 'size' && <SizeTab usd={usd} fx={fx} />}
      {tab === 'flow' && <FlowTab usd={usd} fx={fx} />}
      {tab === 'bond' && <BondTab />}
      {tab === 'tf' && <TfTab usd={usd} fx={fx} />}
      {tab === 'now' && <NowTab />}
      {tab === 'trend' && <TrendTabIndia />}
      {tab === 'methods' && <MethodsTabIndia />}
      <footer className="foot muted small">Figures come from the sources named on each card. Analysis only, not SEBI-registered investment advice.</footer>
    </main>
  );
}
