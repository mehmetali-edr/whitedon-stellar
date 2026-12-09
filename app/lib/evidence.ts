// Invoice PDFs and delivery photos: hash, optional IPFS pin, a Stellar anchor
// transaction, and the AI auditor's flags. The auditor only flags with reasons;
// the two human approvers decide in their own wallets.
import "server-only";
import { createHash } from "node:crypto";
import { Memo, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import prices from "./prices.json";
import { SUPPLIERS, SECTOR_LABEL, validVkn } from "./suppliers";
import { PLANS } from "./milestones";
import { PASSPHRASE } from "./stellar";
import { horizon, stellarKey } from "./stellarServer";
import { store, update } from "./store";

export type Flag = { id: string; label: string; status: "ok" | "warn" | "fail" | "na"; detail: string; points: number };
export type InvoiceLine = { qty: number; item: string; unit: number; supplier: number; vkn: string; invoiceNo: string; date: string };
export type Evidence = {
  id: string;
  campaign: number;
  milestone: number;
  kind: "invoice" | "delivery";
  name: string;
  mime: string;
  size: number;
  sha256: string;
  cid: string | null;
  anchorTx: string | null;
  at: number;
  line?: InvoiceLine;
  audit?: { score: number; flags: Flag[]; verdict: string; mode: "rules" };
};

const KEY = "evidence";
export const listEvidence = async () => (await store.get<Evidence[]>(KEY)) ?? [];
export const evidenceString = (e: Evidence) =>
  [`sha256:${e.sha256}`, e.cid ? `ipfs:${e.cid}` : null, e.anchorTx ? `stellar:${e.anchorTx}` : null].filter(Boolean).join(" ");

// ---------------------------------------------------------------- IPFS (Pinata, optional)
export const ipfsReady = () => !!process.env.PINATA_JWT;
async function pin(bytes: Buffer, name: string, mime: string): Promise<string | null> {
  if (!ipfsReady()) return null;
  const fd = new FormData();
  fd.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), name);
  fd.append("network", "public");
  const r = await fetch("https://uploads.pinata.cloud/v3/files", { method: "POST", headers: { Authorization: `Bearer ${process.env.PINATA_JWT}` }, body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("IPFS upload failed: " + (j?.error?.message ?? r.status));
  return j?.data?.cid ?? null;
}
export const ipfsUrl = (cid: string) => `https://ipfs.io/ipfs/${cid}`;

// ---------------------------------------------------------------- anchor: the file hash in a Stellar tx memo
async function anchor(sha256: string): Promise<string> {
  const org = stellarKey("org");
  const acct = await horizon().loadAccount(org.publicKey());
  const tx = new TransactionBuilder(acct, { fee: "1000", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.bumpSequence({ bumpTo: acct.sequenceNumber() })) // no-op: the memo is the record
    .addMemo(Memo.hash(sha256))
    .setTimeout(60)
    .build();
  tx.sign(org);
  const r = await horizon().submitTransaction(tx);
  return r.hash;
}

// ---------------------------------------------------------------- the auditor's flags (rules, explained)
function priceFor(item: string) {
  return prices.items.find((p) => new RegExp(p.match, "i").test(item));
}
export function auditLine(campaign: number, milestone: number, line: InvoiceLine, others: Evidence[]) {
  const flags: Flag[] = [];
  const total = line.qty * line.unit;
  const plan = PLANS[campaign]?.[milestone];
  const p = priceFor(line.item);
  if (p) {
    const st = line.unit > p.max * 1.5 ? "fail" : line.unit > p.max ? "warn" : line.unit < p.min * 0.5 ? "warn" : "ok";
    flags.push({ id: "price", label: "Market price", status: st, points: st === "fail" ? 40 : st === "warn" ? 15 : 0,
      detail: `${p.name}: unit $${line.unit}, market range $${p.min}–$${p.max}.` });
  } else flags.push({ id: "price", label: "Market price", status: "na", points: 5, detail: "No reference price for this item; a person should check it." });

  const sup = line.supplier >= 0 ? SUPPLIERS[line.supplier] : null;
  flags.push(sup
    ? { id: "supplier", label: "Registered supplier", status: "ok", points: 0, detail: `${sup.name}, ${sup.city}, registered since ${sup.since}.` }
    : { id: "supplier", label: "Registered supplier", status: "warn", points: 20, detail: "The supplier is not on the registered list." });
  const vknOk = validVkn(line.vkn);
  flags.push({ id: "vkn", label: "Tax number", status: vknOk ? (sup && sup.vkn !== line.vkn ? "fail" : "ok") : "fail", points: vknOk ? (sup && sup.vkn !== line.vkn ? 30 : 0) : 30,
    detail: !vknOk ? "The tax number's check digit is wrong." : sup && sup.vkn !== line.vkn ? "The tax number does not match the registered supplier's." : "The check digit is valid." });
  if (sup && p) {
    const fit = sup.sectors.includes(p.sector);
    flags.push({ id: "sector", label: "Sector fit", status: fit ? "ok" : "warn", points: fit ? 0 : 15,
      detail: fit ? `The supplier works in ${SECTOR_LABEL[p.sector] ?? p.sector}.` : `The supplier is not registered for this sector (${SECTOR_LABEL[p.sector] ?? p.sector}).` });
  }
  if (plan) {
    const ok = total <= plan.amount * 1.001;
    const recv = sup ? sup.key === plan.receiver : plan.supplier === -1;
    flags.push({ id: "milestone", label: "Milestone amount and receiver", status: ok && recv ? "ok" : "fail", points: ok && recv ? 0 : 35,
      detail: `Invoice $${total.toLocaleString("en-US")}, milestone $${plan.amount.toLocaleString("en-US")}.${recv ? "" : " The payment would go to someone other than the milestone's receiver."}` });
  }
  const reused = others.find((o) => o.line && o.line.invoiceNo && o.line.invoiceNo === line.invoiceNo && o.line.vkn === line.vkn);
  flags.push({ id: "invoice-no", label: "Invoice number", status: !line.invoiceNo ? "warn" : reused ? "fail" : "ok", points: !line.invoiceNo ? 10 : reused ? 40 : 0,
    detail: !line.invoiceNo ? "No invoice number given." : reused ? `This number was already used for campaign #${reused.campaign}.` : "Not used before." });
  const d = Date.parse(line.date);
  const age = (Date.now() - d) / 86400000;
  flags.push({ id: "date", label: "Invoice date", status: isNaN(d) ? "warn" : age < -1 ? "fail" : age > 90 ? "warn" : "ok", points: isNaN(d) ? 10 : age < -1 ? 30 : age > 90 ? 10 : 0,
    detail: isNaN(d) ? "No date." : age < -1 ? "The date is in the future." : age > 90 ? "The invoice is older than 90 days." : "The date is plausible." });
  const score = Math.min(100, flags.reduce((s, f) => s + f.points, 0));
  const bad = flags.filter((f) => f.status === "fail" || f.status === "warn");
  const verdict = bad.length === 0
    ? "The auditor found no issue. The approver and the release signer still decide."
    : `The auditor flagged ${bad.length} issue${bad.length > 1 ? "s" : ""}: ${bad.map((f) => f.label.toLowerCase()).join(", ")}. The approver should check before approving and can open a dispute.`;
  return { score, flags, verdict, mode: "rules" as const };
}

// ---------------------------------------------------------------- add
export async function addEvidence(input: { campaign: number; milestone: number; kind: Evidence["kind"]; name: string; mime: string; bytes: Buffer; line?: InvoiceLine }) {
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const all = await listEvidence();
  const dup = all.find((e) => e.sha256 === sha256);
  if (dup) throw new Error(`This file was already uploaded (campaign #${dup.campaign}, milestone ${dup.milestone + 1}).`);
  const [cid, anchorTx] = await Promise.all([pin(input.bytes, input.name, input.mime), anchor(sha256).catch(() => null)]);
  const ev: Evidence = {
    id: sha256.slice(0, 16),
    campaign: input.campaign,
    milestone: input.milestone,
    kind: input.kind,
    name: input.name.slice(0, 120),
    mime: input.mime,
    size: input.bytes.length,
    sha256,
    cid,
    anchorTx,
    at: Math.floor(Date.now() / 1000),
    line: input.line,
    audit: input.kind === "invoice" && input.line ? auditLine(input.campaign, input.milestone, input.line, all) : undefined,
  };
  await update<Evidence[]>(KEY, [], (l) => void l.push(ev));
  return ev;
}
