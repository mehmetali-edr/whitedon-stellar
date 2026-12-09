// SEP-7 callback: the wallet POSTs the signed transaction as form field `xdr`
// (application/x-www-form-urlencoded). We accept only the exact transaction we built.
import { complete } from "@/lib/sep7";

export async function POST(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  let xdr = "";
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) xdr = String((await req.json().catch(() => ({}))).xdr ?? "");
  else xdr = String(new URLSearchParams(await req.text()).get("xdr") ?? "");
  if (!xdr) return Response.json({ error: "No xdr" }, { status: 400 });
  try {
    const r = await complete(id, xdr);
    return Response.json({ status: r.status, hash: r.tx });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
