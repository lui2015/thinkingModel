import { NextResponse } from "next/server";
import { readLearnState, writeLearnState } from "@/lib/cos-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PEOPLE = 200;
const MAX_STATE_SIZE = 2 * 1024 * 1024;

export async function GET() {
  try {
    const people = await readLearnState();
    return NextResponse.json({ ok: true, people });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const people = (body as { people?: unknown })?.people;
    if (!Array.isArray(people)) {
      return NextResponse.json({ ok: false, error: "people must be an array" }, { status: 400 });
    }
    if (people.length > MAX_PEOPLE) {
      return NextResponse.json({ ok: false, error: `too many people (max ${MAX_PEOPLE})` }, { status: 400 });
    }
    const serialized = JSON.stringify(people);
    if (serialized.length > MAX_STATE_SIZE) {
      return NextResponse.json({ ok: false, error: "state is too large" }, { status: 413 });
    }
    await writeLearnState(people);
    return NextResponse.json({ ok: true, count: people.length });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
