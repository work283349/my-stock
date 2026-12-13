// 匯入股票代號格式檢查
import { isValidCode } from "@/lib/finmind";
// 匯入 MongoDB 連線函式
import { connectDB } from "@/lib/mongodb";
// 匯入追蹤清單的資料模型
import { WatchItem } from "@/models/WatchItem";

// DELETE /api/watchlist/2330：把指定股票從追蹤清單移除
export async function DELETE(_request: Request, ctx: RouteContext<"/api/watchlist/[code]">) {
  // 從網址路徑取得股票代號，並轉成大寫
  const code = (await ctx.params).code.toUpperCase();
  // 檢查代號格式
  if (!isValidCode(code)) {
    // 格式不對就回傳 400 錯誤
    return Response.json({ error: "股票代號格式錯誤" }, { status: 400 });
  }
  // 用 try 包住資料庫操作，避免錯誤讓整個伺服器回 500 且沒有說明
  try {
    // 連線資料庫
    await connectDB();
    // 刪除代號相符的那一筆
    const result = await WatchItem.deleteOne({ code });
    // 沒有刪到任何資料，代表本來就不在清單中
    if (result.deletedCount === 0) {
      // 回傳 404 錯誤
      return Response.json({ error: `${code} 不在追蹤清單中` }, { status: 404 });
    }
    // 刪除成功，回傳被刪除的代號
    return Response.json({ deleted: code });
  } catch (err) {
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 500 錯誤
    return Response.json({ error: "無法從追蹤清單移除" }, { status: 500 });
  }
}
