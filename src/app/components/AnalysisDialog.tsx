"use client";

// 匯入 AI 分析結果型別
import type { Analysis } from "./aiSettings";
// 匯入共用對話框
import Modal from "./Modal";

// 單檔股票的分析狀態
export type AnalysisState =
  // 分析中
  | { status: "loading" }
  // 完成
  | { status: "done"; data: Analysis }
  // 失敗（status 為 HTTP 狀態碼）
  | { status: "error"; error: string; httpStatus?: number };

// 判斷結果對應的顏色
const VERDICT_CLS = {
  // 利多：紅（台股慣例）
  利多: "text-up bg-up/10 border-up/25",
  // 利空：綠
  利空: "text-down bg-down/10 border-down/25",
  // 中性：灰
  中性: "text-muted bg-surface-2 border-line",
} as const;

// AI 分析結果對話框
export default function AnalysisDialog({
  open,
  title,
  state,
  onClose,
  onRetry,
  onOpenSettings,
}: {
  // 是否開啟
  open: boolean;
  // 標題（股票名稱）
  title: string;
  // 分析狀態
  state: AnalysisState | undefined;
  // 關閉
  onClose: () => void;
  // 重新分析
  onRetry: () => void;
  // 開啟設定
  onOpenSettings: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={<>AI 分析<span className="ml-2 font-normal text-muted">{title}</span></>}>
      {/* 分析中 */}
      {(!state || state.status === "loading") && (
        <div className="flex flex-col items-center gap-3 py-10 text-center" role="status">
          <span className="size-8 animate-spin rounded-full border-2 border-line border-t-accent" />
          <p className="text-sm text-muted">AI 正在閱讀即時報價、法人買賣超與新聞…</p>
        </div>
      )}

      {/* 失敗 */}
      {state?.status === "error" && (
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <p className="text-sm text-up">{state.error}</p>
          <div className="flex gap-2">
            {/* key 問題時引導去設定 */}
            {state.httpStatus === 401 && (
              <button onClick={onOpenSettings} className="h-9 rounded-xl bg-ink px-4 text-sm font-medium text-canvas">
                開啟設定
              </button>
            )}
            {/* 重試 */}
            <button onClick={onRetry} className="h-9 rounded-xl border border-line px-4 text-sm font-medium text-muted hover:text-ink">
              再試一次
            </button>
          </div>
        </div>
      )}

      {/* 完成 */}
      {state?.status === "done" && <Result data={state.data} onRetry={onRetry} />}
    </Modal>
  );
}

// 分析結果內容
function Result({ data, onRetry }: { data: Analysis; onRetry: () => void }) {
  // 信心值限制在 0～100
  const confidence = Math.max(0, Math.min(100, data.confidence));
  return (
    <div className="flex flex-col gap-5">
      {/* 判斷與信心 */}
      <div className="flex items-center gap-4">
        <span className={`rounded-xl border px-4 py-2 text-2xl font-semibold tracking-tight ${VERDICT_CLS[data.verdict]}`}>
          {data.verdict}
        </span>
        <div className="flex-1">
          <div className="flex justify-between text-xs text-muted">
            <span>信心程度</span>
            <span className="tabular-nums">{confidence}%</span>
          </div>
          {/* 信心長條 */}
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent" style={{ width: `${confidence}%` }} />
          </div>
        </div>
      </div>

      {/* 總結 */}
      <p className="leading-relaxed">{data.summary}</p>

      {/* 原因列表 */}
      <ul className="flex flex-col gap-2">
        {data.reasons.map((r, i) => (
          <li key={i} className="flex gap-3 rounded-xl border border-line bg-surface-2/60 p-3 text-sm leading-relaxed">
            {/* 利多 / 利空標籤 */}
            <span className={`h-fit shrink-0 rounded-md border px-1.5 py-0.5 text-xs font-medium ${VERDICT_CLS[r.type]}`}>{r.type}</span>
            <span>{r.text}</span>
          </li>
        ))}
      </ul>

      {/* 底部資訊與重新分析 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
        <span className="tabular-nums">
          {data.model}・{new Date(data.analyzedAt).toLocaleString("zh-TW", { hour12: false })}
        </span>
        <button onClick={onRetry} className="rounded-lg border border-line px-3 py-1.5 font-medium transition hover:text-ink">
          重新分析
        </button>
      </div>
      {/* 免責聲明 */}
      <p className="text-xs text-faint">AI 根據公開資料自動產生，可能有誤，僅供參考，不構成投資建議。</p>
    </div>
  );
}
