// 匯入 Next.js 的請求型別，用來讀取網址上的查詢參數
import { type NextRequest } from "next/server";
// 匯入共用的 FinMind 抓取函式、日期計算與代號檢查
import { daysAgo, fetchFinMind, isValidCode } from "@/lib/finmind";

// 三大法人買賣超（TaiwanStockInstitutionalInvestorsBuySell）的單筆格式
type InstitutionalRow = {
  // 日期
  date: string;
  // 法人類別，例如 Foreign_Investor、Investment_Trust、Dealer_self
  name: string;
  // 買進股數
  buy: number;
  // 賣出股數
  sell: number;
};

// 融資融券（TaiwanStockMarginPurchaseShortSale）的單筆格式（只列出會用到的欄位）
type MarginRow = {
  // 日期
  date: string;
  // 融資今日餘額（張）
  MarginPurchaseTodayBalance: number;
  // 融資昨日餘額（張）
  MarginPurchaseYesterdayBalance: number;
  // 融券今日餘額（張）
  ShortSaleTodayBalance: number;
  // 融券昨日餘額（張）
  ShortSaleYesterdayBalance: number;
};

// 外資持股（TaiwanStockShareholding）的單筆格式（只列出會用到的欄位）
type ShareholdingRow = {
  // 日期
  date: string;
  // 外資持股比例（%）
  ForeignInvestmentSharesRatio: number;
  // 外資持有股數
  ForeignInvestmentShares: number;
};

// 把 FinMind 的法人類別對應到我們要顯示的三大類
const INSTITUTION_GROUP: Record<string, "foreign" | "trust" | "dealer"> = {
  // 外資（不含外資自營商）
  Foreign_Investor: "foreign",
  // 外資自營商，併入外資
  Foreign_Dealer_Self: "foreign",
  // 投信
  Investment_Trust: "trust",
  // 自營商（自行買賣）
  Dealer_self: "dealer",
  // 自營商（避險）
  Dealer_Hedging: "dealer",
};

// 股數換算成張數（1 張 = 1000 股），四捨五入到整數
const toLots = (shares: number) => Math.round(shares / 1000);

// GET /api/finmind/chips?code=2330&days=60：回傳指定股票最近 N 天的籌碼資料
export async function GET(request: NextRequest) {
  // 取得網址上的查詢參數
  const searchParams = request.nextUrl.searchParams;
  // 股票代號，沒給就預設台積電 2330
  const code = searchParams.get("code") ?? "2330";
  // 要查最近幾天（日曆天），沒給就預設 60 天
  const days = Number(searchParams.get("days") ?? "60");
  // 檢查股票代號格式
  if (!isValidCode(code)) {
    // 格式不對就回傳 400 錯誤
    return Response.json({ error: "股票代號格式錯誤" }, { status: 400 });
  }
  // 檢查天數必須是 1～365 的整數
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    // 不合法就回傳 400 錯誤
    return Response.json({ error: "days 必須是 1～365 的整數" }, { status: 400 });
  }
  // 計算起始日期
  const startDate = daysAgo(days);
  // 用 try 包住外部 API 呼叫，避免錯誤讓整個伺服器回 500 且沒有說明
  try {
    // 三個資料集同時抓取，節省等待時間
    const [institutional, margin, shareholding] = await Promise.all([
      // 三大法人買賣超
      fetchFinMind<InstitutionalRow>("TaiwanStockInstitutionalInvestorsBuySell", code, startDate),
      // 融資融券
      fetchFinMind<MarginRow>("TaiwanStockMarginPurchaseShortSale", code, startDate),
      // 外資持股
      fetchFinMind<ShareholdingRow>("TaiwanStockShareholding", code, startDate),
    ]);

    // 用日期當鍵，彙整每天三大法人的買賣超張數
    const byDate = new Map<string, { date: string; foreign: number; trust: number; dealer: number }>();
    // 逐筆處理法人資料
    for (const row of institutional) {
      // 找出這筆屬於哪一大類，不認得的類別（例如合計列）就略過
      const group = INSTITUTION_GROUP[row.name];
      // 不認得就跳過這筆
      if (!group) continue;
      // 取出該日期的彙整物件，沒有就建立一個全為 0 的
      const day = byDate.get(row.date) ?? { date: row.date, foreign: 0, trust: 0, dealer: 0 };
      // 累加買賣超股數（買進減賣出）
      day[group] += row.buy - row.sell;
      // 存回 Map
      byDate.set(row.date, day);
    }

    // 回傳整理後的籌碼資料
    return Response.json({
      // 資料來源
      source: "FinMind",
      // 股票代號
      code,
      // 三大法人每日買賣超（張），正數為買超、負數為賣超
      institutional: [...byDate.values()]
        // 依日期由舊到新排序
        .sort((a, b) => a.date.localeCompare(b.date))
        // 股數換算成張數並算出三大法人合計
        .map((d) => ({
          // 日期
          date: d.date,
          // 外資買賣超（張）
          foreign: toLots(d.foreign),
          // 投信買賣超（張）
          trust: toLots(d.trust),
          // 自營商買賣超（張）
          dealer: toLots(d.dealer),
          // 三大法人合計買賣超（張）
          total: toLots(d.foreign + d.trust + d.dealer),
        })),
      // 融資融券每日餘額（張）
      margin: margin.map((m) => ({
        // 日期
        date: m.date,
        // 融資餘額
        marginBalance: m.MarginPurchaseTodayBalance,
        // 融資增減（今日減昨日）
        marginChange: m.MarginPurchaseTodayBalance - m.MarginPurchaseYesterdayBalance,
        // 融券餘額
        shortBalance: m.ShortSaleTodayBalance,
        // 融券增減（今日減昨日）
        shortChange: m.ShortSaleTodayBalance - m.ShortSaleYesterdayBalance,
      })),
      // 外資持股每日比例
      foreignHolding: shareholding.map((s) => ({
        // 日期
        date: s.date,
        // 外資持股比例（%）
        ratio: s.ForeignInvestmentSharesRatio,
        // 外資持股張數
        lots: toLots(s.ForeignInvestmentShares),
      })),
    });
  } catch (err) {
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 502，表示上游（FinMind）有問題
    return Response.json({ error: "無法取得 FinMind 籌碼資料" }, { status: 502 });
  }
}
