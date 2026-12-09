import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { goldPrice, walletView } from "@/lib/stellarServer";

export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address") ?? "";
  try {
    const price = await goldPrice();
    if (!StrKey.isValidEd25519PublicKey(address)) return NextResponse.json({ price, wallet: null });
    return NextResponse.json({ price, wallet: await walletView(address) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
