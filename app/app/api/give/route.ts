// Wallet-free donation: the server signs with the browser's donor account.
import { claimBadgeAsGuest, giveAsGuest, guestKey, validGuestId } from "@/lib/guest";
import { programError } from "@/lib/errors";

const last = new Map<string, number>();

/** GET ?guest=<id> → the donor account id, so pages can find "my" receipts. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("guest");
  if (!validGuestId(id)) return Response.json({ error: "Invalid id" }, { status: 400 });
  return Response.json({ donor: guestKey(id).publicKey.toBase58() });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const id = body.guest;
  if (!validGuestId(id)) return Response.json({ error: "Invalid id" }, { status: 400 });
  if (Date.now() - (last.get(id) ?? 0) < 3000) return Response.json({ error: "Please wait a moment before the next gift." }, { status: 429 });
  last.set(id, Date.now());
  try {
    if (body.badge) {
      const { category, campaignId, receipt } = body.badge;
      const sig = await claimBadgeAsGuest(id, Number(category), Number(campaignId), String(receipt));
      return Response.json({ sig });
    }
    const r = await giveAsGuest(id, Array.isArray(body.gifts) ? body.gifts : [], Number(body.kind ?? 0));
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: programError(e) }, { status: 400 });
  }
}
