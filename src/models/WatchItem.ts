// 匯入 mongoose 的 Schema、model、models 與型別推導工具
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

// 定義追蹤清單中「一檔股票」的資料結構
const watchItemSchema = new Schema(
  {
    // 股票代號，必填且不可重複（同一檔不能加兩次）
    code: { type: String, required: true, unique: true, trim: true },
    // 股票名稱，加入時從即時報價查得
    name: { type: String, required: true },
    // 市場別：tse 上市、otc 上櫃
    market: { type: String, required: true, enum: ["tse", "otc"] },
  },
  {
    // 自動加上 createdAt、updatedAt 欄位，清單依 createdAt 排序
    timestamps: true,
  },
);

// 由 Schema 自動推導出 TypeScript 型別
export type WatchItemDoc = InferSchemaType<typeof watchItemSchema>;

// 匯出模型：開發模式熱更新時若已註冊過就重用，避免重複註冊錯誤
export const WatchItem: Model<WatchItemDoc> =
  // 已存在就直接拿來用
  (models.WatchItem as Model<WatchItemDoc>) ??
  // 否則註冊新模型，存在 watchitems 集合中
  model<WatchItemDoc>("WatchItem", watchItemSchema);
