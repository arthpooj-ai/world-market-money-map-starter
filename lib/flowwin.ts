import type { AllData, FundFlow } from './data';
import { FOMC } from './config';
import { points, tradingDays, flowWindow, fmtDate } from './calc';

export type Win = { id: string; label: string; short: string; from: string; to: string; days: string[] };
const dm = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dow = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });

/** Windows are flow dates in (from, to]. Price changes are measured close(from) to close(to). The FOMC date is the base for the post-FOMC windows. */
export function buildWindows(data: AllData): { wins: Win[]; latest: string } {
  const P = data.prices;
  const cal = points(P['^GSPC']).length ? points(P['^GSPC']) : points(P['QQQ']);
  const latest = cal.length ? cal[cal.length - 1].d : FOMC.date;
  const post = tradingDays(P, FOMC.date, latest);
  const wins: Win[] = [];
  if (post.length) {
    wins.push({ id: 'post', label: post.length > 1 ? `Post-FOMC ${dm(post[0])}–${dm(latest)}` : `Post-FOMC ${dm(latest)}`, short: 'Post-FOMC', from: FOMC.date, to: latest, days: post });
    if (post.length > 1) post.forEach((d, i) => wins.push({ id: 'd' + d.slice(8), label: `${dow(d)} ${dm(d)}`, short: dm(d), from: i ? post[i - 1] : FOMC.date, to: d, days: [d] }));
  }
  // FOMC week: Monday to latest
  const dt = new Date(FOMC.date + 'T12:00:00Z'); const mon = new Date(dt); mon.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  const monS = mon.toISOString().slice(0, 10); const before = cal.filter((x) => x.d < monS).pop()?.d ?? monS;
  const wk = tradingDays(P, before, latest);
  if (wk.length) wins.push({ id: 'week', label: `FOMC week ${dm(wk[0])}–${dm(latest)}`, short: 'FOMC week', from: before, to: latest, days: wk });
  return { wins, latest };
}

export type RowStatus = 'ok' | 'partial' | 'pending' | 'unavailable';
export type RowFlow = { flow: number | null; status: RowStatus; note: string; partial: number | null; src: string };
export function fundFlow(f: FundFlow | undefined, days: string[], latestEtfiq?: string): RowFlow {
  const w = flowWindow(f, days);
  const srcs = new Set(w.have.map((d) => f?.daily.find((x) => x.d === d)?.src).filter(Boolean) as string[]);
  const src = srcs.size ? Array.from(srcs).map((s) => (s === 'issuer' ? f?.issuer?.issuer ?? 'issuer' : 'ETFIQ')).join(' + ') : '';
  if (w.value != null) return { flow: w.value, status: 'ok', note: '', partial: w.value, src };
  if (w.have.length) return { flow: null, status: 'partial', partial: w.partial, src, note: `${w.have.map(dm).join(', ')} published; ${w.missing.map(dm).join(', ')} pending` };
  const noDaily = !f || !f.ok || f.coverage !== 'daily';
  if (noDaily) return { flow: null, status: 'unavailable', partial: null, src, note: f?.issuer?.status === 'unavailable' ? (f.issuer.reason ?? 'no daily source') + (f.coverage && f.coverage !== 'daily' ? '; ETFIQ has monthly data only' : '') : f && f.ok ? `ETFIQ has ${f.coverage ?? 'no'} data only (no daily)` : 'no flow data source' };
  const why = f?.issuer?.status === 'ok' ? `${f.issuer.issuer} file not yet updated for ${w.missing.map(dm).join(', ')}` : f?.issuer?.status === 'unavailable' ? `ETFIQ has not published ${w.missing.map(dm).join(', ')} yet (${f.issuer.reason})` : `ETFIQ has not published ${w.missing.map(dm).join(', ')} yet; not in the issuer set`;
  return { flow: null, status: 'pending', partial: null, src, note: why };
}
export { fmtDate };
