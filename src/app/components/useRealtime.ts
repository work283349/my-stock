"use client";

import { useEffect, useState } from "react";
import { getJson, isMarketOpen } from "./useJson";

export type Level = { price: number | null; volume: number | null };

export type Quote = {
  code: string;
  name: string;
  market: "tse" | "otc";
  date: string;
  time: string;
  price: number | null;
  prevClose: number | null;
  change: number | null;
  changePercent: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  limitUp: number | null;
  limitDown: number | null;
  asks: Level[];
  bids: Level[];
};

type Response = { fetchedAt: number; quotes: Quote[]; notFound: string[] };

const POLL_MS = 5000;

// 一次輪詢多檔即時報價：盤中每 5 秒，收盤後每分鐘；分頁隱藏時暫停
export function useRealtime(codes: string[]) {
  const key = codes.join(",");
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    async function tick() {
      const open = isMarketOpen();
      setLive(open);
      if (!document.hidden && key) {
        try {
          setData(await getJson<Response>(`/api/realtime?codes=${key}`));
          setError(null);
        } catch (e) {
          setError((e as Error).message);
        }
      }
      if (!stopped) timer = setTimeout(tick, open ? POLL_MS : 60_000);
    }

    tick();
    const onVisible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [key]);

  const byCode = new Map((data?.quotes ?? []).map((q) => [q.code, q]));
  return { byCode, fetchedAt: data?.fetchedAt ?? null, notFound: data?.notFound ?? [], error, live };
}

// 台股慣例：漲紅、跌綠，並附上箭頭，不只靠顏色
export function tone(change: number | null | undefined) {
  if (!change) return { cls: "text-muted", bg: "bg-surface-2", arrow: "" };
  return change > 0
    ? { cls: "text-up", bg: "bg-up/10", arrow: "▲" }
    : { cls: "text-down", bg: "bg-down/10", arrow: "▼" };
}
