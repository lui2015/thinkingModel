import { categories, models } from "@/lib/models-data";
import { getModelStory } from "@/lib/model-stories";
import { insightPalettes, splitTitle, type InsightCard } from "@/lib/insight-cards";

const TOPICS: Record<string, string> = {
  decision: "决策",
  cognition: "认知",
  system: "系统",
  communication: "沟通",
  business: "商业",
  learning: "成长",
  probability: "概率",
  efficiency: "效率",
  innovation: "创新",
  game: "博弈",
};

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/** 把模型库内容转换成认知卡片数据，首页和独立页面共用 */
export function buildInsightCards(): InsightCard[] {
  return models.map((model, index) => {
    const story = getModelStory(model.slug, model.story);
    const title = clip(model.memorySentence || model.keyInsight || model.title, 46);
    return {
      id: `builtin-${model.slug}`,
      topic: `关于${TOPICS[model.category] ?? "认知"}`,
      title,
      highlight: splitTitle(title).focus,
      plain: clip(story || model.introduction, 118),
      howto: clip(model.usage.steps[0] ?? model.memorySentence, 82),
      detail: clip(model.keyInsight || model.introduction, 210),
      icon: model.icon,
      source: "思维模型库",
      paletteId: insightPalettes[index % insightPalettes.length].id,
      category: model.category,
      subtitle: model.subtitle,
      scenes: model.usage.scenarios.slice(0, 3),
      steps: model.usage.steps.slice(0, 3),
      pitfalls: model.usage.pitfalls.slice(0, 2),
      modelSlug: model.slug,
      modelTitle: model.title,
      origin: "builtin" as const,
    };
  });
}

export function getInsightCategories() {
  return categories.map((c) => ({ id: c.id, name: c.name, icon: c.icon }));
}
