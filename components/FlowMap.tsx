'use client';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import { useMemo } from 'react';
import { NODES } from '@/lib/config';
import { fmtFlow } from '@/lib/calc';

export type Arc = { to: string; value: number; label?: string };
const W = 980, H = 500;
const proj = geoNaturalEarth1().fitExtent([[6, 6], [W - 6, H - 6]], { type: 'Sphere' } as any);
const path = geoPath(proj);
const land = (feature(world as any, (world as any).objects.countries) as any).features;

export default function FlowMap({ arcs, origin, originValue, caption, scenario, overlay }: { arcs: Arc[]; origin: string; originValue: number | null; caption: string; scenario?: boolean; overlay?: string | null }) {
  const o = proj(NODES[origin].lonlat)!;
  const liveArcs = overlay ? [] : arcs;
  const max = Math.max(1, ...liveArcs.map((a) => Math.abs(a.value)));
  const items = useMemo(() => liveArcs.filter((a) => a.value !== 0).map((a, i) => {
    const p = proj(NODES[a.to].lonlat)!; const [x0, y0] = o, [x1, y1] = p;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; const dx = x1 - x0, dy = y1 - y0; const len = Math.hypot(dx, dy);
    const k = Math.min(0.35, 60 / Math.max(len, 1) + 0.12); const cx = mx + dy * k * (dx > 0 ? -1 : 1) * 0.5, cy = my - Math.abs(dx) * k * 0.6 - 10;
    const inflow = a.value > 0; // money moving from US stocks toward the destination
    const d = inflow ? `M${x0},${y0} Q${cx},${cy} ${x1},${y1}` : `M${x1},${y1} Q${cx},${cy} ${x0},${y0}`;
    const w = 1 + 7 * Math.sqrt(Math.abs(a.value) / max);
    const n = Math.max(1, Math.min(7, Math.round(1 + 6 * Math.sqrt(Math.abs(a.value) / max))));
    const dur = Math.max(2.2, len / 140);
    return { a, p, d, w, n, dur, inflow, i };
  }), [liveArcs, origin]);
  const col = (inflow: boolean) => (scenario ? '#7c3aed' : inflow ? '#15803d' : '#dc2626');
  return (
    <div className="map-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="map-svg" role="img" aria-label={caption}>
        <path d={path({ type: 'Sphere' } as any) ?? ''} fill="#f7f8fa" stroke="#e5e7eb" />
        {land.map((f: any, i: number) => <path key={i} d={path(f) ?? ''} fill="#e8ebf0" stroke="#fff" strokeWidth={0.5} />)}
        {items.map(({ a, d, w, inflow, i }) => <path key={'a' + i} id={`arc-${i}`} d={d} fill="none" stroke={col(inflow)} strokeOpacity={0.35} strokeWidth={w} strokeLinecap="round" />)}
        {items.map(({ d, n, dur, inflow, i, w }) => Array.from({ length: n }, (_, j) => (
          <circle key={`p${i}-${j}`} r={Math.max(2.2, w * 0.55)} fill={col(inflow)}>
            <animateMotion dur={`${dur}s`} repeatCount="indefinite" begin={`${(j * dur) / n}s`} path={d} />
          </circle>
        )))}
        <g>
          <circle cx={o[0]} cy={o[1]} r={12} fill="#334155" opacity={0.9}><animate attributeName="r" values="10;14;10" dur="2.4s" repeatCount="indefinite" /></circle>
          <text x={o[0]} y={o[1] + 28} textAnchor="middle" className="map-node-l">Investors&apos; cash</text>
          <text x={o[0]} y={o[1] + 42} textAnchor="middle" className="map-node-v">{originValue != null ? `net ${fmtFlow(originValue)} into tracked ETFs` : ''}</text>
        </g>
        {items.map(({ a, p, inflow, i }) => (
          <g key={'n' + i}>
            <circle cx={p[0]} cy={p[1]} r={5} fill={col(inflow)} stroke="#fff" strokeWidth={1.5} />
            {(() => { const sd = NODES[a.to].side; const x = sd === 'l' ? p[0] - 8 : sd === 'b' ? p[0] : p[0] + 8; const y = sd === 'b' ? p[1] + 16 : p[1] - 7; const an = sd === 'l' ? 'end' : sd === 'b' ? 'middle' : 'start';
              return (<><text x={x} y={y} textAnchor={an} className="map-node-l">{NODES[a.to].name}</text>
                <text x={x} y={y + 13} textAnchor={an} className="map-node-v" fill={col(inflow)}>{a.label ?? fmtFlow(a.value)}</text></>); })()}
          </g>
        ))}
      </svg>
      {overlay ? <div className="map-overlay" role="status"><div><b>{overlay}</b><p className="small" style={{ margin: '8px 0 0', fontWeight: 500 }}>No arrows are drawn, because missing flows are not treated as $0.</p></div></div> : null}
      <div className="map-legend small">
        {overlay ? <span className="pending">Measured arrows hidden until flows are published</span> : scenario ? <span><i style={{ background: '#7c3aed' }} /> Scenario illustration (not a measurement)</span> : <>
          <span><i style={{ background: '#15803d' }} /> Net creations: money going in</span>
          <span><i style={{ background: '#dc2626' }} /> Net redemptions: money coming out</span></>}
        {!overlay && <span className="muted">Line width and dot count scale with dollar size.</span>}
      </div>
    </div>
  );
}
