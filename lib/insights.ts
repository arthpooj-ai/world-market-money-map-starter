import { PERIODS } from './flowtf';
import type { marketRows } from '@/components/FlowsTfTab';
export type Row = ReturnType<typeof marketRows>[number];
export const INS_PERIODS = ['1W', '1M', '3M', '6M', '1Y'];
export const short = (label: string) => label.replace(/ \(.*\)$/, '');

type Group = { ids: string[]; name: string };
export const EQ_RISK: Group = { ids: ['us_tech', 'em', 'korea', 'taiwan', 'china'], name: 'growth/tech, emerging markets, Korea, Taiwan, China' };
export const EQ_BROAD: Group = { ids: ['us_large', 'us_dow', 'dev_exus'], name: 'US large cap, Dow, developed ex-US' };
export const BD_SAFE: Group = { ids: ['cash', 'short_tsy', 'int_tsy', 'long_tsy', 'agg', 'ig'], name: 'cash/T-bills, Treasuries, aggregate, IG corporate' };
export const BD_RISK: Group = { ids: ['hy', 'intl_em', 'tips'], name: 'high yield, international/EM, TIPS' };

export type Score = { score: number | null; label: string; riskShare: number | null; safeShare: number | null; riskNet: number | null; safeNet: number | null; partial: boolean; missing: string[] };
const LABELS: [number, string][] = [[-40, 'Fearful'], [-15, 'Cautious'], [15, 'Neutral'], [40, 'Risk-on'], [Infinity, 'Aggressive']];
export const labelOf = (s: number | null) => (s == null ? 'Not enough data' : LABELS.find(([t]) => s < t)![1]);
export const LABEL_COLORS: Record<string, string> = { Fearful: '#b91c1c', Cautious: '#c2410c', Neutral: '#64748b', 'Risk-on': '#15803d', Aggressive: '#0f766e', 'Not enough data': '#94a3b8' };

/** Score = 100 × (net flow into the risk group − net flow into the safe/broad group) ÷ (sum of absolute net flows of all buckets). Range −100..+100. */
export function scoreOf(rows: Row[], wi: number, risk: Group, safe: Group): Score {
  const val = (id: string) => rows.find((r) => r.id === id)?.wins[wi];
  const missing: string[] = []; let partial = false;
  const sum = (g: Group) => { let s = 0, n = 0; g.ids.forEach((id) => { const w = val(id); if (!w || w.flow == null) missing.push(id); else { s += w.flow; n++; if (w.status === 'partial') partial = true; } }); return n ? s : null; };
  const riskNet = sum(risk), safeNet = sum(safe);
  const denom = rows.reduce((a, r) => a + Math.abs(r.wins[wi].flow ?? 0), 0);
  if (riskNet == null || safeNet == null || denom === 0) return { score: null, label: 'Not enough data', riskShare: null, safeShare: null, riskNet, safeNet, partial, missing };
  const score = Math.round((100 * (riskNet - safeNet)) / denom);
  return { score, label: labelOf(score), riskShare: (100 * riskNet) / denom, safeShare: (100 * safeNet) / denom, riskNet, safeNet, partial, missing };
}

export const fmtM = (v: number | null | undefined) => { if (v == null) return 'n/a'; const a = Math.abs(v); const s = a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : `$${(a / 1e6).toFixed(0)}M`; return (v < 0 ? '−' : '+') + s; };
const star = (r: Row, wi: number) => (r.wins[wi].status === 'partial' ? '*' : '');
const nm = (r: Row, wi: number) => `${short(r.label)} (${fmtM(r.wins[wi].flow)}${star(r, wi)})`;

export function tops(rows: Row[], wi: number) {
  const outs = rows.filter((r) => (r.wins[wi].flow ?? 0) < 0).sort((a, b) => (a.wins[wi].flow as number) - (b.wins[wi].flow as number));
  const ins = rows.filter((r) => (r.wins[wi].flow ?? 0) > 0).sort((a, b) => (b.wins[wi].flow as number) - (a.wins[wi].flow as number));
  const totOut = -outs.reduce((a, r) => a + (r.wins[wi].flow as number), 0), totIn = ins.reduce((a, r) => a + (r.wins[wi].flow as number), 0);
  return { outs, ins, totOut, totIn, net: totIn - totOut };
}

const PSY: Record<string, string> = {
  Fearful: 'Investors look fearful: money is leaving the riskier buckets and moving to safer ones.',
  Cautious: 'Investors look cautious: safer buckets are attracting more money than riskier ones.',
  Neutral: 'Investors look neutral: risk-taking and safety-seeking are roughly balanced.',
  'Risk-on': 'Investors look risk-on: riskier buckets are attracting more money than safer ones.',
  Aggressive: 'Investors look aggressive: money is flowing strongly into the riskier buckets.',
  'Not enough data': 'There is not enough published data to judge the mood.',
};

/** Plain-English read for one market and one window, built only from the computed numbers. */
export function narrative(market: 'equity' | 'bond', rows: Row[], wi: number, sc: Score, cross?: { stocks: number | null; cash: number | null }) {
  const t = tops(rows, wi); const out: string[] = [];
  const list = (a: Row[]) => a.slice(0, 3).map((r) => nm(r, wi)).join(', ');
  if (t.outs.length) out.push(`Money left ${list(t.outs)}.`); else out.push('No tracked bucket had a net outflow.');
  if (t.ins.length) out.push(`It went into ${list(t.ins)}.`); else out.push('No tracked bucket had a net inflow.');
  const big = t.outs[0], top = t.ins[0];
  if (market === 'equity') {
    const broadOut = t.outs.some((r) => EQ_BROAD.ids.includes(r.id)), techIn = t.ins.some((r) => r.id === 'us_tech');
    const riskOut = t.outs.filter((r) => EQ_RISK.ids.includes(r.id)).length;
    let pat: string;
    if (broadOut && techIn) pat = 'Pattern: rotation out of broad index funds and into tech/growth, i.e. selective risk-taking rather than a broad retreat';
    else if (t.net < 0 && riskOut >= 2) pat = 'Pattern: money leaving both broad and riskier buckets, i.e. broad de-risking';
    else if (t.net > 0 && !broadOut) pat = 'Pattern: net money entering equity buckets, i.e. broad buying';
    else if (big && top) pat = `Pattern: money moving from ${short(big.label)} toward ${short(top.label)}`;
    else pat = 'Pattern: little net movement';
    if (cross?.cash != null && cross.cash > 0) pat += ', while cash/T-bill ETFs took in money (defensive overall)';
    out.push(pat + '.');
  } else {
    const cashIn = t.ins.some((r) => r.id === 'cash'), longIn = t.ins.some((r) => ['long_tsy', 'int_tsy', 'agg', 'ig'].includes(r.id));
    const riskyOut = t.outs.some((r) => BD_RISK.ids.includes(r.id));
    let pat: string;
    if (cashIn && riskyOut) pat = 'Pattern: cash and safer bonds gaining while riskier bond buckets lose money, i.e. defensive positioning';
    else if (cashIn && longIn) pat = 'Pattern: money going into both cash and longer/safer bonds, i.e. investors want safety and yield';
    else if (t.ins.some((r) => BD_RISK.ids.includes(r.id)) && !cashIn) pat = 'Pattern: riskier bond buckets attracting money, i.e. appetite for yield';
    else if (big && top) pat = `Pattern: money moving from ${short(big.label)} toward ${short(top.label)}`;
    else pat = 'Pattern: little net movement';
    out.push(pat + '.');
  }
  out.push(`${PSY[sc.label]}${sc.score != null ? ` Score ${sc.score > 0 ? '+' : sc.score < 0 ? '−' : ''}${Math.abs(sc.score)}.` : ''}`);
  return { sentences: out, partial: rows.some((r) => r.wins[wi].status === 'partial') };
}

export { PERIODS };
