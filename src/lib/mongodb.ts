// 匯入 mongoose，用來連線 MongoDB 與定義資料模型
import mongoose from "mongoose";

// 宣告掛在全域物件上的連線快取型別（開發模式熱更新時可重用同一條連線）
type MongooseCache = {
  // 已建立好的連線
  conn: typeof mongoose | null;
  // 建立中的連線（Promise），避免同時多次連線
  promise: Promise<typeof mongoose> | null;
};

// 擴充 globalThis 的型別，讓 TypeScript 認得 _mongoose 這個屬性
const globalForMongoose = globalThis as typeof globalThis & { _mongoose?: MongooseCache };

// 取得或建立全域連線快取
const cache: MongooseCache = (globalForMongoose._mongoose ??= { conn: null, promise: null });

// 連線到 MongoDB，已連線就直接回傳現有連線
export async function connectDB(): Promise<typeof mongoose> {
  // 已經連線過就直接回傳
  if (cache.conn) return cache.conn;
  // 從環境變數讀取連線字串
  const uri = process.env.MONGODB_URI;
  // 沒有設定連線字串就丟出錯誤，提醒要設定環境變數
  if (!uri) throw new Error("缺少環境變數 MONGODB_URI");
  // 還沒有建立中的連線，就開始建立
  if (!cache.promise) {
    // 呼叫 mongoose.connect 建立連線，並存下 Promise
    cache.promise = mongoose.connect(uri, {
      // 連不上時 10 秒就放棄，避免請求卡太久
      serverSelectionTimeoutMS: 10_000,
    });
  }
  // 用 try 等待連線結果
  try {
    // 等待連線完成並存到快取
    cache.conn = await cache.promise;
  } catch (err) {
    // 連線失敗就清掉 Promise，下次請求才會重新嘗試
    cache.promise = null;
    // 把錯誤往外丟給呼叫者處理
    throw err;
  }
  // 回傳連線
  return cache.conn;
}
