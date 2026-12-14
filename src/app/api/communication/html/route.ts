import { NextResponse } from "next/server";
import {
  COMMUNICATION_HTML_PREFIX,
  LEARN_PUBLIC_ORIGIN,
  deleteCommunicationHtml,
  readCommunicationHtml,
} from "@/lib/cos-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function badRequest(message: string) {
  return NextResponse.json({ ok: false, error: message }, { status: 400 });
}

function parseKey(request: Request): { key: string } | { error: string } {
  const raw = new URL(request.url).searchParams.get("url");
  if (!raw) return { error: "url is required" };
  try {
    const parsed = new URL(raw);
    if (parsed.origin !== LEARN_PUBLIC_ORIGIN || !parsed.pathname.startsWith(`/${COMMUNICATION_HTML_PREFIX}`)) {
      return { error: "invalid html url" };
    }
    const key = decodeURIComponent(parsed.pathname.slice(1));
    if (!key.startsWith(COMMUNICATION_HTML_PREFIX) || key.includes("..")) {
      return { error: "invalid html url" };
    }
    return { key };
  } catch {
    return { error: "invalid html url" };
  }
}

export async function GET(request: Request) {
  const parsed = parseKey(request);
  if ("error" in parsed) return badRequest(parsed.error);
  try {
    const html = await readCommunicationHtml(parsed.key);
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

export async function DELETE(request: Request) {
  const parsed = parseKey(request);
  if ("error" in parsed) return badRequest(parsed.error);
  try {
    await deleteCommunicationHtml(parsed.key);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
