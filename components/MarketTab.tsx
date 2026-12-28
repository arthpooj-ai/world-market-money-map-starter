'use client';
import { useMemo, useState } from 'react';
import Pie, { Slice } from './Pie';
import Info from './Info';
import type { AllData } from '@/lib/data';
import { closeOn, lastPt, fmtUsd, fmtDate, pct } from '@/lib/calc';

const COLORS: Record<string, string> = {
  us_overlap: '#1d4ed8', us_sp_only: '#0e7490', us_nasdaq_only: '#6d28d9', us_other: '#475569',
  cn_sh: '#ea580c', cn_sz: '#c2410c', jp: '#dc2626', eu_next: '#2563eb', hk: '#be185d', ca: '#b91c1c',
  in: '#d97706', tw: '#0f766e', uk: '#4338ca', kr: '#0369a1', de: '#a16207', ch: '#e11d48', sa: '#15803d',
  nordic: '#0891b2', au: '#9333ea', za: '#65a30d', es: '#b45309', others: '#78716c',
};

export default function MarketTab({ data }: { data: AllData }) {
  const snap = data.snapshot;
  const [mode, setMode] = useState<'official' | 'live'>('official');
  const [active, setActive] = useState<string | null>(null);
  const [showOthers, setShowOthers] = useState(false);

  const rows = useMemo(() => {
    return snap.slices.map((s: any) => {
      let live = s.base_usd_m, liveNote = 'No live proxy; showing the base value', liveDate: string | undefined;
      if (s.proxy) {
        const p = lastPt(data.prices[s.proxy]);
        const f = s.fx ? lastPt(data.prices[s.fx]) : undefined;
        if (p && s.proxy_base && (!s.fx || (f && s.fx_base))) {
          const fac = (p.c / s.proxy_base) * (s.fx ? (f!.c / s.fx_base) : 1);
          live = s.base_usd_m * fac; liveDate = p.d;
          liveNote = `${s.proxy} ${pct(p.c, s.proxy_base)?.toFixed(1)}% since ${fmtDate(s.proxy_base_date)}` + (s.fx ? `, ${s.fx.replace('=X', '')} ${pct(f!.c, s.fx_base)?.toFixed(1)}%` : '');
        }
      }
      return { ...s, official: s.official_usd_m, live, liveNote, liveDate };
    });
  }, [snap, data.prices]);
  const othersTotal = Object.values(snap.others as Record<string, number>).reduce((a, b) => a + b, 0);
  const slices: Slice[] = [
    ...rows.map((r: any) => ({ id: r.id, label: r.label, value: mode === 'official' ? r.official : r.live, color: COLORS[r.id] ?? '#888', desc: r.desc,
      sub: mode === 'official' ? (r.source === 'us' ? `WFE ${snap.wfe_month} exchange total × today's constituent split` : r.source === 'lse' ? `LSE factsheet, UK companies, ${snap.wfe_month}` : `WFE domestic market cap, ${snap.wfe_month}`) : `Estimate: ${r.liveNote}` })),
    { id: 'others', label: `Others - ${Object.keys(snap.others).length} more exchanges`, value: othersTotal, color: COLORS.others, sub: `WFE ${snap.wfe_month}, not live-adjusted`, desc: 'Singapore, Tel Aviv, Abu Dhabi, Mexico, Thailand, Malaysia, Taipei Exchange, Warsaw, Istanbul and more.' },
  ];
  const total = slices.reduce((a, s) => a + s.value, 0);
  const usRows = rows.filter((r: any) => r.source === 'us');
  const usTotal = usRows.reduce((a: number, r: any) => a + (mode === 'official' ? r.official : r.live), 0);
  const g = snap.gdp; const usm = snap.us_meta;
  const usGdpT = g.us_gdp_saar_usd_b / 1000; const worldGdp24 = g.imf.WEOWORLD['2024'] / 1000, worldGdp26 = g.imf.WEOWORLD['2026'] / 1000;
  const liveDates = rows.map((r: any) => r.liveDate).filter(Boolean).sort();

  return (
    <div className="tab-body">
      <div className="head-row">
        <div>
          <h2>Who owns the world&apos;s stock market? <Info title="Market capitalisation" text="Market cap = share price × number of shares, added up for every listed company. It is what all the shares are worth at today's price, in US dollars. It is not money sitting anywhere and not the size of the economy." /></h2>
          <p className="muted">Each slice is one country&apos;s exchange, named with its headline index. Hover a slice or a label for details.</p>
        </div>
        <div className="seg" role="tablist">
          <button className={mode === 'official' ? 'on' : ''} onClick={() => setMode('official')}>Official month-end ({snap.wfe_month})</button>
          <button className={mode === 'live' ? 'on' : ''} onClick={() => setMode('live')}>Live estimate (today)</button>
          <Info title="Two views" text={<><b>Official</b>: exchange totals reported to the World Federation of Exchanges (WFE) for the last trading day of {snap.wfe_month}; UK from the London Stock Exchange factsheet. <b>Live estimate</b>: each official value moved by its index&apos;s change and its currency&apos;s change against the USD since then (Yahoo Finance prices). It is an estimate: new listings, buybacks and index-vs-market differences are ignored.</>} />
        </div>
      </div>
      <div className="grid-pie">
        <div className="card pie-card">
          <Pie slices={slices} total={total} onHover={setActive} active={active} />
          <div className="foot muted">
            {mode === 'official' ? <>As of {fmtDate(snap.wfe_as_of)} (WFE {snap.wfe_month}); US split from constituents as of {fmtDate(usm.as_of)} close.</> : <>Live estimate using prices up to {fmtDate(liveDates[liveDates.length - 1])}; refreshed at most hourly.</>}
            {' '}Sources: <a href={snap.sources.wfe} target="_blank">WFE Focus</a>, <a href={snap.sources.lse} target="_blank">LSE factsheet</a>, <a href={snap.sources.nasdaq_screener} target="_blank">Nasdaq.com screener</a>, <a href={snap.sources.sp500} target="_blank">S&amp;P 500 list</a>, <a href={snap.sources.yahoo} target="_blank">Yahoo Finance</a>.
          </div>
        </div>
        <div className="side">
          <div className="card legend">
            <div className="legend-h"><b>Legend</b><span className="muted">USD · share of total</span></div>
            <div className="legend-grid">{slices.map((s) => (
              <div key={s.id} className={'lg-row' + (active === s.id ? ' act' : '')} onMouseEnter={() => setActive(s.id)} onMouseLeave={() => setActive(null)}>
                <span className="sw" style={{ background: s.color }} />
                <span className="lg-l" style={{ color: s.color }}>{s.label}</span>
                <span className="lg-v">{fmtUsd(s.value)}</span>
                <span className="lg-p">{((s.value / total) * 100).toFixed(1)}%</span>
              </div>
            ))}</div>
            <button className="linkbtn" onClick={() => setShowOthers(!showOthers)}>{showOthers ? 'Hide' : 'Show'} the {Object.keys(snap.others).length} exchanges in &quot;Others&quot;</button>
            {showOthers && <div className="others">{Object.entries(snap.others as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k}><span>{k}</span><span>{fmtUsd(v)}</span></div>)}
              <div className="muted small">Left out to avoid double counting: {Object.entries(snap.excluded).map(([k, v]) => `${k} (${v})`).join('; ')}.</div></div>}
          </div>
        </div>
      </div>

      <div className="cards3">
        <div className="card">
          <h3>US split without double counting <Info text={`S&P 500 and Nasdaq are not separate markets: ${snap.us_split.overlap.companies} companies (Apple, Nvidia, Microsoft...) are S&P 500 members AND trade on Nasdaq. Showing "S&P 500" and "Nasdaq" as two slices would count them twice. So every US company is counted once, in exactly one bucket.`} /></h3>
          <table className="tbl">
            <thead><tr><th>Bucket</th><th>Companies</th><th>Value</th><th>Largest</th></tr></thead>
            <tbody>{usRows.map((r: any) => { const b = snap.us_split[r.bucket]; return (
              <tr key={r.id}><td style={{ color: COLORS[r.id], fontWeight: 600 }}>{r.label.replace('US - ', '')}</td><td>{b.companies.toLocaleString()}</td><td>{fmtUsd(mode === 'official' ? r.official : r.live)}</td><td className="small">{b.top.slice(0, 4).map((t: any) => t.ticker).join(', ')}</td></tr>); })}
              <tr className="tot"><td>All US-listed US companies</td><td>{usRows.reduce((a: number, r: any) => a + snap.us_split[r.bucket].companies, 0).toLocaleString()}</td><td>{fmtUsd(usTotal)}</td><td /></tr>
            </tbody>
          </table>
          <p className="small muted">S&amp;P 500 total (all {usm.sp500_members_matched} companies): {fmtUsd(usm.sp500_total_usd_m)} on {fmtDate(usm.as_of)}. Of that, {fmtUsd(usm.ndx_overlap_usd_m)} is also in the Nasdaq-100. Constituent counts use the Nasdaq.com screener (market caps at the {fmtDate(usm.as_of)} close); share classes such as GOOG/GOOGL are merged.</p>
        </div>
        <div className="card">
          <h3>Is the US a &quot;$110 trillion&quot; market? <Info text="Market cap measures what companies' shares are worth. GDP measures what an economy produces in a year. They are different things, so they can be very different sizes." /></h3>
          <div className="kpis">
            <div><span className="k">{fmtUsd(usm.total_us_usd_m)}</span><span className="l">US stock market value, {fmtDate(usm.as_of)} <Info text="All US companies listed on Nasdaq, NYSE and NYSE American, plus S&P 500 members incorporated abroad; foreign companies' US listings excluded. Source: Nasdaq.com screener." /></span></div>
            <div><span className="k">${(snap.wfe_all['Nasdaq - US'] / 1e6 + snap.wfe_all['NYSE'] / 1e6).toFixed(1)}T</span><span className="l">Nasdaq + NYSE, WFE {snap.wfe_month} <Info text="Domestic market cap reported by the two exchanges to the World Federation of Exchanges for month-end." /></span></div>
            <div><span className="k">${usGdpT.toFixed(1)}T</span><span className="l">US GDP, {g.us_gdp_quarter.slice(0, 7)} quarter (annualised) <Info text="Gross domestic product: the value of everything the US produces in a year. BEA via FRED series GDP, seasonally adjusted annual rate." /></span></div>
            <div><span className="k">${worldGdp24.toFixed(1)}T</span><span className="l">World GDP 2024 (IMF) <Info text={`IMF World Economic Outlook. 2026 projection: $${worldGdp26.toFixed(1)}T.`} /></span></div>
          </div>
          <p className="small"><b>Answer:</b> No. US-listed companies are worth about <b>{fmtUsd(usm.total_us_usd_m)}</b>, and the US economy produces about <b>${usGdpT.toFixed(0)}T</b> a year. The &quot;$110T&quot; figure is close to the whole <b>world&apos;s GDP in 2024 (${worldGdp24.toFixed(0)}T)</b>. The US stock market is worth about {(usm.total_us_usd_m / 1e6 / usGdpT).toFixed(1)}× US GDP, which is historically very high (this ratio is the &quot;Buffett indicator&quot;). All the world&apos;s exchanges together come to about {fmtUsd(total)} in this chart.</p>
        </div>
        <div className="card">
          <h3>How it&apos;s calculated <Info text="See the Methods & sources tab for every step and link." /></h3>
          <ul className="small list">
            <li>Non-US slices are each exchange&apos;s <b>domestic</b> market cap from the WFE (foreign companies listed there are left out, so Toyota is not counted in London too).</li>
            <li>The WFE has no London figure, so the UK uses the LSE Main Market factsheet (UK companies only, £{(snap.lse.uk_gbp_m / 1e6).toFixed(2)}T at {snap.lse.gbpusd.toFixed(4)} USD/GBP).</li>
            <li>India counts NSE only: BSE lists mostly the same companies.</li>
            <li>US: every US company appears once. Overlap = S&amp;P 500 members listed on Nasdaq; S&amp;P only = members on NYSE/Cboe; Nasdaq only = Nasdaq-listed non-members; a fourth slice holds NYSE companies outside the S&amp;P 500 so the US total is complete.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
