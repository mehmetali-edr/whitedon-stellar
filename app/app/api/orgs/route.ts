// Organization verification API. Apply: the charity's wallet signs its application. Approve: the
// verification desk's wallet signs the approval. Each in two steps (*-build returns the unsigned tx).
import { apply, applyXdr, approve, approveXdr, KNOWN_ORGS, listOrgs } from "@/lib/orgs";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ orgs: await listOrgs(), known: KNOWN_ORGS });
}

export async function POST(req: Request) {
  const rl = limited(req, "orgs", 20, 60);
  if (rl) return rl;
  const b = await req.json().catch(() => ({}));
  try {
    switch (b.action) {
      case "apply-build": return Response.json(await applyXdr(b));
      case "apply": return Response.json({ org: await apply(b) });
      case "approve-build": return Response.json(await approveXdr(String(b.name), b.signer));
      case "approve": return Response.json({ org: await approve(String(b.name), b.signedXdr) });
      default: return Response.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
