"use client";

import { useId } from "react";
import { fmtNum } from "./chartUtils";
import { useJson } from "./useJson";
import { tone, type Quote } from "./useRealtime";

type Point = { date: string; close: number };

// 自選股小卡：現價、漲跌幅、近一個月收盤走勢，右上角可移除
export default function WatchTile({
  code,
  name,
  quote,
  selected,
  removing,
  onSelect,
  onRemove,
  onAnalyze,
  verdict,
}: {
  code: string;
  name: string;
  quote: Quote | undefined;
  selected: boolean;
  removing: boolean;
  onSelect: () => void;
  onRemove: () => void;
  // 按下「AI 分析」時呼叫
  onAnalyze: () => void;
  // 最近一次 AI 判斷（有的話顯示在按鈕上）
  verdict?: "利多" | "利空" | "中性";
}) {
  const { data } = useJson<{ data: Point[] }>(`/api/finmind?code=${code}&months=1`);
  const t = tone(quote?.change);
  const closes = data?.data.map((p) => p.close) ?? [];

  return (
    <div
      className={`card group relative p-0! transition duration-200 ${removing ? "opacity-50" : ""} ${
        selected
          ? "border-accent! ring-2 ring-accent/20"
          : "hover:-translate-y-0.5 hover:border-ink/15"
      }`}
    >
      <button
        onClick={onSelect}
        aria-pressed={selected}
        className="flex w-full flex-col gap-3 rounded-2xl p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <div className="flex items-center gap-2 pr-6">
          <span className="truncate font-medium tracking-tight">{name}</span>
          <span className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">{code}</span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">{fmtNum(quote?.price, 2)}</span>
          <span className={`rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${t.cls} ${t.bg}`}>
            {t.arrow}
            {fmtNum(quote?.changePercent == null ? null : Math.abs(quote.changePercent), 2)}%
          </span>
        </div>
        <Sparkline values={closes} />
        <span className="text-[11px] text-faint">近 1 個月收盤</span>
      </button>
      {/* AI 分析按鈕 */}
      <div className="border-t border-line p-1.5">
        <button
          onClick={onAnalyze}
          disabled={removing}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-medium text-muted transition hover:bg-surface-2 hover:text-accent"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
            <path d="M8 1.5l1.4 3.6 3.6 1.4-3.6 1.4L8 11.5 6.6 7.9 3 6.5l3.6-1.4zM12.5 10.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" />
          </svg>
          AI 分析
          {verdict && (
            <span className={`rounded px-1 ${verdict === "利多" ? "bg-up/10 text-up" : verdict === "利空" ? "bg-down/10 text-down" : "bg-surface-2 text-muted"}`}>
              {verdict}
            </span>
          )}
        </button>
      </div>
      <button
        onClick={onRemove}
        disabled={removing}
        aria-label={`從追蹤清單移除 ${name}`}
        title="移除"
        className="absolute top-3 right-3 flex size-6 items-center justify-center rounded-full text-faint opacity-0 transition group-hover:opacity-100 hover:bg-surface-2 hover:text-ink focus-visible:opacity-100 max-sm:opacity-60"
      >
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

// 迷你走勢：顏色依這一個月的漲跌（台股慣例紅漲綠跌）
function Sparkline({ values }: { values: number[] }) {
  const gradId = useId();
  const w = 200;
  const h = 40;
  if (values.length < 2) return <div style={{ height: h }} className="skeleton w-full" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) => (i / (values.length - 1)) * w;
  const y = (v: number) => 3 + (1 - (v - min) / (max - min || 1)) * (h - 6);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const last = values[values.length - 1];
  const color = last > values[0] ? "var(--up)" : last < values[0] ? "var(--down)" : "var(--muted)";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-10 w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d}L${w},${h}L0,${h}Z`} fill={`url(#${gradId})`} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
