// Sign in with Stellar. GET: who is signed in and their roles. POST actions:
// challenge {address} → the message to sign (and a fallback challenge transaction);
// verify {message, signature} or {signedXdr} → session cookie; logout.
import { challenge, rolesOf, sessionAddress, signIn, signInWithTx, signOutCookie, validAddress } from "@/lib/auth";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const originOf = (req: Request) => {
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  return `${proto}://${host}`;
};

export async function GET(req: Request) {
  const address = sessionAddress(req);
  return Response.json({ address, roles: await rolesOf(address) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const rl = limited(req, "auth", 30, 60);
  if (rl) return rl;
  const b = (await req.json().catch(() => ({}))) as Record<string, string>;
  try {
    switch (b.action) {
      case "challenge":
        if (!validAddress(b.address)) throw new Error("Connect a Stellar wallet first.");
        return Response.json(challenge(b.address, originOf(req)));
      case "verify": {
        const s = b.signedXdr ? signInWithTx(String(b.signedXdr), originOf(req)) : signIn(String(b.message ?? ""), String(b.signature ?? ""), originOf(req));
        return Response.json({ address: s.address, roles: await rolesOf(s.address) }, { headers: { "set-cookie": s.cookie } });
      }
      case "logout":
        return Response.json({ address: null }, { headers: { "set-cookie": signOutCookie() } });
      default:
        return Response.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
