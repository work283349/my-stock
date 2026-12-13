// 匯入 connection：標記這支 API 每次請求都要即時執行，不可在建置時預先產生
import { connection } from "next/server";
// 匯入股票代號格式檢查
import { isValidCode } from "@/lib/finmind";
// 匯入 MIS 即時報價查詢，用來確認股票存在並取得名稱
import { getQuotes } from "@/lib/mis";
// 匯入 MongoDB 連線函式
import { connectDB } from "@/lib/mongodb";
// 匯入追蹤清單的資料模型
import { WatchItem } from "@/models/WatchItem";

// 追蹤清單最多幾檔（配合即時報價一次最多查 20 檔）
const MAX_ITEMS = 20;

// 把資料庫文件轉成前端要的格式
function toJson(doc: { code: string; name: string; market: string }) {
  // 只回傳需要的欄位
  return { code: doc.code, name: doc.name, market: doc.market };
}

// GET /api/watchlist：取得目前的追蹤清單（依加入時間排序）
export async function GET() {
  // 標記為即時執行（資料庫內容會變動，不能快取在建置結果裡）
  await connection();
  // 用 try 包住資料庫操作，避免錯誤讓整個伺服器回 500 且沒有說明
  try {
    // 連線資料庫
    await connectDB();
    // 查出全部追蹤股票，依加入時間由舊到新排序，lean() 回傳一般物件比較快
    const items = await WatchItem.find().sort({ createdAt: 1 }).lean();
    // 回傳清單
    return Response.json({ items: items.map(toJson) });
  } catch (err) {
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 500 錯誤
    return Response.json({ error: "無法讀取追蹤清單" }, { status: 500 });
  }
}

// POST /api/watchlist：加入一檔股票，body 格式為 { "code": "2330" }
export async function POST(request: Request) {
  // 宣告要接收的 body 變數
  let body: unknown;
  // 用 try 解析 JSON，格式錯誤時回傳 400
  try {
    // 解析請求的 JSON
    body = await request.json();
  } catch {
    // 不是合法 JSON 就回傳 400 錯誤
    return Response.json({ error: "請求格式錯誤，需要 JSON" }, { status: 400 });
  }
  // 取出股票代號，去空白並轉大寫（例如 00400a → 00400A）
  const code = String((body as { code?: unknown })?.code ?? "").trim().toUpperCase();
  // 檢查代號格式
  if (!isValidCode(code)) {
    // 格式不對就回傳 400 錯誤
    return Response.json({ error: "股票代號格式錯誤，請輸入 4～6 位數字" }, { status: 400 });
  }
  // 用 try 包住資料庫與外部 API 操作
  try {
    // 連線資料庫
    await connectDB();
    // 檢查是否已經在清單中
    if (await WatchItem.exists({ code })) {
      // 已存在就回傳 409 衝突
      return Response.json({ error: `${code} 已在追蹤清單中` }, { status: 409 });
    }
    // 檢查清單是否已滿
    if ((await WatchItem.countDocuments()) >= MAX_ITEMS) {
      // 已滿就回傳 400 錯誤
      return Response.json({ error: `追蹤清單最多 ${MAX_ITEMS} 檔` }, { status: 400 });
    }
    // 向 MIS 查詢這檔股票，確認真的存在並取得名稱與市場別
    const { quotes } = await getQuotes([code]);
    // 取出查詢結果
    const quote = quotes[0];
    // 查不到代表代號不存在
    if (!quote) {
      // 回傳 404 錯誤
      return Response.json({ error: `找不到股票 ${code}` }, { status: 404 });
    }
    // 存進資料庫
    const doc = await WatchItem.create({ code, name: quote.name, market: quote.market });
    // 回傳 201 已建立，並附上新增的股票
    return Response.json({ item: toJson(doc) }, { status: 201 });
  } catch (err) {
    // 若是同時重複新增造成的唯一鍵衝突（MongoDB 錯誤碼 11000）
    if ((err as { code?: number }).code === 11000) {
      // 回傳 409 衝突
      return Response.json({ error: `${code} 已在追蹤清單中` }, { status: 409 });
    }
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 500 錯誤
    return Response.json({ error: "無法加入追蹤清單" }, { status: 500 });
  }
}
