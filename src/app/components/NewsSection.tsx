"use client";

import { useState } from "react";
import { useJson } from "./useJson";

type NewsItem = { title: string; link: string; publishedAt: string | null; summary: string };

const PAGE = 8;

// 「3 小時前」這類相對時間，超過一週就顯示日期
function timeAgo(iso: string | null) {
  if (!iso) return "";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "剛剛";
  if (diff < 3600) return `${Math.floor(diff / 60)} 分鐘前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小時前`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} 天前`;
  return new Date(iso).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" });
}

export default function NewsSection({ code, market, title }: { code: string; market?: "tse" | "otc"; title: string }) {
  // 等知道上市或上櫃再抓，避免上櫃股先抓錯一次
  const url = market ? `/api/news?code=${code}&market=${market}` : null;
  return (
    <section className="card flex flex-col gap-4">
      <h2 className="section-title">{title}</h2>
      {url ? <NewsList key={url} url={url} /> : <NewsSkeleton />}
      <p className="text-xs text-faint">資料來源：Yahoo股市 RSS</p>
    </section>
  );
}

function NewsList({ url }: { url: string }) {
  const { data, error, loading } = useJson<{ items: NewsItem[] }>(url);
  const [shown, setShown] = useState(PAGE);

  if (error) return <p className="text-up">新聞載入失敗：{error}</p>;
  if (loading || !data) return <NewsSkeleton />;
  if (data.items.length === 0) return <p className="text-muted">目前沒有相關新聞</p>;

  return (
    <>
      <ul className="grid gap-x-6 md:grid-cols-2">
        {data.items.slice(0, shown).map((n) => (
          <li key={n.link} className="border-b border-line">
            <a
              href={n.link}
              target="_blank"
              rel="noopener noreferrer"
              className="group -mx-3 my-1 flex flex-col gap-1.5 rounded-xl px-3 py-3 transition-colors hover:bg-surface-2"
            >
              <span className="font-medium leading-snug tracking-tight transition-colors group-hover:text-accent">{n.title}</span>
              {n.summary && <span className="line-clamp-2 text-sm leading-relaxed text-muted">{n.summary}</span>}
              <time className="text-xs text-faint" dateTime={n.publishedAt ?? undefined}>
                {timeAgo(n.publishedAt)}
              </time>
            </a>
          </li>
        ))}
      </ul>
      {shown < data.items.length && (
        <button
          onClick={() => setShown((s) => s + PAGE)}
          className="self-center rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-muted shadow-sm transition hover:text-ink"
        >
          顯示更多（還有 {data.items.length - shown} 則）
        </button>
      )}
    </>
  );
}

function NewsSkeleton() {
  return (
    <div className="grid gap-x-6 gap-y-4 md:grid-cols-2" role="status" aria-label="載入新聞中">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2 py-2">
          <div className="skeleton h-4 w-5/6" />
          <div className="skeleton h-3 w-full" />
          <div className="skeleton h-3 w-1/4" />
        </div>
      ))}
    </div>
  );
}
