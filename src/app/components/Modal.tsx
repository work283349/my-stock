"use client";

// 匯入 React hook
import { useEffect, useRef } from "react";

// 共用對話框：用原生 <dialog>，內建 Esc 關閉與焦點鎖定
export default function Modal({
  open,
  onClose,
  title,
  children,
}: {
  // 是否開啟
  open: boolean;
  // 關閉時呼叫
  onClose: () => void;
  // 標題
  title: React.ReactNode;
  // 內容
  children: React.ReactNode;
}) {
  // 取得 <dialog> 元素
  const ref = useRef<HTMLDialogElement>(null);

  // open 改變時開啟或關閉對話框
  useEffect(() => {
    // 取出元素
    const dialog = ref.current;
    // 還沒掛上就跳過
    if (!dialog) return;
    // 要開且還沒開 → 以 modal 方式開啟
    if (open && !dialog.open) dialog.showModal();
    // 要關且還開著 → 關閉
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      // 按 Esc 或呼叫 close() 時通知外層
      onClose={onClose}
      // 點到對話框外的遮罩（事件目標就是 dialog 本身）時關閉
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(92vw,36rem)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-sm"
    >
      {/* 標題列 */}
      <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
        <h2 className="section-title">{title}</h2>
        {/* 關閉按鈕 */}
        <button
          onClick={onClose}
          aria-label="關閉"
          className="flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
        >
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {/* 內容區，太長可捲動 */}
      <div className="max-h-[72vh] overflow-y-auto px-6 py-5">{children}</div>
    </dialog>
  );
}
