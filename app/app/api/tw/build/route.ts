// Builds an unsigned Trustless Work transaction for the caller's own wallet to sign.
// Roles are enforced by the escrow contract itself: a wrong signer simply fails.
import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { build, twError, type TwAction } from "@/lib/tw";

const ACTIONS = new Set(["fund", "deliver", "approve", "release", "dispute", "resolve", "withdraw"]);

export async function POST(req: Request) {
  const a = (await req.json().catch(() => ({}))) as TwAction;
  if (!ACTIONS.has(a?.action)) return NextResponse.json({ error: "Bilinmeyen işlem" }, { status: 400 });
  if (!StrKey.isValidEd25519PublicKey(a.signer ?? "") || !StrKey.isValidContract(a.contractId ?? ""))
    return NextResponse.json({ error: "Geçersiz adres" }, { status: 400 });
  try {
    return NextResponse.json({ unsignedXdr: await build(a) });
  } catch (e) {
    return NextResponse.json({ error: twError(e) }, { status: 400 });
  }
}
