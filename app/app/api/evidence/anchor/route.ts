// Step 2 of an evidence upload: the charity's wallet signed the anchor tx (memo = the file's sha256).
import { NextResponse } from "next/server";
import { anchorEvidence } from "@/lib/evidence";
import { limited } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const rl = limited(req, "evidence", 30, 60);
  if (rl) return rl;
  const { id, signedXdr, ticket } = (await req.json().catch(() => ({}))) as { id?: unknown; signedXdr?: unknown; ticket?: unknown };
  if (typeof id !== "string" || !/^[0-9a-f]{16}$/.test(id)) return NextResponse.json({ error: "Invalid upload id" }, { status: 400 });
  try {
    return NextResponse.json({ evidence: await anchorEvidence(id, signedXdr, ticket) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
