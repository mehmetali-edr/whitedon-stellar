// Purchase orders API. GET: all orders (or ?id=) with their live status (delivery photo and the
// escrow milestone on Trustless Work). POST: prepare/place and cancel-xdr/cancel (the charity's
// wallet, signed in), confirm-xdr/confirm-wallet (the supplier's wallet) and confirm-code.
import { cancelOrder, cancelXdr, confirmByCode, confirmByWallet, confirmXdr, getOrder, listOrders, placeOrder, prepareOrder } from "@/lib/orders";
import { requireRole, sessionAddress } from "@/lib/auth";
import { publicOrder, type Order } from "@/lib/orderTypes";
import { listEvidence } from "@/lib/evidence";
import { escrowIds, getEscrow } from "@/lib/tw";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

async function withStatus(orders: Order[]) {
  const [ev, ids] = await Promise.all([listEvidence().catch(() => []), escrowIds().catch(() => ({} as Record<number, string>))]);
  const escrows = new Map<number, Awaited<ReturnType<typeof getEscrow>> | null>();
  await Promise.all([...new Set(orders.map((o) => o.campaign))].map(async (c) => {
    const id = (ids as Record<number, string>)[c];
    escrows.set(c, id ? await getEscrow(id).catch(() => null) : null);
  }));
  return orders.map((o) => {
    const p = publicOrder(o);
    const m = escrows.get(o.campaign)?.milestones.find((x) => x.index === o.milestone);
    const photos = ev.filter((e) => e.campaign === o.campaign && e.milestone === o.milestone && e.kind === "delivery" && !e.withdrawn && e.at * 1000 >= o.createdAt);
    const inv = o.invoice ? ev.find((e) => e.id === o.invoice) : undefined;
    return {
      ...p,
      paid: !!(o.invoice && m?.released),
      milestone: o.milestone,
      escrow: m ? { amount: m.amount, approved: m.approved, released: m.released, disputed: m.disputed, receiver: m.receiver } : undefined,
      delivery: photos.map((x) => ({ at: x.at, tx: x.anchorTx, sha256: x.sha256 })),
      invoiceView: inv ? { name: inv.name, score: inv.audit?.score ?? null, verdict: inv.audit?.verdict ?? "", tx: inv.anchorTx } : undefined,
    };
  });
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const all = Object.values(await listOrders()).sort((a, b) => b.createdAt - a.createdAt);
  const list = id ? all.filter((o) => o.id === id.toUpperCase()) : all;
  return Response.json({ orders: await withStatus(list) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const rl = limited(req, "orders", 30, 60);
  if (rl) return rl;
  const b = (await req.json().catch(() => ({}))) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    switch (b.action) {
      case "prepare": {
        const deny = await requireRole(req, { kind: "charity", campaign: Number(b.campaign) });
        if (deny) return deny;
        return Response.json(await prepareOrder({ campaign: Number(b.campaign), milestone: Number(b.milestone), line: b.line ?? {}, quotes: b.quotes, quoteReason: b.quoteReason, signer: sessionAddress(req)! }));
      }
      case "place": {
        const deny = await requireRole(req, { kind: "charity" });
        if (deny) return deny;
        const { order, code } = await placeOrder(String(b.id), b.signedXdr);
        return Response.json({ order: publicOrder(order), code });
      }
      case "confirm-xdr":
        return Response.json(await confirmXdr(String(b.id)));
      case "confirm-wallet":
        return Response.json({ order: publicOrder(await confirmByWallet(String(b.id), b.signedXdr)) });
      case "confirm-code":
        return Response.json({ order: publicOrder(await confirmByCode(String(b.id), String(b.code ?? ""))) });
      case "cancel-xdr": {
        const o = await getOrder(String(b.id));
        const deny = await requireRole(req, { kind: "charity", campaign: o?.campaign });
        if (deny) return deny;
        return Response.json(await cancelXdr(String(b.id), String(b.reason ?? ""), sessionAddress(req)!));
      }
      case "cancel": {
        const o = await getOrder(String(b.id));
        const deny = await requireRole(req, { kind: "charity", campaign: o?.campaign });
        if (deny) return deny;
        return Response.json({ order: publicOrder(await cancelOrder(String(b.id), String(b.reason ?? ""), b.signedXdr)) });
      }
      default:
        return Response.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
