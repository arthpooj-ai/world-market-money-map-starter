'use client';
import type { AllData } from '@/lib/data';
import { FOMC } from '@/lib/config';
import { points, closeOn, chg, fmtPct, fmtDate, tradingDays } from '@/lib/calc';
import { rowOn, rowBefore, s2s10, s3m10, bpOf, fmtBp, classify, KEYS, dbp } from '@/lib/rates';
import Info from './Info';

const INDEXES = [
  { s: '^GSPC', label: 'S&P 500' }, { s: '^IXIC', label: 'Nasdaq Composite' }, { s: '^NDX', label: 'Nasdaq-100' }, { s: '^DJI', label: 'Dow Jones' },
  { s: 'SPY', label: 'SPDR S&P 500 (SPY)' }, { s: 'QQQ', label: 'Invesco QQQ' }, { s: 'TLT', label: 'iShares 20+Y Treasury (TLT)' }, { s: 'GLD', label: 'SPDR Gold (GLD)' }, { s: 'HYG', label: 'High-yield bonds (HYG)' }, { s: 'DX-Y.NYB', label: 'US dollar index (DXY)' },
];
const cl = (v: number | null) => (v == null ? '' : v < 0 ? 'neg' : v > 0 ? 'pos' : '');

export default function PostFomc({ data }: { data: AllData }) {
  const P = data.prices; const rows = data.treasury.rows;
  const latestPx = points(P['^GSPC']).at(-1)?.d; const to = latestPx ?? FOMC.date;
  const days = tradingDays(P, FOMC.date, to);
  if (!days.length) return null;
  const pre = rowBefore(rows, FOMC.date), fomc = rowOn(rows, FOMC.date), last = rows[rows.length - 1];
  const dayRets = (s: string) => days.map((d, i) => chg(P[s], i ? days[i - 1] : FOMC.date, d));
  const since = (s: string) => chg(P[s], FOMC.date, to);
  const vixA = closeOn(P['^VIX'], to)?.c, vixB = closeOn(P['^VIX'], FOMC.date)?.c;
  const yl = [{ k: 'm3' as const, l: '3-month bill' }, { k: 'y2' as const, l: '2-year' }, { k: 'y5' as const, l: '5-year' }, { k: 'y10' as const, l: '10-year' }, { k: 'y30' as const, l: '30-year' }];
  const spx = since('^GSPC'), ndx = since('^IXIC');
  const cls = classify(bpOf(last?.y2, fomc?.y2), bpOf(last?.y10, fomc?.y10));
  return (
    <div className="card latest-move">
      <div className="lm-kicker">After the Fed</div>
      <h2>What markets did after the {fmtDate(FOMC.date)} FOMC decision <Info text="Close-to-close moves from the close on FOMC day (the statement came out at 2:00 pm New York time that day) to each later close. Prices: Yahoo Finance. Yields: US Treasury daily par yield curve. All figures are measured closes, not estimates." /></h2>
      <p className="muted small">The Fed <b>raised</b> the federal funds target range by ¼ point to <b>4 to 4¼%</b> (12-0 vote; statement at federalreserve.gov, {fmtDate(FOMC.date)}). Since that close the S&amp;P 500 is {fmtPct(spx)} and the Nasdaq Composite {fmtPct(ndx)}; the 10-year yield went from {fomc?.y10?.toFixed(2)}% to {last?.y10?.toFixed(2)}% ({fmtBp(bpOf(last?.y10, fomc?.y10))}).</p>
      <div className="cards2">
        <div className="tbl-scroll"><table className="tbl">
          <thead><tr><th>Market</th><th>{fmtDate(FOMC.date)} close</th>{days.map((d) => <th key={d}>{new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</th>)}<th>Since FOMC</th></tr></thead>
          <tbody>{INDEXES.map((x) => { const base = closeOn(P[x.s], FOMC.date)?.c; const r = dayRets(x.s); const sv = since(x.s);
            return <tr key={x.s}><td>{x.label}</td><td>{base == null ? 'n/a' : base.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>{r.map((v, i) => <td key={i} className={cl(v)}>{fmtPct(v, 2)}</td>)}<td className={cl(sv)}><b>{fmtPct(sv, 2)}</b></td></tr>; })}
            <tr><td>VIX (level)</td><td>{vixB?.toFixed(1) ?? 'n/a'}</td>{days.map((d) => <td key={d}>{closeOn(P['^VIX'], d)?.c.toFixed(1) ?? 'n/a'}</td>)}<td>{vixA != null && vixB != null ? `${(vixA - vixB) > 0 ? '+' : ''}${(vixA - vixB).toFixed(1)} pts` : 'n/a'}</td></tr></tbody>
        </table></div>
        <div className="tbl-scroll"><table className="tbl">
          <thead><tr><th>US Treasury yield</th><th>{fmtDate(pre?.d)}</th><th>{fmtDate(fomc?.d)}</th><th>{fmtDate(last?.d)}</th><th>FOMC day</th><th>Since</th></tr></thead>
          <tbody>{yl.map((y) => <tr key={y.k}><td>{y.l}</td><td>{pre?.[y.k]?.toFixed(2)}%</td><td>{fomc?.[y.k]?.toFixed(2)}%</td><td>{last?.[y.k]?.toFixed(2)}%</td><td className={cl(bpOf(fomc?.[y.k], pre?.[y.k]))}>{fmtBp(bpOf(fomc?.[y.k], pre?.[y.k]))}</td><td className={cl(bpOf(last?.[y.k], fomc?.[y.k]))}>{fmtBp(bpOf(last?.[y.k], fomc?.[y.k]))}</td></tr>)}
            <tr className="tot"><td>2s/10s spread</td><td>{fmtBp(s2s10(pre), false)}</td><td>{fmtBp(s2s10(fomc), false)}</td><td>{fmtBp(s2s10(last), false)}</td><td className={cl(dbp(s2s10(fomc), s2s10(pre)))}>{fmtBp(dbp(s2s10(fomc), s2s10(pre)))}</td><td className={cl(dbp(s2s10(last), s2s10(fomc)))}>{fmtBp(dbp(s2s10(last), s2s10(fomc)))}</td></tr>
            <tr><td>3M/10Y spread</td><td>{fmtBp(s3m10(pre), false)}</td><td>{fmtBp(s3m10(fomc), false)}</td><td>{fmtBp(s3m10(last), false)}</td><td className={cl(dbp(s3m10(fomc), s3m10(pre)))}>{fmtBp(dbp(s3m10(fomc), s3m10(pre)))}</td><td className={cl(dbp(s3m10(last), s3m10(fomc)))}>{fmtBp(dbp(s3m10(last), s3m10(fomc)))}</td></tr></tbody>
        </table></div>
      </div>
      <p className="small muted">Yields: US Treasury par yield curve, {fmtDate(pre?.d)} is the close before the decision. Since the decision, the curve has been a <b>{cls.label}</b>. {cls.text} Falling yields mean bond prices rose.</p>
    </div>
  );
}
