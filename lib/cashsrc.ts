import raw from '@/data/cash_sources.json';
import { shiftDate, type Period } from './flowtf';

type Obs = [string, number];
type Meta = { name: string; unit: string; cadence: 'weekly' | 'monthly' | 'quarterly'; scale: number; source: string; url: string; kind: 'level_change' | 'saar_flow' };
export const CS = raw as unknown as { builtAtUtc: string; series: Record<string, { meta: Meta; obs: Obs[] | null; latest: string | null }>; ici: { release_date: string; url: string; source: string; weeks: { week_ended: string; total: number }[] } };

export type Pool = { id: string; label: string; sid: string; meta: Meta; obs: Obs[]; latest: string | null; tip: string };
const S = CS.series;
export const POOLS: Pool[] = [
  { id: 'deposits', label: 'US commercial bank deposits', sid: 'DPSACBW027SBOG', meta: S.DPSACBW027SBOG.meta, obs: S.DPSACBW027SBOG.obs ?? [], latest: S.DPSACBW027SBOG.latest, tip: 'Change in deposits at all US commercial banks (Fed H.8, weekly, not seasonally adjusted). A fall means deposits shrank over the window; it does not show where that money went.' },
  { id: 'ici', label: 'Money market fund assets, total (ICI weekly)', sid: 'ICI MMF', meta: { name: 'ICI Money Market Fund Assets (weekly release)', unit: 'USD billions, weekly (week ended Wednesday)', cadence: 'weekly', scale: 1e9, source: CS.ici.source, url: CS.ici.url, kind: 'level_change' }, obs: CS.ici.weeks.map((w) => [w.week_ended, w.total] as Obs), latest: CS.ici.weeks[CS.ici.weeks.length - 1].week_ended, tip: 'Change in total US money market fund assets from ICI weekly releases. ICI notes the change is primarily driven by flows and can be used as a proxy for net new cash flows.' },
  { id: 'retail_mmf', label: 'Retail money market funds (FRED WRMFNS)', sid: 'WRMFNS', meta: S.WRMFNS.meta, obs: S.WRMFNS.obs ?? [], latest: S.WRMFNS.latest, tip: 'Change in retail money market fund balances (weekly). A subset of money market funds; shown separately from the ICI total.' },
  { id: 'mmf_z1', label: 'Money market fund shares, all sectors (FRED MMMFFAQ027S)', sid: 'MMMFFAQ027S', meta: S.MMMFFAQ027S.meta, obs: S.MMMFFAQ027S.obs ?? [], latest: S.MMMFFAQ027S.latest, tip: 'Change in money market fund shares across all sectors (Fed Z.1, quarterly, quarter-end levels dated by quarter start).' },
  { id: 'm2', label: 'M2 money stock', sid: 'M2SL', meta: S.M2SL.meta, obs: S.M2SL.obs ?? [], latest: S.M2SL.latest, tip: 'Change in M2 (cash, deposits, retail money funds; Fed H.6, monthly, seasonally adjusted). Measures broad money expansion or contraction.' },
  { id: 'saving', label: 'Personal saving (BEA, cumulative)', sid: 'PMSAVE', meta: S.PMSAVE.meta, obs: S.PMSAVE.obs ?? [], latest: S.PMSAVE.latest, tip: 'Household saving flow from BEA, published as a seasonally adjusted annual rate (SAAR). Cumulative = sum over the months used of PMSAVE ÷ 12. Monthly data, so 1W is n/a.' },
  { id: 'foreign', label: 'Federal debt held by foreign & international investors', sid: 'FDHBFIN', meta: S.FDHBFIN.meta, obs: S.FDHBFIN.obs ?? [], latest: S.FDHBFIN.latest, tip: 'Change in US federal debt held by foreign and international investors (Fed Z.1, quarterly). A holdings change, which includes valuation effects; it is not a purchases series.' },
];

export type PoolWin = { value: number | null; status: 'ok' | 'partial' | 'na'; note: string; from?: string; to?: string };
const onOrBefore = (obs: Obs[], d: string) => { let r: Obs | null = null; for (const o of obs) { if (o[0] <= d) r = o; else break; } return r; };
const monthEnd = (m: string) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10); };
const addDays = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const TOL: Record<string, number> = { weekly: 10, monthly: 45, quarterly: 100 };

export function poolWindow(p: Pool, per: Period, end: string): PoolWin {
  const start = shiftDate(end, per);
  if (!p.obs.length) return { value: null, status: 'na', note: 'series not available' };
  if (p.meta.cadence === 'monthly' && per.id === '1W') return { value: null, status: 'na', note: 'n/a (monthly)' };
  if (p.meta.cadence === 'quarterly' && (per.id === '1W' || per.id === '1M')) return { value: null, status: 'na', note: 'n/a (quarterly)' };
  if (p.meta.kind === 'saar_flow') {
    // months whose month-end lies in (start, end]
    const used = p.obs.filter(([d]) => { const me = monthEnd(d.slice(0, 7)); return me > start && me <= end; });
    const lastMonthEnd = monthEnd(p.obs[p.obs.length - 1][0].slice(0, 7));
    if (!used.length) return { value: null, status: 'na', note: 'n/a (no published month ends inside this window)' };
    const sum = used.reduce((a, [, v]) => a + (v / 12) * p.meta.scale, 0);
    const months = used.map(([d]) => d.slice(0, 7));
    const partial = lastMonthEnd < end && monthEnd(end.slice(0, 7)) > lastMonthEnd;
    return { value: sum, status: partial ? 'partial' : 'ok', note: `sum of SAAR ÷ 12 for ${months.join(', ')}${partial ? `; months ending after ${lastMonthEnd} not yet published` : ''}`, from: months[0], to: months[months.length - 1] };
  }
  const a = onOrBefore(p.obs, start), b = onOrBefore(p.obs, end);
  if (!a || !b || a[0] === b[0]) return { value: null, status: 'na', note: !a ? `n/a (saved history starts ${p.obs[0][0]})` : 'n/a (no newer published observation inside this window)' };
  const tol = TOL[p.meta.cadence];
  const partial = a[0] < addDays(start, -tol) || b[0] < addDays(end, -tol);
  return { value: (b[1] - a[1]) * p.meta.scale, status: partial ? 'partial' : 'ok', note: `${b[0]} level minus ${a[0]} level${partial ? '; nearest published observation is older than the window edge' : ''}`, from: a[0], to: b[0] };
}
