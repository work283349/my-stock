"use client";

// 匯入 React 的外部狀態訂閱 hook（讀 localStorage 不會造成伺服器 / 瀏覽器畫面不一致）
import { useSyncExternalStore } from "react";

// localStorage 裡存 API key 的鍵名
const KEY_STORAGE = "my-stock:openai-key";
// localStorage 裡存模型名稱的鍵名
const MODEL_STORAGE = "my-stock:openai-model";
// 預設模型
export const DEFAULT_MODEL = "gpt-5-mini";

// 設定變更時要通知的元件
const listeners = new Set<() => void>();

// 訂閱設定變更（同分頁儲存或其他分頁修改 localStorage 時都會通知）
function subscribe(callback: () => void) {
  // 加入通知名單
  listeners.add(callback);
  // 其他分頁修改 localStorage 時也要更新
  window.addEventListener("storage", callback);
  // 回傳取消訂閱的函式
  return () => {
    // 移出通知名單
    listeners.delete(callback);
    // 移除事件監聽
    window.removeEventListener("storage", callback);
  };
}

// 讀取 AI 設定（伺服器端渲染時沒有 localStorage，先給空值）
export function useAiSettings() {
  // 讀 API key
  const apiKey = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY_STORAGE) ?? "", () => "");
  // 讀模型名稱
  const model = useSyncExternalStore(subscribe, () => localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL, () => DEFAULT_MODEL);
  // 回傳設定
  return { apiKey, model };
}

// 儲存 AI 設定到 localStorage（key 為空字串代表清除）
export function saveAiSettings(apiKey: string, model: string) {
  // 有 key 就存，沒有就刪除
  if (apiKey) localStorage.setItem(KEY_STORAGE, apiKey);
  else localStorage.removeItem(KEY_STORAGE);
  // 模型跟預設不同才存
  if (model && model !== DEFAULT_MODEL) localStorage.setItem(MODEL_STORAGE, model);
  else localStorage.removeItem(MODEL_STORAGE);
  // 通知所有元件重新讀取
  listeners.forEach((l) => l());
}

// AI 分析結果的格式（與 /api/analyze 回傳一致）
export type Analysis = {
  // 股票代號
  code: string;
  // 股票名稱
  name: string;
  // 使用的模型
  model: string;
  // 分析時間
  analyzedAt: string;
  // 整體判斷
  verdict: "利多" | "利空" | "中性";
  // 信心 0～100
  confidence: number;
  // 總結
  summary: string;
  // 原因列表
  reasons: { type: "利多" | "利空"; text: string }[];
};

// 呼叫後端 /api/analyze；失敗時丟出帶狀態碼的錯誤
export async function requestAnalysis(code: string, apiKey: string, model: string): Promise<Analysis> {
  // 送出請求，key 放在標頭
  const res = await fetch("/api/analyze", {
    // 使用 POST
    method: "POST",
    // JSON 內容與使用者的 key
    headers: { "Content-Type": "application/json", "x-openai-key": apiKey },
    // 股票代號與模型
    body: JSON.stringify({ code, model }),
  });
  // 解析回應
  const json = await res.json().catch(() => ({}));
  // 失敗就丟出錯誤，附上狀態碼讓畫面判斷要不要引導去設定
  if (!res.ok) throw Object.assign(new Error(json.error ?? `HTTP ${res.status}`), { status: res.status });
  // 回傳分析結果
  return json as Analysis;
}
