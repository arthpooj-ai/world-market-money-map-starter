import type { AllData } from '@/lib/data';
import { fmtDate } from '@/lib/calc';
import flowsTf from '@/data/flows_tf.json';
import issuer from '@/data/issuer_flows.json';
import ici from '@/data/ici.json';
import Info from './Info';
import cash from '@/data/cash_sources.json';

const maxD = (xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x).sort().pop() ?? null;

export default function FreshnessStrip({ data }: { data: AllData }) {
  const priceAsOf = data.returns.asOf; // saved adjusted-close snapshot (today's bar dropped while the US session is open)
  const yRows = data.treasury.rows;
  const yieldAsOf = maxD([data.returns.yieldAsOf, yRows.length ? yRows[yRows.length - 1].d : null]);
  const fl = Object.values(data.flows);
  const etfiqAsOf = maxD(fl.map((f) => f.etfiqLatest ?? f.asOf));
  const issuerFunds = Object.values((issuer as any).funds as Record<string, { latest?: string | null }>);
  const issuerAsOf = maxD(issuerFunds.map((f) => f.latest));
  const liveFlow = maxD(fl.flatMap((f) => f.daily.filter((r) => r.flow != null).map((r) => r.d)));
  const flowAsOf = maxD([flowsTf.latestFlowDate, liveFlow]);
  const iciWeek = ici.weeks[ici.weeks.length - 1].week_ended;
  const pending = Object.entries(flowsTf.funds).filter(([, f]: [string, any]) => f.daily?.length && f.daily[f.daily.length - 1][0] < flowsTf.latestFlowDate).map(([t]) => t).sort();
  const monthlyOnly = Object.entries(flowsTf.funds).filter(([, f]: [string, any]) => !f.daily?.length).map(([t]) => t).sort();
  return (
    <section className="fresh" aria-label="Data freshness and sources">
      <div className="fresh-h"><b>Data freshness &amp; sources</b> <Info title="How to read this strip" text="Last refreshed = when this page last fetched live prices, yields and ETFIQ flows (re-fetched at most once an hour). 'Data available through' = the latest date each source has published. Saved snapshots (timeframe flows, issuer files, ICI) are rebuilt when the dashboard is updated. * = partial window: a fund has not yet published the latest day, or whole-month data is used." /></div>
      <div className="fresh-grid">
        <div className="fresh-item"><span className="fresh-k">Last refreshed</span><span className="fresh-v">{data.fetchedAtIST}</span></div>
        <div className="fresh-item"><span className="fresh-k">Prices</span><span className="fresh-v">through {fmtDate(priceAsOf)}</span></div>
        <div className="fresh-item"><span className="fresh-k">Treasury yields</span><span className="fresh-v">through {fmtDate(yieldAsOf)}</span></div>
        <div className="fresh-item"><span className="fresh-k">ETF flows</span><span className="fresh-v">through {fmtDate(flowAsOf)}</span><span className="fresh-s">ETFIQ {fmtDate(etfiqAsOf)} · issuer files {fmtDate(issuerAsOf)}</span></div>
        <div className="fresh-item"><span className="fresh-k">ICI money market</span><span className="fresh-v">week ended {fmtDate(iciWeek)}</span><span className="fresh-s">release {fmtDate(ici.release_date)}</span></div>
        <div className="fresh-item"><span className="fresh-k">Fed / BEA cash pools (FRED)</span><span className="fresh-v">bank deposits {fmtDate((cash as any).series.DPSACBW027SBOG.latest)}</span><span className="fresh-s">M2 &amp; personal saving {fmtDate((cash as any).series.M2SL.latest)} · foreign-held debt {fmtDate((cash as any).series.FDHBFIN.latest)} (quarterly)</span></div>
        <div className="fresh-item"><span className="fresh-k">Market cap</span><span className="fresh-v">{String(data.snapshot.wfe_month).replace("'", " 20")}</span><span className="fresh-s">WFE monthly</span></div>
      </div>
      <div className="fresh-src"><span className="fresh-k">Sources</span>{['ETFIQ fund flows', 'iShares & SSGA issuer files', 'Commodity & foreign-bond ETFs (GLD, IAU, SLV, USO, DBC, PDBC, GSG, BWX)', 'FRED: Fed H.8 / H.6 / Z.1', 'BEA personal saving', 'Yahoo Finance prices', 'US Treasury / FRED yields', 'ICI', 'BIS', 'WFE'].map((s) => <span className="fresh-badge" key={s}>{s}</span>)}</div>
      <div className="fresh-note">*{pending.length ? ` Partial: latest flow not yet published for ${pending.join(', ')}.` : ''}{monthlyOnly.length ? ` ${monthlyOnly.join(', ')} publish monthly only and are excluded.` : ''} Missing data is shown as pending or n/a, never $0. US-listed ETF flows only. Analysis only, not financial advice.</div>
    </section>
  );
}
