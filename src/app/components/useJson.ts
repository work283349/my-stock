"use client";

import { useEffect, useState } from "react";

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json as T;
}

// 打一次 API；url 改變時重抓，舊結果不會被誤當成新的
export function useJson<T>(url: string) {
  const [state, setState] = useState<{ url: string; data?: T; error?: string } | null>(null);
  useEffect(() => {
    getJson<T>(url)
      .then((data) => setState({ url, data }))
      .catch((e: Error) => setState({ url, error: e.message }));
  }, [url]);
  const current = state?.url === url ? state : null;
  return { data: current?.data ?? null, error: current?.error ?? null, loading: !current };
}

// 現在是否為台股盤中（台北時間週一到週五 09:00～13:35，含收盤集合競價）
export function isMarketOpen(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return !["Sat", "Sun"].includes(get("weekday")) && minutes >= 9 * 60 && minutes <= 13 * 60 + 35;
}
