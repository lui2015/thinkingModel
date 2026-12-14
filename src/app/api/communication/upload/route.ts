import { NextResponse } from "next/server";
import { uploadCommunicationHtml } from "@/lib/cos-store";
import { withScrollNotifier } from "@/lib/scroll-notifier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_HTML = 2 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "file is required" }, { status: 400 });
    }
    if (file.size > MAX_HTML) {
      return NextResponse.json({ ok: false, error: "file is too large" }, { status: 413 });
    }
    if (!/\.html?$/i.test(file.name) && file.type !== "text/html") {
      return NextResponse.json({ ok: false, error: "html file is required" }, { status: 400 });
    }

    const raw = Buffer.from(await file.arrayBuffer());
    const data = Buffer.from(withScrollNotifier(raw.toString("utf8")), "utf8");
    const result = await uploadCommunicationHtml(data, "text/html; charset=utf-8");
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
