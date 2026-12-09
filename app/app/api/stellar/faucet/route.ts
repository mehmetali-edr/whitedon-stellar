import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { faucet } from "@/lib/stellarServer";

// Testnet only: test XLM from friendbot, then mock gold (TXAU) + test dollars (TUSDC).
export async function POST(req: Request) {
  const { address } = await req.json().catch(() => ({}));
  if (!StrKey.isValidEd25519PublicKey(address ?? "")) return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  try {
    return NextResponse.json(await faucet(address));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
