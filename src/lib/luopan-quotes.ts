import dataset from "./luopan-quotes.json";

export interface LuopanQuote {
  id: string;
  no: number;
  yearMonth: string;
  year: number;
  month: number;
  dateLabel: string;
  text: string;
  chars: number;
  paragraphs: number;
  title: string;
  topic: string;
  tags: string[];
  highlight: string;
}

export interface LuopanMeta {
  source: string;
  sheet: string;
  note: string;
  count: number;
  totalChars: number;
  years: number[];
}

interface LuopanDataset extends LuopanMeta {
  quotes: LuopanQuote[];
}

/** 1,565 条原文只留在服务端：页面与接口按需读取，不进入客户端 bundle */
const data = dataset as unknown as LuopanDataset;

export const luopanMeta: LuopanMeta = {
  source: data.source,
  sheet: data.sheet,
  note: data.note,
  count: data.count,
  totalChars: data.totalChars,
  years: data.years,
};

/** 按 UTC 日期确定性选出「今日金句」，保证 SSR 与 hydration 一致 */
export function getDailyLuopanQuote(now: Date = new Date()): LuopanQuote {
  const day = Math.floor(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86_400_000
  );
  return data.quotes[((day % data.quotes.length) + data.quotes.length) % data.quotes.length];
}

/** 从全部金句里随机取一条，尽量不与当前重复 */
export function getRandomLuopanQuote(excludeId?: string): LuopanQuote {
  if (data.quotes.length === 1) return data.quotes[0];
  let next = data.quotes[Math.floor(Math.random() * data.quotes.length)];
  while (excludeId && next.id === excludeId) {
    next = data.quotes[Math.floor(Math.random() * data.quotes.length)];
  }
  return next;
}

/** 首页卡组批量取数：互不重复，并避开当前已展示的卡片 */
export function getRandomLuopanQuotes(count: number, excludeIds: string[] = []): LuopanQuote[] {
  const size = Math.max(1, Math.min(12, Math.floor(count) || 1));
  const excluded = new Set(excludeIds);
  const pool = data.quotes.filter((quote) => !excluded.has(quote.id));
  const limit = Math.min(size, pool.length);
  for (let i = 0; i < limit; i += 1) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, limit);
}

/** 接口不可用时，首屏仍可在这个跨年份的小池子里换卡 */
export function getLuopanFallbackPool(size = 8): LuopanQuote[] {
  const total = data.quotes.length;
  if (!total) return [];
  const count = Math.min(size, total);
  const step = Math.max(1, Math.floor(total / count));
  const start = getDailyLuopanQuote().no - 1;
  return Array.from({ length: count }, (_, i) => data.quotes[(start + i * step) % total]);
}

export const LUOPAN_PAGE_SIZE = 20;

export interface LuopanFilterCount {
  value: string;
  count: number;
}

function countBy(key: (quote: LuopanQuote) => string): LuopanFilterCount[] {
  const counts = new Map<string, number>();
  for (const quote of data.quotes) {
    const value = key(quote);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "zh"));
}

/** 「查看全部」页的筛选项，按条数从多到少排列 */
export function getLuopanTopics(): LuopanFilterCount[] {
  return countBy((quote) => quote.topic);
}

export function getLuopanYears(): LuopanFilterCount[] {
  return [...countBy((quote) => String(quote.year))].sort((a, b) => b.value.localeCompare(a.value));
}

export interface LuopanQuery {
  year?: number | null;
  topic?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface LuopanQuotePage {
  quotes: LuopanQuote[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  from: number;
  to: number;
}

/** 全部原文留在服务端，按条件筛出当前页的若干条 */
export function listLuopanQuotes(query: LuopanQuery = {}): LuopanQuotePage {
  const pageSize = Math.max(1, Math.min(50, Math.floor(query.pageSize ?? LUOPAN_PAGE_SIZE)));
  const year = query.year ?? null;
  const topic = query.topic?.trim() ?? "";
  const keyword = query.q?.trim().toLowerCase().slice(0, 80) ?? "";

  const matched = data.quotes.filter((quote) => {
    if (year !== null && quote.year !== year) return false;
    if (topic && quote.topic !== topic) return false;
    if (keyword) {
      const searchable = `${quote.text} ${quote.title} ${quote.highlight} ${quote.topic} ${quote.tags.join(" ")} ${quote.yearMonth} ${quote.no}`;
      if (!searchable.toLowerCase().includes(keyword)) return false;
    }
    return true;
  });

  const total = matched.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const requested = Math.floor(query.page ?? 1);
  const page = Math.min(Math.max(Number.isFinite(requested) ? requested : 1, 1), pageCount);
  const start = (page - 1) * pageSize;
  return {
    quotes: matched.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    pageCount,
    from: total ? start + 1 : 0,
    to: Math.min(start + pageSize, total),
  };
}
