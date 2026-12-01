import type { Metadata } from "next";
import CognitionCardsClient from "@/components/CognitionCardsClient";
import { categories, models } from "@/lib/models-data";
import { getModelStory } from "@/lib/model-stories";
import { insightPalettes, splitTitle, type InsightCard } from "@/lib/insight-cards";

export const metadata: Metadata = {
  title: "认知卡片",
  description: "把思维模型翻成一张张可随手刷的洞察卡，支持上传自己的内容生成卡片",
};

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

/** 服务端把 191 个模型转成「认知卡片」；只把精简后的卡片传给客户端 */
function buildCards(): InsightCard[] {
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

export default function CardsPage() {
  const cards = buildCards();
  const categoryOptions = categories.map((c) => ({
    id: c.id,
    name: c.name,
    icon: c.icon,
  }));

  return <CognitionCardsClient cards={cards} categories={categoryOptions} />;
}
