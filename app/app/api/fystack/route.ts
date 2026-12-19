// Charity treasury on Fystack MPC. GET is public (status, balances, payouts; never any key).
// POST needs Sign in with Stellar as the charity: create the treasury wallet, or request a payout.
import { requireRole, validAddress } from "@/lib/auth";
import { balances, createTreasury, fystackConfigured, fystackInfo, payouts, refreshPayout, requestPayout, stellarAddress, treasury } from "@/lib/fystack";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const info = fystackInfo();
  if (!fystackConfigured()) return Response.json({ configured: false, ...info });
  const t = await treasury();
  if (!t) return Response.json({ configured: true, ...info, treasury: null });
  try {
    const [bal, address, list] = await Promise.all([balances(t.walletId), stellarAddress(t.walletId), payouts()]);
    const fresh = await Promise.all(list.slice(0, 5).map((p) => refreshPayout(t.walletId, p).catch(() => p)));
    if (JSON.stringify(fresh) !== JSON.stringify(list.slice(0, 5))) await store.set("fystack-payouts", [...fresh, ...list.slice(5)]);
    return Response.json({ configured: true, ...info, treasury: t, address, balances: bal, payouts: fresh });
  } catch (e) {
    return Response.json({ configured: true, ...info, treasury: t, error: (e as Error).message });
  }
}

export async function POST(req: Request) {
  const denied = await requireRole(req, { kind: "charity" });
  if (denied) return denied;
  if (!fystackConfigured()) return Response.json({ error: "Fystack is not configured on this server yet." }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { action?: string; assetId?: string; amount?: string; to?: string; asset?: string };
  try {
    if (b.action === "create") return Response.json({ treasury: await createTreasury() });
    if (b.action === "payout") {
      const t = await treasury();
      if (!t) return Response.json({ error: "Create the treasury wallet first." }, { status: 400 });
      if (!b.assetId || !(Number(b.amount) > 0) || !validAddress(b.to)) return Response.json({ error: "Pick an asset, an amount above 0 and a Stellar address (G…)." }, { status: 400 });
      return Response.json({ payout: await requestPayout(t.walletId, b.assetId, String(b.amount), b.to, b.asset ?? "") });
    }
    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
