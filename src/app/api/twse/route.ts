// 匯入 Next.js 的請求型別，用來讀取網址上的查詢參數
import { type NextRequest } from "next/server";
// 匯入快取存活時間設定函式（Cache Components 模式下用它取代 revalidate）
import { cacheLife } from "next/cache";

// 證交所 OpenAPI：上市股票全部的當日收盤行情
const TWSE_URL = "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL";

// 證交所回傳的單筆資料格式（全部欄位都是字串）
type TwseRow = {
  // 日期，民國年格式，例如 1151211
  Date: string;
  // 股票代號
  Code: string;
  // 股票名稱
  Name: string;
  // 成交股數
  TradeVolume: string;
  // 成交金額
  TradeValue: string;
  // 開盤價
  OpeningPrice: string;
  // 最高價
  HighestPrice: string;
  // 最低價
  LowestPrice: string;
  // 收盤價
  ClosingPrice: string;
  // 漲跌價差
  Change: string;
  // 成交筆數
  Transaction: string;
};

// 把民國年日期（例如 1151211）轉成西元 ISO 日期（2026-12-11）
function rocToIso(roc: string): string {
  // 取前面幾碼當民國年，再加 1911 變成西元年
  const year = Number(roc.slice(0, roc.length - 4)) + 1911;
  // 取倒數第 4、3 碼當月份
  const month = roc.slice(-4, -2);
  // 取最後 2 碼當日期
  const day = roc.slice(-2);
  // 組合成 YYYY-MM-DD 格式回傳
  return `${year}-${month}-${day}`;
}

// 把證交所的字串數字轉成數值（去掉千分位逗號，空值或無效時回傳 null）
function toNumber(value: string): number | null {
  // 移除逗號與前後空白後轉成數字
  const n = Number(value.replace(/,/g, "").trim());
  // 若轉換結果不是有效數字就回傳 null，否則回傳數字
  return value.trim() === "" || Number.isNaN(n) ? null : n;
}

// 向證交所抓取全部上市股票行情，結果快取起來避免太常打證交所被封鎖
async function fetchAllQuotes(): Promise<TwseRow[]> {
  // 標記這個函式的回傳結果要被快取
  "use cache";
  // 快取存活時間設為「分鐘」等級（收盤資料一天只更新一次，不需要更頻繁）
  cacheLife("minutes");
  // 呼叫證交所 OpenAPI
  const res = await fetch(TWSE_URL);
  // 若證交所回應失敗，就丟出錯誤讓外層處理
  if (!res.ok) throw new Error(`TWSE 回應錯誤：${res.status}`);
  // 解析 JSON 並回傳陣列
  return (await res.json()) as TwseRow[];
}

// GET /api/twse?code=2330：回傳指定股票的最新收盤行情
export async function GET(request: NextRequest) {
  // 從網址取得股票代號，沒給就預設台積電 2330
  const code = request.nextUrl.searchParams.get("code") ?? "2330";
  // 檢查股票代號格式（4～6 位數字，可帶一個英文字母，例如 00400A）
  if (!/^\d{4,6}[A-Z]?$/.test(code)) {
    // 格式不對就回傳 400 錯誤
    return Response.json({ error: "股票代號格式錯誤" }, { status: 400 });
  }
  // 用 try 包住外部 API 呼叫，避免錯誤讓整個伺服器回 500 且沒有說明
  try {
    // 取得全部上市股票行情（可能來自快取）
    const rows = await fetchAllQuotes();
    // 從中找出代號相符的那一筆
    const row = rows.find((r) => r.Code === code);
    // 找不到代表不是上市股票或代號不存在
    if (!row) {
      // 回傳 404 錯誤
      return Response.json({ error: `找不到股票 ${code}` }, { status: 404 });
    }
    // 取出收盤價
    const close = toNumber(row.ClosingPrice);
    // 取出漲跌價差
    const change = toNumber(row.Change);
    // 用收盤價減漲跌算出前一日收盤價，再算漲跌幅百分比
    const changePercent =
      // 收盤價與漲跌都有值，且前一日收盤價不是 0 才計算
      close !== null && change !== null && close - change !== 0
        ? // 漲跌幅 = 漲跌 ÷ 前一日收盤價 × 100
          (change / (close - change)) * 100
        : // 否則無法計算，回傳 null
          null;
    // 整理成前端好用的格式並回傳
    return Response.json({
      // 資料來源
      source: "TWSE OpenAPI",
      // 股票代號
      code: row.Code,
      // 股票名稱
      name: row.Name,
      // 交易日期（已轉成西元）
      date: rocToIso(row.Date),
      // 開盤價
      open: toNumber(row.OpeningPrice),
      // 最高價
      high: toNumber(row.HighestPrice),
      // 最低價
      low: toNumber(row.LowestPrice),
      // 收盤價
      close,
      // 漲跌價差
      change,
      // 漲跌幅（%）
      changePercent,
      // 成交股數
      volume: toNumber(row.TradeVolume),
    });
  } catch (err) {
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 502，表示上游（證交所）有問題
    return Response.json({ error: "無法取得證交所資料" }, { status: 502 });
  }
}
