// Yahoo 股市個股新聞：抓取 RSS 並解析（新聞 API 與 AI 分析 API 共用）
// 匯入快取存活時間設定函式（Cache Components 模式下用它取代 revalidate）
import { cacheLife } from "next/cache";

// Yahoo 股市個股新聞 RSS 的網址
const YAHOO_RSS_URL = "https://tw.stock.yahoo.com/rss";

// 整理後的單則新聞格式
export type NewsItem = {
  // 標題
  title: string;
  // 新聞連結
  link: string;
  // 發布時間（ISO 格式），解析失敗時為 null
  publishedAt: string | null;
  // 摘要（純文字）
  summary: string;
};

// 把 XML 的特殊字元還原成一般文字
function decodeEntities(text: string): string {
  // 依序把常見的 XML 實體換回原本的字元
  return text
    // &lt; 換回 <
    .replace(/&lt;/g, "<")
    // &gt; 換回 >
    .replace(/&gt;/g, ">")
    // &quot; 換回 "
    .replace(/&quot;/g, '"')
    // &#39; 與 &apos; 換回 '
    .replace(/&#39;|&apos;/g, "'")
    // 十進位數字實體（例如 &#12288;）換回對應字元
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    // &amp; 最後才換，避免重複還原
    .replace(/&amp;/g, "&");
}

// 從一段 <item> 的 XML 中取出指定標籤的文字內容
function getTag(xml: string, tag: string): string {
  // 用正規表示式找出 <tag>…</tag> 之間的內容
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  // 找不到就回傳空字串
  if (!match) return "";
  // 取出內容並去掉 CDATA 包裝
  const raw = match[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
  // 還原特殊字元、移除 HTML 標籤並去掉前後空白
  return decodeEntities(raw).replace(/<[^>]+>/g, "").trim();
}

// 向 Yahoo 抓取個股新聞 RSS 並解析成陣列，結果快取起來
export async function fetchNews(symbol: string): Promise<NewsItem[]> {
  // 標記這個函式的回傳結果要被快取（以 symbol 當快取鍵）
  "use cache";
  // 快取存活時間設為「分鐘」等級（新聞更新頻繁，但不需要每次重抓）
  cacheLife("minutes");
  // 呼叫 Yahoo RSS，帶上一般瀏覽器的 User-Agent 避免被拒絕
  const res = await fetch(`${YAHOO_RSS_URL}?s=${encodeURIComponent(symbol)}`, {
    // 設定請求標頭
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  // HTTP 失敗就丟出錯誤
  if (!res.ok) throw new Error(`Yahoo RSS 回應錯誤：${res.status}`);
  // 讀取 XML 文字
  const xml = await res.text();
  // 找出所有 <item>…</item> 區塊
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  // 逐則解析
  return items.map((item) => {
    // 取出發布時間字串
    const pubDate = getTag(item, "pubDate");
    // 轉成 Date 物件
    const date = new Date(pubDate);
    // 回傳整理後的新聞
    return {
      // 標題
      title: getTag(item, "title"),
      // 連結
      link: getTag(item, "link"),
      // 發布時間，無法解析就給 null
      publishedAt: Number.isNaN(date.getTime()) ? null : date.toISOString(),
      // 摘要
      summary: getTag(item, "description"),
    };
  });
}
