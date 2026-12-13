"use client";

import { useRef, useState } from "react";
import { Tooltip } from "./LineChart";
import { CHART_STYLE, PAD, W, dateLabels, niceTicks, type TooltipRow } from "./chartUtils";

type Props = {
  dates: string[];
  values: number[];
  height?: number;
  ariaLabel: string;
  tooltip: (i: number) => TooltipRow[];
};

// 正負長條圖：正值（買超）往上用紅色、負值（賣超）往下用綠色，符合台股慣例
export default function NetBarChart({ dates, values, height = 260, ariaLabel, tooltip }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const slot = innerW / values.length;
  const gap = Math.min(2, slot * 0.2);
  const barW = Math.max(1, slot - gap);
  const x = (i: number) => PAD.left + i * slot + gap / 2;
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;
  const y0 = y(0);
  const r = Math.min(4, barW / 2);

  // 只把遠離基線的一端做圓角
  function barPath(i: number, v: number) {
    const left = x(i);
    const right = left + barW;
    const tip = y(v);
    const h = Math.abs(tip - y0);
    const rr = Math.min(r, h);
    if (h < 0.5) return "";
    if (v >= 0) {
      return `M${left},${y0}V${tip + rr}Q${left},${tip} ${left + rr},${tip}H${right - rr}Q${right},${tip} ${right},${tip + rr}V${y0}Z`;
    }
    return `M${left},${y0}V${tip - rr}Q${left},${tip} ${left + rr},${tip}H${right - rr}Q${right},${tip} ${right},${tip - rr}V${y0}Z`;
  }

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.floor((px - PAD.left) / slot);
    setHover(Math.max(0, Math.min(values.length - 1, i)));
  }

  const tipLeft = hover == null ? 0 : ((x(hover) + barW / 2) / W) * 100;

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
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--axis)">
              {t.toLocaleString("zh-TW")}
            </text>
          </g>
        ))}
        {dateLabels(dates).map(({ i, label }) => (
          <text key={i} x={x(i) + barW / 2} y={height - 8} textAnchor="middle" fontSize={11} fill="var(--axis)">
            {label}
          </text>
        ))}
        {hover != null && (
          <rect x={PAD.left + hover * slot} y={PAD.top} width={slot} height={innerH} fill="var(--grid)" opacity={0.5} />
        )}
        {values.map((v, i) => (
          <path key={i} d={barPath(i, v)} fill={v >= 0 ? "var(--up)" : "var(--down)"} />
        ))}
        <line x1={PAD.left} x2={W - PAD.right} y1={y0} y2={y0} stroke="var(--axis)" strokeWidth={1} />
      </svg>
      {hover != null && <Tooltip left={tipLeft} title={dates[hover]} rows={tooltip(hover)} />}
    </div>
  );
}
