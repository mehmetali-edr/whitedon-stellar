// Step 1 of an evidence upload: the charity sends an invoice PDF or a delivery photo for a milestone.
// It is hashed and audited, then stays pending until the charity signs its anchor (/api/evidence/anchor).
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { addEvidence, listEvidence, type InvoiceLine } from "@/lib/evidence";
import { PLANS } from "@/lib/milestones";
import { limited } from "@/lib/ratelimit";

const MAX = 8 * 1024 * 1024;
const OK_MIME = /^(application\/pdf|image\/(jpeg|png|webp|heic))$/;

export async function GET() {
  return NextResponse.json({ evidence: await listEvidence() });
}

export async function POST(req: Request) {
  const rl = limited(req, "evidence", 30, 60);
  if (rl) return rl;
  try {
    const fd = await req.formData();
    const file = fd.get("file");
    const campaign = Number(fd.get("campaign"));
    const milestone = Number(fd.get("milestone"));
    const kind = fd.get("kind") === "delivery" ? "delivery" : "invoice";
    const signer = String(fd.get("signer") ?? "");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
    if (file.size > MAX) return NextResponse.json({ error: "The file is larger than 8 MB" }, { status: 400 });
    if (!OK_MIME.test(file.type)) return NextResponse.json({ error: "PDF or photo only" }, { status: 400 });
    if (!PLANS[campaign]?.[milestone]) return NextResponse.json({ error: "Unknown milestone" }, { status: 400 });
    if (kind === "invoice" && file.type !== "application/pdf") return NextResponse.json({ error: "The invoice must be a PDF" }, { status: 400 });
    let line: InvoiceLine | undefined;
    if (kind === "invoice") {
      line = {
        qty: Math.max(0, Math.round(Number(fd.get("qty")))),
        item: String(fd.get("item") ?? "").slice(0, 60),
        unit: Math.max(0, Number(fd.get("unit"))),
        supplier: Number(fd.get("supplier") ?? -1),
        vkn: String(fd.get("vkn") ?? "").replace(/\D/g, "").slice(0, 11),
        invoiceNo: String(fd.get("invoiceNo") ?? "").trim().slice(0, 30),
        date: String(fd.get("date") ?? "").slice(0, 10),
        order: String(fd.get("order") ?? "").trim().toUpperCase().slice(0, 12) || undefined,
      };
      if (!line.qty || !line.unit || !line.item) return NextResponse.json({ error: "Quantity, item and unit price are required" }, { status: 400 });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const claimed = String(fd.get("sha256") ?? "");
    if (claimed && claimed !== createHash("sha256").update(bytes).digest("hex"))
      return NextResponse.json({ error: "The file changed on the way: the hash from your browser does not match what arrived. Nothing was recorded." }, { status: 400 });
    const r = await addEvidence({ signer, campaign, milestone, kind, name: file.name, mime: file.type, bytes, line });
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
