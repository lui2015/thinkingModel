import { NextResponse } from "next/server";
import { getRandomLuopanQuote, getRandomLuopanQuotes } from "@/lib/luopan-quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 带 count 时给首页卡组批量取数；不带 count 时保持原来的「换一条」单条响应 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const headers = { "Cache-Control": "no-store" };
  const excludeIds = (params.get("exclude") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const count = Number.parseInt(params.get("count") ?? "", 10);

  if (Number.isFinite(count) && count > 1) {
    return NextResponse.json(
      { quotes: getRandomLuopanQuotes(count, excludeIds) },
      { headers }
    );
  }

  return NextResponse.json(
    { quote: getRandomLuopanQuote(excludeIds[0]) },
    { headers }
  );
}
