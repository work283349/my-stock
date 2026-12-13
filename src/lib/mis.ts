// 證交所 MIS 即時報價的網址（上市、上櫃都用這一支，可一次查多檔）
const MIS_URL = "https://mis.twse.com.tw/stock/api/getStockInfo.jsp";

// 記住每檔股票屬於上市（tse）或上櫃（otc），下次查詢就不用再猜
const marketOf = new Map<string, "tse" | "otc">();

// MIS 回傳的單檔股票資料（欄位名稱很短，只列出會用到的）
type MisStock = {
  // 股票代號（查無資料時為空字串）
  c: string;
  // 股票名稱
  n: string;
  // 市場別：tse 上市、otc 上櫃
  ex: "tse" | "otc";
  // 資料日期 YYYYMMDD
  d: string;
  // 最後成交時間 HH:mm:ss
  t: string;
  // 最近成交價，尚無成交時為 "-"
  z: string;
  // 試撮或最後揭示價（z 為 "-" 時的備用）
  pz?: string;
  // 昨日收盤價
  y: string;
  // 開盤價
  o: string;
  // 最高價
  h: string;
  // 最低價
  l: string;
  // 累積成交量（張）
  v: string;
  // 漲停價
  u: string;
  // 跌停價
  w: string;
  // 五檔委賣價，用底線分隔
  a: string;
  // 五檔委賣量，用底線分隔
  f: string;
  // 五檔委買價，用底線分隔
  b: string;
  // 五檔委買量，用底線分隔
  g: string;
  // 資料時間戳（毫秒）
  tlong: string;
};

// 把 MIS 的字串轉成數字，"-"、空字串或無效值回傳 null
function num(value: string | undefined): number | null {
  // 沒有值或是 "-" 就回傳 null
  if (!value || value === "-") return null;
  // 轉成數字
  const n = Number(value);
  // 無效數字回傳 null，否則回傳數字
  return Number.isNaN(n) ? null : n;
}

// 把五檔的「價格字串」與「數量字串」組合成陣列
function levels(prices = "", volumes = "") {
  // 用底線切開價格並去掉空的部分
  const p = prices.split("_").filter(Boolean);
  // 用底線切開數量並去掉空的部分
  const v = volumes.split("_").filter(Boolean);
  // 逐檔組成 { price, volume } 物件
  return p.map((price, i) => ({ price: num(price), volume: num(v[i]) }));
}

// 一次向 MIS 查詢多檔股票（每檔指定市場別），回傳有資料的股票
async function queryMis(items: { code: string; market: "tse" | "otc" }[]): Promise<MisStock[]> {
  // 沒有要查的就直接回傳空陣列
  if (items.length === 0) return [];
  // 組合 ex_ch 參數，多檔用 | 串接，例如 tse_2330.tw|otc_6488.tw
  const exCh = items.map((i) => `${i.market}_${i.code}.tw`).join("|");
  // 組合查詢參數
  const params = new URLSearchParams({ ex_ch: exCh, json: "1", delay: "0" });
  // 呼叫 MIS，不使用 fetch 快取（即時資料要每次重抓）
  const res = await fetch(`${MIS_URL}?${params}`, { cache: "no-store" });
  // HTTP 失敗就丟出錯誤
  if (!res.ok) throw new Error(`MIS 回應錯誤：${res.status}`);
  // MIS 回傳的 JSON 前面會有空白行，先讀成文字再去空白後解析
  const json = JSON.parse((await res.text()).trim()) as { msgArray?: MisStock[] };
  // 市場別不對時 MIS 會回代號為空的空殼資料，要過濾掉
  return (json.msgArray ?? []).filter((s) => s.c);
}

// 把 MIS 的原始資料整理成前端好用的格式
function toQuote(s: MisStock) {
  // 最近成交價：優先用 z，沒有就用 pz
  const price = num(s.z) ?? num(s.pz);
  // 昨日收盤價
  const prevClose = num(s.y);
  // 漲跌：兩者都有值才計算
  const change = price !== null && prevClose !== null ? price - prevClose : null;
  // 回傳整理後的物件
  return {
    // 股票代號
    code: s.c,
    // 股票名稱
    name: s.n,
    // 市場別：tse 上市、otc 上櫃
    market: s.ex,
    // 資料日期，轉成 YYYY-MM-DD
    date: `${s.d.slice(0, 4)}-${s.d.slice(4, 6)}-${s.d.slice(6, 8)}`,
    // 最後成交時間
    time: s.t,
    // 資料時間戳（毫秒）
    timestamp: num(s.tlong),
    // 最近成交價
    price,
    // 昨日收盤價
    prevClose,
    // 漲跌
    change,
    // 漲跌幅（%），昨收為 0 或缺值時為 null
    changePercent: change !== null && prevClose ? (change / prevClose) * 100 : null,
    // 開盤價
    open: num(s.o),
    // 最高價
    high: num(s.h),
    // 最低價
    low: num(s.l),
    // 累積成交量（張）
    volume: num(s.v),
    // 漲停價
    limitUp: num(s.u),
    // 跌停價
    limitDown: num(s.w),
    // 五檔委賣（價格由低到高）
    asks: levels(s.a, s.f),
    // 五檔委買（價格由高到低）
    bids: levels(s.b, s.g),
  };
}

// 整理後單檔報價的型別
export type Quote = ReturnType<typeof toQuote>;

// 查詢多檔股票的即時報價，自動判斷上市或上櫃
export async function getQuotes(codes: string[]): Promise<{ quotes: Quote[]; notFound: string[] }> {
  // 第一次查詢：已知市場別的用已知的，未知的先當上市查
  const first = await queryMis(codes.map((code) => ({ code, market: marketOf.get(code) ?? "tse" })));
  // 用代號建立查詢結果對照表
  const found = new Map(first.map((s) => [s.c, s]));
  // 找出第一次沒查到的代號
  const missing = codes.filter((c) => !found.has(c));
  // 第二次查詢：沒查到的改用另一個市場別再查一次
  const second = await queryMis(
    // 原本當上市查的改查上櫃，反之亦然
    missing.map((code) => ({ code, market: marketOf.get(code) === "otc" ? "tse" : "otc" })),
  );
  // 把第二次查到的加進對照表
  for (const s of second) found.set(s.c, s);
  // 記住每檔股票的市場別，下次直接用
  for (const s of found.values()) marketOf.set(s.c, s.ex);
  // 回傳依請求順序排列的報價，以及兩個市場都查不到的代號
  return {
    // 有查到的報價
    quotes: codes.filter((c) => found.has(c)).map((c) => toQuote(found.get(c)!)),
    // 查不到的代號
    notFound: codes.filter((c) => !found.has(c)),
  };
}
