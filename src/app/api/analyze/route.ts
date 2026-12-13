// 匯入共用的 FinMind 抓取函式、日期計算與代號檢查
import { daysAgo, fetchFinMind, isValidCode } from "@/lib/finmind";
// 匯入 MIS 即時報價查詢
import { getQuotes } from "@/lib/mis";
// 匯入共用的 Yahoo 新聞抓取函式
import { fetchNews } from "@/lib/news";

// OpenAI Chat Completions API 的網址
const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
// 使用者沒指定模型時的預設模型
const DEFAULT_MODEL = "gpt-5-mini";
// 等待 OpenAI 回應的最長時間（毫秒），避免請求一直卡住
const OPENAI_TIMEOUT_MS = 90_000;

// FinMind 日成交資料（TaiwanStockPrice）的單筆格式（只列出會用到的欄位）
type PriceRow = {
  // 日期
  date: string;
  // 收盤價
  close: number;
  // 成交股數
  Trading_Volume: number;
};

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

// 把 FinMind 的法人類別對應到三大類
const INSTITUTION_GROUP: Record<string, "外資" | "投信" | "自營商"> = {
  // 外資（不含外資自營商）
  Foreign_Investor: "外資",
  // 外資自營商，併入外資
  Foreign_Dealer_Self: "外資",
  // 投信
  Investment_Trust: "投信",
  // 自營商（自行買賣）
  Dealer_self: "自營商",
  // 自營商（避險）
  Dealer_Hedging: "自營商",
};

// 要求 AI 回傳的 JSON 格式（OpenAI Structured Outputs 會強制照這個格式回答）
const RESULT_SCHEMA = {
  // 物件型別
  type: "object",
  // 各欄位定義
  properties: {
    // 整體判斷：利多、利空或中性
    verdict: { type: "string", enum: ["利多", "利空", "中性"] },
    // 信心程度 0～100
    confidence: { type: "integer", description: "對整體判斷的信心，0 到 100" },
    // 一句話總結
    summary: { type: "string", description: "一到兩句的總結，繁體中文" },
    // 原因列表
    reasons: {
      // 陣列型別
      type: "array",
      // 每個原因的格式
      items: {
        // 物件型別
        type: "object",
        // 原因的欄位
        properties: {
          // 這個原因偏利多還是利空
          type: { type: "string", enum: ["利多", "利空"] },
          // 原因說明，需引用資料中的數字
          text: { type: "string", description: "原因說明，引用提供資料中的具體數字，繁體中文" },
        },
        // 兩個欄位都必填
        required: ["type", "text"],
        // 不允許多餘欄位
        additionalProperties: false,
      },
    },
  },
  // 所有欄位都必填
  required: ["verdict", "confidence", "summary", "reasons"],
  // 不允許多餘欄位
  additionalProperties: false,
};

// 給 AI 的系統指示：說明角色與規則
const SYSTEM_PROMPT = [
  // 角色設定
  "你是一位謹慎的台股分析助理。",
  // 只能用提供的資料
  "只根據使用者提供的資料判斷這檔股票目前偏利多、利空或中性，不要編造資料中沒有的事實或數字。",
  // 原因要具體
  "列出 3 到 6 個原因，每個原因標明是利多或利空，並引用資料中的具體數字或新聞標題。",
  // 資料不足的處理
  "資料互相矛盾或不足時，判斷為中性並降低信心分數。",
  // 語言
  "全部使用繁體中文回答。",
  // 結尾換行合併成一段文字
].join("\n");

// 把數字格式化成帶正負號的字串（買賣超、漲跌用）
const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("zh-TW")}`;

// 收集這檔股票目前的資訊，整理成給 AI 看的文字
async function buildStockContext(code: string): Promise<{ name: string; text: string } | null> {
  // 同時抓取即時報價、近兩個月日線、近 20 天法人買賣超
  const [quoteRes, pricesRes, instRes] = await Promise.allSettled([
    // 即時報價
    getQuotes([code]),
    // 日線資料（取 45 天約有 30 個交易日）
    fetchFinMind<PriceRow>("TaiwanStockPrice", code, daysAgo(45)),
    // 三大法人買賣超
    fetchFinMind<InstitutionalRow>("TaiwanStockInstitutionalInvestorsBuySell", code, daysAgo(20)),
  ]);
  // 即時報價失敗就無法分析，丟出錯誤
  if (quoteRes.status === "rejected") throw quoteRes.reason;
  // 取出這檔股票的報價
  const quote = quoteRes.value.quotes[0];
  // 查不到代表代號不存在，回傳 null
  if (!quote) return null;

  // 用陣列逐行組合要給 AI 的文字
  const lines: string[] = [];
  // 基本資料
  lines.push(`股票：${quote.name}（${code}，${quote.market === "tse" ? "上市" : "上櫃"}）`);
  // 即時報價標題
  lines.push(`\n【即時報價】資料時間 ${quote.date} ${quote.time}`);
  // 現價與漲跌
  lines.push(`現價 ${quote.price ?? "無"}，昨收 ${quote.prevClose ?? "無"}，漲跌 ${quote.change ?? "無"}（${quote.changePercent?.toFixed(2) ?? "無"}%）`);
  // 開高低與成交量
  lines.push(`開盤 ${quote.open ?? "無"}，最高 ${quote.high ?? "無"}，最低 ${quote.low ?? "無"}，成交量 ${quote.volume ?? "無"} 張`);
  // 漲跌停價
  lines.push(`漲停 ${quote.limitUp ?? "無"}，跌停 ${quote.limitDown ?? "無"}`);

  // 日線資料成功取得時才加入
  if (pricesRes.status === "fulfilled" && pricesRes.value.length > 1) {
    // 取出日線陣列
    const rows = pricesRes.value;
    // 第一天收盤價
    const first = rows[0].close;
    // 最後一天收盤價
    const last = rows[rows.length - 1].close;
    // 期間漲跌幅（%）
    const pct = ((last - first) / first) * 100;
    // 近 5 日平均收盤
    const ma5 = rows.slice(-5).reduce((s, r) => s + r.close, 0) / Math.min(5, rows.length);
    // 近 20 日平均收盤
    const ma20 = rows.slice(-20).reduce((s, r) => s + r.close, 0) / Math.min(20, rows.length);
    // 日線標題
    lines.push(`\n【近 ${rows.length} 個交易日】${rows[0].date} 至 ${rows[rows.length - 1].date}`);
    // 區間漲跌與均線
    lines.push(`區間漲跌 ${pct.toFixed(2)}%，5 日均價 ${ma5.toFixed(2)}，20 日均價 ${ma20.toFixed(2)}`);
    // 逐日收盤與成交量（換算成張）
    lines.push(rows.map((r) => `${r.date} 收 ${r.close} 量 ${Math.round(r.Trading_Volume / 1000)} 張`).join("；"));
  }

  // 法人資料成功取得時才加入
  if (instRes.status === "fulfilled" && instRes.value.length > 0) {
    // 依日期彙整三大法人買賣超（股數）
    const byDate = new Map<string, Record<string, number>>();
    // 逐筆處理
    for (const r of instRes.value) {
      // 找出屬於哪一類
      const group = INSTITUTION_GROUP[r.name];
      // 不認得的類別就略過
      if (!group) continue;
      // 取出該日的彙整物件，沒有就建立
      const day = byDate.get(r.date) ?? { 外資: 0, 投信: 0, 自營商: 0 };
      // 累加買進減賣出
      day[group] += r.buy - r.sell;
      // 存回 Map
      byDate.set(r.date, day);
    }
    // 法人標題
    lines.push("\n【三大法人每日買賣超（張，正為買超）】");
    // 依日期排序後逐日輸出
    for (const [date, d] of [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      // 每一類換算成張數
      lines.push(`${date} 外資 ${signed(Math.round(d.外資 / 1000))}，投信 ${signed(Math.round(d.投信 / 1000))}，自營商 ${signed(Math.round(d.自營商 / 1000))}`);
    }
  }

  // 用 try 抓新聞，失敗也不影響分析
  try {
    // Yahoo 代號格式：上市加 .TW，上櫃加 .TWO
    const news = await fetchNews(`${code}.${quote.market === "tse" ? "TW" : "TWO"}`);
    // 有新聞才加入
    if (news.length > 0) {
      // 新聞標題
      lines.push("\n【近期相關新聞標題】");
      // 取最新 10 則，附上發布日期
      for (const n of news.slice(0, 10)) lines.push(`- ${n.publishedAt?.slice(0, 10) ?? ""} ${n.title}`);
    }
  } catch {
    // 新聞抓不到就略過
  }

  // 回傳股票名稱與整理好的文字
  return { name: quote.name, text: lines.join("\n") };
}

// POST /api/analyze：body 為 { "code": "2330", "model": "gpt-5-mini" }，標頭 x-openai-key 帶使用者自己的 OpenAI API key
export async function POST(request: Request) {
  // 從標頭取出使用者的 API key（BYOK：伺服器不保存、不記錄）
  const apiKey = request.headers.get("x-openai-key")?.trim() ?? "";
  // 沒帶 key 就回傳 401
  if (!apiKey) {
    // 提示使用者到設定輸入
    return Response.json({ error: "請先在設定中輸入你的 OpenAI API key" }, { status: 401 });
  }
  // 宣告要接收的 body 變數
  let body: { code?: unknown; model?: unknown };
  // 用 try 解析 JSON，格式錯誤時回傳 400
  try {
    // 解析請求的 JSON
    body = await request.json();
  } catch {
    // 不是合法 JSON 就回傳 400 錯誤
    return Response.json({ error: "請求格式錯誤，需要 JSON" }, { status: 400 });
  }
  // 取出股票代號，去空白並轉大寫
  const code = String(body?.code ?? "").trim().toUpperCase();
  // 檢查代號格式
  if (!isValidCode(code)) {
    // 格式不對就回傳 400 錯誤
    return Response.json({ error: "股票代號格式錯誤" }, { status: 400 });
  }
  // 取出模型名稱，沒給就用預設
  const model = String(body?.model ?? "").trim() || DEFAULT_MODEL;
  // 模型名稱只允許英數與 . - _ :，避免奇怪的輸入
  if (!/^[\w.:-]{1,64}$/.test(model)) {
    // 不合法就回傳 400 錯誤
    return Response.json({ error: "模型名稱格式錯誤" }, { status: 400 });
  }

  // 宣告股票資訊變數
  let context: { name: string; text: string } | null;
  // 用 try 包住資料收集
  try {
    // 收集這檔股票目前的資訊
    context = await buildStockContext(code);
  } catch (err) {
    // 在伺服器端印出錯誤，方便除錯
    console.error(err);
    // 回傳 502，表示上游資料來源有問題
    return Response.json({ error: "無法取得股票資料，請稍後再試" }, { status: 502 });
  }
  // 查不到這檔股票
  if (!context) {
    // 回傳 404 錯誤
    return Response.json({ error: `找不到股票 ${code}` }, { status: 404 });
  }

  // 宣告 OpenAI 回應變數
  let res: Response;
  // 用 try 包住 OpenAI 呼叫（網路錯誤、逾時）
  try {
    // 呼叫 OpenAI Chat Completions
    res = await fetch(OPENAI_URL, {
      // 使用 POST
      method: "POST",
      // 設定標頭
      headers: {
        // 使用者自己的 key，以 Bearer 方式帶入
        Authorization: `Bearer ${apiKey}`,
        // 內容是 JSON
        "Content-Type": "application/json",
      },
      // 設定逾時，時間到自動中斷
      signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
      // 請求內容
      body: JSON.stringify({
        // 模型
        model,
        // 對話內容
        messages: [
          // 系統指示
          { role: "system", content: SYSTEM_PROMPT },
          // 使用者訊息：股票資料
          { role: "user", content: `以下是這檔股票目前的資料，請判斷偏利多、利空或中性並說明原因：\n\n${context.text}` },
        ],
        // 要求照 JSON Schema 回答
        response_format: {
          // 使用 JSON Schema 模式
          type: "json_schema",
          // Schema 設定
          json_schema: { name: "stock_analysis", strict: true, schema: RESULT_SCHEMA },
        },
      }),
    });
  } catch (err) {
    // 逾時的錯誤名稱是 TimeoutError
    const timedOut = (err as Error).name === "TimeoutError";
    // 回傳 504（逾時）或 502（連不上）
    return Response.json(
      // 錯誤訊息
      { error: timedOut ? "OpenAI 回應逾時，請再試一次" : "無法連線到 OpenAI" },
      // 狀態碼
      { status: timedOut ? 504 : 502 },
    );
  }

  // 解析 OpenAI 的回應（失敗時給空物件）
  const json = await res.json().catch(() => ({}));
  // OpenAI 回傳錯誤
  if (!res.ok) {
    // key 無效
    if (res.status === 401) return Response.json({ error: "OpenAI API key 無效，請到設定重新輸入" }, { status: 401 });
    // 次數或額度用完
    if (res.status === 429) return Response.json({ error: "OpenAI 額度不足或請求太頻繁，請稍後再試" }, { status: 429 });
    // 其他錯誤：帶上 OpenAI 的錯誤訊息（例如模型不存在）
    return Response.json({ error: `OpenAI 錯誤：${json?.error?.message ?? res.status}` }, { status: 502 });
  }

  // 取出第一個回答
  const message = json?.choices?.[0]?.message;
  // 模型拒絕回答
  if (message?.refusal) {
    // 回傳 502 並附上拒絕原因
    return Response.json({ error: `AI 拒絕回答：${message.refusal}` }, { status: 502 });
  }
  // 用 try 解析 AI 回傳的 JSON 文字
  try {
    // 把文字轉成物件
    const result = JSON.parse(message?.content ?? "");
    // 回傳分析結果
    return Response.json({
      // 股票代號
      code,
      // 股票名稱
      name: context.name,
      // 使用的模型
      model,
      // 分析時間
      analyzedAt: new Date().toISOString(),
      // AI 判斷結果
      ...result,
    });
  } catch {
    // 格式不對就回傳 502
    return Response.json({ error: "AI 回傳格式錯誤，請再試一次" }, { status: 502 });
  }
}
