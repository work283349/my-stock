// 匯入 Next.js 的請求型別，用來讀取網址上的查詢參數
import { type NextRequest } from "next/server";
// 匯入共用的 FinMind 抓取函式、日期計算與代號檢查
import { fetchFinMind, isValidCode, monthsAgo } from "@/lib/finmind";

// FinMind 日成交資料（TaiwanStockPrice）的單筆格式
type FinMindPriceRow = {
  // 日期，西元格式 YYYY-MM-DD
  date: string;
  // 股票代號
  stock_id: string;
  // 成交股數
  Trading_Volume: number;
  // 成交金額
  Trading_money: number;
  // 開盤價
  open: number;
  // 最高價
  max: number;
  // 最低價
  min: number;
  // 收盤價
  close: number;
  // 漲跌價差
  spread: number;
  // 成交筆數
  Trading_turnover: number;
};

// GET /api/finmind?code=2330&months=6：回傳指定股票最近 N 個月的日線資料
export async function GET(request: NextRequest) {
  // 取得網址上的查詢參數
  const searchParams = request.nextUrl.searchParams;
  // 股票代號，沒給就預設台積電 2330
  const code = searchParams.get("code") ?? "2330";
  // 要查幾個月，沒給就預設 6 個月
  const months = Number(searchParams.get("months") ?? "6");
  // 檢查股票代號格式
  if (!isValidCode(code)) {
    // 格式不對就回傳 400 錯誤
    return Response.json({ error: "股票代號格式錯誤" }, { status: 400 });
  }
  // 檢查月份必須是 1～24 的整數
  if (!Number.isInteger(months) || months < 1 || months > 24) {
    // 不合法就回傳 400 錯誤
    return Response.json({ error: "months 必須是 1～24 的整數" }, { status: 400 });
  }
  // 用 try 包住外部 API 呼叫，避免錯誤讓整個伺服器回 500 且沒有說明
  try {
    // 取得歷史資料（可能來自快取）
    const rows = await fetchFinMind<FinMindPriceRow>("TaiwanStockPrice", code, monthsAgo(months));
    // 整理成前端好用的格式並回傳
    return Response.json({
      // 資料來源
      source: "FinMind",
      // 股票代號
      code,
      // 每日資料：只保留前端需要的欄位並改成好懂的名稱
      data: rows.map((r) => ({
        // 日期
        date: r.date,
        // 開盤價
        open: r.open,
        // 最高價
        high: r.max,
        // 最低價
        low: r.min,
        // 收盤價
        close: r.close,
        // 成交股數
        volume: r.Trading_Volume,
      })),
    });
  } catch (err) {
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 502，表示上游（FinMind）有問題
    return Response.json({ error: "無法取得 FinMind 資料" }, { status: 502 });
  }
}
