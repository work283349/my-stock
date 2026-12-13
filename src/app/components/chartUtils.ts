// 圖表共用的尺寸與工具

export const W = 800;
export const PAD = { top: 16, right: 16, bottom: 28, left: 64 };

// 算出漂亮的 Y 軸刻度（涵蓋 min～max）
export function niceTicks(min: number, max: number, count = 5) {
  const span = max - min || Math.abs(max) || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.001; v += step) ticks.push(Number(v.toFixed(10)));
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  if (ticks.length < 2) ticks.push(ticks[0] + step);
  return ticks;
}

// X 軸日期標籤：資料跨月就標月份，否則標日期，最多約 6 個
export function dateLabels(dates: string[], max = 6) {
  const spansMonths = dates[0].slice(0, 7) !== dates[dates.length - 1].slice(0, 7) && dates.length > 25;
  const keyed = dates.map((d, i) => ({ i, key: spansMonths ? d.slice(0, 7) : d }));
  const starts = keyed.filter((d, k) => k === 0 || d.key !== keyed[k - 1].key);
  const every = Math.ceil(starts.length / max);
  return starts
    .filter((_, k) => k % every === 0)
    .map(({ i, key }) => ({ i, label: spansMonths ? key.replace("-", "/") : key.slice(5).replace("-", "/") }));
}

export const fmtNum = (n: number | null | undefined, digits = 0) =>
  n == null ? "—" : n.toLocaleString("zh-TW", { minimumFractionDigits: digits, maximumFractionDigits: digits });

// 帶正負號的數字（買賣超、增減用）
export const fmtSigned = (n: number | null | undefined, digits = 0) =>
  n == null ? "—" : `${n > 0 ? "+" : ""}${fmtNum(n, digits)}`;

// 圖表配色：沿用 globals.css 的設計色票（亮 / 暗色自動切換）
export const CHART_STYLE = `
  .chart { --series-1: var(--accent); --grid: var(--line); --axis: var(--muted); }
`;

export type TooltipRow = [label: string, value: string];
