// Public check: is a file (given by its SHA-256, computed in the visitor's browser) on record, and
// does the memo of its Stellar anchor transaction carry that same hash?
import { NextResponse } from "next/server";
import { listEvidence } from "@/lib/evidence";
import { CAMPAIGNS } from "@/lib/catalog";
import { HORIZON } from "@/lib/stellar";
import { limited } from "@/lib/ratelimit";

export async function GET(req: Request) {
  const rl = limited(req, "verify", 30, 60);
  if (rl) return rl;
  const sha256 = (new URL(req.url).searchParams.get("sha256") ?? "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha256)) return NextResponse.json({ error: "Not a SHA-256 hash" }, { status: 400 });
  const e = (await listEvidence()).find((x) => x.sha256 === sha256);
  if (!e) return NextResponse.json({ sha256, found: false });
  let onChain = null;
  if (e.anchorTx) {
    try {
      const t = await fetch(`${HORIZON}/transactions/${e.anchorTx}`, { cache: "no-store" }).then((r) => r.json());
      const memo = t.memo_type === "hash" ? Buffer.from(t.memo, "base64").toString("hex") : "";
      onChain = { memoMatches: memo === sha256 && t.successful !== false, source: t.source_account as string, ledgerAt: t.created_at as string };
    } catch {}
  }
  return NextResponse.json({
    sha256,
    found: true,
    tx: e.anchorTx,
    onChain,
    evidence: { kind: e.kind, name: e.name, campaign: e.campaign, campaignTitle: CAMPAIGNS.find((c) => c.id === e.campaign)?.title ?? `Campaign #${e.campaign}`, milestone: e.milestone, withdrawn: !!e.withdrawn, at: e.at },
  });
}
