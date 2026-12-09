// Timeline for one donation transaction (see lib/track.ts).
import { track } from "@/lib/track";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ tx: string }> }) {
  const { tx } = await ctx.params;
  if (!/^[0-9a-f]{64}$/i.test(tx)) return Response.json({ error: "Not a Stellar transaction hash" }, { status: 400 });
  const t = await track(tx.toLowerCase());
  if (!t) return Response.json({ error: "This transaction is not a donation we know of. It may still be processing." }, { status: 404 });
  return Response.json(t);
}
