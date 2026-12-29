'use client';
import { useEffect, useMemo, useState } from 'react';
import type { AllData } from '@/lib/data';
import { FLOW_ETFS, FX, MACRO, FOMC } from '@/lib/config';
import { lastPt, closeOn, chg, sumKnown, avgVolRatio, fmtFlow, fmtPct, fmtDate } from '@/lib/calc';
import { buildWindows, fundFlow } from '@/lib/flowwin';
import { rowOn, bpOf, fmtBp, s2s10, s3m10, dbp } from '@/lib/rates';
import FlowMap, { Arc } from './FlowMap';
import Info from './Info';
import PostFomc from './PostFomc';
import RegimeCard, { useRegime } from './RegimeCard';

const GROUPS = ['US stocks', 'Cash (T-bills)', 'US bonds', 'Gold', 'Abroad'] as const;
type Group = typeof GROUPS[number];

function addDays(d: string, n: number) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function clsFlow(v: number | null | undefined) { return v == null ? '' : v < 0 ? 'neg' : v > 0 ? 'pos' : ''; }
const dm = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function FlowTab({ data }: { data: AllData }) {
  const P = data.prices, F = data.flows, im = data.issuerMeta;
  const { wins, latest } = useMemo(() => buildWindows(data), [data]);
  const flowAsOf = Object.values(F).map((f) => f.asOf).filter(Boolean).sort().pop() as string | undefined;
  const reg = useRegime(data);

  const publishedWin = [...wins].reverse().find((win) => FLOW_ETFS.some((e) => fundFlow(F[e.t], win.days).flow != null));
  const [wid, setWid] = useState<string>(publishedWin?.id ?? wins[0]?.id ?? 'week');
  const [mapMode, setMapMode] = useState<'measured' | 'A' | 'B' | 'C'>('measured');
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('window');
    if (q && wins.some((x) => x.id === q)) setWid(q);
  }, [wins]);
  const w = wins.find((x) => x.id === wid) ?? wins[0];

  const rows = useMemo(() => FLOW_ETFS.map((e) => {
    const price = chg(P[e.t], w.from, w.to);
    const vol = avgVolRatio(P[e.t], w.from, w.to);
    return { ...e, price, vol, ...fundFlow(F[e.t], w.days) };
  }), [w, P, F]);

  const groupStat = (name: Group) => {
    const inG = rows.filter((r) => r.group === name);
    const sk = sumKnown(inG.map((r) => r.flow));
    const out = inG.filter((r) => r.flow == null).map((r) => `${r.t} (${r.status})`);
    return { flow: sk?.sum ?? null, n: sk?.n ?? 0, of: inG.length, out };
  };
  const stats = Object.fromEntries(GROUPS.map((g) => [g, groupStat(g)])) as Record<Group, ReturnType<typeof groupStat>>;
  const netKnown = sumKnown(GROUPS.map((g) => stats[g].flow));

  const byNode = new Map<string, number>();
  rows.forEach((r) => { if (r.flow != null) byNode.set(r.node, (byNode.get(r.node) ?? 0) + r.flow); });
  const measuredArcs: Arc[] = Array.from(byNode.entries()).map(([to, value]) => ({ to, value }));

  const abroadMeasured = rows.filter((r) => r.group === 'Abroad' && r.flow != null);
  const abroadNonZero = abroadMeasured.filter((r) => r.flow !== 0).sort((a, b) => Math.abs(b.flow as number) - Math.abs(a.flow as number));
  const abroadIn = abroadMeasured.filter((r) => (r.flow as number) > 0);
  const spy = chg(P['SPY'], w.from, w.to);
  const relBeat = abroadMeasured.filter((r) => r.price != null && spy != null && (r.price as number) > (spy as number)).length;
  const m = (s: string) => ({ a: closeOn(P[s], w.to)?.c, b: closeOn(P[s], w.from)?.c });
  const dxy = m('DX-Y.NYB'), vix = m('^VIX');
  const yA = rowOn(data.treasury.rows, w.to), yB = rowOn(data.treasury.rows, w.from);
  const tnxBp = bpOf(yA?.y10, yB?.y10);
  const sprA = s2s10(yA), sprB = s2s10(yB);
  const ici = data.ici;
  const iw = ici.weeks.filter((x: any) => x.week_ended > w.from && x.week_ended <= addDays(w.to, 6));
  const prevWeek = (d: string) => ici.weeks.filter((x: any) => x.week_ended < d).pop();
  const iciChanges = iw.map((x: any) => { const p = prevWeek(x.week_ended); return { ...x, chg: p ? x.total - p.total : null }; }).filter((x: any) => x.chg != null);
  const iciChg = iciChanges.length ? iciChanges.reduce((a: number, x: any) => a + x.chg, 0) : null;
  const lastIci = ici.weeks[ici.weeks.length - 1]; const prevIci = ici.weeks[ici.weeks.length - 2];

  const usFlow = stats['US stocks'].flow;
  const lost = usFlow != null && usFlow < 0 ? -usFlow : null;
  const scen = (dest: Group[]): Arc[] => {
    if (lost == null) return [];
    const pos = rows.filter((r) => dest.includes(r.group as Group) && r.flow != null && r.flow > 0);
    const nodes = new Map<string, number>();
    if (pos.length) pos.forEach((r) => nodes.set(r.node, (nodes.get(r.node) ?? 0) + (r.flow as number)));
    else dest.forEach((g) => { const sample = FLOW_ETFS.find((e) => e.group === g); if (sample) nodes.set(sample.node, 1); });
    const s = Array.from(nodes.values()).reduce((a, b) => a + b, 0);
    if (!s) return [];
    return Array.from(nodes.entries()).map(([to, v]) => ({ to, value: (lost * v) / s, label: `${fmtFlow((lost * v) / s)} (illustr.)` }));
  };
  const noFlows = netKnown == null;
  const overlay = noFlows && mapMode === 'measured' ? 'No flows published for this window yet' : noFlows ? 'Scenario illustrations need published flows.' : null;
  const arcs = overlay ? [] : mapMode === 'measured' ? measuredArcs : mapMode === 'A' ? scen(['Cash (T-bills)']) : mapMode === 'B' ? scen(['US bonds', 'Gold']) : scen(['Abroad']);

  const cash = stats['Cash (T-bills)'].flow, bonds = stats['US bonds'].flow, gold = stats['Gold'].flow, abroad = stats['Abroad'].flow;
  const fit = (strong: boolean, some: boolean) => (strong ? 'Strong evidence' : some ? 'Some evidence' : 'Weak evidence');
  const scAFit = cash == null ? 'Not measured' : fit(cash > 1e9 && (iciChg ?? 0) > 0, cash > 0 || (iciChg ?? 0) > 0);
  const scBFit = bonds == null && gold == null ? 'Not measured' : fit(((bonds ?? 0) + (gold ?? 0)) > 1e9 && (tnxBp ?? 0) < 0, ((bonds ?? 0) + (gold ?? 0)) > 0 || (tnxBp ?? 0) < 0);
  const scCFit = abroad == null ? 'Not measured' : fit(abroad > Math.max(1e9, (lost ?? 0) * 0.5), abroad > 0);

  const flowCell = (r: (typeof rows)[number]) => {
    if (r.status === 'ok') return <span className={clsFlow(r.flow)}>{fmtFlow(r.flow)}</span>;
    if (r.status === 'partial') return <span><span className="status-chip">pending</span> <span className="small muted">{r.note}{r.partial != null ? ` (${fmtFlow(r.partial)} so far, not counted)` : ''}</span></span>;
    if (r.status === 'pending') return <span><span className="status-chip">pending</span> <span className="small muted">{r.note}</span></span>;
    return <span><span className="status-chip na">unavailable</span> <span className="small muted">{r.note}</span></span>;
  };
  const issuerDates = Array.from(new Set(rows.flatMap((r) => (F[r.t]?.daily ?? []).filter((d) => d.src === 'issuer').map((d) => d.d)))).sort();
  const nOk = rows.filter((r) => r.flow != null).length;

  return (
    <div className="tab-body">
      <p className="issuer-banner" style={{ margin: 0 }}>
        <b>Data status ({fmtDate(latest)} close).</b> Prices run through the {fmtDate(latest)} close. ETF flows: ETFIQ through {fmtDate(flowAsOf)}, plus issuer shares-outstanding files (iShares, State Street, KraneShares) for {issuerDates.length ? issuerDates.map(dm).join(' and ') : 'later dates'}, pulled {im.fetchedAtIST}. The window below is <b>{w.label}</b>: {nOk} of {rows.length} tracked funds have a complete published flow for it. Anything not yet published shows as <b>pending</b>, never as $0. Money-market assets: ICI release of {fmtDate(ici.release_date)} (week ended {fmtDate(lastIci.week_ended)}).
      </p>

      <div className="head-row">
        <div>
          <h2>Where money is flowing <Info text="Net creations minus redemptions of US-listed ETFs, grouped by where each fund invests. ETFIQ supplies flows up to its latest date; for newer dates we compute flows from issuer shares outstanding (Δ shares × prior-day NAV), which matches ETFIQ to the dollar on every overlapping day we checked. These are US-listed funds, so they show what investors using US ETFs did, not every investor in the world. Window dates are flow dates; the price change runs from the close before the first date to the close on the last." /></h2>
          <p className="muted">Pick a window. The default is the latest published flows after the {fmtDate(FOMC.date)} FOMC decision. Prices: Yahoo Finance. Yields: US Treasury. Money-market assets: ICI.</p>
        </div>
        <div className="seg" role="tablist" aria-label="Flow window">
          {wins.map((x) => <button key={x.id} className={w.id === x.id ? 'on' : ''} onClick={() => setWid(x.id)}>{x.label}</button>)}
        </div>
      </div>

      <div className="kpi-strip">
        {GROUPS.map((x) => {
          const st = stats[x];
          return (
            <div key={x} className="kpi"><span className="l">{x} ETFs <Info text={`Net creations/redemptions of the tracked ${x} ETFs, ${w.label}. A fund is only counted when every day in the window is published. ${st.out.length ? 'Not counted: ' + st.out.join(', ') + '.' : 'All tracked funds counted.'}`} /></span>
              <span className={'k ' + clsFlow(st.flow)}>{st.flow == null ? 'Pending' : fmtFlow(st.flow)}</span>
              <span className="small muted">{st.flow == null ? 'not published yet' : `partial: ${st.n} of ${st.of} funds`}{st.flow != null && st.out.length ? ` (${st.out.slice(0, 3).join(', ')}${st.out.length > 3 ? '…' : ''} not counted)` : ''}</span>
            </div>
          );
        })}
        <div className="kpi"><span className="l">10Y yield <Info text="US 10-year Treasury yield change over the window, in basis points (0.01 percentage point). Yields fall when investors buy bonds. Source: US Treasury daily par yield curve." /></span><span className="k">{fmtBp(tnxBp)}</span><span className="small muted">{yB?.y10?.toFixed(2)}% → {yA?.y10?.toFixed(2)}%</span></div>
        <div className="kpi"><span className="l">2s/10s spread <Info text="10-year yield minus 2-year yield, in basis points. Shown as the level at the end of the window, with its change over the window. See the regime card below for the FOMC-day move." /></span><span className="k">{fmtBp(sprA, false)}</span><span className="small muted">{fmtBp(dbp(sprA, sprB))} over the window</span></div>
        <div className="kpi"><span className="l">US dollar (DXY) <Info text="Dollar index vs 6 major currencies. A falling dollar can mean money leaving US assets. Source: Yahoo DX-Y.NYB." /></span><span className="k">{fmtPct(dxy.a && dxy.b ? (dxy.a / dxy.b - 1) * 100 : null, 2)}</span></div>
        <div className="kpi"><span className="l">VIX <Info text="Expected S&P 500 volatility (the 'fear gauge'). Above 30 means stress." /></span><span className="k">{vix.b?.toFixed(1)} → {vix.a?.toFixed(1)}</span></div>
      </div>

      <div className="grid-map">
        <div className="card rel">
          <div className="map-head">
            <div className="seg small">
              <button className={mapMode === 'measured' ? 'on' : ''} onClick={() => setMapMode('measured')}>Measured flows</button>
              <button className={mapMode === 'A' ? 'on' : ''} onClick={() => setMapMode('A')}>Scenario A: to cash</button>
              <button className={mapMode === 'B' ? 'on' : ''} onClick={() => setMapMode('B')}>Scenario B: to bonds/gold</button>
              <button className={mapMode === 'C' ? 'on' : ''} onClick={() => setMapMode('C')}>Scenario C: abroad</button>
            </div>
            <Info text="Measured: real net ETF flows in the window, grouped by where each fund invests. Missing or pending funds are omitted, not drawn as $0. Scenarios A–C are illustrations: they route the money that left US stock ETFs to one destination. They are hypotheses, not measurements." />
          </div>
          <div className="map-chip" role="status" aria-label="2s/10s Treasury spread">
            <div className="small muted">2s/10s Treasury spread · {fmtDate(reg.latest?.d)}</div>
            <div><b>{fmtBp(reg.lvl, false)}</b> <span className="small">({reg.regime})</span></div>
            <div className="small">FOMC day <span className={clsFlow(reg.dayBp.s)}>{fmtBp(reg.dayBp.s)}</span> · since FOMC close <span className={clsFlow(reg.sinceFomc.s)}>{fmtBp(reg.sinceFomc.s)}</span></div>
          </div>
          <FlowMap arcs={arcs} origin="WALLET" originValue={overlay ? null : (mapMode === 'measured' ? (netKnown?.sum ?? null) : null)} scenario={mapMode !== 'measured'}
            caption={overlay ? 'Flows not yet published' : mapMode === 'measured' ? 'Measured ETF flows' : 'Scenario illustration'}
            overlay={overlay} />
          <p className="small muted">{overlay ? 'Nothing is published for this window, so the map draws no arrows (not $0 arrows).' : mapMode === 'measured' ? `Measured: ${w.label}. ${nOk} of ${rows.length} funds counted (see the ETF table for the rest). Arrows scale with dollar size.` : `Scenario illustration: ${lost == null ? 'no measured US-stock ETF outflow to route in this window.' : fmtFlow(lost) + ' (the size of the measured US stock ETF outflow) routed to the destination. Not a measurement.'}`}</p>
        </div>
        <div className="side">
          <div className="card verdict">
            <h3>What the data says for this window</h3>
            <ul className="list small">
              <li>US stock ETFs ({stats['US stocks'].n} of {stats['US stocks'].of} counted{stats['US stocks'].out.length ? `; not counted: ${stats['US stocks'].out.join(', ')}` : ''}): <b className={clsFlow(usFlow)}>{usFlow == null ? 'pending' : fmtFlow(usFlow)}</b> while SPY moved {fmtPct(spy)} and QQQ {fmtPct(chg(P['QQQ'], w.from, w.to))}.</li>
              <li>T-bill / cash ETFs: <b className={clsFlow(cash)}>{cash == null ? 'pending' : fmtFlow(cash)}</b> ({stats['Cash (T-bills)'].n} of {stats['Cash (T-bills)'].of}). Money-market funds (ICI): {iciChanges.length ? iciChanges.map((x: any) => `${fmtFlow(x.chg * 1e9)} in the week to ${fmtDate(x.week_ended)}`).join(', ') : `no ICI week ends inside this window; the latest, week ended ${fmtDate(lastIci.week_ended)}, was ${prevIci ? fmtFlow((lastIci.total - prevIci.total) * 1e9) : 'n/a'} (through FOMC day)`} (total ${(lastIci.total / 1000).toFixed(2)}T).</li>
              <li>Bond ETFs: <b className={clsFlow(bonds)}>{bonds == null ? 'pending' : fmtFlow(bonds)}</b> ({stats['US bonds'].n} of {stats['US bonds'].of}); gold ETFs: <b className={clsFlow(gold)}>{gold == null ? 'pending' : fmtFlow(gold)}</b>. The 10-year yield moved {fmtBp(tnxBp)}; 2s/10s {fmtBp(dbp(sprA, sprB))}.</li>
              <li>Country/region ETFs abroad: <b className={clsFlow(abroad)}>{abroad == null ? 'pending' : fmtFlow(abroad)}</b>{abroadMeasured.length ? `; ${abroadIn.length} of ${abroadMeasured.length} measured funds had inflows; ${relBeat} beat SPY on price${abroadNonZero.length ? `. Largest: ${abroadNonZero.slice(0, 3).map((r) => `${r.t} ${fmtFlow(r.flow)}`).join(', ')}` : '; every measured country fund was unchanged'}` : ''}.</li>
            </ul>
            <p className="small">{verdict(stats, iciChg, w.label)}</p>
          </div>
        </div>
      </div>

      <div className="cards2">
        <RegimeCard data={data} />
        <div className="card">
          <h3>How the rate regime feeds the scenarios <Info text="These are plain-language links between rates and where money tends to go. They are hypotheses to compare with the measured flows, not predictions." /></h3>
          <ul className="list small">
            <li><b>Cash (A):</b> the Fed's new range of 4 to 4¼% means T-bills and money-market funds pay about {yA?.m3?.toFixed(2)}% (3-month bill), which makes cash attractive while the curve is nearly flat ({fmtBp(reg.lvl, false)}).</li>
            <li><b>Bonds (B):</b> a flat or inverted curve is often read as slower growth ahead. Over this window the 10-year moved {fmtBp(tnxBp)} and 2s/10s {fmtBp(dbp(sprA, sprB))}; measured bond ETF flows were {bonds == null ? 'pending' : fmtFlow(bonds)}.</li>
            <li><b>Abroad (C):</b> a rate hike usually supports the dollar (DXY {fmtPct(dxy.a && dxy.b ? (dxy.a / dxy.b - 1) * 100 : null, 2)} in this window), which tends to work against foreign assets for US-dollar investors.</li>
            <li>See the <b>Bond market</b> tab for the full yield curve and for flows into bond ETFs by bucket.</li>
          </ul>
        </div>
      </div>

      <div className="cards3">
        {[{ k: 'A' as const, t: 'Scenario A: investors went to cash', fit: scAFit, ev: [`Cash/T-bill ETF flows ${cash == null ? 'pending' : fmtFlow(cash)}`, `Money-market funds: latest ICI week ended ${fmtDate(lastIci.week_ended)} ${prevIci ? fmtFlow((lastIci.total - prevIci.total) * 1e9) : ''} (ICI)`, `3-month T-bill yield ${yA?.m3?.toFixed(2)}%`] },
          { k: 'B' as const, t: 'Scenario B: into bonds and gold (safe havens)', fit: scBFit, ev: [`Treasury/bond ETF flows ${bonds == null ? 'pending' : fmtFlow(bonds)}`, `Gold ETF flows ${gold == null ? 'pending' : fmtFlow(gold)}`, `10-year yield ${fmtBp(tnxBp)} (falls when bonds are bought); 2s/10s ${fmtBp(dbp(sprA, sprB))} to ${fmtBp(sprA, false)}`] },
          { k: 'C' as const, t: 'Scenario C: rotated to other countries', fit: scCFit, ev: [`Country/region ETF flows ${abroad == null ? 'pending' : fmtFlow(abroad)}`, abroadMeasured.length ? `${abroadIn.length} of ${abroadMeasured.length} measured foreign ETFs had inflows` : 'No foreign ETF flows measured yet', `Dollar ${fmtPct(dxy.a && dxy.b ? (dxy.a / dxy.b - 1) * 100 : null, 2)} (a falling dollar would support this)`] }].map((x) => (
          <div className="card scen" key={x.k}>
            <div className="scen-tag">Scenario (hypothesis tested against data)</div>
            <h3>{x.t}</h3>
            <div className={'fit ' + (x.fit.toLowerCase().startsWith('not') ? 'weak' : x.fit.split(' ')[0].toLowerCase())}>{x.fit}</div>
            <ul className="list small">{x.ev.map((e) => <li key={e}>{e}</li>)}</ul>
            <button className="linkbtn" onClick={() => setMapMode(x.k)}>Animate this scenario on the map</button>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>ETF detail <Info text={`${w.label}. Net flow = ETFIQ daily creations/redemptions, or for dates ETFIQ has not published yet, (shares outstanding on the day − the previous day) × the previous day's NAV from the issuer (iShares, State Street, KraneShares). A fund is counted only when every day in the window is published; otherwise it shows pending with what is known. Unavailable = the fund has no daily source (Invesco and Vanguard publish no daily shares history). Price change: Yahoo close(${dm(w.from)}) to close(${dm(w.to)}).`} /></h3>
        <div className="tbl-scroll"><table className="tbl">
          <thead><tr><th>ETF</th><th>Fund</th><th>Where it invests</th><th>Price</th><th>Net flow</th><th>Source</th><th>Volume vs normal</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.t}><td><b>{r.t}</b></td><td className="small">{r.label}</td><td className="small">{r.group === 'Abroad' ? r.country : r.group}</td>
              <td className={clsFlow(r.price)}>{fmtPct(r.price)}</td>
              <td>{flowCell(r)}</td><td className="small muted">{r.src || '—'}</td>
              <td>{r.vol == null ? 'n/a' : `${r.vol.toFixed(2)}×`}</td></tr>))}</tbody>
        </table></div>
        <p className="small muted">Issuer-vs-ETFIQ check: {im.crossCheck.overlappingFundDays} overlapping fund-days compared (through {fmtDate(im.crossCheck.etfiqAsOf)}), {im.crossCheck.mismatches} mismatches. A published 0 means the fund&apos;s shares outstanding did not change that day; it is different from pending.</p>
      </div>

      <PostFomc data={data} />

      <div className="cards2">
        <div className="card">
          <h3>Currencies vs US dollar <Info text="Change in the value of each currency in US dollars over the window. Positive = that currency got stronger against the dollar. Source: Yahoo Finance FX." /></h3>
          <table className="tbl"><tbody>{FX.map((f) => { const c = chg(P[f.s], w.from, w.to); return <tr key={f.s}><td>{f.label}</td><td className={clsFlow(c)}>{fmtPct(c, 2)}</td></tr>; })}</tbody></table>
        </div>
        <div className="card">
          <h3>Rates and markets <Info text="Treasury yields come from the US Treasury daily par yield curve (percent). Index and dollar levels are from Yahoo Finance." /></h3>
          <table className="tbl"><thead><tr><th /><th>{dm(w.from)}</th><th>{dm(w.to)}</th><th>Change</th></tr></thead><tbody>
            {([['m3', '3-month T-bill'], ['y2', '2-year Treasury'], ['y5', '5-year Treasury'], ['y10', '10-year Treasury'], ['y30', '30-year Treasury']] as const).map(([k, l]) => <tr key={k}><td>{l}</td><td>{yB?.[k]?.toFixed(2)}%</td><td>{yA?.[k]?.toFixed(2)}%</td><td>{fmtBp(bpOf(yA?.[k], yB?.[k]))}</td></tr>)}
            <tr><td>2s/10s spread</td><td>{fmtBp(sprB, false)}</td><td>{fmtBp(sprA, false)}</td><td>{fmtBp(dbp(sprA, sprB))}</td></tr>
            <tr><td>3M/10Y spread</td><td>{fmtBp(s3m10(yB), false)}</td><td>{fmtBp(s3m10(yA), false)}</td><td>{fmtBp(dbp(s3m10(yA), s3m10(yB)))}</td></tr>
            {MACRO.filter((x) => x.unit !== '%').map((x) => { const a = closeOn(P[x.s], w.to)?.c, b = closeOn(P[x.s], w.from)?.c; return <tr key={x.s}><td>{x.label}</td><td>{b?.toFixed(2)}</td><td>{a?.toFixed(2)}</td><td>{a != null && b != null ? fmtPct((a / b - 1) * 100) : 'n/a'}</td></tr>; })}
          </tbody></table>
          <p className="small muted">Money-market fund assets: ICI weekly release of {fmtDate(ici.release_date)}, entered by hand because ici.org blocks automated downloads. <a href={ici.url} target="_blank">Source</a>.</p>
        </div>
      </div>
    </div>
  );
}

function verdict(stats: Record<Group, { flow: number | null; n: number; of: number; out: string[] }>, iciChg: number | null, label: string) {
  const us = stats['US stocks'].flow, cash = stats['Cash (T-bills)'].flow, bonds = stats['US bonds'].flow, gold = stats['Gold'].flow, abroad = stats['Abroad'].flow;
  const parts: string[] = [];
  const partial = stats['US stocks'].n < stats['US stocks'].of ? ` (only ${stats['US stocks'].n} of ${stats['US stocks'].of} US stock ETFs are counted, so this understates the total)` : '';
  if (us == null) parts.push('US stock ETF flows for this window are not fully measured, so we do not treat them as $0.');
  else if (us < 0) parts.push(`About ${fmtFlow(-us).replace('+', '')} came out of the measured US stock ETFs${partial}.`);
  else if (us > 0) parts.push(`The measured US stock ETFs took in ${fmtFlow(us)}${partial}, so on balance those ETF investors bought rather than left.`);
  else parts.push('Measured US stock ETF creations and redemptions netted to $0 in this window (a published figure, not a stand-in for missing data).');
  const dest = [['cash/T-bill ETFs', cash], ['bond ETFs', bonds], ['gold ETFs', gold], ['foreign country ETFs', abroad]] as [string, number | null][];
  const pos = dest.filter((d) => d[1] != null && d[1] > 0).sort((a, b) => (b[1] as number) - (a[1] as number));
  if (pos.length) parts.push(`The biggest destination among the measured funds was ${pos[0][0]} (${fmtFlow(pos[0][1])})${pos[1] ? `, then ${pos[1][0]} (${fmtFlow(pos[1][1])})` : ''}.`);
  else if (dest.some((d) => d[1] != null)) parts.push('No destination group took in measured money in this window.');
  if (abroad != null && abroad <= 0) parts.push('Measured flows into other countries were small or negative, so there is little sign of a rotation abroad through these US ETFs.');
  else if (abroad == null) parts.push('Abroad ETF flows are not fully measured in this window, so we do not infer a rotation from a $0 placeholder.');
  parts.push('These flows are tiny next to the trillions in market value that can change in a session. Most of a price fall comes from prices being marked lower, not from money leaving.');
  parts.push(`Window: ${label}.`);
  return parts.join(' ');
}
