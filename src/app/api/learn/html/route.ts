import { NextResponse } from "next/server";
import { LEARN_HTML_PREFIX, LEARN_PUBLIC_ORIGIN, readLearnHtml } from "@/lib/cos-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function badRequest(message: string) {
  return NextResponse.json({ ok: false, error: message }, { status: 400 });
}

export async function GET(request: Request) {
  try {
    const raw = new URL(request.url).searchParams.get("url");
    if (!raw) return badRequest("url is required");

    const parsed = new URL(raw);
    if (parsed.origin !== LEARN_PUBLIC_ORIGIN || !parsed.pathname.startsWith(`/${LEARN_HTML_PREFIX}`)) {
      return badRequest("invalid html url");
    }

    const key = decodeURIComponent(parsed.pathname.slice(1));
    if (!key.startsWith(LEARN_HTML_PREFIX) || key.includes("..")) {
      return badRequest("invalid html url");
    }

    const html = await readLearnHtml(key);
    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": "inline",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
