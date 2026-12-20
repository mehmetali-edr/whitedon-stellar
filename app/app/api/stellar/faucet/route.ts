import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { faucet } from "@/lib/stellarServer";
import { limited } from "@/lib/ratelimit";
import { verifyConsent } from "@/lib/auth";

// Testnet only: test XLM from friendbot, then mock gold (TXAU) + Circle testnet USDC. Max 6 calls per IP per 10 minutes (a new wallet needs 2).
export async function POST(req: Request) {
  const rl = limited(req, "faucet", 6, 600);
  if (rl) return rl;
  const { address, consent } = await req.json().catch(() => ({}));
  if (!StrKey.isValidEd25519PublicKey(address ?? "")) return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  try {
    verifyConsent(address, "Get free test funds", consent);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 401 });
  }
  try {
    return NextResponse.json(await faucet(address));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
