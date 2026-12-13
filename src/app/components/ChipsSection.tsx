"use client";

import { useState } from "react";
import { RangeButtons } from "./HistorySection";
import LineChart from "./LineChart";
import NetBarChart from "./NetBarChart";
import { fmtNum, fmtSigned } from "./chartUtils";
import { useJson } from "./useJson";

type Institutional = { date: string; foreign: number; trust: number; dealer: number; total: number };
type Margin = { date: string; marginBalance: number; marginChange: number; shortBalance: number; shortChange: number };
type ForeignHolding = { date: string; ratio: number; lots: number };
type Chips = { institutional: Institutional[]; margin: Margin[]; foreignHolding: ForeignHolding[] };

const WHO = [
  { value: "total", label: "三大法人合計" },
  { value: "foreign", label: "外資" },
  { value: "trust", label: "投信" },
  { value: "dealer", label: "自營商" },
] as const;
type Who = (typeof WHO)[number]["value"];

const DAY_RANGES = [
  { value: 30, label: "1 個月" },
  { value: 90, label: "3 個月" },
  { value: 180, label: "6 個月" },
];

// 正數紅、負數綠（台股慣例），數字仍用文字色以外的語意色加正負號，不只靠顏色
function signCls(n: number) {
  return n > 0 ? "text-up" : n < 0 ? "text-down" : "text-muted";
}

function Stat({ label, value, sub, cls }: { label: string; value: string; sub?: React.ReactNode; cls?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1.5 text-lg font-semibold tracking-tight tabular-nums ${cls ?? ""}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted tabular-nums">{sub}</div>}
    </div>
  );
}

export default function ChipsSection({ code, title = "籌碼面" }: { code: string; title?: string }) {
  const [days, setDays] = useState(90);
  const [who, setWho] = useState<Who>("total");
  const { data, error, loading } = useJson<Chips>(`/api/finmind/chips?code=${code}&days=${days}`);

  if (error) return <section className="card text-up">籌碼資料載入失敗：{error}</section>;
  if (loading || !data)
    return (
      <section className="card flex flex-col gap-4" role="status" aria-label="載入籌碼資料中">
        <div className="skeleton h-6 w-40" />
        <div className="skeleton h-20 w-full" />
        <div className="skeleton h-64 w-full" />
      </section>
    );

  const inst = data.institutional;
  const latest = inst[inst.length - 1];
  const margin = data.margin;
  const lastMargin = margin[margin.length - 1];
  const fh = data.foreignHolding;
  const lastFh = fh[fh.length - 1];
  const prevFh = fh[fh.length - 2];
  const whoLabel = WHO.find((w) => w.value === who)!.label;

  return (
    <section className="card flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{title}</h2>
        <RangeButtons label="籌碼時間範圍" options={DAY_RANGES} value={days} onChange={setDays} />
      </div>

      {/* 最新一日摘要 */}
      {latest && (
        <div>
          <div className="mb-3 text-sm text-muted tabular-nums">{latest.date} 買賣超（張）</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <Stat label="外資" value={fmtSigned(latest.foreign)} cls={signCls(latest.foreign)} />
            <Stat label="投信" value={fmtSigned(latest.trust)} cls={signCls(latest.trust)} />
            <Stat label="自營商" value={fmtSigned(latest.dealer)} cls={signCls(latest.dealer)} />
            <Stat label="合計" value={fmtSigned(latest.total)} cls={signCls(latest.total)} />
            {lastMargin && (
              <>
                <Stat label="融資餘額（張）" value={fmtNum(lastMargin.marginBalance)} sub={`較前日 ${fmtSigned(lastMargin.marginChange)}`} />
                <Stat label="融券餘額（張）" value={fmtNum(lastMargin.shortBalance)} sub={`較前日 ${fmtSigned(lastMargin.shortChange)}`} />
              </>
            )}
            {lastFh && (
              <Stat
                label="外資持股比例"
                value={`${fmtNum(lastFh.ratio, 2)}%`}
                sub={prevFh ? `較前日 ${fmtSigned(lastFh.ratio - prevFh.ratio, 2)} 個百分點` : undefined}
              />
            )}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
      {/* 法人買賣超長條圖 */}
      {inst.length > 1 && (
        <div className="lg:col-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold tracking-tight">{whoLabel}每日買賣超（張）</h3>
            <RangeButtons label="法人類別" options={[...WHO]} value={who} onChange={setWho} />
          </div>
          <NetBarChart
            dates={inst.map((d) => d.date)}
            values={inst.map((d) => d[who])}
            ariaLabel={`${whoLabel}每日買賣超`}
            tooltip={(i) => [
              ["外資", fmtSigned(inst[i].foreign)],
              ["投信", fmtSigned(inst[i].trust)],
              ["自營商", fmtSigned(inst[i].dealer)],
              ["合計", fmtSigned(inst[i].total)],
            ]}
          />
          <p className="mt-1 text-xs text-muted">紅色為買超、綠色為賣超</p>
        </div>
      )}

      {/* 融資餘額、外資持股比例 */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-1">
        {margin.length > 1 && (
          <div>
            <h3 className="mb-1 text-sm font-semibold tracking-tight">融資餘額（張）</h3>
            <LineChart
              dates={margin.map((m) => m.date)}
              values={margin.map((m) => m.marginBalance)}
              width={420}
              height={200}
              area={false}
              ariaLabel="融資餘額走勢"
              tooltip={(i) => [
                ["融資餘額", fmtNum(margin[i].marginBalance)],
                ["融資增減", fmtSigned(margin[i].marginChange)],
                ["融券餘額", fmtNum(margin[i].shortBalance)],
                ["融券增減", fmtSigned(margin[i].shortChange)],
              ]}
            />
          </div>
        )}
        {fh.length > 1 && (
          <div>
            <h3 className="mb-1 text-sm font-semibold tracking-tight">外資持股比例（%）</h3>
            <LineChart
              dates={fh.map((f) => f.date)}
              values={fh.map((f) => f.ratio)}
              width={420}
              height={200}
              area={false}
              ariaLabel="外資持股比例走勢"
              formatTick={(v) => v.toFixed(1)}
              tooltip={(i) => [
                ["持股比例", `${fmtNum(fh[i].ratio, 2)}%`],
                ["持股張數", fmtNum(fh[i].lots)],
              ]}
            />
          </div>
        )}
      </div>
      </div>

      <details className="text-sm">
        <summary className="disclosure">查看法人買賣超資料表</summary>
        <div className="mt-3 max-h-64 overflow-auto rounded-xl border border-line px-3">
          <table className="data-table">
            <thead>
              <tr>
                {["日期", "外資", "投信", "自營商", "合計"].map((h, i) => (
                  <th key={h} className={i ? "text-right" : ""}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...inst].reverse().map((d) => (
                <tr key={d.date}>
                  <td>{d.date}</td>
                  {[d.foreign, d.trust, d.dealer, d.total].map((v, i) => (
                    <td key={i} className={`text-right ${signCls(v)}`}>{fmtSigned(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <p className="text-xs text-faint">資料來源：FinMind（三大法人、融資融券、外資持股）</p>
    </section>
  );
}
