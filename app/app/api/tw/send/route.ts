import { NextResponse } from "next/server";
import { send, twError } from "@/lib/tw";
import { update } from "@/lib/store";

export async function POST(req: Request) {
  const { signedXdr, closeCampaign } = await req.json().catch(() => ({}));
  if (typeof signedXdr !== "string" || signedXdr.length < 50) return NextResponse.json({ error: "İmzalı işlem yok" }, { status: 400 });
  try {
    const r = await send(signedXdr);
    // the refund transaction landed: mark the campaign closed for the UI
    if (Number.isInteger(closeCampaign)) await update<Record<string, number>>("closed", {}, (m) => void (m[String(closeCampaign)] = Math.floor(Date.now() / 1000)));
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: twError(e) }, { status: 400 });
  }
}
