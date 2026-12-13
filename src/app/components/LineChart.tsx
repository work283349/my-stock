"use client";

import { useId, useRef, useState } from "react";
import { CHART_STYLE, PAD, W as DEFAULT_W, dateLabels, niceTicks, type TooltipRow } from "./chartUtils";

type Props = {
  dates: string[];
  values: number[];
  height?: number;
  ariaLabel: string;
  formatTick?: (v: number) => string;
  tooltip: (i: number) => TooltipRow[];
  area?: boolean;
  width?: number;
};

export default function LineChart({ dates, values, height = 300, ariaLabel, formatTick, tooltip, area = true, width: W = DEFAULT_W }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const gradId = useId();

  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (i / Math.max(1, values.length - 1)) * innerW;
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;

  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const areaPath = `${line}L${x(values.length - 1)},${PAD.top + innerH}L${x(0)},${PAD.top + innerH}Z`;

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - PAD.left) / innerW) * (values.length - 1));
    setHover(Math.max(0, Math.min(values.length - 1, i)));
  }

  const tipLeft = hover == null ? 0 : (x(hover) / W) * 100;

  return (
    <div className="chart relative">
      <style>{CHART_STYLE}</style>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${height}`}
        className="h-auto w-full touch-none select-none"
        role="img"
        aria-label={ariaLabel}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--series-1)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--series-1)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--axis)">
              {formatTick ? formatTick(t) : t.toLocaleString("zh-TW")}
            </text>
          </g>
        ))}
        {dateLabels(dates, W < 600 ? 4 : 6).map(({ i, label }) => (
          <text key={i} x={x(i)} y={height - 8} textAnchor="middle" fontSize={11} fill="var(--axis)">
            {label}
          </text>
        ))}
        {area && <path d={areaPath} fill={`url(#${gradId})`} />}
        <path d={line} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover != null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--axis)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(values[hover])} r={5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hover != null && <Tooltip left={tipLeft} title={dates[hover]} rows={tooltip(hover)} />}
    </div>
  );
}

export function Tooltip({ left, title, rows }: { left: number; title: string; rows: TooltipRow[] }) {
  return (
    <div
      className="pointer-events-none absolute top-2 z-10 min-w-32 rounded-xl border border-line bg-surface/90 px-3 py-2.5 text-xs shadow-lg backdrop-blur-md tabular-nums"
      style={{ left: `${left}%`, transform: left > 60 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}
    >
      <div className="mb-1.5 font-medium text-ink">{title}</div>
      <div className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <span className="text-muted">{k}</span>
            <span className="text-right font-medium">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
