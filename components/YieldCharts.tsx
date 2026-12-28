'use client';
import { useMemo } from 'react';
import type { YieldRow } from '@/lib/data';
import { KEYS, rowOn } from '@/lib/rates';
import { fmtDate } from '@/lib/calc';

const W = 720, H = 280, M = { l: 44, r: 64, t: 16, b: 30 };
const ticks = (lo: number, hi: number, n = 5) => { const st = (hi - lo) / n; const mag = Math.pow(10, Math.floor(Math.log10(st || 1))); const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= st) ?? st; const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6)); return out; };

/** The yield curve on chosen dates: maturity on the x axis (equally spaced), yield (%) on y. */
export function CurveChart({ rows, dates }: { rows: YieldRow[]; dates: { d: string; label: string; color: string; dash?: string }[] }) {
  const series = dates.map((x) => ({ ...x, row: rowOn(rows, x.d) })).filter((x) => x.row);
  const vals = series.flatMap((s) => KEYS.map((k) => s.row![k.k] as number | null).filter((v): v is number => v != null));
  if (!vals.length) return null;
  const lo = Math.floor(Math.min(...vals) * 10) / 10 - 0.05, hi = Math.ceil(Math.max(...vals) * 10) / 10 + 0.05;
  const x = (i: number) => M.l + (i * (W - M.l - M.r)) / (KEYS.length - 1); const y = (v: number) => M.t + ((hi - v) / (hi - lo)) * (H - M.t - M.b);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label="US Treasury yield curve on selected dates">
      {ticks(lo, hi).map((t) => <g key={t}><line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke="#e5e7eb" /><text x={M.l - 6} y={y(t)} dy="0.35em" textAnchor="end" className="ch-t">{t.toFixed(1)}%</text></g>)}
      {KEYS.map((k, i) => <text key={k.k} x={x(i)} y={H - 10} textAnchor="middle" className="ch-t">{k.l}</text>)}
      {series.map((s, si) => {
        const lastVals = series.map((q) => { const v = KEYS.map((k) => q.row![k.k] as number | null).filter((z): z is number => z != null); return v[v.length - 1]; });
        const order = lastVals.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v); const ys: number[] = []; order.forEach((o, n) => { ys[o.i] = n ? Math.max(y(o.v), ys[order[n - 1].i] + 12) : y(o.v); });
        const pts = KEYS.map((k, i) => ({ i, v: s.row![k.k] as number | null })).filter((p) => p.v != null) as { i: number; v: number }[];
        const last = pts[pts.length - 1];
        return (<g key={s.d}>
          <polyline points={pts.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={si === series.length - 1 ? 2.6 : 1.8} strokeDasharray={s.dash} strokeLinejoin="round" />
          {pts.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={si === series.length - 1 ? 3.2 : 2.2} fill={s.color} />)}
          <text x={x(last.i) + 8} y={ys[si]} dy="0.35em" className="ch-v" fill={s.color}>{last.v.toFixed(2)}%</text>
        </g>);
      })}
    </svg>
  );
}

export type Pt = { d: string; v: number | null };
/** Time series chart in bp or %, with optional zero line and a vertical event marker. */
export function SeriesChart({ lines, unit, marker, from, zero, decimals = 0 }: { lines: { name: string; color: string; pts: Pt[] }[]; unit: string; marker?: { d: string; label: string }; from: string; zero?: boolean; decimals?: number }) {
  const data = useMemo(() => lines.map((l) => ({ ...l, pts: l.pts.filter((p) => p.d >= from && p.v != null) as { d: string; v: number }[] })), [lines, from]);
  const all = data.flatMap((l) => l.pts); if (!all.length) return null;
  const t0 = new Date(all.reduce((a, p) => (p.d < a ? p.d : a), all[0].d) + 'T00:00:00Z').getTime(), t1 = new Date(all.reduce((a, p) => (p.d > a ? p.d : a), all[0].d) + 'T00:00:00Z').getTime();
  let lo = Math.min(...all.map((p) => p.v)), hi = Math.max(...all.map((p) => p.v)); if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); } const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const x = (d: string) => M.l + ((new Date(d + 'T00:00:00Z').getTime() - t0) / (t1 - t0 || 1)) * (W - M.l - M.r); const y = (v: number) => M.t + ((hi - v) / (hi - lo)) * (H - M.t - M.b);
  const months: { d: string; l: string }[] = []; { const s = new Date(t0); s.setUTCDate(1); s.setUTCMonth(s.getUTCMonth() + 1); while (s.getTime() <= t1) { months.push({ d: s.toISOString().slice(0, 10), l: s.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) }); s.setUTCMonth(s.getUTCMonth() + 1); } }
  const step = Math.ceil(months.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label="Time series">
      {ticks(lo, hi).map((t) => <g key={t}><line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke={t === 0 && zero ? '#94a3b8' : '#e5e7eb'} strokeWidth={t === 0 && zero ? 1.4 : 1} /><text x={M.l - 6} y={y(t)} dy="0.35em" textAnchor="end" className="ch-t">{t.toFixed(decimals)}{unit}</text></g>)}
      {months.filter((_, i) => i % step === 0).map((m) => <text key={m.d} x={x(m.d)} y={H - 10} textAnchor="middle" className="ch-t">{m.l}</text>)}
      {marker && marker.d >= from && <g><line x1={x(marker.d)} x2={x(marker.d)} y1={M.t} y2={H - M.b} stroke="#475569" strokeDasharray="4 3" /><text x={x(marker.d) - 4} y={M.t + 8} textAnchor="end" className="ch-m">{marker.label}</text></g>}
      {data.map((l) => { const last = l.pts[l.pts.length - 1]; return (<g key={l.name}>
        <polyline points={l.pts.map((p) => `${x(p.d)},${y(p.v)}`).join(' ')} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" />
        <circle cx={x(last.d)} cy={y(last.v)} r={3.4} fill={l.color} />
        <text x={x(last.d) + 7} y={y(last.v)} dy="0.35em" className="ch-v" fill={l.color}>{last.v.toFixed(decimals)}{unit}</text></g>); })}
    </svg>
  );
}
export const LegendDots = ({ items }: { items: { label: string; color: string; dash?: boolean }[] }) => (
  <div className="guess-legend small">{items.map((i) => <span key={i.label}><i style={{ background: i.color }} /> {i.label}</span>)}</div>
);
export { fmtDate };
