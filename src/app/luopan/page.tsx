import type { Metadata } from "next";
import Link from "next/link";
import {
  getLuopanTopics,
  getLuopanYears,
  listLuopanQuotes,
  luopanMeta,
  type LuopanQuote,
} from "@/lib/luopan-quotes";

export const metadata: Metadata = {
  title: "罗胖思考 · 全部金句",
  description: "按年份、主题与关键词浏览 2012–2022 罗胖 60 秒语音记录中的 1565 条金句原文。",
};

type SearchParams = Record<string, string | string[] | undefined>;

interface Filters {
  year: number | null;
  topic: string;
  q: string;
  page: number;
}

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** 用相对路径拼接查询串，交给 next/link 自动补上 basePath */
function buildHref({ year, topic, q, page }: Filters): string {
  const params = new URLSearchParams();
  if (year !== null) params.set("year", String(year));
  if (topic) params.set("topic", topic);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/luopan?${search}` : "/luopan";
}

function QuoteItem({ quote }: { quote: LuopanQuote }) {
  return (
    <article className="rounded-2xl border border-border bg-card p-5 sm:p-6 transition-shadow hover:shadow-lg">
      <div className="flex items-center justify-between gap-3 text-xs text-text-light tabular-nums">
        <span>第 {quote.no} / {luopanMeta.count} 条 · {quote.dateLabel}</span>
        <span>{quote.chars} 字</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span
          className="rounded-full px-2.5 py-1 font-medium text-text"
          style={{ backgroundColor: "rgba(240,160,40,0.16)", boxShadow: "inset 0 0 0 1px rgba(240,160,40,0.38)" }}
        >
          # {quote.topic}
        </span>
        <span className="rounded-full bg-surface-alt px-2.5 py-1 text-text-secondary ring-1 ring-border">
          {quote.year} 年 · 60″
        </span>
      </div>
      <h2 className="mt-4 text-lg font-bold leading-snug text-text">{quote.title}</h2>
      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text-secondary">{quote.text}</p>
      <div className="mt-4 rounded-xl bg-surface-alt p-3 ring-1 ring-border/60">
        <div className="text-[11px] font-semibold uppercase tracking-[0.15em] text-text-light">一句话看点</div>
        <p className="mt-1.5 text-sm leading-relaxed text-text">{quote.highlight}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {quote.tags.slice(0, 3).map((tag) => (
          <span key={tag} className="text-xs text-text-light">#{tag}</span>
        ))}
      </div>
    </article>
  );
}

function Pagination({ filters, page, pageCount }: { filters: Filters; page: number; pageCount: number }) {
  if (pageCount <= 1) return null;
  const start = Math.max(1, Math.min(page - 2, pageCount - 4));
  const end = Math.min(pageCount, Math.max(5, page + 2));
  const pages = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  const href = (target: number) => buildHref({ ...filters, page: target });
  const cell = "inline-flex min-w-9 items-center justify-center rounded-lg px-3 py-2 text-sm font-medium transition-colors";
  const idle = `${cell} border border-border bg-card text-text-secondary hover:text-primary hover:border-primary/40`;
  const off = `${cell} border border-border bg-card text-text-light opacity-50`;

  return (
    <nav aria-label="金句分页" className="mt-10 flex flex-wrap items-center justify-center gap-2">
      {page > 1 ? (
        <Link href={href(page - 1)} className={idle} aria-label="上一页">‹ 上一页</Link>
      ) : (
        <span className={off}>‹ 上一页</span>
      )}

      {start > 1 && <Link href={href(1)} className={idle} aria-label="第 1 页">1</Link>}
      {start > 2 && <span className="px-1 text-text-light">…</span>}

      {pages.map((item) => (
        <Link
          key={item}
          href={href(item)}
          aria-label={`第 ${item} 页`}
          aria-current={item === page ? "page" : undefined}
          className={`${cell} ${item === page ? "bg-primary text-white" : "border border-border bg-card text-text-secondary hover:text-primary hover:border-primary/40"}`}
        >
          {item}
        </Link>
      ))}

      {end < pageCount - 1 && <span className="px-1 text-text-light">…</span>}
      {end < pageCount && <Link href={href(pageCount)} className={idle} aria-label={`第 ${pageCount} 页`}>{pageCount}</Link>}

      {page < pageCount ? (
        <Link href={href(page + 1)} className={idle} aria-label="下一页">下一页 ›</Link>
      ) : (
        <span className={off}>下一页 ›</span>
      )}
    </nav>
  );
}

export default async function LuopanArchivePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const topics = getLuopanTopics();
  const years = getLuopanYears();

  const yearRaw = Number.parseInt(firstValue(params.year), 10);
  const year = years.some((item) => item.value === String(yearRaw)) ? yearRaw : null;
  const topicRaw = firstValue(params.topic).trim();
  const topic = topics.some((item) => item.value === topicRaw) ? topicRaw : "";
  const q = firstValue(params.q).trim().slice(0, 80);
  const pageRaw = Number.parseInt(firstValue(params.page), 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;

  const result = listLuopanQuotes({ year, topic, q, page });
  const filters: Filters = { year, topic, q, page: result.page };
  const hasFilters = year !== null || topic !== "" || q !== "";
  const chip = "inline-flex items-center gap-1 rounded-full bg-surface-alt px-3 py-1 text-xs text-text-secondary ring-1 ring-border hover:text-primary transition-colors";
  const field = "w-full rounded-xl border border-border bg-surface-solid px-3 py-2.5 text-sm text-text placeholder:text-text-light focus:outline-none focus:ring-2 focus:ring-primary/40";

  return (
    <div className="min-h-screen">
      <section
        className="relative overflow-hidden text-white"
        style={{ background: "linear-gradient(135deg, #F0A028 0%, #C2591A 48%, #6B2C14 100%)" }}
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full opacity-20 blur-2xl" style={{ background: "radial-gradient(circle, #fff 0%, transparent 70%)" }} />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-white/80 hover:text-white transition-colors">
            ← 返回首页
          </Link>
          <div className="mt-6 flex items-center gap-3">
            <span className="text-3xl sm:text-4xl">🎙️</span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">罗胖思考 · 全部金句</h1>
          </div>
          <p className="mt-3 max-w-2xl text-sm sm:text-base leading-relaxed text-white/85">
            2012–2022 罗胖 60 秒语音记录，金句原文未改写，正文与年月取自原表。
          </p>
          <div className="mt-6 flex flex-wrap gap-2 text-xs sm:text-sm">
            <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20 tabular-nums">{luopanMeta.count} 条金句</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20 tabular-nums">{luopanMeta.totalChars} 字</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20 tabular-nums">{years.length} 个年份</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20 tabular-nums">{topics.length} 个主题</span>
          </div>
        </div>
      </section>

      {/* 相对 action 保留 basePath；GET 提交时浏览器会用表单字段替换原有查询串，页码自动回到第 1 页 */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6">
        <form action="?" method="get" className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-lg">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_auto] sm:items-end">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-text-secondary">关键词</span>
              <input type="search" name="q" defaultValue={q} placeholder="搜索原文 / 标题 / 标签" className={field} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-text-secondary">年份</span>
              <select name="year" defaultValue={String(year ?? "")} className={field}>
                <option value="">全部年份</option>
                {years.map((item) => (
                  <option key={item.value} value={item.value}>{item.value} 年（{item.count}）</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-text-secondary">主题</span>
              <select name="topic" defaultValue={topic} className={field}>
                <option value="">全部主题</option>
                {topics.map((item) => (
                  <option key={item.value} value={item.value}>{item.value}（{item.count}）</option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <button type="submit" className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity">
                筛选
              </button>
              <Link href="/luopan" className="rounded-xl border border-border px-4 py-2.5 text-sm text-text-secondary hover:text-primary transition-colors">
                重置
              </Link>
            </div>
          </div>
        </form>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-text">全部金句</h2>
            <p className="mt-1 text-sm text-text-secondary tabular-nums">
              共 {result.total} 条 · 当前显示第 {result.from}–{result.to} 条 · 第 {result.page} / {result.pageCount} 页
            </p>
          </div>
          {hasFilters && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-text-light">已筛选</span>
              {year !== null && (
                <Link href={buildHref({ ...filters, year: null, page: 1 })} className={chip}>{year} 年 ×</Link>
              )}
              {topic && (
                <Link href={buildHref({ ...filters, topic: "", page: 1 })} className={chip}>{topic} ×</Link>
              )}
              {q && (
                <Link href={buildHref({ ...filters, q: "", page: 1 })} className={chip}>“{q}” ×</Link>
              )}
              <Link href="/luopan" className="text-text-light hover:text-primary transition-colors">清除全部</Link>
            </div>
          )}
        </div>

        {result.quotes.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {result.quotes.map((quote) => <QuoteItem key={quote.id} quote={quote} />)}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-card py-16 text-center">
            <div className="text-4xl">🔍</div>
            <p className="mt-4 text-text font-semibold">没有找到符合条件的金句</p>
            <p className="mt-1 text-sm text-text-secondary">换个关键词，或清除筛选条件再试试。</p>
            <Link href="/luopan" className="mt-5 inline-flex rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity">
              查看全部 {luopanMeta.count} 条
            </Link>
          </div>
        )}

        <Pagination filters={filters} page={result.page} pageCount={result.pageCount} />

        <p className="mt-10 text-center text-xs text-text-light">
          金句原文 · 未改写 · 摘自 2012–2022 罗胖 60 秒语音记录 · {luopanMeta.sheet}
        </p>
      </section>
    </div>
  );
}
