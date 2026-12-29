'use client';
import { pie as d3pie, arc as d3arc } from 'd3-shape';
import { useMemo, useState } from 'react';
import { fmtUsd } from '@/lib/calc';

export type Slice = { id: string; label: string; value: number; color: string; desc?: string; sub?: string };
const W = 1400, H = 760, CX = W / 2, CY = H / 2, R = 260, GAP = 18;

export default function Pie({ slices, total, onHover, active, aria = 'World stock markets by market capitalisation', center = 'total shown', totalLabel = 'of total shown', format = fmtUsd }: { slices: Slice[]; total: number; onHover: (id: string | null) => void; active: string | null; aria?: string; center?: string; totalLabel?: string; format?: (v: number) => string }) {
  const arcs = useMemo(() => {
    const tot = slices.reduce((a, s) => a + s.value, 0) || 1;
    const usFrac = slices.filter((s) => s.id.startsWith('us_')).reduce((a, s) => a + s.value, 0) / tot;
    const st = -usFrac * Math.PI; // centre the US block at 12 o'clock so the small slices spread over both sides
    return d3pie<Slice>().value((d) => d.value).sort(null).padAngle(0.004).startAngle(st).endAngle(st + 2 * Math.PI)(slices);
  }, [slices]);
  const arcGen = d3arc<any>().innerRadius(R * 0.46).outerRadius(R);
  const arcHover = d3arc<any>().innerRadius(R * 0.46).outerRadius(R + 10);
  const labels = useMemo(() => {
    const items = arcs.map((a) => {
      const mid = (a.startAngle + a.endAngle) / 2; const right = Math.sin(mid) >= 0;
      const ex = CX + Math.sin(mid) * (R + 4), ey = CY - Math.cos(mid) * (R + 4);
      const kx = CX + Math.sin(mid) * (R + GAP), ky = CY - Math.cos(mid) * (R + GAP);
      return { a, mid, right, ex, ey, kx, ky, y: ky };
    });
    for (const side of [true, false]) {
      const s = items.filter((i) => i.right === side).sort((p, q) => p.ky - q.ky);
      const min = 19; const top = 22, bottom = H - 16;
      for (let i = 0; i < s.length; i++) s[i].y = Math.max(s[i].ky, i ? s[i - 1].y + min : top);
      if (s.length && s[s.length - 1].y > bottom) { s[s.length - 1].y = bottom; for (let i = s.length - 2; i >= 0; i--) s[i].y = Math.min(s[i].y, s[i + 1].y - min); }
    }
    return items;
  }, [arcs]);
  const [tip, setTip] = useState<{ x: number; y: number; s: Slice } | null>(null);
  return (
    <div className="pie-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="pie-svg" role="img" aria-label={aria}>
        <g transform={`translate(${CX},${CY})`}>{arcs.map((a) => (
          <path key={a.data.id} d={(active === a.data.id ? arcHover : arcGen)(a) ?? ''} fill={a.data.color}
            opacity={active && active !== a.data.id ? 0.35 : 1} stroke="#fff" strokeWidth={1}
            onMouseEnter={(e) => { onHover(a.data.id); }} onMouseMove={(e) => { const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect(); setTip({ x: e.clientX - r.left, y: e.clientY - r.top, s: a.data }); }}
            onMouseLeave={() => { onHover(null); setTip(null); }} style={{ cursor: 'pointer', transition: 'opacity .2s' }} />
        ))}</g>
        <text x={CX} y={CY - 10} textAnchor="middle" className="pie-center-k">{format(total)}</text>
        <text x={CX} y={CY + 16} textAnchor="middle" className="pie-center-l">{center}</text>
        {labels.map(({ a, right, ex, ey, kx, y }) => {
          const lx = right ? CX + R + 48 : CX - R - 48;
          const pctv = (a.data.value / total) * 100;
          const dim = active && active !== a.data.id;
          return (
            <g key={'l' + a.data.id} opacity={dim ? 0.3 : 1} onMouseEnter={() => onHover(a.data.id)} onMouseLeave={() => onHover(null)} style={{ cursor: 'default' }}>
              <polyline points={`${ex},${ey} ${kx},${y} ${lx + (right ? -6 : 6)},${y}`} fill="none" stroke={a.data.color} strokeWidth={1.2} />
              <circle cx={ex} cy={ey} r={2.2} fill={a.data.color} />
              <text x={lx} y={y} dy="0.35em" textAnchor={right ? 'start' : 'end'} fill={a.data.color} className="pie-label">
                {right ? (<><tspan fontWeight={650}>{a.data.label}</tspan><tspan dx={8} fontWeight={500}>{format(a.data.value)} · {pctv.toFixed(1)}%</tspan></>)
                  : (<><tspan fontWeight={500}>{format(a.data.value)} · {pctv.toFixed(1)}%</tspan><tspan dx={8} fontWeight={650}>{a.data.label}</tspan></>)}
              </text>
            </g>
          );
        })}
      </svg>
      {tip && (
        <div className="tip" style={{ left: `calc(${(tip.x)}px + 12px)`, top: tip.y + 12 }}>
          <div className="tip-h" style={{ color: tip.s.color }}>{tip.s.label}</div>
          <div className="tip-v">{format(tip.s.value)} <span>({((tip.s.value / total) * 100).toFixed(1)}% {totalLabel})</span></div>
          {tip.s.sub && <div className="tip-s">{tip.s.sub}</div>}
          {tip.s.desc && <div className="tip-s">{tip.s.desc}</div>}
        </div>
      )}
    </div>
  );
}
