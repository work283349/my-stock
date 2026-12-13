// 匯入快取存活時間設定函式（Cache Components 模式下用它取代 revalidate）
import { cacheLife } from "next/cache";

// FinMind API 的網址
const FINMIND_URL = "https://api.finmindtrade.com/api/v4/data";

// FinMind 整體回應的格式（T 是各資料集的單筆資料型別）
type FinMindResponse<T> = {
  // 訊息文字，成功時為 success
  msg: string;
  // 狀態碼，成功時為 200
  status: number;
  // 資料陣列
  data: T[];
};

// 向 FinMind 抓取指定資料集、股票、起始日期的資料，結果快取起來
export async function fetchFinMind<T>(dataset: string, code: string, startDate: string): Promise<T[]> {
  // 標記這個函式的回傳結果要被快取（以三個參數當快取鍵）
  "use cache";
  // 快取存活時間設為「小時」等級（日資料一天只更新一次）
  cacheLife("hours");
  // 組合查詢參數
  const params = new URLSearchParams({
    // 要查的資料集名稱
    dataset,
    // 股票代號
    data_id: code,
    // 起始日期
    start_date: startDate,
  });
  // 準備請求標頭
  const headers: HeadersInit = {};
  // 若環境變數有設定 FinMind token，就帶上以提高次數上限
  if (process.env.FINMIND_TOKEN) {
    // 依 FinMind 規定以 Bearer 方式帶 token
    headers.Authorization = `Bearer ${process.env.FINMIND_TOKEN}`;
  }
  // 呼叫 FinMind API
  const res = await fetch(`${FINMIND_URL}?${params}`, { headers });
  // 解析 JSON
  const json = (await res.json()) as FinMindResponse<T>;
  // HTTP 失敗或 FinMind 回報非 200 狀態，就丟出錯誤
  if (!res.ok || json.status !== 200) {
    // 錯誤訊息帶上資料集名稱與 FinMind 的 msg 方便除錯
    throw new Error(`FinMind ${dataset} 回應錯誤：${json.msg ?? res.status}`);
  }
  // 回傳資料陣列
  return json.data;
}

// 計算「今天往前推 N 天」的日期，回傳 YYYY-MM-DD
export function daysAgo(days: number): string {
  // 取得今天的日期
  const d = new Date();
  // 把日期往前推 N 天
  d.setDate(d.getDate() - days);
  // 轉成 ISO 字串並只取日期部分
  return d.toISOString().slice(0, 10);
}

// 計算「今天往前推 N 個月」的日期，回傳 YYYY-MM-DD
export function monthsAgo(months: number): string {
  // 取得今天的日期
  const d = new Date();
  // 把月份往前推 N 個月
  d.setMonth(d.getMonth() - months);
  // 轉成 ISO 字串並只取日期部分
  return d.toISOString().slice(0, 10);
}

// 檢查股票代號格式（4～6 位數字，可帶一個英文字母，例如 00400A）
export function isValidCode(code: string): boolean {
  // 用正規表示式比對並回傳結果
  return /^\d{4,6}[A-Z]?$/.test(code);
}
