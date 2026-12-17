// Builds the deploy transaction for a visitor's sandbox escrow. The visitor's browser made the role
// keys and signs; only public addresses reach this route.
import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { sandboxDeployXdr, twError } from "@/lib/tw";
import { limited } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const rl = limited(req, "sandbox", 4, 600);
  if (rl) return rl;
  const b = (await req.json().catch(() => ({}))) as Record<string, string>;
  const keys = ["org", "approver", "releaseSigner", "resolver", "supplier"] as const;
  if (!keys.every((k) => StrKey.isValidEd25519PublicKey(b[k] ?? ""))) return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  if (new Set(keys.map((k) => b[k])).size !== keys.length) return NextResponse.json({ error: "Each role needs its own account" }, { status: 400 });
  try {
    return NextResponse.json({ unsignedXdr: await sandboxDeployXdr({ org: b.org, approver: b.approver, releaseSigner: b.releaseSigner, resolver: b.resolver, supplier: b.supplier }) });
  } catch (e) {
    return NextResponse.json({ error: twError(e) }, { status: 400 });
  }
}
