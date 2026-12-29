'use client';
import { useEffect, useMemo, useState } from 'react';
import type { AllData } from '@/lib/data';
import { BOND_BUCKETS, FOMC } from '@/lib/config';
import { chg, sumKnown, fmtFlow, fmtPct, fmtDate, fmtUsd } from '@/lib/calc';
import { buildWindows, fundFlow } from '@/lib/flowwin';
import { rowOn, rowBefore, bpOf, fmtBp, s2s10, s3m10, classify } from '@/lib/rates';
import Pie, { Slice } from './Pie';
import Info from './Info';
import RegimeCard, { useRegime } from './RegimeCard';
import { CurveChart, SeriesChart, LegendDots } from './YieldCharts';

const COLORS: Record<string, string> = { us_tsy: '#1d4ed8', us_mbs: '#0e7490', us_corp: '#7c3aed', us_muni: '#0f766e', us_other: '#64748b', cn: '#ea580c', eu: '#be185d', jp: '#dc2626', uk: '#4338ca', in: '#d97706', row: '#78716c' };
const cl = (v: number | null | undefined) => (v == null ? '' : v < 0 ? 'neg' : v > 0 ? 'pos' : '');
const dm = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const T = (b: number) => `$${(b / 1000).toFixed(1)}T`;

export default function BondTab({ data }: { data: AllData }) {
  const B = data.bond, bis = B.bis, us = B.us, sf = B.sifma, im = data.issuerMeta, P = data.prices, F = data.flows;
  const reg = useRegime(data);
  const [active, setActive] = useState<string | null>(null);

  /* ---------- 1. size ---------- */
  const sizes: { id: string; label: string; usd_b: number }[] = B.sizes;
  const desc: Record<string, string> = {
    us_tsy: 'US Treasury securities outstanding (marketable and non-marketable).',
    us_mbs: 'Mortgage-backed securities and debt of Fannie Mae, Freddie Mac, Ginnie Mae and Federal Home Loan Banks.',
    us_corp: 'Bonds issued by US companies (investment grade and high yield).',
    us_muni: 'Municipal bonds issued by US states, cities and local governments.',
    us_other: 'Residual: the BIS US total minus the four named lines. Likely includes items such as asset-backed and private-label mortgage securities, commercial paper and other financial-sector debt, but it is not itemised by the sources used here.',
    cn: 'All debt securities issued by residents of China: government, banks and corporates.',
    eu: 'All debt securities issued by euro-area residents (21 members combined).',
    jp: 'All debt securities issued by residents of Japan: mostly Japanese government bonds (JGBs).',
    uk: 'All debt securities issued by residents of the United Kingdom, including gilts.',
    in: 'Government securities (BIS, face value) plus corporate bonds outstanding (SEBI). Mixed basis, see notes.',
    row: `All other BIS-reporting countries (${bis.row_n} in this table), for example Canada, Brazil, Australia, South Korea. Not every country reports, so this is a floor.`,
  };
  const srcOf = (id: string) => id.startsWith('us_') ? (id === 'us_other' ? `Derived: BIS US total − named lines (BIS ${bis.period})` : id === 'us_mbs' ? `Fed Z.1 (FRED GSEMPUQ027S), ${fmtDate(bis.asOf)}` : `SIFMA Research Quarterly, ${fmtDate(sf.asOf)}`) : id === 'in' ? `BIS ${bis.period} (government) + SEBI (corporate, Oct 2026)` : `BIS ${bis.period}, ${fmtDate(bis.asOf)}`;
  const slices: Slice[] = sizes.map((s) => ({ id: s.id, label: s.id === 'us_other' ? 'US - Other debt (residual)' : s.label, value: s.usd_b * 1000, color: COLORS[s.id] ?? '#888', desc: desc[s.id], sub: srcOf(s.id) }));
  const total = slices.reduce((a, s) => a + s.value, 0);
  const usSlices = slices.filter((s) => s.id.startsWith('us_'));
  const usTotal = usSlices.reduce((a, s) => a + s.value, 0);
  const eq = (data.snapshot.slices as any[]).reduce((a, s) => a + (s.official_usd_m ?? 0), 0) + (Object.values(data.snapshot.others as Record<string, number>) as number[]).reduce((a, b) => a + b, 0);

  /* ---------- 2. yields ---------- */
  const rows = data.treasury.rows; const L = reg.latest;
  const pre = rowBefore(rows, FOMC.date), fm = rowOn(rows, FOMC.date);
  const dayBp = (k: 'm3' | 'y2' | 'y5' | 'y10' | 'y30') => bpOf(fm?.[k], pre?.[k]);
  const sinceBp = (k: 'm3' | 'y2' | 'y5' | 'y10' | 'y30') => bpOf(L?.[k], fm?.[k]);
  const cls = classify(dayBp('y2'), dayBp('y10'));
  const clsSince = classify(sinceBp('y2'), sinceBp('y10'));
  const ser = (f: (r: any) => number | null) => rows.map((r) => ({ d: r.d, v: f(r) }));
  const fred = B.yields.fred as Record<string, [string, number][]>;
  const fredLast = (k: string) => fred[k]?.[fred[k].length - 1];
  const dff = fredLast('DFF'), sofr = fredLast('SOFR');
  const m6 = rowOn(rows, '2026-09-09');
  const curveDates = [
    ...(m6 ? [{ d: m6.d, label: `${dm(m6.d)} (3 months earlier)`, color: '#cbd5e1', dash: '2 4' }] : []),
    ...(pre ? [{ d: pre.d, label: `${dm(pre.d)} (before FOMC)`, color: '#94a3b8', dash: '5 4' }] : []),
    { d: FOMC.date, label: `${dm(FOMC.date)} (FOMC day)`, color: '#ea580c' },
    { d: L?.d ?? FOMC.date, label: `${dm(L?.d ?? FOMC.date)} (latest)`, color: '#1d4ed8' },
  ];

  /* ---------- 3. flows ---------- */
  const { wins } = useMemo(() => buildWindows(data), [data]);
  const publishedWin = [...wins].reverse().find((win) => BOND_BUCKETS.some((b) => b.etfs.some((e) => fundFlow(F[e.t], win.days).flow != null)));
  const [wid, setWid] = useState<string>(publishedWin?.id ?? wins[0]?.id ?? 'week');
  useEffect(() => { const q = new URLSearchParams(window.location.search).get('window'); if (q && wins.some((x) => x.id === q)) setWid(q); }, [wins]);
  const w = wins.find((x) => x.id === wid) ?? wins[0];
  const buckets = useMemo(() => BOND_BUCKETS.map((b) => {
    const etfs = b.etfs.map((e) => ({ ...e, price: chg(P[e.t], w.from, w.to), ...fundFlow(F[e.t], w.days) }));
    const sk = sumKnown(etfs.map((e) => e.flow));
    return { ...b, etfs, sum: sk?.sum ?? null, n: sk?.n ?? 0, of: etfs.length, out: etfs.filter((e) => e.flow == null) };
  }), [w, P, F]);
  const allKnown = sumKnown(buckets.map((b) => b.sum));
  const maxAbs = Math.max(1, ...buckets.map((b) => Math.abs(b.sum ?? 0)));
  const measured = buckets.filter((b) => b.sum != null);
  const topIn = [...measured].sort((a, b) => (b.sum as number) - (a.sum as number))[0];
  const topOut = [...measured].sort((a, b) => (a.sum as number) - (b.sum as number))[0];
  const nFundsOk = buckets.reduce((a, b) => a + b.n, 0), nFunds = buckets.reduce((a, b) => a + b.of, 0);
  const flowCell = (e: (typeof buckets)[number]['etfs'][number]) => e.status === 'ok' ? <span className={cl(e.flow)}>{fmtFlow(e.flow)}</span>
    : e.status === 'unavailable' ? <span><span className="status-chip na">unavailable</span> <span className="small muted">{e.note}</span></span>
    : <span><span className="status-chip">pending</span> <span className="small muted">{e.note}{e.partial != null ? ` (${fmtFlow(e.partial)} so far, not counted)` : ''}</span></span>;

  const sizeCmp = total / eq;
  const take: string[] = [];
  take.push(`The world bond market is about ${T(total / 1000)} (BIS, ${bis.period}), roughly ${sizeCmp.toFixed(2)}× the ${fmtUsd(eq)} stock-exchange total shown on the first tab (the two use different sources and dates, so treat it as an order of magnitude). The US is ${((usTotal / total) * 100).toFixed(0)}% of it; Treasuries alone are ${T(us.ust)}.`);
  take.push(`The Fed raised its target range by ¼ point to 4 to 4¼% on ${fmtDate(FOMC.date)} (vote ${B.fomc.vote}). On the day the 2-year yield moved ${fmtBp(dayBp('y2'))} and the 10-year ${fmtBp(dayBp('y10'))}: a ${cls.label}. Since then (to ${fmtDate(L?.d)}) 2Y ${fmtBp(sinceBp('y2'))}, 10Y ${fmtBp(sinceBp('y10'))}, so a ${clsSince.label}. The 2s/10s spread is ${fmtBp(reg.lvl, false)} (${reg.regime}), versus ${fmtBp(s2s10(pre), false)} before the decision.`);
  if (allKnown && topIn) take.push(`ETF flows, ${w.label}: ${fmtFlow(allKnown.sum)} net across ${nFundsOk} of ${nFunds} bond funds with complete data. Largest measured inflow: ${topIn.label} (${fmtFlow(topIn.sum)}); ${topOut && (topOut.sum as number) < 0 ? `largest outflow: ${topOut.label} (${fmtFlow(topOut.sum)}).` : 'no bucket had a measured outflow.'} Funds still pending or without a daily source are listed in the table and are not counted as $0.`);
  else take.push(`ETF flows for ${w.label} are not fully published yet for any bucket; nothing is shown as $0.`);
  take.push('This is analysis and education only, not financial advice. Rate and flow moves over a few days say little about what comes next.');

  const dayCol = (r?: any, k?: any) => (r && r[k] != null ? r[k].toFixed(2) + '%' : 'n/a');
  return (
    <div className="tab-body">
      <div className="head-row">
        <div>
          <h2>The world bond market <Info title="What counts as the bond market" text="Debt securities outstanding: government bonds and bills, mortgage-backed bonds, corporate bonds, municipal bonds and other tradable debt. A bond is a loan you can trade: the issuer pays interest and repays the face value at maturity. Country totals are debt securities issued by residents of each country (BIS), so they include bank and corporate debt, not only government bonds." /></h2>
          <p className="muted">Size by country and issuer, the US Treasury yield curve around the {fmtDate(FOMC.date)} Fed decision, and money flows into bond ETFs. Sources and dates are on every block.</p>
        </div>
      </div>

      <div className="grid-pie">
        <div className="card">
          <Pie slices={slices} total={total} onHover={setActive} active={active} aria="World bond market by country and issuer type" center="global bond market" totalLabel="of global bond market" />
          <p className="small muted">As of {fmtDate(bis.asOf)} ({bis.period}): BIS debt securities statistics for countries; SIFMA ({fmtDate(sf.asOf)}) and Federal Reserve Z.1 for the US split. US slices add up exactly to the BIS US total.</p>
        </div>
        <div className="card legend">
          <div className="legend-h"><b>Legend</b><span className="muted">USD · share of total</span></div>
          <div className="legend-grid">{slices.map((s) => (
            <div key={s.id} className={'lg-row' + (active === s.id ? ' act' : '')} onMouseEnter={() => setActive(s.id)} onMouseLeave={() => setActive(null)}>
              <span className="sw" style={{ background: s.color }} /><span className="lg-l" style={{ color: s.color }}>{s.label}</span><span className="lg-v">{fmtUsd(s.value)}</span><span className="lg-p">{((s.value / total) * 100).toFixed(1)}%</span>
            </div>))}</div>
        </div>
      </div>

      <div className="cards3">
        <div className="card">
          <h3>US bond market, broken down <Info text={`Treasuries, corporate and municipal from the SIFMA Research Quarterly (30 Jun 2026); agency mortgage-backed securities and GSE debt from the Federal Reserve Z.1 (series GSEMPUQ027S, level at 30 Jun 2026). "Other" is what remains of the BIS US total (${T(bis.core.US.usd_b)}) after those four lines, not itemised by these sources. Different publishers define things slightly differently, which is why the remainder is shown rather than hidden.`} /></h3>
          <table className="tbl"><thead><tr><th>Type</th><th>USD</th><th>Share of US</th><th>Source, as of</th></tr></thead><tbody>
            {usSlices.map((s) => <tr key={s.id}><td style={{ color: s.color, fontWeight: 600 }}>{s.label.replace('US - ', '')}</td><td>{fmtUsd(s.value)}</td><td>{((s.value / usTotal) * 100).toFixed(1)}%</td><td className="small">{s.sub}</td></tr>)}
            <tr><td><b>US total</b></td><td><b>{fmtUsd(usTotal)}</b></td><td>100%</td><td className="small">BIS {bis.period}, {fmtDate(bis.asOf)}</td></tr>
          </tbody></table>
          <p className="small muted">SIFMA lists agency debt at {T(us.sifma_agency_debt_note)} and commercial paper at {T(us.sifma_cp_note)} separately; the Z.1 line above (MBS + GSE debt) already includes agency securities, so we do not add SIFMA&apos;s agency figure again.</p>
        </div>
        <div className="card">
          <h3>Key numbers</h3>
          <div className="kpis">
            <div><span className="k">{T(total / 1000)}</span><span className="l">world bond market <Info text="Sum of the slices in the pie: US + China + euro area + Japan + UK + India + the rest of the BIS reporters. Countries that do not report to the BIS are missing, so the true world total is higher." /></span></div>
            <div><span className="k">{((usTotal / total) * 100).toFixed(1)}%</span><span className="l">US share <Info text="US total divided by this chart's world total. SIFMA's own published global share for the US is similar but uses a different definition." /></span></div>
            <div><span className="k">{T(us.ust)}</span><span className="l">US Treasuries <Info text="Total US Treasury debt outstanding at 30 Jun 2026 (SIFMA). Considered the world's benchmark safe asset." /></span></div>
            <div><span className="k">{sizeCmp.toFixed(2)}×</span><span className="l">vs stock exchanges <Info text={`This chart's bond total divided by the stock-exchange total on the first tab (${fmtUsd(eq)}, WFE ${data.snapshot.wfe_month}). Bonds are debt outstanding at face/nominal value; stocks are market values at a different date, so this is only a rough comparison.`} /></span></div>
          </div>
          <p className="small muted">Bonds are the bigger market, but they are mostly held to maturity by banks, pension funds and central banks, which is why far less changes hands daily than in stocks.</p>
        </div>
        <div className="card">
          <h3>How to read the sizes (caveats)</h3>
          <ul className="list small">
            <li><b>Basis.</b> BIS country totals are debt securities issued by residents, all maturities and currencies, at nominal value where reported (market value for a few countries such as Australia and Norway), converted to USD.</li>
            <li><b>Euro area</b> = 21 members combined (BIS aggregate U2); its members are not repeated in &quot;Rest of world&quot;.</li>
            <li><b>India</b> has no BIS all-issuer line. We combine BIS government securities ({T(B.india.govt_usd_b)}, face value) with SEBI corporate bonds (₹{B.india.corp_inr_t.toFixed(2)} lakh crore ≈ {T(B.india.corp_usd_b)} at ₹{B.india.inrusd}/USD, {fmtDate(B.india.inr_date)}). Mixed dates and basis.</li>
            <li><b>Rest of world</b> = {bis.row_n} other BIS-reporting economies ({T(bis.row_total)}). It is a floor.</li>
          </ul>
        </div>
      </div>

      <div className="head-row">
        <div>
          <h2>Yield curve and regime <Info title="Yield curve" text="A line showing what the US government pays to borrow for 3 months, 2 years, 5 years, 10 years, 30 years. Normally longer loans pay more (upward-sloping). When short-term yields are higher than long-term yields the curve is 'inverted', historically a warning sign of slower growth." /></h2>
          <p className="muted">US Treasury daily par yield curve, through {fmtDate(L?.d)}. The Fed decision of {fmtDate(FOMC.date)} is marked.</p>
        </div>
      </div>

      <div className="kpi-strip">
        <div className="kpi"><span className="l">Fed funds target <Info text={`The FOMC raised the target range to 4 to 4¼% on ${fmtDate(FOMC.date)} (from 3¾ to 4%), vote ${B.fomc.vote}, effective ${fmtDate(B.fomc.effective)}. Interest on reserve balances ${B.fomc.iorb}%. Source: federalreserve.gov FOMC statement; cross-check FRED DFEDTARL/DFEDTARU.`} /></span><span className="k">4 to 4¼%</span><span className="small muted">effective rate {dff?.[1]}% ({fmtDate(dff?.[0])}), SOFR {sofr?.[1]}% ({fmtDate(sofr?.[0])})</span></div>
        {(['m3', 'y2', 'y5', 'y10', 'y30'] as const).map((k) => <div className="kpi" key={k}><span className="l">{{ m3: '3-month bill', y2: '2-year', y5: '5-year', y10: '10-year', y30: '30-year' }[k]}</span><span className="k">{dayCol(L, k)}</span><span className="small muted">FOMC day <span className={cl(dayBp(k))}>{fmtBp(dayBp(k))}</span> · since <span className={cl(sinceBp(k))}>{fmtBp(sinceBp(k))}</span></span></div>)}
        <div className="kpi"><span className="l">2s/10s <Info text="10Y yield minus 2Y yield in basis points. The move on FOMC day and since is shown under the level." /></span><span className="k">{fmtBp(reg.lvl, false)}</span><span className="small muted">FOMC day <span className={cl(reg.dayBp.s)}>{fmtBp(reg.dayBp.s)}</span> · since <span className={cl(reg.sinceFomc.s)}>{fmtBp(reg.sinceFomc.s)}</span></span></div>
        <div className="kpi"><span className="l">3M/10Y <Info text="10Y yield minus the 3-month bill yield. The New York Fed uses this spread in its recession-probability model." /></span><span className="k">{fmtBp(s3m10(L), false)}</span><span className="small muted">before FOMC {fmtBp(s3m10(pre), false)}</span></div>
      </div>

      <div className="cards2">
        <div className="card">
          <h3>The curve on four dates <Info text="Each line is the whole yield curve on one date: maturity along the bottom, yield up the side. When the orange line (FOMC day) sits above the grey one, yields rose that day. Maturities are equally spaced for readability, not to scale." /></h3>
          <CurveChart rows={rows} dates={curveDates} />
          <LegendDots items={curveDates.map((c) => ({ label: c.label, color: c.color, dash: !!c.dash }))} />
          <p className="small">{cls.text}</p>
        </div>
        <RegimeCard data={data} />
      </div>

      <div className="cards2">
        <div className="card">
          <h3>2Y, 10Y and 30Y yields <Info text="Yield levels in percent. Bond prices move opposite to these lines: when yields rise, existing bonds fall in price." /></h3>
          <SeriesChart from="2026-06-01" unit="%" decimals={2} marker={{ d: FOMC.date, label: 'FOMC' }} lines={[{ name: '2Y', color: '#0f766e', pts: ser((r) => r.y2) }, { name: '10Y', color: '#1d4ed8', pts: ser((r) => r.y10) }, { name: '30Y', color: '#7c3aed', pts: ser((r) => r.y30) }]} />
          <LegendDots items={[{ label: '2-year', color: '#0f766e' }, { label: '10-year', color: '#1d4ed8' }, { label: '30-year', color: '#7c3aed' }]} />
        </div>
        <div className="card">
          <h3>Spreads: 2s/10s and 3M/10Y <Info text="Basis points. Above zero = normal upward-sloping curve; below zero = inverted. A shrinking spread is called flattening, a growing one steepening." /></h3>
          <SeriesChart from="2026-06-01" unit=" bp" zero marker={{ d: FOMC.date, label: 'FOMC' }} lines={[{ name: '2s/10s', color: '#1d4ed8', pts: ser(s2s10) }, { name: '3M/10Y', color: '#ea580c', pts: ser(s3m10) }]} />
          <LegendDots items={[{ label: '2s/10s', color: '#1d4ed8' }, { label: '3M/10Y', color: '#ea580c' }]} />
          <table className="tbl"><thead><tr><th /><th>{pre ? dm(pre.d) : ''} (pre)</th><th>{dm(FOMC.date)} (FOMC)</th><th>{dm(L?.d ?? FOMC.date)} (latest)</th></tr></thead><tbody>
            {(['m3', 'y2', 'y5', 'y10', 'y30'] as const).map((k) => <tr key={k}><td>{k === 'm3' ? '3-month' : k.slice(1) + '-year'}</td><td>{dayCol(pre, k)}</td><td>{dayCol(fm, k)}</td><td>{dayCol(L, k)}</td></tr>)}
            <tr><td>2s/10s</td><td>{fmtBp(s2s10(pre), false)}</td><td>{fmtBp(s2s10(fm), false)}</td><td>{fmtBp(s2s10(L), false)}</td></tr>
            <tr><td>3M/10Y</td><td>{fmtBp(s3m10(pre), false)}</td><td>{fmtBp(s3m10(fm), false)}</td><td>{fmtBp(s3m10(L), false)}</td></tr>
          </tbody></table>
        </div>
      </div>

      <div className="head-row">
        <div>
          <h2>Money flows into bond ETFs <Info title="Reading bond ETF flows" text={`Net creations minus redemptions of each ETF over the window: money that went into (+) or came out of (−) the fund, not the fund's price change. Source: ETFIQ daily flows; for the newest days, issuer shares-outstanding files (iShares, State Street) with (Δ shares × prior NAV). A bucket sum counts only funds with every day in the window published.`} /></h2>
          <p className="muted">{buckets.length} buckets, {nFunds} ETFs. Window default is the latest published post-FOMC flows.</p>
        </div>
        <div className="seg" role="tablist" aria-label="Bond flow window">
          {wins.map((x) => <button key={x.id} className={w.id === x.id ? 'on' : ''} onClick={() => setWid(x.id)}>{x.label}</button>)}
        </div>
      </div>

      <div className="card">
        <h3>Net flow by bucket, {w.label} <Info text="Each bar is the sum of the funds in the bucket that have a complete published flow for the window. A 'partial' tag means some funds in the bucket are pending or have no daily source, so the bar understates the bucket. Pending is never drawn as zero." /></h3>
        <div className="bars">
          {buckets.map((b) => (
            <div className="bar-row" key={b.id}>
              <span className="bar-l">{b.label}<br /><span className="small muted">{b.sum == null ? `0 of ${b.of} funds counted` : b.n < b.of ? `partial: ${b.n} of ${b.of} funds` : `${b.n} of ${b.of} funds`}</span></span>
              <span className="bar-track">{b.sum == null ? <span className="small muted" style={{ paddingLeft: 8 }}>pending</span> : <span className="bar-fill" style={{ left: 0, width: `${Math.max(2, (Math.abs(b.sum) / maxAbs) * 100)}%`, background: b.sum < 0 ? '#dc2626' : b.color, transformOrigin: 'left' }} />}</span>
              <span className={'bar-v ' + cl(b.sum)}>{b.sum == null ? 'pending' : fmtFlow(b.sum)}</span>
            </div>))}
        </div>
        <p className="small"><b>Total across measured buckets:</b> {allKnown ? `${fmtFlow(allKnown.sum)} (${nFundsOk} of ${nFunds} funds)` : 'pending'}.</p>
      </div>

      <div className="card">
        <h3>Bond ETF detail <Info text={`Price = change in the ETF's closing price from ${dm(w.from)} to ${dm(w.to)} (Yahoo Finance). Flow as defined above. Vanguard funds (BND, EDV, BNDX) and Invesco publish no daily shares history, and ETFIQ only has them monthly, so they are marked unavailable instead of estimated.`} /></h3>
        <div className="tbl-scroll"><table className="tbl"><thead><tr><th>Bucket</th><th>ETF</th><th>Fund</th><th>Price</th><th>Net flow</th><th>Source</th></tr></thead><tbody>
          {buckets.flatMap((b) => [
            <tr key={b.id} className="grp"><td colSpan={3} style={{ color: b.color }}><b>{b.label}</b> <span className="small muted">{b.blurb}</span></td><td /><td><b className={cl(b.sum)}>{b.sum == null ? 'pending' : fmtFlow(b.sum)}</b>{b.sum != null && b.n < b.of ? <span className="small muted"> partial ({b.n} of {b.of})</span> : null}</td><td /></tr>,
            ...b.etfs.map((e) => <tr key={e.t}><td /><td><b>{e.t}</b></td><td className="small">{e.label}</td><td className={cl(e.price)}>{fmtPct(e.price)}</td><td>{flowCell(e)}</td><td className="small muted">{e.src || '—'}</td></tr>),
          ])}
        </tbody></table></div>
        <p className="small muted">Issuer-vs-ETFIQ check: {im.crossCheck.overlappingFundDays} overlapping fund-days compared, {im.crossCheck.mismatches} mismatches. Flows are US-listed ETFs only; they are a sliver of the {T(total / 1000)} market.</p>
      </div>

      <div className="card take">
        <h3>What this means</h3>
        {take.map((t, i) => <p key={i} className="small">{t}</p>)}
      </div>

      <div className="card">
        <h3>Bond basics (hover the i)</h3>
        <ul className="list small">
          <li><b>Price vs yield</b> <Info text="A bond pays fixed interest. If market yields rise to 5%, an old bond paying 4% is less attractive, so its price falls until its yield to a new buyer is about 5%. Price and yield always move in opposite directions." /> They move in opposite directions.</li>
          <li><b>Duration</b> <Info text="Duration measures how sensitive a bond's price is to yields, roughly the percentage price change for a 1-percentage-point move in yield. Rule of thumb (illustrative): a fund with a duration of 7 loses about 7% if yields rise 1 point and gains about 7% if they fall 1 point. Longer maturities and lower coupons mean higher duration. T-bills are near zero; 20+ year Treasuries (TLT, EDV) are the most sensitive." /> Why TLT moves far more than SGOV.</li>
          <li><b>Curve flattening / steepening</b> <Info text="Flattening: the gap between long and short yields shrinks (2s/10s falls). Bear flattening = short yields rise faster, often when the Fed tightens. Bull flattening = long yields fall faster. Steepening is the opposite: the gap grows." /> Fed hikes tend to lift short yields most.</li>
          <li><b>Credit spread</b> <Info text="Extra yield a corporate bond pays over a Treasury of similar maturity, as compensation for default risk. High-yield spreads widen when investors get nervous." /> LQD and HYG carry it.</li>
          <li><b>TIPS</b> <Info text="Treasury Inflation-Protected Securities: the principal rises with US consumer prices, so they protect against inflation. Their yield is a 'real' yield (after inflation)." /> TIP holds these.</li>
        </ul>
      </div>
    </div>
  );
}
