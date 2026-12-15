// Uploads two charity-signed invoices to a campaign so the invoice review has something to show:
// one clean (registered supplier, matching plan) and one the auditor flags (unregistered supplier,
// bad tax number, above plan). No money moves. Run: APP=https://whitedon.tech npx -y tsx scripts/seed-invoices.mts [campaign=1]
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { SUPPLIERS } from "../lib/suppliers";
import { PLANS } from "../lib/milestones";

const APP = process.env.APP ?? "http://127.0.0.1:3500";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const org = Keypair.fromSecret(JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8")).org);
const C = Number(process.argv[2] ?? 1);
const plan = PLANS[C];
const today = new Date().toISOString().slice(0, 10);

async function upload(milestone: number, f: Record<string, string | number>) {
  const fd = new FormData();
  fd.append("file", new Blob([`%PDF-1.4\n% invoice ${Date.now()} ${Math.random()}\n%%EOF\n`], { type: "application/pdf" }), `invoice-${f.invoiceNo}.pdf`);
  for (const [k, v] of Object.entries({ campaign: C, milestone, kind: "invoice", signer: org.publicKey(), ...f })) fd.append(k, String(v));
  const u = await fetch(APP + "/api/evidence", { method: "POST", body: fd }).then((r) => r.json());
  if (u.error) throw new Error(u.error);
  const t = TransactionBuilder.fromXDR(u.xdr, cfg.networkPassphrase);
  t.sign(org);
  const a = await fetch(APP + "/api/evidence/anchor", { method: "POST", body: JSON.stringify({ id: u.evidence.id, signedXdr: t.toXDR(), ticket: u.ticket }) }).then((r) => r.json());
  if (a.error) throw new Error(a.error);
  console.log(`✓ m${milestone} ${f.invoiceNo} risk ${a.evidence.audit?.score} anchored ${a.evidence.anchorTx}`);
}

const s0 = plan[0].supplier;
await upload(0, { qty: 160, item: "family tent", unit: plan[0].amount / 160, supplier: s0, vkn: s0 >= 0 ? SUPPLIERS[s0].vkn : "", invoiceNo: "INV-" + Date.now(), date: today });
await upload(1, { qty: 1, item: "water tanks and installation", unit: Math.round(plan[1].amount * 1.6), supplier: -1, vkn: "1111111111", invoiceNo: "INV-B-" + Date.now(), date: today });
