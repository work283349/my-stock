import { fmtNum } from "./chartUtils";
import { tone, type Quote } from "./useRealtime";

export default function QuoteDetail({ quote }: { quote: Quote | undefined }) {
  if (!quote) {
    return (
      <section className="card flex flex-col gap-4" role="status" aria-label="載入即時報價中">
        <div className="skeleton h-6 w-1/2" />
        <div className="skeleton h-12 w-2/3" />
        <div className="skeleton h-2 w-full" />
        <div className="skeleton h-32 w-full" />
      </section>
    );
  }

  const t = tone(quote.change);
  const maxVol = Math.max(1, ...[...quote.asks, ...quote.bids].map((l) => l.volume ?? 0));
  // 今日價格位置：在跌停～漲停之間的哪裡
  const range =
    quote.limitUp != null && quote.limitDown != null && quote.price != null && quote.limitUp > quote.limitDown
      ? (quote.price - quote.limitDown) / (quote.limitUp - quote.limitDown)
      : null;

  return (
    <section className="card flex flex-col gap-5">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="section-title">
            {quote.name} <span className="ml-1 font-mono text-sm font-normal text-muted">{quote.code}</span>
          </h2>
          <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">
            {quote.market === "tse" ? "上市" : "上櫃"}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className={`text-5xl font-semibold tracking-tight tabular-nums ${t.cls}`}>{fmtNum(quote.price, 2)}</span>
          <span className={`rounded-lg px-2 py-1 text-sm font-medium tabular-nums ${t.cls} ${t.bg}`}>
            {t.arrow} {fmtNum(quote.change == null ? null : Math.abs(quote.change), 2)} (
            {fmtNum(quote.changePercent == null ? null : Math.abs(quote.changePercent), 2)}%)
          </span>
        </div>
        <div className="mt-2 text-xs text-muted tabular-nums">
          最後成交 {quote.date} {quote.time}
        </div>
      </div>

      {range != null && (
        <div>
          <div className="relative h-1.5 rounded-full bg-gradient-to-r from-down/40 via-line to-up/40">
            <span
              className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full size-3.5! border-2 border-surface bg-ink shadow-md"
              style={{ left: `${Math.min(1, Math.max(0, range)) * 100}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs tabular-nums text-muted">
            <span>跌停 {fmtNum(quote.limitDown, 2)}</span>
            <span>漲停 {fmtNum(quote.limitUp, 2)}</span>
          </div>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-2 text-sm">
        {[
          ["開盤", fmtNum(quote.open, 2)],
          ["昨收", fmtNum(quote.prevClose, 2)],
          ["最高", fmtNum(quote.high, 2)],
          ["最低", fmtNum(quote.low, 2)],
          ["成交量", `${fmtNum(quote.volume)} 張`],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2 last:col-span-2">
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      {/* 五檔 */}
      <div className="text-sm">
        <h3 className="mb-3 text-sm font-semibold tracking-tight">最佳五檔</h3>
        <div className="mb-1.5 grid grid-cols-2 gap-3 px-1 text-xs text-muted">
          <div className="flex justify-between"><span>委買量</span><span>委買價</span></div>
          <div className="flex justify-between"><span>委賣價</span><span>委賣量</span></div>
        </div>
        <div className="grid grid-cols-2 gap-3 tabular-nums">
          <div className="flex flex-col gap-0.5">
            {quote.bids.map((l, i) => (
              <div key={i} className="relative flex justify-between px-1.5 py-0.5">
                <span className="absolute inset-y-0 right-0 rounded bg-up/12" style={{ width: `${((l.volume ?? 0) / maxVol) * 100}%` }} />
                <span className="relative">{fmtNum(l.volume)}</span>
                <span className="relative">{fmtNum(l.price, 2)}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-0.5">
            {quote.asks.map((l, i) => (
              <div key={i} className="relative flex justify-between px-1.5 py-0.5">
                <span className="absolute inset-y-0 left-0 rounded bg-down/12" style={{ width: `${((l.volume ?? 0) / maxVol) * 100}%` }} />
                <span className="relative">{fmtNum(l.price, 2)}</span>
                <span className="relative">{fmtNum(l.volume)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
