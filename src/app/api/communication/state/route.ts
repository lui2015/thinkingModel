import { NextResponse } from "next/server";
import {
  categoriesFromDocuments,
  normalizeCategories,
  readCommunicationState,
  writeCommunicationState,
} from "@/lib/cos-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_DOCUMENTS = 200;
const MAX_CATEGORIES = 50;
const MAX_CATEGORY_LENGTH = 24;
const MAX_STATE_SIZE = 2 * 1024 * 1024;

export async function GET() {
  try {
    const state = await readCommunicationState();
    return NextResponse.json({ ok: true, documents: state.documents, categories: state.categories });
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
    const data = (body && typeof body === "object" ? body : {}) as {
      documents?: unknown;
      categories?: unknown;
    };
    const documents = data.documents;
    if (!Array.isArray(documents)) {
      return NextResponse.json({ ok: false, error: "documents must be an array" }, { status: 400 });
    }
    if (documents.length > MAX_DOCUMENTS) {
      return NextResponse.json({ ok: false, error: `too many documents (max ${MAX_DOCUMENTS})` }, { status: 400 });
    }

    const supplied = normalizeCategories(data.categories);
    if (supplied.some((name) => name.length > MAX_CATEGORY_LENGTH)) {
      return NextResponse.json({ ok: false, error: `category name too long (max ${MAX_CATEGORY_LENGTH})` }, { status: 400 });
    }
    const categories = [...new Set([...supplied, ...categoriesFromDocuments(documents)])];
    if (categories.length > MAX_CATEGORIES) {
      return NextResponse.json({ ok: false, error: `too many categories (max ${MAX_CATEGORIES})` }, { status: 400 });
    }

    const serialized = JSON.stringify({ documents, categories });
    if (serialized.length > MAX_STATE_SIZE) {
      return NextResponse.json({ ok: false, error: "state is too large" }, { status: 413 });
    }
    await writeCommunicationState(documents, categories);
    return NextResponse.json({ ok: true, count: documents.length, categories });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
