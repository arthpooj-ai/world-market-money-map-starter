'use client';
import flowsTf from '@/data/flows_tf.json';
import trend from '@/data/trend.json';
import type { AllData } from '@/lib/data';
import { FOMC } from '@/lib/config';
import { fmtDate, fmtIST, fmtUsd } from '@/lib/calc';
export default function MethodsTab({ data }: { data: AllData }) {
  const s = data.snapshot; const okP = Object.values(data.prices).filter((p) => p.ok).length, nP = Object.keys(data.prices).length;
  const okF = Object.values(data.flows).filter((f) => f.ok).length, nF = Object.keys(data.flows).length;
  const flowAsOf = Object.values(data.flows).map((f) => f.asOf).filter(Boolean).sort().pop();
  const B = data.bond;
  const byIssuer = (name: string, st: string) => Object.entries(data.flows).filter(([, f]) => f.issuer?.issuer === name && f.issuer?.status === st).map(([t]) => t);
  const lst = (n: string) => byIssuer(n, 'ok').join(', ') || 'n/a';
  const unav = (n: string) => Object.entries(data.flows).filter(([, f]) => f.issuer?.issuer === n && f.issuer?.status !== 'ok').map(([t]) => t).join(', ') || 'none';
  const src = [
    ['World Federation of Exchanges, Focus, Market Statistics (Dec 2026 issue)', s.sources.wfe, `Domestic market cap by exchange, ${s.wfe_month} month-end`, 'Snapshot'],
    ['London Stock Exchange, Main Market factsheet', s.sources.lse, `UK companies' market value, ${s.wfe_month}`, 'Snapshot'],
    ['Nasdaq.com stock screener (Nasdaq, NYSE, NYSE American)', s.sources.nasdaq_screener, `Market cap, exchange and country for every US listing, close of ${fmtDate(s.us_meta.as_of)}`, 'Snapshot'],
    ['Wikipedia, List of S&P 500 companies', s.sources.sp500, 'S&P 500 membership', 'Snapshot'],
    ['Nasdaq.com, Nasdaq-100 list', s.sources.ndx, 'Nasdaq-100 membership', 'Snapshot'],
    ['FRED (BEA), series GDP', s.sources.fred_gdp, `US GDP, ${s.gdp.us_gdp_quarter}`, 'Snapshot'],
    ['IMF World Economic Outlook (NGDPD)', s.sources.imf, 'World and country GDP in USD', 'Snapshot'],
    ['Yahoo Finance chart API', s.sources.yahoo, 'Index, ETF, FX and yield prices and volumes', 'Live (hourly)'],
    ['ETFIQ fund flows (free with attribution: ETFIQ, etfiq.com)', 'https://etfiq.com/methodology/flows', `Daily ETF creations/redemptions, through ${fmtDate(flowAsOf)}`, 'Live (hourly check, ETFIQ updates daily)'],
    ['iShares / BlackRock Data Download, Historical sheet', 'https://www.ishares.com/us/products/239726/ishares-core-s-p-500-etf', `Daily NAV and shares outstanding for ${lst('iShares / BlackRock')} via the product “Data Download” (XML/Excel). Pulled ${data.issuerMeta.fetchedAtIST}.`, 'Snapshot (issuer)'],
    ['State Street (SSGA) NAV history workbooks', 'https://www.ssga.com/library-content/products/fund-data/etfs/us/navhist-us-en-spy.xlsx', `Daily NAV and shares outstanding for ${lst('State Street (SSGA)')}. These files run one trading day behind, so the newest day is pending for them. Pulled ${data.issuerMeta.fetchedAtIST}.`, 'Snapshot (issuer)'],
    ['KraneShares daily product-overview CSVs', 'https://kraneshares.com/csv/2026_12_03_product_overview.csv', `Shares outstanding and NAV for ${lst('KraneShares')}.`, 'Snapshot (issuer)'],
    ['Invesco and Vanguard ETF pages', 'https://investor.vanguard.com/investment-products/etfs/profile/voo', `No public daily shares-outstanding history (Invesco: ${unav('Invesco')}; Vanguard: ${unav('Vanguard')}). ETFIQ has these only monthly, so they are marked unavailable or pending and never estimated.`, 'Unavailable / pending'],
    ['Investment Company Institute, Money Market Fund Assets', data.ici.url, `Weekly money-market fund assets, release of ${fmtDate(data.ici.release_date)} (week ended ${fmtDate(data.ici.weeks[data.ici.weeks.length - 1].week_ended)})`, 'Snapshot (entered by hand)'],
    ['US Treasury, Daily Par Yield Curve Rates', B.yields.source, `3M, 1Y, 2Y, 5Y, 7Y, 10Y, 20Y, 30Y yields, 2026; latest ${fmtDate(data.treasury.rows[data.treasury.rows.length - 1]?.d)}. Primary yield source for the 2s/10s spread (10Y − 2Y) and 3M/10Y.`, data.treasury.live ? 'Live (hourly)' : 'Snapshot'],
    ['FRED (St. Louis Fed): T10Y2Y, T10Y3M, DFEDTARU, DFEDTARL, IORB, SOFR, DFF', 'https://fred.stlouisfed.org/series/T10Y2Y', 'Cross-check of the Treasury spreads (every day of the last 250 sessions matched), plus the Fed funds target range, interest on reserve balances, SOFR and the effective fed funds rate.', 'Snapshot'],
    ['Federal Reserve, FOMC statement of 9 Dec 2026', B.fomc.statement_url, `Decision: ${B.fomc.decision}; vote ${B.fomc.vote}; IORB ${B.fomc.iorb}%, standing repo ${B.fomc.standingRepo}%, ON RRP ${B.fomc.rrp}%, primary credit ${B.fomc.primaryCredit}%; effective ${fmtDate(B.fomc.effective)}.`, 'Snapshot'],
    ['New York Fed, implementation note of 9 Dec 2026', B.fomc.implementation_url, 'Administered rates set after the decision.', 'Snapshot'],
    ['BIS Debt securities statistics (WS_NA_SEC_DSS)', B.bis.api, `Total debt securities issued by residents, ${B.bis.period} (${fmtDate(B.bis.asOf)}): US, China, euro area, Japan, UK and ${B.bis.row_n} other economies; India government securities.`, 'Snapshot'],
    ['SIFMA, Research Quarterly: Fixed Income Outstanding 2Q26', B.sifma.pdf, `US Treasuries ${fmtUsd(B.sifma.ust * 1000)}, corporate ${fmtUsd(B.sifma.corp * 1000)}, municipal ${fmtUsd(B.sifma.muni * 1000)} at ${fmtDate(B.sifma.asOf)} (published ${fmtDate(B.sifma.published)}).`, 'Snapshot'],
    ['Federal Reserve Z.1 Financial Accounts via FRED, GSEMPUQ027S', B.z1.url, `Agency- and GSE-backed securities and GSE debt, ${fmtUsd(B.z1.q2_2026_usd_b * 1000)} at 30 Jun 2026 (Q3 2026 level ${fmtUsd(B.z1.q3_2026_usd_b * 1000)}, released 10 Dec 2026).`, 'Snapshot'],
    ['SEBI corporate bond market data (via Mint) and Yahoo INR=X', 'https://www.sebi.gov.in/statistics/corporate-bonds/outstanding-corporate-bonds.html', `India corporate bonds outstanding ₹${B.india.corp_inr_t.toFixed(2)} lakh crore (Oct 2026) converted at ₹${B.india.inrusd}/USD (${fmtDate(B.india.inr_date)}).`, 'Snapshot'],
    ['Yahoo Finance adjusted closes via yfinance (Bonds vs stocks: returns tab)', 'https://finance.yahoo.com', `Daily adjusted closes (dividends reinvested) for 11 stock ETFs and 9 bond ETFs, ${fmtDate(data.returns.series.SPY[0][0])} to ${fmtDate(data.returns.asOf)}. Saved snapshot built by pipeline/build_returns.py; today's bar is dropped while the US session is open.`, 'Snapshot'],
    ['US Treasury daily par yield curve, 2022 to now (returns tab yield changes)', 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve', `2Y, 10Y and 30Y yields for the 1W to 3Y yield changes, through ${fmtDate(data.returns.yieldAsOf)}.`, 'Snapshot'],
    ['ETFIQ fund flows, daily and monthly (Money flows by timeframe and analysis tabs)', 'https://etfiq.com/data/flows/funds/spy.json', `Daily net flows (about 400 sessions, from May 2025) and monthly flows (from 2019, N-PORT months) for the equity, US sector and bond ETFs. ETFIQ daily data through 16 Dec 2026; latest flow date used ${fmtDate(flowsTf.latestFlowDate)}.`, 'Snapshot'],
    ['iShares Data Download and SSGA NAV history (extension after ETFIQ)', 'https://www.ishares.com/us/products/239726/ishares-core-s-p-500-etf', 'Flows after ETFIQ last date computed as (shares on that day − shares on the prior day) × prior NAV, the same convention as ETFIQ. QQQ, QQQM, KWEB and IEMG have no issuer extension and stop at the last day ETFIQ published.', 'Snapshot'],
    ['Groq API (Trend & Conclusion tab)', 'https://groq.com', `Trend summaries and conclusions written by ${trend.llm.model} on ${trend.llm.generatedAtIST} from the computed bucket flow tables saved in data/trend.json (pipeline/build_trend.py). Dollar figures in the text are checked against those tables.`, 'Snapshot'],
    ['Yahoo Finance totalAssets (yfinance)', 'https://finance.yahoo.com', 'Current fund assets, used for flow as % of AUM.', 'Snapshot'],
  ];
  return (
    <div className="tab-body">
      <h2>Methods &amp; sources</h2>
      <div className="card"><table className="tbl"><thead><tr><th>Source</th><th>Used for</th><th>Type</th></tr></thead>
        <tbody>{src.map(([n, u, f, t]) => <tr key={n}><td><a href={u} target="_blank">{n}</a></td><td className="small">{f}</td><td className="small">{t}</td></tr>)}</tbody></table>
        <p className="small muted">This page was rendered {data.fetchedAtIST ?? fmtIST(data.fetchedAt)}. Live requests that worked: prices {okP}/{nP}, ETF flows {okF}/{nF}. Snapshot built {fmtIST(s.generated_utc)}.</p></div>
      <div className="cards2">
        <div className="card"><h3>Market-size pie</h3><ul className="list small">
          <li>Non-US slices: WFE <i>domestic</i> market capitalisation for {s.wfe_month} (USD, month-end). Foreign companies listed on an exchange are excluded by the WFE, which avoids counting e.g. a Chinese company in both Shanghai and New York.</li>
          <li>UK: the WFE table has no London figure, so the LSE Main Market factsheet value for UK companies (£{(s.lse.uk_gbp_m / 1e6).toFixed(3)}T) is converted at {s.lse.gbpusd.toFixed(4)} USD/GBP (Yahoo close, 30 Oct 2026). AIM is not included.</li>
          <li>India: NSE only; BSE is left out because the same companies are listed on both.</li>
          <li>Hong Kong and mainland China are shown separately as reported. Companies with both A-shares (Shanghai/Shenzhen) and H-shares (Hong Kong) appear in both, each with only the shares listed there.</li>
          <li>&quot;Others&quot; = the remaining {Object.keys(s.others).length} WFE member exchanges.</li>
          <li>Live estimate: official value × (index now ÷ index at base date) × (currency-to-USD now ÷ at base date). Saudi Arabia has no Yahoo index history, so it stays at the official value.</li>
        </ul></div>
        <div className="card"><h3>US three-way split</h3><ul className="list small">
          <li>All rows from the Nasdaq.com screener for Nasdaq, NYSE and NYSE American. Kept: US-domiciled companies plus every S&amp;P 500 member (some are incorporated abroad). Removed: preferred shares, warrants, units, rights, notes and foreign companies&apos; US listings (ADRs), which are counted in their home markets.</li>
          <li>Share classes of one company (GOOG/GOOGL, BRK.A/BRK.B, FOX/FOXA...) are merged and the company is counted once.</li>
          <li>Buckets: <b>Overlap</b> = S&amp;P 500 member listed on Nasdaq; <b>S&amp;P 500 only</b> = member listed on NYSE/Cboe; <b>Nasdaq only</b> = Nasdaq-listed, not a member; <b>NYSE &amp; others</b> = everything else.</li>
          <li>&quot;Nasdaq&quot; here means all Nasdaq-listed US companies, roughly the Nasdaq Composite. Overlap with the narrower Nasdaq-100: {Math.round(s.us_meta.ndx_overlap_usd_m / 1e5) / 10}T.</li>
          <li>{s.us_meta.missing_from_screener_filled_by_yfinance.join(', ')}: S&amp;P 500 members missing from the screener; market cap taken from Yahoo Finance instead.</li>
          <li>In the official view, the WFE Nasdaq and NYSE totals are split in the same proportions as the screener values.</li>
        </ul></div>
        <div className="card"><h3>Money flows</h3><ul className="list small">
          <li>Flow of a fund on day T = (shares outstanding on T − shares on the previous trading day) × NAV on the previous day. ETFIQ publishes this daily; for days ETFIQ has not published yet we compute it ourselves from the issuer files (iShares, State Street, KraneShares). Over {data.issuerMeta.crossCheck.overlappingFundDays} overlapping fund-days the two agreed with {data.issuerMeta.crossCheck.mismatches} mismatches.</li>
          <li>The default window is the latest published flows after the {fmtDate(FOMC.date)} FOMC decision. A fund counts in a window only if every trading day in it is published; otherwise it shows <b>pending</b> (not yet published) or <b>unavailable</b> (no daily source). A published zero is a real zero; pending is never drawn as $0 and the map shows an overlay if nothing is published.</li>
          <li>Group totals add only the counted funds and say how many of the group that is (&quot;partial: n of m&quot;). They understate a group when funds are missing.</li>
          <li>Issuer shares outstanding for date T usually reflect creation/redemption orders from the previous day. Issuer files can lag by a day (State Street), which is why some funds are pending for the newest date.</li>
          <li>The ICI weekly money-market release (week ended {fmtDate(data.ici.weeks[data.ici.weeks.length - 1].week_ended)}) falls before the post-FOMC window, so it is labelled as through the FOMC day, not post-FOMC.</li>
          <li><b>2s/10s regime:</b> US Treasury 10-year par yield minus the 2-year, in basis points. Our rule-of-thumb labels (a convention, not an official definition): below 0 inverted, 0 to 25 nearly flat, 25 to 75 modestly upward-sloping, above 75 steep. The post-FOMC move compares the {fmtDate(FOMC.date)} close with the latest close.</li>
          <li>These are US-listed funds; they show what investors using US ETFs did, not every global investor. True cross-border flows (US Treasury TIC, EPFR) are monthly or paid.</li>
          <li>Scenarios A–C are labelled illustrations. Each sends the money that left US stock ETFs to a single destination, split by the measured inflows there. The evidence label comes from the measured data on each card.</li>
        </ul></div>
        <div className="card"><h3>Bond market tab</h3><ul className="list small">
          <li>Pie: BIS total debt securities by issuer residence, {B.bis.period}. US split: SIFMA for Treasuries, corporate and municipal; Fed Z.1 for agency MBS and GSE debt; the remaining BIS US total is shown as a derived residual. The US slices add up exactly to the BIS US total of {fmtUsd(B.bis.core.US.usd_b * 1000)}.</li>
          <li>India mixes BIS government securities (face value) with SEBI corporate bonds (Oct 2026); the euro area is the BIS 21-member aggregate; Rest of world is the {B.bis.row_n} other BIS reporters and is a floor.</li>
          <li>Bond sizes and stock-exchange totals use different sources and dates; the ratio on that tab is an order of magnitude.</li>
          <li>Yield figures come from the Treasury daily par curve with the FRED series above as cross-checks. Bond ETF flows use the same method as the equity flows; Vanguard funds (BND, EDV, BNDX) are unavailable because no daily source exists.</li>
        </ul></div>
        <div className="card"><h3>Bonds vs stocks: returns</h3><ul className="list small">
          <li>Total return = adjusted close at the {fmtDate(data.returns.asOf)} close ÷ adjusted close on the last trading day on or before the period start − 1. Adjusted closes reinvest dividends and coupons, so bond ETFs include interest.</li>
          <li>Periods: 1 week = 7 calendar days back; 1M, 3M, 6M, 1Y, 3Y = calendar months back. 3Y also shows the annualised rate: (1 + cumulative)^(1/3) − 1.</li>
          <li>Yield change = latest Treasury yield minus the yield on or before the period start, in bp. A missing start value stays n/a, never 0.</li>
          <li>ETF prices are in USD. Non-US stock ETFs include currency moves against the dollar; BNDX is currency-hedged by the issuer.</li>
        </ul></div>
        <div className="card"><h3>Money flows by timeframe and analysis</h3><ul className="list small">
          <li>Each window ends on the latest published flow date ({fmtDate(flowsTf.latestFlowDate)}). 1W = 7 calendar days back; 1M to 3Y = calendar months back. A bucket sums the funds in it.</li>
          <li>1W to 1Y use daily flows. For 3Y, and for QQQ, QQQM and KWEB (daily history only from 6 Oct 2026) on 3M and longer, whole calendar months from ETFIQ monthly data are used, so those cells are marked partial (*): they include a few days before the window start.</li>
          <li>A fund whose latest published day is before the window end makes its bucket partial; missing days are never counted as $0. VOO and BNDX have monthly data only and are excluded.</li>
          <li>Classification rules are our convention and are described in the tooltip on the analysis tab. Pace = window flow ÷ months in the window.</li>
        </ul></div>
        <div className="card"><h3>Trend &amp; Conclusion tab</h3><ul className="list small">
          <li>Uses the same windows and partial rules as the Money flows by timeframe tab, shown from 3Y to 1W. Each card lists up to 3 top net inflows and 3 top net outflows at that horizon.</li>
          <li>Cross-market totals: stocks = the 12 equity buckets; bonds = bond buckets excluding cash / T-bills; cash = BIL, SGOV, SHV. Sector ETFs overlap US equity and are not added again.</li>
          <li>The Trend Summary and Conclusion text is generated by a free LLM on Groq at pipeline build time. The model receives only the computed tables and is told to copy dollar figures exactly; the output is saved with the model name and time, and every dollar figure is checked against the tables.</li>
        </ul></div>
        <div className="card"><h3>All assets (cross-market) and official cash pools</h3><ul className="list small">
          <li>All-asset view buckets: US equities (SPY, IVV, QQQ, QQQM, DIA); international equities (EFA, EZU, EWJ, EWU, EEM, IEMG, MCHI, FXI, KWEB, INDA, EWY, EWT); US Treasuries (SHY, IEF, TLT); US corporate &amp; aggregate bonds (AGG, LQD, HYG, JNK, TIP); foreign government &amp; EM bonds (IGOV, BWX, EMB); cash / T-bill ETFs (BIL, SGOV, SHV); commodities gold &amp; silver (GLD, IAU, SLV); commodities oil &amp; broad (USO, DBC, PDBC, GSG).</li>
          <li>New commodity and foreign-bond funds: ETFIQ daily and monthly flows, extended after ETFIQ&apos;s last day with issuer shares-outstanding files where available (GLD, BWX from SSGA; IAU, SLV, GSG from iShares), checked to the dollar against ETFIQ on overlapping days. USO, DBC and PDBC have no issuer extension and stop at ETFIQ&apos;s last day. USO and DBC have ETFIQ history only from Oct 2026, so for 3M and longer the oil &amp; broad bucket counts only PDBC and GSG and is partial (*).</li>
          <li>Balancing node: net new money from outside tracked ETFs = total bucket inflows − total bucket outflows (when positive; otherwise net money leaving tracked ETFs on the right). Public ETF data measures simultaneous net creations and redemptions per asset class, not individual dollar-for-dollar links between sellers and buyers.</li>
          <li>Official cash pools (FRED CSV, plus ICI weekly release): DPSACBW027SBOG deposits at all commercial banks (Fed H.8, weekly); ICI total money market fund assets (weekly); WRMFNS retail money market funds (weekly); MMMFFAQ027S money market fund shares (Fed Z.1, quarterly); M2SL (Fed H.6, monthly); PMSAVE personal saving (BEA, monthly, SAAR; cumulative = sum of SAAR ÷ 12 over months whose month-end falls in the window); FDHBFIN federal debt held by foreign and international investors (Fed Z.1, quarterly; holdings change, not purchases). Level change = level on or before the window end minus level on or before the window start. Windows shorter than a series&apos; cadence show n/a (monthly) or n/a (quarterly). Nothing is interpolated. Pools overlap (M2 includes deposits and retail money funds) and are not added together.</li>
        </ul></div>
        <div className="card"><h3>Refresh</h3><ul className="list small">
          <li>Prices and ETF flows are re-fetched on the server at most once an hour (Next.js revalidation), so each visit shows data no more than an hour old.</li>
          <li>The snapshot (WFE, LSE, US split, GDP) is rebuilt by running <code>python3 pipeline/build_snapshot.py</code> and redeploying. WFE publishes monthly.</li>
          <li>Analysis and education only. Not financial advice.</li>
        </ul></div>
      </div>
    </div>
  );
}
