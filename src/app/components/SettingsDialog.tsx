"use client";

// 匯入 React hook
import { useState } from "react";
// 匯入 AI 設定的讀寫
import { DEFAULT_MODEL, saveAiSettings, useAiSettings } from "./aiSettings";
// 匯入共用對話框
import Modal from "./Modal";

// 設定對話框：讓使用者輸入自己的 OpenAI API key（BYOK），存在這台瀏覽器的 localStorage
export default function SettingsDialog({
  open,
  onClose,
  onSaved,
}: {
  // 是否開啟
  open: boolean;
  // 關閉時呼叫
  onClose: () => void;
  // 儲存後呼叫，帶入新的 key 與模型
  onSaved?: (apiKey: string, model: string) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="設定">
      {/* 每次開啟都重新掛載表單，讓輸入框回到目前儲存的值 */}
      {open && <SettingsForm onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

// 設定表單本體
function SettingsForm({ onClose, onSaved }: { onClose: () => void; onSaved?: (apiKey: string, model: string) => void }) {
  // 讀取目前儲存的設定
  const saved = useAiSettings();
  // 輸入中的 key
  const [apiKey, setApiKey] = useState(saved.apiKey);
  // 輸入中的模型
  const [model, setModel] = useState(saved.model);
  // 是否顯示 key 明文
  const [reveal, setReveal] = useState(false);

  // 送出表單：存起來並關閉
  function submit(e: React.FormEvent) {
    // 阻止表單預設的換頁行為
    e.preventDefault();
    // 去掉前後空白
    const key = apiKey.trim();
    // 模型沒填就用預設
    const m = model.trim() || DEFAULT_MODEL;
    // 存到 localStorage
    saveAiSettings(key, m);
    // 關閉對話框
    onClose();
    // 通知外層（有 key 才算設定完成）
    if (key) onSaved?.(key, m);
  }

  // 清除 key
  function clear() {
    // 清空 key，模型保留
    saveAiSettings("", model.trim());
    // 輸入框也清空
    setApiKey("");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {/* API key 欄位 */}
      <div className="flex flex-col gap-2">
        <label htmlFor="openai-key" className="text-sm font-medium">OpenAI API key</label>
        <div className="relative">
          <input
            id="openai-key"
            type={reveal ? "text" : "password"}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
            autoComplete="off"
            spellCheck={false}
            className="h-10 w-full rounded-xl border border-line bg-surface pr-16 pl-3 font-mono text-sm outline-none transition placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
          {/* 顯示 / 隱藏切換 */}
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink"
          >
            {reveal ? "隱藏" : "顯示"}
          </button>
        </div>
        {/* 說明 key 存在哪裡 */}
        <p className="text-xs leading-relaxed text-muted">
          採用 BYOK（自備金鑰）：key 只存在這台瀏覽器的 localStorage，分析時才隨請求送到本站後端轉交 OpenAI，伺服器不會保存。費用由你的 OpenAI 帳戶支付。
        </p>
      </div>

      {/* 模型欄位 */}
      <div className="flex flex-col gap-2">
        <label htmlFor="openai-model" className="text-sm font-medium">模型</label>
        <input
          id="openai-model"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder={DEFAULT_MODEL}
          autoComplete="off"
          spellCheck={false}
          className="h-10 w-full rounded-xl border border-line bg-surface px-3 font-mono text-sm outline-none transition placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15"
        />
        <p className="text-xs text-muted">預設 {DEFAULT_MODEL}，可改成你帳戶可用的其他模型。</p>
      </div>

      {/* 按鈕列 */}
      <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
        {/* 已有 key 時才顯示清除 */}
        {saved.apiKey ? (
          <button type="button" onClick={clear} className="text-sm text-up hover:underline">
            清除 key
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          {/* 取消 */}
          <button type="button" onClick={onClose} className="h-10 rounded-xl border border-line px-4 text-sm font-medium text-muted transition hover:text-ink">
            取消
          </button>
          {/* 儲存 */}
          <button type="submit" className="h-10 rounded-xl bg-ink px-4 text-sm font-medium text-canvas shadow-sm transition hover:opacity-90">
            儲存
          </button>
        </div>
      </div>
    </form>
  );
}
