// 匯入 Next.js 的請求型別，用來讀取網址上的查詢參數
import { type NextRequest } from "next/server";
// 匯入股票代號格式檢查
import { isValidCode } from "@/lib/finmind";
// 匯入共用的 MIS 即時報價查詢函式
import { getQuotes } from "@/lib/mis";

// 伺服器端的短暫快取存活時間（毫秒），MIS 建議至少間隔 5 秒再查
const CACHE_MS = 5000;

// 一次最多可查詢的股票數量，避免網址過長或對 MIS 造成負擔
const MAX_CODES = 20;

// 記憶體快取：股票代號組合 → { 快取時間, 回傳資料 }
const memoryCache = new Map<string, { at: number; body: unknown }>();

// GET /api/realtime?codes=2330,2317：一次回傳多檔股票的盤中即時報價
export async function GET(request: NextRequest) {
  // 讀取 codes 參數（逗號分隔），沒給就預設台積電
  const raw = request.nextUrl.searchParams.get("codes") ?? "2330";
  // 切開、去空白、去重複
  const codes = [...new Set(raw.split(",").map((c) => c.trim()).filter(Boolean))];
  // 檢查數量上限
  if (codes.length > MAX_CODES) {
    // 太多就回傳 400 錯誤
    return Response.json({ error: `一次最多查詢 ${MAX_CODES} 檔` }, { status: 400 });
  }
  // 找出格式不合法的代號
  const invalid = codes.filter((c) => !isValidCode(c));
  // 有不合法的就回傳 400 錯誤
  if (invalid.length) {
    // 錯誤訊息列出哪些代號有問題
    return Response.json({ error: `股票代號格式錯誤：${invalid.join(", ")}` }, { status: 400 });
  }
  // 以排序後的代號組合當快取鍵
  const cacheKey = [...codes].sort().join(",");
  // 查看記憶體快取
  const cached = memoryCache.get(cacheKey);
  // 快取還在 5 秒內就直接回傳，避免太頻繁打 MIS 被封鎖
  if (cached && Date.now() - cached.at < CACHE_MS) return Response.json(cached.body);
  // 用 try 包住外部 API 呼叫，避免錯誤讓整個伺服器回 500 且沒有說明
  try {
    // 向 MIS 查詢報價
    const { quotes, notFound } = await getQuotes(codes);
    // 組合要回傳的資料
    const body = {
      // 資料來源
      source: "TWSE MIS",
      // 伺服器抓取的時間（毫秒）
      fetchedAt: Date.now(),
      // 依照請求的順序排列報價
      quotes,
      // 兩個市場都查不到的代號
      notFound,
    };
    // 存入記憶體快取
    memoryCache.set(cacheKey, { at: Date.now(), body });
    // 回傳資料
    return Response.json(body);
  } catch (err) {
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 502，表示上游（MIS）有問題
    return Response.json({ error: "無法取得即時報價" }, { status: 502 });
  }
}
