"use client";

import { useState } from "react";
import LineChart from "./LineChart";
import { fmtNum } from "./chartUtils";
import { useJson } from "./useJson";

type Point = { date: string; open: number; high: number; low: number; close: number; volume: number };

const RANGES = [
  { months: 1, label: "1 個月" },
  { months: 3, label: "3 個月" },
  { months: 6, label: "6 個月" },
  { months: 12, label: "1 年" },
];

export function RangeButtons<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="inline-flex flex-wrap gap-0.5 rounded-xl border border-line bg-surface-2 p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`rounded-lg px-3 py-1 text-[13px] font-medium transition ${
            value === o.value
              ? "bg-surface text-ink shadow-sm ring-1 ring-line"
              : "text-muted hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function HistorySection({ code, title = "歷史收盤價" }: { code: string; title?: string }) {
  const [months, setMonths] = useState(6);
  const { data, error, loading } = useJson<{ data: Point[] }>(`/api/finmind?code=${code}&months=${months}`);
  const history = data?.data ?? [];

  return (
    <section className="card h-full">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{title}</h2>
        <RangeButtons
          label="時間範圍"
          options={RANGES.map((r) => ({ value: r.months, label: r.label }))}
          value={months}
          onChange={setMonths}
        />
      </div>
      {error ? (
        <p className="text-up">歷史資料載入失敗：{error}</p>
      ) : loading ? (
        <div className="skeleton h-72 w-full" role="status" aria-label="載入歷史資料中" />
      ) : history.length < 2 ? (
        <p className="text-muted">資料不足，無法畫圖</p>
      ) : (
        <>
          <LineChart
            dates={history.map((p) => p.date)}
            values={history.map((p) => p.close)}
            ariaLabel={`收盤價走勢，${history[0].date} 至 ${history[history.length - 1].date}`}
            tooltip={(i) => {
              const p = history[i];
              return [
                ["收盤", fmtNum(p.close, 2)],
                ["開盤", fmtNum(p.open, 2)],
                ["最高", fmtNum(p.high, 2)],
                ["最低", fmtNum(p.low, 2)],
                ["成交量", `${fmtNum(p.volume / 1000)} 張`],
              ];
            }}
          />
          <details className="mt-4 text-sm">
            <summary className="disclosure">查看資料表</summary>
            <div className="mt-3 max-h-64 overflow-auto rounded-xl border border-line px-3">
              <table className="data-table">
                <thead>
                  <tr>
                    {["日期", "開盤", "最高", "最低", "收盤"].map((h, i) => (
                      <th key={h} className={i ? "text-right" : ""}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...history].reverse().map((p) => (
                    <tr key={p.date}>
                      <td>{p.date}</td>
                      <td className="text-right">{fmtNum(p.open, 2)}</td>
                      <td className="text-right">{fmtNum(p.high, 2)}</td>
                      <td className="text-right">{fmtNum(p.low, 2)}</td>
                      <td className="text-right">{fmtNum(p.close, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
      <p className="mt-3 text-xs text-faint">資料來源：FinMind</p>
    </section>
  );
}
