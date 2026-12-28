'use client';
import type { AllData } from '@/lib/data';
import { FOMC } from '@/lib/config';
import { rowOn, rowBefore, s2s10, s3m10, bpOf, fmtBp, classify, dbp } from '@/lib/rates';
import { fmtDate } from '@/lib/calc';
import { SeriesChart } from './YieldCharts';
import Info from './Info';

export function useRegime(data: AllData) {
  const rows = data.treasury.rows; const latest = rows[rows.length - 1];
  const pre = rowBefore(rows, FOMC.date); const fomc = rowOn(rows, FOMC.date);
  const lvl = s2s10(latest);
  const regime = lvl == null ? 'not measured' : lvl < 0 ? 'inverted' : lvl < 25 ? 'nearly flat' : lvl < 75 ? 'modestly upward-sloping' : 'steep';
  return { rows, latest, pre, fomc, lvl, regime,
    dayBp: { s: dbp(s2s10(fomc), s2s10(pre)), y2: bpOf(fomc?.y2, pre?.y2), y10: bpOf(fomc?.y10, pre?.y10) },
    sinceFomc: { s: dbp(lvl, s2s10(fomc)), y2: bpOf(latest?.y2, fomc?.y2), y10: bpOf(latest?.y10, fomc?.y10) },
    sincePre: { s: dbp(lvl, s2s10(pre)), y2: bpOf(latest?.y2, pre?.y2), y10: bpOf(latest?.y10, pre?.y10) } };
}

export default function RegimeCard({ data }: { data: AllData }) {
  const r = useRegime(data); const t = data.treasury;
  const cls = classify(r.dayBp.y2, r.dayBp.y10);
  const line = r.rows.map((x) => ({ d: x.d, v: s2s10(x) }));
  return (
    <div className="card">
      <h3>Rate regime input: 2s/10s Treasury spread <Info title="2s/10s spread" text="The 10-year Treasury yield minus the 2-year yield, in basis points (1 bp = 0.01 percentage point). A positive number means long bonds yield more than short ones (a normal, upward-sloping curve). Zero or below is an inverted curve, which has often come before slowdowns. A shrinking gap is called flattening. Source: US Treasury daily par yield curve (matches FRED T10Y2Y)." /></h3>
      <div className="kpis">
        <div><span className="k">{fmtBp(r.lvl)}</span><span className="l">2s/10s on {fmtDate(r.latest?.d)} <Info text={`10Y ${r.latest?.y10?.toFixed(2)}% minus 2Y ${r.latest?.y2?.toFixed(2)}%. Regime by our rule of thumb: below 0 inverted, 0 to 25 bp nearly flat, 25 to 75 modestly upward-sloping, above 75 steep. These thresholds are a convention we use for labelling, not an official definition.`} /></span></div>
        <div><span className={'k ' + ((r.dayBp.s ?? 0) < 0 ? 'neg' : (r.dayBp.s ?? 0) > 0 ? 'pos' : '')}>{fmtBp(r.dayBp.s)}</span><span className="l">on FOMC day ({fmtDate(r.pre?.d)} → {fmtDate(r.fomc?.d)}) <Info text={`2Y ${fmtBp(r.dayBp.y2)}, 10Y ${fmtBp(r.dayBp.y10)}. ${cls.text}`} /></span></div>
        <div><span className={'k ' + ((r.sinceFomc.s ?? 0) < 0 ? 'neg' : (r.sinceFomc.s ?? 0) > 0 ? 'pos' : '')}>{fmtBp(r.sinceFomc.s)}</span><span className="l">since the FOMC close → {fmtDate(r.latest?.d)} <Info text={`2Y ${fmtBp(r.sinceFomc.y2)}, 10Y ${fmtBp(r.sinceFomc.y10)} since the 9 Dec close.`} /></span></div>
        <div><span className="k">{fmtBp(s3m10(r.latest))}</span><span className="l">3M/10Y <Info text="10-year yield minus the 3-month Treasury bill yield. The Fed's preferred recession-signal spread; compare it with 2s/10s." /></span></div>
      </div>
      <p className="small"><b>Regime: {r.regime}.</b> The Fed raised the target range to 4 to 4¼% on {fmtDate(FOMC.date)}; On FOMC day the move was a <b>{cls.label}</b>: {cls.text}</p>
      <SeriesChart lines={[{ name: '2s/10s', color: '#1d4ed8', pts: line }]} unit=" bp" from="2026-09-01" marker={{ d: FOMC.date, label: 'FOMC 9 Dec' }} zero />
      <p className="small muted">Source: US Treasury daily par yield curve ({t.live ? 'fetched live, refreshed hourly' : 'saved copy from the data snapshot'}); cross-checked against FRED T10Y2Y and T10Y3M for every day of the last 250 sessions. Latest observation {fmtDate(r.latest?.d)}.</p>
    </div>
  );
}
