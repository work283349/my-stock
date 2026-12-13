"use client";

import { useState } from "react";

// 輸入股票代號加入追蹤清單
export default function AddStockForm({
  onAdd,
  disabled,
}: {
  onAdd: (code: string) => Promise<string | null>; // 回傳錯誤訊息，成功回傳 null
  disabled?: boolean;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = code.trim().toUpperCase();
    if (!/^\d{4,6}[A-Z]?$/.test(value)) {
      setError("請輸入 4～6 位數的股票代號");
      return;
    }
    setPending(true);
    setError(null);
    const err = await onAdd(value);
    setPending(false);
    if (err) setError(err);
    else setCode("");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <label htmlFor="add-code" className="sr-only">股票代號</label>
        <div className="relative">
          <svg viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden>
            <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth={1.6} />
            <path d="M13 13l3.5 3.5" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
          </svg>
          <input
            id="add-code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
            placeholder="輸入股票代號，例如 2603"
            inputMode="numeric"
            autoComplete="off"
            maxLength={7}
            disabled={disabled}
            aria-invalid={!!error}
            aria-describedby={error ? "add-code-error" : undefined}
            className="h-10 w-60 rounded-xl border border-line bg-surface pr-3 pl-9 text-sm shadow-sm outline-none transition placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15 aria-invalid:border-up aria-invalid:ring-up/15"
          />
        </div>
        <button
          type="submit"
          disabled={pending || disabled || !code.trim()}
          className="h-10 rounded-xl bg-ink px-4 text-sm font-medium text-canvas shadow-sm transition hover:opacity-90 active:scale-[0.98] disabled:opacity-40"
        >
          {pending ? "加入中…" : "加入追蹤"}
        </button>
      </div>
      {error && (
        <p id="add-code-error" role="alert" className="px-1 text-xs text-up">
          {error}
        </p>
      )}
    </form>
  );
}
