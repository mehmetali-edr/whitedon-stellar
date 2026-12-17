// A wallet's gifts as read from Stellar (escrow deposits and zakat payments it signed) plus goods
// receipts the charity signed. The browser turns them into badges (lib/badges.ts).
import { StrKey } from "@stellar/stellar-sdk";
import { giftsOf } from "@/lib/chainActivity";
import { readInkind } from "@/lib/inkind";
import { limited } from "@/lib/ratelimit";

export async function GET(req: Request) {
  const slow = limited(req, "badges", 30, 60);
  if (slow) return slow;
  const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
  if (!StrKey.isValidEd25519PublicKey(wallet)) return Response.json({ error: "Invalid wallet address" }, { status: 400 });
  const [events, inkind] = await Promise.all([giftsOf(wallet), readInkind().catch(() => null)]);
  const gifts = events.map((e) => ({ campaign: e.campaign, amount: e.amount ?? 0, tx: e.tx, kind: e.kind, t: e.t }));
  const goods = (inkind?.shipments ?? [])
    .filter((s) => s.donor === wallet && s.status === "received")
    .map((s) => ({ campaign: s.campaign, item: s.item, qty: s.receivedQty ?? s.qty, memoTx: s.memoTx }));
  return Response.json({ wallet, gifts, goods });
}
