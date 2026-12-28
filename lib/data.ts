import snapshot from '@/data/snapshot.json';
import { fmtIST } from './calc';
import ici from '@/data/ici.json';
import issuerFlows from '@/data/issuer_flows.json';
import bond from '@/data/bond.json';
import returns from '@/data/returns.json';
import { FLOW_ETFS, FX, MACRO, BOND_ETF_TICKERS } from './config';

export type Series = { s: string; t: number[]; c: (number | null)[]; v: (number | null)[]; last?: number; lastTime?: number; currency?: string; ok: boolean; err?: string };
export type FundFlow = {
  t: string; ok: boolean; name?: string; asOf?: string; coverage?: string; daily: { d: string; flow: number | null; src?: 'etfiq' | 'issuer' }[]; err?: string;
  issuer?: { status: string; issuer?: string; reason?: string; latest?: string | null }; etfiqLatest?: string;
};
export type YieldRow = { d: string; m3: number | null; y1: number | null; y2: number | null; y5: number | null; y7: number | null; y10: number | null; y20: number | null; y30: number | null };

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; world-market-money-map/1.0)' };
const REVALIDATE = 3600;

export async function yahoo(sym: string, range = '1y'): Promise<Series> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1d&includePrePost=false`;
  try {
    const r = await fetch(url, { headers: UA, next: { revalidate: REVALIDATE } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const res = j?.chart?.result?.[0];
    if (!res) throw new Error('no result');
    const q = res.indicators?.quote?.[0] ?? {};
    const t: number[] = [...(res.timestamp ?? [])];
    const c: (number | null)[] = [...(q.close ?? [])];
    const v: (number | null)[] = [...(q.volume ?? [])];
    // Some chart responses omit the latest completed session from the bar array but still
    // put it on meta.regularMarketTime / regularMarketPrice. Append that bar when it is newer.
    const mt = res.meta?.regularMarketTime as number | undefined;
    const mp = res.meta?.regularMarketPrice as number | undefined;
    const lastT = t.length ? t[t.length - 1] : 0;
    if (mt && mp != null && mt - lastT > 12 * 3600) {
      t.push(mt); c.push(mp); v.push((res.meta?.regularMarketVolume as number | undefined) ?? null);
    }
    return { s: sym, t, c, v, last: mp ?? c.at(-1) ?? undefined, lastTime: mt ?? lastT, currency: res.meta?.currency, ok: true };
  } catch (e: any) {
    return { s: sym, t: [], c: [], v: [], ok: false, err: String(e?.message ?? e) };
  }
}

export async function etfiq(t: string): Promise<FundFlow> {
  try {
    const r = await fetch(`https://etfiq.com/data/flows/funds/${t.toLowerCase()}.json`, { headers: UA, next: { revalidate: REVALIDATE } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const daily = ((j.daily ?? []) as any[]).filter((x) => x.d >= '2026-06-01' || true).slice(-260).map((x) => ({ d: x.d as string, flow: x.flow as number | null }));
    return { t, ok: true, name: j.name, asOf: j.asOf, coverage: j.coverage, daily };
  } catch (e: any) {
    return { t, ok: false, daily: [], err: String(e?.message ?? e) };
  }
}

/** ETFIQ daily flows first; issuer shares-outstanding flows fill in dates ETFIQ has not published yet. Missing stays missing. */
function mergeIssuer(f: FundFlow): FundFlow {
  const iss = (issuerFlows as any).funds?.[f.t];
  const base = f.daily.map((x) => ({ ...x, src: 'etfiq' as const }));
  const etfiqDates = new Set(base.map((x) => x.d));
  const etfiqLatest = base.length ? base[base.length - 1].d : undefined;
  if (!iss) return { ...f, daily: base, etfiqLatest };
  const meta = { status: iss.status as string, issuer: iss.issuer as string, reason: iss.reason as string | undefined, latest: (iss.latest ?? null) as string | null };
  if (iss.status !== 'ok') return { ...f, daily: base, issuer: meta, etfiqLatest };
  const extra = (iss.rows as any[]).filter((r) => r.flow != null && !etfiqDates.has(r.d) && (!etfiqLatest || r.d > etfiqLatest)).map((r) => ({ d: r.d as string, flow: r.flow as number, src: 'issuer' as const }));
  const daily = [...base, ...extra].sort((a, b) => (a.d < b.d ? -1 : 1));
  return { ...f, ok: f.ok || extra.length > 0, coverage: f.ok ? f.coverage : extra.length ? 'daily' : f.coverage, daily, issuer: meta, etfiqLatest };
}

async function treasuryCurve(): Promise<{ rows: YieldRow[]; live: boolean; err?: string }> {
  const fallback = ((bond as any).yields.history as YieldRow[]);
  try {
    const url = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv';
    const r = await fetch(url, { headers: UA, next: { revalidate: REVALIDATE } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const lines = (await r.text()).trim().split(/\r?\n/); const head = lines[0].replace(/"/g, '').split(',');
    const ix = (n: string) => head.indexOf(n);
    const rows: YieldRow[] = lines.slice(1).map((ln) => {
      const c = ln.replace(/"/g, '').split(','); const [mm, dd, yy] = c[0].split('/'); const g = (n: string) => { const v = parseFloat(c[ix(n)]); return Number.isFinite(v) ? v : null; };
      return { d: `${yy}-${mm}-${dd}`, m3: g('3 Mo'), y1: g('1 Yr'), y2: g('2 Yr'), y5: g('5 Yr'), y7: g('7 Yr'), y10: g('10 Yr'), y20: g('20 Yr'), y30: g('30 Yr') };
    }).filter((x) => x.d.length === 10).sort((a, b) => (a.d < b.d ? -1 : 1));
    if (rows.length < 100) throw new Error('short series');
    const before = fallback.filter((x) => x.d < rows[0].d);
    return { rows: [...before, ...rows], live: true };
  } catch (e: any) { return { rows: fallback, live: false, err: String(e?.message ?? e) }; }
}

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

export async function loadAll() {
  const sliceSyms = new Set<string>();
  for (const s of (snapshot as any).slices) { if (s.proxy) sliceSyms.add(s.proxy); if (s.fx) sliceSyms.add(s.fx); }
  const flowTickers = Array.from(new Set([...FLOW_ETFS.map((e) => e.t), ...BOND_ETF_TICKERS]));
  const syms = Array.from(new Set([...sliceSyms, ...flowTickers, ...FX.map((f) => f.s), ...MACRO.map((m) => m.s)]));
  const [series, flows, treasury] = await Promise.all([
    pool(syms, 8, (s) => yahoo(s)),
    pool(flowTickers, 8, (t) => etfiq(t)),
    treasuryCurve(),
  ]);
  const prices: Record<string, Series> = {}; series.forEach((s) => (prices[s.s] = s));
  const ff: Record<string, FundFlow> = {}; flows.forEach((f) => (ff[f.t] = mergeIssuer(f)));
  const fetchedAt = new Date().toISOString();
  const issuerMeta = { fetchedAtIST: (issuerFlows as any).fetchedAtIST as string, fetchedAt: (issuerFlows as any).fetchedAt as string, crossCheck: (issuerFlows as any).etfiqCrossCheck as { overlappingFundDays: number; mismatches: number; etfiqAsOf: string }, convention: (issuerFlows as any).convention as string };
  return { snapshot: snapshot as any, ici, bond: bond as any, issuerMeta, treasury, returns: returns as any, prices, flows: ff, fetchedAt, fetchedAtIST: fmtIST(fetchedAt) };
}
export type AllData = Awaited<ReturnType<typeof loadAll>>;
