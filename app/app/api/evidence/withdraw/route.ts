// The charity withdraws an upload before its milestone is approved: build the record tx for its
// wallet to sign (no signedXdr), then submit the signed one. The upload stays visible as withdrawn.
import { NextResponse } from "next/server";
import { withdraw, withdrawXdr } from "@/lib/evidence";
import { limited } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const rl = limited(req, "evidence", 30, 60);
  if (rl) return rl;
  const b = (await req.json().catch(() => ({}))) as { id?: unknown; signer?: unknown; reason?: unknown; signedXdr?: unknown };
  if (typeof b.id !== "string" || !/^[0-9a-f]{16}$/.test(b.id)) return NextResponse.json({ error: "Invalid upload id" }, { status: 400 });
  const reason = typeof b.reason === "string" ? b.reason : "";
  try {
    if (b.signedXdr === undefined) return NextResponse.json(await withdrawXdr(b.id, String(b.signer ?? ""), reason));
    return NextResponse.json({ evidence: await withdraw(b.id, reason, b.signedXdr) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
