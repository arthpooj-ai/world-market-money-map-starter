'use client';
import trend from '@/data/trend.json';
import { fmtFlow, fmtDate } from '@/lib/calc';
import Info from './Info';
import PaceSection from './PaceChart';

type Cell = { flow: number | null; status: string };
type Item = { id: string; label: string; flow: number; status: string };
type Tops = Record<string, { in: Item[]; out: Item[] }>;
const T = trend as unknown as {
  latestFlowDate: string; starts: Record<string, string>; order: string[];
  cross: { id: string; label: string; cells: Record<string, Cell> }[];
  crossTops: Tops;
  groups: Record<string, { name: string; rows: { id: string; label: string; cells: Record<string, Cell> }[]; tops: Tops }>;
  llm: { provider: string; model: string; generatedAtIST: string; groundingCheck: string; ungroundedFigures: string[]; output: Record<string, { trend_summary: string; conclusion: string }> };
  fundsBehindEnd: string[];
};
const HZ: Record<string, string> = { '3Y': '3 years', '1Y': '1 year', '6M': '6 months', '3M': '3 months', '1M': '1 month', '1W': '1 week' };
const SHORT: Record<string, string> = {
  us_large: 'US large cap', us_tech: 'US tech / growth', us_dow: 'US Dow / value', dev_exus: 'Developed ex-US', europe: 'Europe', japan: 'Japan', uk: 'UK', em: 'Emerging markets', china: 'China', india: 'India', korea: 'Korea', taiwan: 'Taiwan',
  XLK: 'Technology (XLK)', XLF: 'Financials (XLF)', XLE: 'Energy (XLE)', XLV: 'Health care (XLV)', XLI: 'Industrials (XLI)', XLY: 'Discretionary (XLY)', XLP: 'Staples (XLP)', XLU: 'Utilities (XLU)', XLB: 'Materials (XLB)', XLRE: 'Real estate (XLRE)', XLC: 'Comm. services (XLC)',
  cash: 'Cash / T-bills', short_tsy: 'Short Treasuries', int_tsy: 'Interm. Treasuries', long_tsy: 'Long Treasuries', agg: 'US aggregate', ig: 'IG corporate', hy: 'High yield', tips: 'TIPS', intl_em: 'Intl / EM bonds',
  stocks: 'Stocks', bonds: 'Bonds (ex cash)',
};

function Legend() {
  return (
    <div className="trend-legend" aria-label="Legend">
      <span><i style={{ background: '#16a34a' }} />Net inflow (money in)</span>
      <span><i style={{ background: '#dc2626' }} />Net outflow (money out)</span>
      <span className="muted">* partial window</span>
      <span className="muted">n/a = not available</span>
    </div>
  );
}

function Line({ x, kind }: { x: Item; kind: 'in' | 'out' }) {
  return (
    <div className="trend-line">
      <span className="trend-name">{SHORT[x.id] ?? x.label}</span>
      <span className="trend-val" style={{ color: kind === 'in' ? '#15803d' : '#b91c1c' }}>{fmtFlow(x.flow)}{x.status === 'partial' ? '*' : ''}</span>
    </div>
  );
}

function Timeline({ tops, title }: { tops: Tops; title: string }) {
  return (
    <div className="trend-tl" role="list" aria-label={title}>
      {T.order.map((p, i) => {
        const t = tops[p]; const now = p === '1W';
        return (
          <div className="trend-step" role="listitem" key={p}>
            <div className={`trend-card${now ? ' now' : ''}`}>
              <div className="trend-hz"><b>{p}</b> <span className="muted">{HZ[p]}</span>{now && <span className="trend-nowtag">now</span>}</div>
              <div className="trend-range muted">from {fmtDate(T.starts[p])}</div>
              <div className="trend-k in">Top inflows</div>
              {t.in.length ? t.in.map((x) => <Line key={x.id} x={x} kind="in" />) : <div className="trend-line muted">none</div>}
              <div className="trend-k out">Top outflows</div>
              {t.out.length ? t.out.map((x) => <Line key={x.id} x={x} kind="out" />) : <div className="trend-line muted">none</div>}
            </div>
            {i < T.order.length - 1 && <div className="trend-arrow" aria-hidden>→</div>}
          </div>
        );
      })}
    </div>
  );
}

function Summary({ k, title }: { k: string; title: string }) {
  if (!T.llm?.output) return (
    <div className="pending-banner" style={{ marginTop: 12 }}><b>summary not generated — add GROQ_API_KEY</b></div>
  );
  const o = T.llm.output[k];
  if (!o) return (
    <div className="pending-banner" style={{ marginTop: 12 }}><b>summary not generated — add GROQ_API_KEY</b></div>
  );
  return (
    <div className="trend-sum">
      <div className="card" style={{ background: '#f8fafc' }}>
        <h4 style={{ margin: '0 0 6px' }}>{title} <Info title="Trend Summary" text={`Written by ${T.llm.provider} (${T.llm.model}) from the exact bucket flow table on this tab, walking from 3Y down to 1W. Every dollar figure is checked against the computed table.`} /></h4>
        <p className="small" style={{ margin: 0 }}>{o.trend_summary}</p>
      </div>
      <div className="trend-concl">
        <div className="trend-concl-k">Conclusion: where money is flowing right now</div>
        <p style={{ margin: '4px 0 0' }}>{o.conclusion}</p>
      </div>
    </div>
  );
}

export default function TrendTab() {
  const end = T.latestFlowDate;
  const groups: [string, string][] = [['equity', 'Equity buckets'], ['sectors', 'US sector buckets'], ['bond', 'Bond buckets']];
  return (
    <div className="tab-body">
      <div className="head-row">
        <div>
          <h2>Trend &amp; Conclusion <Info title="What this tab shows" text="Net ETF money flows (creations minus redemptions, not price moves) for each bucket over 3 years, 1 year, 6 months, 3 months, 1 month and 1 week, all ending on the latest published flow date. Each card lists the top 3 net inflows and top 3 net outflows at that horizon. The summaries and conclusions are written by a free LLM (Groq) at build time from these exact tables." /></h2>
          <p className="muted">Money-flow trend from <b>3Y → 1Y → 6M → 3M → 1M → 1W</b>, ending with where money is flowing right now. Latest published flow date: <b>{fmtDate(end)}</b>.</p>
        </div>
      </div>
      <div className="pending-banner small">
        <b>Notes:</b> * = partial window (a fund&apos;s latest published day is before {fmtDate(end)}, or whole-month data is used for longer windows); partial is never shown as $0.{T.fundsBehindEnd.length ? ` Funds whose latest published flow is before ${fmtDate(end)}: ${T.fundsBehindEnd.join(', ')}.` : ''} US-listed ETF flows only. Summaries generated by {T.llm.provider} model <b>{T.llm.model}</b> on {T.llm.generatedAtIST}; dollar figures auto-checked against the computed tables ({T.llm.groundingCheck}). Analysis only, not financial advice.
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>Overall cross-market trend: stocks vs bonds vs cash <Info title="Cross-market totals" text="Stocks = sum of the 12 equity buckets. Bonds = bond buckets excluding cash / T-bills. Cash = T-bill ETFs (BIL, SGOV, SHV). US sector ETFs overlap with US equity and are not added again." /></h3>
        <Legend />
        <Timeline tops={T.crossTops} title="Cross-market trend" />
        <div className="tbl-scroll" style={{ marginTop: 10 }}><table className="tbl"><thead><tr><th>Total</th>{T.order.map((p) => <th key={p}>{p}</th>)}</tr></thead><tbody>
          {T.cross.map((r) => <tr key={r.id}><td>{r.label}</td>{T.order.map((p) => { const c = r.cells[p]; return <td key={p} style={{ color: c.flow == null ? undefined : c.flow > 0 ? '#15803d' : c.flow < 0 ? '#b91c1c' : undefined, fontWeight: 600 }}>{c.flow == null ? 'n/a' : fmtFlow(c.flow)}{c.status === 'partial' ? '*' : ''}</td>; })}</tr>)}
        </tbody></table></div>
        <Summary k="overall" title="Cross-market Trend Summary (3Y → 1W)" />
      </div>

      <PaceSection compact />
      <p className="small muted" style={{ margin: '6px 0 0' }}>Same chart as on the “Money flows by timeframe” tab, with Equity, US sectors and Bonds switchable.</p>
      {groups.map(([g, name]) => (
        <div className="card" style={{ marginTop: 18 }} key={g}>
          <h3 style={{ marginTop: 0 }}>{name}: trend from 3Y to 1W <Info title="Top inflows / outflows" text="At each horizon, buckets are ranked by net flow. Up to 3 buckets with net inflow (largest first) and up to 3 with net outflow (most negative first) are shown; if fewer buckets had that sign, fewer are listed." /></h3>
          <Legend />
          <Timeline tops={T.groups[g].tops} title={`${name} trend`} />
          <details style={{ marginTop: 10 }}>
            <summary className="small">Full table: all {name.toLowerCase()} by horizon</summary>
            <div className="tbl-scroll" style={{ marginTop: 6 }}><table className="tbl"><thead><tr><th>Bucket</th>{T.order.map((p) => <th key={p}>{p}</th>)}</tr></thead><tbody>
              {T.groups[g].rows.map((r) => <tr key={r.id}><td>{r.label}</td>{T.order.map((p) => { const c = r.cells[p]; return <td key={p}>{c.flow == null ? 'n/a' : fmtFlow(c.flow)}{c.status === 'partial' ? '*' : ''}</td>; })}</tr>)}
            </tbody></table></div>
          </details>
          <Summary k={g} title={`${name} Trend Summary (3Y → 1W)`} />
        </div>
      ))}
      <p className="small muted" style={{ marginTop: 14 }}>Sources: ETFIQ daily and monthly fund flows, extended after ETFIQ&apos;s last date with issuer shares-outstanding files (iShares, SSGA); flow = change in shares × prior NAV. LLM text: {T.llm.provider}, {T.llm.model}, {T.llm.generatedAtIST}. Analysis only, not financial advice.</p>
    </div>
  );
}
