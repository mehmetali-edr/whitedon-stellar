// In-kind giving API: need lists, pledges, shipping, depot receipt, surplus redirect.
import { alternatives, checkPledge, markShipped, pledge, readInkind, receive, redirectSurplus } from "@/lib/inkind";
import { validGuestId } from "@/lib/guest";
import { invalidate } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guest = new URL(req.url).searchParams.get("guest");
  const s = readInkind();
  const shipments = s.shipments
    .map(({ guest: g, ...rest }) => ({ ...rest, mine: !!guest && g === guest }))
    .sort((a, b) => b.createdAt - a.createdAt);
  return Response.json({ needs: s.needs, shipments });
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  try {
    switch (b.action) {
      case "check":
        return Response.json(checkPledge(Number(b.campaign), String(b.item), Number(b.qty)));
      case "alternatives":
        return Response.json({ alts: alternatives(readInkind(), String(b.item), Number(b.campaign)) });
      case "pledge": {
        if (!validGuestId(b.guest)) return Response.json({ error: "Geçersiz kimlik" }, { status: 400 });
        const { guest: _g, ...sh } = pledge(b.guest, Number(b.campaign), String(b.item), Number(b.qty)); // eslint-disable-line @typescript-eslint/no-unused-vars
        return Response.json({ shipment: sh });
      }
      case "ship": {
        if (!validGuestId(b.guest)) return Response.json({ error: "Geçersiz kimlik" }, { status: 400 });
        const { guest: _g, ...sh } = markShipped(b.guest, String(b.code), String(b.tracking ?? "")); // eslint-disable-line @typescript-eslint/no-unused-vars
        return Response.json({ shipment: sh });
      }
      // Depot actions: in the demo anyone can play the depot (like the signer panel).
      case "receive": {
        const r = await receive(String(b.code), Number(b.qty), b.condition === "damaged" ? "damaged" : "ok");
        invalidate();
        const { guest: _g, ...sh } = r.shipment; // eslint-disable-line @typescript-eslint/no-unused-vars
        return Response.json({ shipment: sh, surplus: r.surplus, alts: alternatives(readInkind(), r.shipment.item, r.shipment.campaign) });
      }
      case "redirect": {
        const { guest: _g, ...sh } = await redirectSurplus(String(b.code), Number(b.to)); // eslint-disable-line @typescript-eslint/no-unused-vars
        return Response.json({ shipment: sh });
      }
      default:
        return Response.json({ error: "Bilinmeyen işlem" }, { status: 400 });
    }
  } catch (e) {
    const err = e as Error & { alts?: unknown; left?: number };
    return Response.json({ error: err.message, alts: err.alts, left: err.left }, { status: 400 });
  }
}
