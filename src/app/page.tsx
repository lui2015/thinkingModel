import Link from "next/link";
import ModelCard from "@/components/ModelCard";
import DailyModelCard from "@/components/DailyModelCard";
import CognitionCardsClient from "@/components/CognitionCardsClient";
import LuopanThoughtCard from "@/components/LuopanThoughtCard";
import {
  categories,
  models,
  getFeaturedModels,
  getDailyModel,
  getLatestModels,
} from "@/lib/models-data";
import { getLuopanFallbackPool, luopanMeta } from "@/lib/luopan-quotes";
import { buildInsightCards, getInsightCategories } from "@/lib/cognition-cards-data";

/** 今日金句按 UTC 日期变化，每小时重新生成一次静态页 */
export const revalidate = 3600;

export default function HomePage() {
  const featured = getFeaturedModels();
  const daily = getDailyModel();
  const latest = getLatestModels(6);
  const luopanPool = getLuopanFallbackPool(24);
  const insightCards = buildInsightCards();
  const insightCategories = getInsightCategories();
  const initialQuotes = luopanPool.slice(0, 6);
  const fallbackPool = luopanPool.slice(6);
  const nowUtc = new Date();
  const dailyDateLabel = `${nowUtc.getUTCFullYear()}.${String(nowUtc.getUTCMonth() + 1).padStart(2, "0")}.${String(nowUtc.getUTCDate()).padStart(2, "0")}`;

  return (
    <div className="min-h-screen">
      <h1 className="sr-only">思维模型库首页 · 每日一模型、认知卡片与罗胖思考</h1>

      {/* Daily Model */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        <DailyModelCard initialModel={daily} models={models} dateLabel={dailyDateLabel} />
      </section>

      {/* 认知卡片 · 每日一模型下方 */}
      <div className="pt-6 sm:pt-8">
        <CognitionCardsClient cards={insightCards} categories={insightCategories} embedded wide />
      </div>

      {/* 罗胖思考 · 60 秒 · 多张卡组 */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <LuopanThoughtCard initialQuotes={initialQuotes} fallbackPool={fallbackPool} meta={luopanMeta} />
      </section>

      {/* Category Navigation */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-text">探索分类</h2>
          <p className="text-text-secondary mt-2">10 大维度，覆盖决策、认知、系统、沟通等核心能力</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/models?category=${cat.id}`}
              className="group flex flex-col items-center gap-2 p-4 sm:p-5 rounded-2xl border border-border bg-card hover:border-transparent hover:shadow-lg transition-all"
              style={{ "--cat-color": cat.color } as React.CSSProperties}
            >
              <span className="text-3xl group-hover:scale-110 transition-transform">{cat.icon}</span>
              <span className="text-sm font-semibold text-text group-hover:text-[var(--cat-color)] transition-colors">{cat.name}</span>
              <span className="text-xs text-text-light hidden sm:block text-center">{cat.description}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Models */}
      <section className="bg-surface-solid py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-text">精选推荐</h2>
              <p className="text-text-secondary mt-1">最有价值的思维模型，优先掌握</p>
            </div>
            <Link href="/models" className="text-sm font-medium text-primary hover:text-primary-dark transition-colors flex items-center gap-1">
              查看全部
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {featured.map((model) => (
              <ModelCard key={model.id} model={model} />
            ))}
          </div>
        </div>
      </section>

      {/* Latest Updates */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="flex items-center justify-between mb-10">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-text">最近更新</h2>
            <p className="text-text-secondary mt-1">持续收录优质思维模型</p>
          </div>
          <Link href="/models" className="text-sm font-medium text-primary hover:text-primary-dark transition-colors flex items-center gap-1">
            查看全部
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {latest.map((model) => (
            <ModelCard key={model.id} model={model} />
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-gradient-to-r from-primary to-primary-dark py-16 sm:py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">开始构建你的思维模型体系</h2>
          <p className="mt-4 text-white/70 text-lg">查理·芒格说：你必须知道重要学科的重要理论，并经常使用它们。</p>
          <Link
            href="/models"
            className="mt-8 inline-flex items-center gap-2 bg-surface-solid text-primary font-semibold px-8 py-3.5 rounded-xl hover:shadow-lg transition-all hover:-translate-y-0.5"
          >
            浏览所有模型
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </Link>
        </div>
      </section>
    </div>
  );
}
