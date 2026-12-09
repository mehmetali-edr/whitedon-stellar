// Campaign organiser submits a supplier invoice; the AI Auditor reviews it right away.
import { createHash } from "node:crypto";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { campaignPda, invoicePda, toUnits } from "@/lib/chain";
import { getState, keys, programAs, sendTx } from "@/lib/server";
import { auditInvoice } from "@/lib/auditor";
import { programError } from "@/lib/errors";
import { saveInvoiceMeta } from "@/lib/invoiceMeta";
import { SUPPLIERS } from "@/lib/suppliers";

type Body = {
  campaign: number; qty: number; item: string; unit: number;
  /** index into SUPPLIERS, or -1 for a supplier that is not registered */
  supplier?: number; supplierName?: string; vkn?: string; invoiceNo?: string; date?: string;
};

export async function POST(req: Request) {
  const b = (await req.json()) as Body;
  const qty = Math.round(Number(b.qty));
  const unit = Number(b.unit);
  const item = String(b.item || "").trim().slice(0, 60);
  if (!(qty > 0) || !(unit > 0) || !item)
    return Response.json({ error: "Adet, kalem ve birim fiyat gerekli." }, { status: 400 });

  const idx = Number(b.supplier ?? 0);
  const reg = idx >= 0 ? SUPPLIERS[idx % SUPPLIERS.length] : null;
  // An unregistered supplier gets a fresh payee account (demo).
  const payee = reg ? new PublicKey(reg.key) : Keypair.generate().publicKey;
  const meta = {
    supplierName: String(b.supplierName ?? reg?.name ?? "").trim().slice(0, 80),
    vkn: String(b.vkn ?? reg?.vkn ?? "").replace(/\D/g, "").slice(0, 11),
    invoiceNo: String(b.invoiceNo ?? "").trim().slice(0, 30),
    date: String(b.date ?? "").slice(0, 10),
    registered: !!reg,
  };

  const description = `${qty} × ${item} @ $${Math.round(unit * 1e4) / 1e4}`;
  const camp = campaignPda(Number(b.campaign));
  const hash = createHash("sha256").update(`${camp.toBase58()}:${description}:${meta.vkn}:${meta.invoiceNo}:${Date.now()}`).digest();
  const pda = invoicePda(camp, hash);
  const org = keys.org;
  try {
    const ix = await programAs(org)
      .methods.submitInvoice([...hash], toUnits(qty * unit), payee, description, `ipfs://whitedon-demo/${hash.toString("hex").slice(0, 16)}`)
      .accounts({ authority: org.publicKey, campaign: camp, invoice: pda })
      .instruction();
    const sig = await sendTx(new Transaction().add(ix), [org]);
    saveInvoiceMeta(pda.toBase58(), meta);
    const state = await getState(0);
    const inv = state.invoices.find((i) => i.pda === pda.toBase58());
    const note = inv ? await auditInvoice(inv, state) : null;
    return Response.json({ sig, invoice: pda.toBase58(), note });
  } catch (e) {
    return Response.json({ error: programError(e) }, { status: 400 });
  }
}
