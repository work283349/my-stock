// 匯入 Next.js 的請求型別，用來讀取網址上的查詢參數
import { type NextRequest } from "next/server";
// 匯入股票代號格式檢查
import { isValidCode } from "@/lib/finmind";
// 匯入共用的 Yahoo 新聞抓取函式
import { fetchNews } from "@/lib/news";

// GET /api/news?code=2330&market=tse：回傳指定股票的 Yahoo 相關新聞
export async function GET(request: NextRequest) {
  // 取得網址上的查詢參數
  const searchParams = request.nextUrl.searchParams;
  // 股票代號，沒給就預設台積電 2330
  const code = searchParams.get("code") ?? "2330";
  // 市場別：tse 上市、otc 上櫃，沒給就當上市
  const market = searchParams.get("market") ?? "tse";
  // 檢查股票代號格式
  if (!isValidCode(code)) {
    // 格式不對就回傳 400 錯誤
    return Response.json({ error: "股票代號格式錯誤" }, { status: 400 });
  }
  // 檢查市場別只能是 tse 或 otc
  if (market !== "tse" && market !== "otc") {
    // 不合法就回傳 400 錯誤
    return Response.json({ error: "market 只能是 tse 或 otc" }, { status: 400 });
  }
  // Yahoo 的代號格式：上市加 .TW，上櫃加 .TWO
  const symbol = `${code}.${market === "tse" ? "TW" : "TWO"}`;
  // 用 try 包住外部 API 呼叫，避免錯誤讓整個伺服器回 500 且沒有說明
  try {
    // 取得新聞（可能來自快取）
    const items = await fetchNews(symbol);
    // 回傳結果
    return Response.json({
      // 資料來源
      source: "Yahoo股市 RSS",
      // 股票代號
      code,
      // 新聞列表，過濾掉沒有標題或連結的
      items: items.filter((i) => i.title && i.link),
    });
  } catch (err) {
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 502，表示上游（Yahoo）有問題
    return Response.json({ error: "無法取得 Yahoo 新聞" }, { status: 502 });
  }
}
