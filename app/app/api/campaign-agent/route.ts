// Campaign agent: "draft" turns one sentence into a campaign draft; "propose" builds the proof
// transaction for the verified organization's own wallet; "submit" checks and sends it.
import { StrKey } from "@stellar/stellar-sdk";
import { draftCampaign, listProposals, proposalXdr, submitProposal, type Draft } from "@/lib/campaignAgent";
import { limited } from "@/lib/ratelimit";

export async function GET() {
  return Response.json({ proposals: await listProposals() });
}

export async function POST(req: Request) {
  const slow = limited(req, "campaign-agent", 15, 60);
  if (slow) return slow;
  const body = (await req.json().catch(() => ({}))) as { action?: string; text?: unknown; draft?: Draft; wallet?: unknown; signedXdr?: unknown };
  try {
    if (body.action === "draft") {
      if (typeof body.text !== "string" || !body.text.trim()) return Response.json({ error: "Describe the campaign in one sentence." }, { status: 400 });
      return Response.json(await draftCampaign(body.text.trim()));
    }
    if (typeof body.wallet !== "string" || !StrKey.isValidEd25519PublicKey(body.wallet)) return Response.json({ error: "Connect your organization's wallet." }, { status: 400 });
    if (!body.draft) return Response.json({ error: "The draft is missing." }, { status: 400 });
    if (body.action === "propose") return Response.json(await proposalXdr(body.draft, body.wallet));
    if (body.action === "submit") return Response.json({ proposal: await submitProposal(body.draft, body.wallet, body.signedXdr) });
    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
