import { NextResponse } from "next/server";
import { readCommunicationState, writeCommunicationState } from "@/lib/cos-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_DOCUMENTS = 200;
const MAX_STATE_SIZE = 2 * 1024 * 1024;

export async function GET() {
  try {
    const documents = await readCommunicationState();
    return NextResponse.json({ ok: true, documents });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const documents = (body as { documents?: unknown })?.documents;
    if (!Array.isArray(documents)) {
      return NextResponse.json({ ok: false, error: "documents must be an array" }, { status: 400 });
    }
    if (documents.length > MAX_DOCUMENTS) {
      return NextResponse.json({ ok: false, error: `too many documents (max ${MAX_DOCUMENTS})` }, { status: 400 });
    }
    const serialized = JSON.stringify(documents);
    if (serialized.length > MAX_STATE_SIZE) {
      return NextResponse.json({ ok: false, error: "state is too large" }, { status: 413 });
    }
    await writeCommunicationState(documents);
    return NextResponse.json({ ok: true, count: documents.length });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
