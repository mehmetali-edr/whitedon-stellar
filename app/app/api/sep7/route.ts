// Creates a SEP-7 transaction request for a phone wallet (POST), and reports its status (GET ?id=).
import { createRequest, getRequest } from "@/lib/sep7";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rl = limited(req, "sep7", 20, 60);
  if (rl) return rl;
  const b = await req.json().catch(() => ({}));
  try {
    const origin = new URL(req.url).origin;
    return Response.json(await createRequest(Number(b.campaign), String(b.donor ?? "").trim(), Number(b.amount), origin));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const r = await getRequest(id);
  if (!r) return Response.json({ error: "Unknown request" }, { status: 404 });
  return Response.json({ status: r.status, tx: r.tx, error: r.error, amount: r.amount, campaign: r.campaign });
}
