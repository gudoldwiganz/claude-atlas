// Biểu đồ SVG thuần, không thư viện: donut · cột bo tròn có nhãn nổi · đường có điểm.
import { useState } from 'react';

export function Donut({ parts, center, sub, size = 200, stroke = 30 }: { parts: Array<{ value: number; color: string; label: string }>; center: string; sub: string; size?: number; stroke?: number }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const gap = 6; // khe giữa các cung (px theo chu vi)
  let acc = 0;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${center} ${sub}`}>
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        {parts.map((p) => {
          const len = Math.max(0, (p.value / total) * C - gap);
          const el = <circle key={p.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc - gap / 2} />;
          acc += (p.value / total) * C;
          return el;
        })}
      </g>
      <text x="50%" y="40%" textAnchor="middle" fill="#786f64" fontSize="12">{sub}</text>
      <text x="50%" y="61%" textAnchor="middle" fill="#211d18" fontSize="40" fontWeight="300" letterSpacing="-1.5">{center}</text>
    </svg>
  );
}

export function Bars({ data, height = 230, onPick }: { data: Array<{ label: string; value: number; color: string; id: string }>; height?: number; onPick?: (id: string) => void }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex h-full min-w-0 items-end gap-3" style={{ height }}>
      {data.map((d, i) => {
        const h = Math.max(28, (d.value / max) * (height - 34));
        return (
          <button key={d.id} onClick={() => onPick?.(d.id)} title={d.label} className="group flex min-w-0 flex-1 flex-col items-center gap-2">
            <div className="grow relative w-full rounded-[18px] transition-[filter] group-hover:brightness-[1.04]" style={{ height: h, background: `linear-gradient(180deg, ${d.color} 0%, ${d.color}cc 100%)`, animationDelay: `${i * 60}ms` }}>
              <span className="tnum absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-canvas px-2.5 py-1 text-[12.5px] font-semibold text-ink shadow-[0_2px_6px_rgba(22,24,29,.1)]">{d.value}</span>
            </div>
            <span className="w-full truncate text-center font-mono text-[11px] text-ink-3">{d.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Line({ series, labels, height = 190 }: { series: Array<{ name: string; color: string; values: number[] }>; labels: string[]; height?: number }) {
  const [hover, setHover] = useState<number>();
  const W = 520, H = height, pad = { l: 8, r: 12, t: 16, b: 28 };
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, n - 1);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const path = (vals: number[]) => vals.map((v, i) => {
    if (!i) return `M${x(i)},${y(v)}`;
    const cx = (x(i - 1) + x(i)) / 2;
    return `C${cx},${y(vals[i - 1])} ${cx},${y(v)} ${x(i)},${y(v)}`;
  }).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} onMouseLeave={() => setHover(undefined)} role="img" aria-label="Mức dùng 12 tuần">
      <defs>{series.map((s) => <linearGradient key={s.name} id={`g-${s.name}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity=".18" /><stop offset="1" stopColor={s.color} stopOpacity="0" /></linearGradient>)}</defs>
      {[0.25, 0.5, 0.75, 1].map((t) => <line key={t} x1={pad.l} x2={W - pad.r} y1={y(max * t)} y2={y(max * t)} stroke="#edeef1" strokeDasharray="3 5" />)}
      {series.map((s) => (
        <g key={s.name}>
          <path d={`${path(s.values)} L${x(n - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`} fill={`url(#g-${s.name})`} />
          <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" />
          {s.values.map((v, i) => (v || i === hover) && <circle key={i} cx={x(i)} cy={y(v)} r={i === hover ? 5 : 3.5} fill="#fff" stroke={s.color} strokeWidth="2.5" />)}
        </g>
      ))}
      {labels.map((l, i) => (
        <g key={i} onMouseEnter={() => setHover(i)}>
          <rect x={x(i) - (W / n) / 2} y={0} width={W / n} height={H} fill="transparent" />
          {(n <= 8 || i % 2 === 1) && <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#786f64">{l}</text>}
          {i === hover && <line x1={x(i)} x2={x(i)} y1={pad.t} y2={H - pad.b} stroke="#c9ccd2" strokeDasharray="3 4" />}
        </g>
      ))}
      {hover != null && (
        <g transform={`translate(${Math.min(W - 130, Math.max(4, x(hover) - 60))},${4})`}>
          <rect width="124" height={18 + series.length * 16} rx="9" fill="#211d18" />
          {series.map((s, k) => <text key={s.name} x="10" y={16 + k * 16} fontSize="11" fill="#fff"><tspan fill={s.color}>●</tspan> {s.name}: {s.values[hover]}</text>)}
        </g>
      )}
    </svg>
  );
}
