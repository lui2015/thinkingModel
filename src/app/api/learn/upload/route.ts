import { NextResponse } from "next/server";
import { uploadLearnFile, type LearnUploadKind } from "@/lib/cos-store";
import { withScrollNotifier } from "@/lib/scroll-notifier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_AVATAR = 8 * 1024 * 1024;
const MAX_HTML = 1024 * 1024;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const kind = form.get("kind");
    const file = form.get("file");

    if (kind !== "avatar" && kind !== "html") {
      return NextResponse.json({ ok: false, error: "invalid kind" }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "file is required" }, { status: 400 });
    }

    const limit = kind === "avatar" ? MAX_AVATAR : MAX_HTML;
    if (file.size > limit) {
      return NextResponse.json({ ok: false, error: "file is too large" }, { status: 413 });
    }
    if (kind === "avatar" && !file.type.startsWith("image/")) {
      return NextResponse.json({ ok: false, error: "avatar must be an image" }, { status: 400 });
    }
    if (kind === "html" && !/\.html?$/i.test(file.name) && file.type !== "text/html") {
      return NextResponse.json({ ok: false, error: "html file is required" }, { status: 400 });
    }

    const raw = Buffer.from(await file.arrayBuffer());
    const data = kind === "html" ? Buffer.from(withScrollNotifier(raw.toString("utf8")), "utf8") : raw;
    const contentType = kind === "avatar" ? "image/webp" : "text/html; charset=utf-8";
    const result = await uploadLearnFile(kind as LearnUploadKind, data, contentType);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
