"use client";

import { useEffect, useRef, useState } from "react";
import AddStockForm from "./AddStockForm";
import AnalysisDialog, { type AnalysisState } from "./AnalysisDialog";
import { requestAnalysis, useAiSettings } from "./aiSettings";
import SettingsDialog from "./SettingsDialog";
import ChipsSection from "./ChipsSection";
import HistorySection from "./HistorySection";
import NewsSection from "./NewsSection";
import QuoteDetail from "./QuoteDetail";
import WatchTile from "./WatchTile";
import { getJson } from "./useJson";
import { useRealtime } from "./useRealtime";

type WatchItem = { code: string; name: string; market: "tse" | "otc" };

export default function Dashboard() {
  // 追蹤清單（存在 MongoDB，透過 /api/watchlist 讀寫）
  const [items, setItems] = useState<WatchItem[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    getJson<{ items: WatchItem[] }>("/api/watchlist")
      .then((r) => setItems(r.items))
      .catch((e: Error) => setListError(e.message));
  }, []);

  const codes = items?.map((i) => i.code) ?? [];
  // 選中的股票若被移除，就自動改選第一檔
  const selected = picked && codes.includes(picked) ? picked : (codes[0] ?? null);
  const { byCode, fetchedAt, error, live } = useRealtime(codes);
  const selectedItem = items?.find((i) => i.code === selected);
  const quote = selected ? byCode.get(selected) : undefined;
  const label = selectedItem?.name ?? selected ?? "";

  // AI 分析：使用者的 OpenAI key（BYOK，存在 localStorage）
  const { apiKey, model } = useAiSettings();
  // 每檔股票的分析結果（以代號為鍵，重開對話框不會重複花費）
  const [analyses, setAnalyses] = useState<Record<string, AnalysisState>>({});
  // 目前開啟分析對話框的股票
  const [analysisCode, setAnalysisCode] = useState<string | null>(null);
  // 設定對話框是否開啟
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 沒有 key 時先記住要分析哪一檔，設定好 key 後接著分析
  const pendingAnalyze = useRef<string | null>(null);

  // 呼叫後端 /api/analyze
  async function runAnalysis(code: string, key: string, mdl: string) {
    setAnalysisCode(code);
    setAnalyses((prev) => ({ ...prev, [code]: { status: "loading" } }));
    try {
      const data = await requestAnalysis(code, key, mdl);
      setAnalyses((prev) => ({ ...prev, [code]: { status: "done", data } }));
    } catch (e) {
      const err = e as Error & { status?: number };
      setAnalyses((prev) => ({ ...prev, [code]: { status: "error", error: err.message, httpStatus: err.status } }));
    }
  }

  // 卡片上的「AI 分析」按鈕
  function analyze(code: string) {
    // 還沒設定 key：先開設定，存好後再自動分析
    if (!apiKey) {
      pendingAnalyze.current = code;
      setSettingsOpen(true);
      return;
    }
    // 已有結果或正在分析：直接打開對話框
    const status = analyses[code]?.status;
    if (status === "done" || status === "loading") setAnalysisCode(code);
    else runAnalysis(code, apiKey, model);
  }

  // 設定存好後，若有等待中的分析就接著跑
  function onSettingsSaved(key: string, mdl: string) {
    const code = pendingAnalyze.current;
    pendingAnalyze.current = null;
    if (code) runAnalysis(code, key, mdl);
  }

  const analysisItem = items?.find((i) => i.code === analysisCode);
  const analysisState = analysisCode ? analyses[analysisCode] : undefined;
  const verdictOf = (code: string) => {
    const s = analyses[code];
    return s?.status === "done" ? s.data.verdict : undefined;
  };

  async function addStock(code: string): Promise<string | null> {
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const json = await res.json();
      if (!res.ok) return json.error ?? "加入失敗";
      setItems((prev) => [...(prev ?? []), json.item]);
      setPicked(json.item.code);
      return null;
    } catch {
      return "加入失敗，請檢查網路連線";
    }
  }

  async function removeStock(code: string) {
    setRemoving(code);
    setListError(null);
    try {
      const res = await fetch(`/api/watchlist/${code}`, { method: "DELETE" });
      // 404 代表本來就不在清單中，一樣從畫面移除
      if (!res.ok && res.status !== 404) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error ?? "移除失敗");
      }
      setItems((prev) => prev?.filter((i) => i.code !== code) ?? prev);
    } catch (e) {
      setListError((e as Error).message);
    } finally {
      setRemoving(null);
    }
  }

  const updatedAt = fetchedAt ? new Date(fetchedAt).toLocaleTimeString("zh-TW", { hour12: false }) : null;

  return (
    <>
      {/* 頂部導覽列 */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-ink text-canvas shadow-sm">
              <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
                <path d="M3 14l4.5-4.5 3 3L17 6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                <path d="M12.5 6H17v4.5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div className="leading-tight">
              <h1 className="text-[15px] font-semibold tracking-tight">我的股票摘要站</h1>
              <p className="text-xs text-muted">台股監控儀表板</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted">
            {updatedAt && <span className="hidden tabular-nums sm:inline">更新於 {updatedAt}</span>}
            <span
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 font-medium ${
                live ? "border-up/25 bg-up/8 text-up" : "border-line bg-surface text-muted"
              }`}
            >
              {live ? (
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-up opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-up" />
                </span>
              ) : (
                <span className="size-2 rounded-full bg-faint" />
              )}
              {live ? "盤中・每 5 秒更新" : "已收盤"}
            </span>
            {/* 設定（OpenAI API key） */}
            <button
              onClick={() => setSettingsOpen(true)}
              aria-label="設定"
              title="設定"
              className="relative flex size-9 items-center justify-center rounded-xl border border-line bg-surface text-muted shadow-sm transition hover:text-ink"
            >
              <svg viewBox="0 0 20 20" className="size-4.5" aria-hidden>
                <path d="M3 6h8M15 6h2M3 14h2M9 14h8" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" />
                <circle cx="13" cy="6" r="2" fill="none" stroke="currentColor" strokeWidth={1.7} />
                <circle cx="7" cy="14" r="2" fill="none" stroke="currentColor" strokeWidth={1.7} />
              </svg>
              {/* 已設定 key 的小綠點 */}
              {apiKey && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-canvas bg-down" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* 追蹤清單 */}
        <section className="flex flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
                我的追蹤清單
                {items && <span className="ml-2 align-middle text-sm font-normal text-muted tabular-nums">{items.length} 檔</span>}
              </h2>
              <p className="mt-1 text-sm text-muted">點選卡片，切換下方的走勢、籌碼與新聞</p>
            </div>
            <AddStockForm onAdd={addStock} disabled={!items} />
          </div>

          {(error || listError) && (
            <p className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
              {listError ?? `即時報價更新失敗，畫面上是上一次的資料（${error}）`}
            </p>
          )}

          {!items ? (
            !listError && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" aria-label="載入追蹤清單中" role="status">
                {Array.from({ length: 5 }, (_, i) => (
                  <div key={i} className="card flex flex-col gap-3 p-4!">
                    <div className="skeleton h-4 w-2/3" />
                    <div className="skeleton h-7 w-1/2" />
                    <div className="skeleton h-10 w-full" />
                  </div>
                ))}
              </div>
            )
          ) : items.length === 0 ? (
            <div className="card flex flex-col items-center gap-2 py-14 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-muted">
                <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
                  <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
                </svg>
              </span>
              <p className="font-medium">追蹤清單是空的</p>
              <p className="text-sm text-muted">在右上方輸入股票代號，加入你想追蹤的股票</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {items.map((item) => (
                <WatchTile
                  key={item.code}
                  code={item.code}
                  name={item.name}
                  quote={byCode.get(item.code)}
                  selected={item.code === selected}
                  removing={removing === item.code}
                  onSelect={() => setPicked(item.code)}
                  onRemove={() => removeStock(item.code)}
                  onAnalyze={() => analyze(item.code)}
                  verdict={verdictOf(item.code)}
                />
              ))}
            </div>
          )}
        </section>

        {selected && (
          <>
            {/* 選中股票：走勢圖 + 即時報價 */}
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <HistorySection code={selected} title={`${label} 歷史收盤價`} />
              </div>
              <QuoteDetail quote={quote} />
            </div>

            {/* 選中股票：籌碼面 */}
            <ChipsSection code={selected} title={`${label} 籌碼面`} />

            {/* 選中股票：相關新聞 */}
            <NewsSection code={selected} market={selectedItem?.market} title={`${label} 相關新聞`} />
          </>
        )}

        <footer className="border-t border-line pt-6 text-center text-xs text-muted">
          資料來源：即時報價 證交所 MIS、歷史與籌碼 FinMind、新聞 Yahoo股市。資料僅供參考，不構成投資建議。
        </footer>
      </main>

      {/* AI 分析結果 */}
      <AnalysisDialog
        open={analysisCode != null}
        title={analysisItem ? `${analysisItem.name} ${analysisItem.code}` : (analysisCode ?? "")}
        state={analysisState}
        onClose={() => setAnalysisCode(null)}
        onRetry={() => analysisCode && (apiKey ? runAnalysis(analysisCode, apiKey, model) : analyze(analysisCode))}
        onOpenSettings={() => {
          pendingAnalyze.current = analysisCode;
          setAnalysisCode(null);
          setSettingsOpen(true);
        }}
      />

      {/* 設定：輸入自己的 OpenAI API key */}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} onSaved={onSettingsSaved} />
    </>
  );
}
