import type { Metadata } from "next";
import CognitionCardsClient from "@/components/CognitionCardsClient";
import { buildInsightCards, getInsightCategories } from "@/lib/cognition-cards-data";

export const metadata: Metadata = {
  title: "认知卡片",
  description: "把思维模型翻成一张张可随手刷的洞察卡，支持上传自己的内容生成卡片",
};

export default function CardsPage() {
  return <CognitionCardsClient cards={buildInsightCards()} categories={getInsightCategories()} />;
}
