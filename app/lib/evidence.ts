// Invoice PDFs and delivery photos: hash, optional IPFS pin, the auditor's flags, and a Stellar
// anchor transaction that the charity signs in its own wallet (memo = the file's sha256).
// An upload stays pending (and hidden) until the charity has signed its anchor.
// The auditor only flags with reasons; the two human approvers decide in their own wallets.
import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { auditLine, orderFlags, priceIndexFlag, type Flag, type InvoiceLine } from "./audit";
import { linkInvoice, listOrders, orderForInvoice, unlinkInvoice } from "./orders";
import { buildPoints, checkPrice } from "./priceIndex";
import { unitOf } from "./orderTypes";
import { normItem } from "./priceRules";
import { aiFlags, aiReview, type AiReview, type AiStatus } from "./aiAudit";
import { assertCharity, proofXdr, submitProof } from "./proof";
import { store, update } from "./store";
import { escrowIds, getEscrow } from "./tw";

export type { Flag, InvoiceLine };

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
  /** mode says honestly which auditor ran: "ai" = the AI read the PDF on top of the rules. */
  audit?: { score: number; flags: Flag[]; verdict: string; mode: "rules" | "ai"; aiStatus?: AiStatus; ai?: AiReview };
  /** The charity withdrew this upload (wrong file, cancelled order) before the milestone was approved. */
  withdrawn?: { at: number; reason: string; tx: string };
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

// ---------------------------------------------------------------- auditor (rules, then AI if available)
async function audit(input: { campaign: number; milestone: number; mime: string; bytes: Buffer }, line: InvoiceLine, all: Evidence[]): Promise<NonNullable<Evidence["audit"]>> {
  const orders = Object.values(await listOrders().catch(() => ({})));
  const po = orders.find((o) => o.id === line.order);
  const price = await buildPoints(orders).then((pts) => checkPrice(pts, line.item, po?.line.unit ?? unitOf(normItem(line.item)), line.unit, input.campaign)).catch(() => null);
  const rules = auditLine(input.campaign, input.milestone, line, all, [...orderFlags(input.campaign, input.milestone, line, orders), ...priceIndexFlag(price)]);
  const recent = all.filter((e) => e.campaign === input.campaign && e.line).map((e) => e.line!);
  const ai = await aiReview({ ...input, line, ruleFlags: rules.flags, recent });
  if (ai.status !== "ran" || !ai.review) return { ...rules, mode: "rules", aiStatus: ai.status };
  const flags = [...rules.flags, ...aiFlags(ai.review)];
  const score = Math.min(100, flags.reduce((s, f) => s + f.points, 0));
  const bad = flags.filter((f) => f.status === "fail" || f.status === "warn");
  const verdict = (bad.length ? `The auditor flagged ${bad.length} issue${bad.length > 1 ? "s" : ""}. ` : "The auditor found no issue. ") + "AI reading: " + ai.review.summary + " The approver and the release signer decide.";
  return { score, flags, verdict, mode: "ai", aiStatus: "ran", ai: ai.review };
}

// ---------------------------------------------------------------- add (two steps)
const PENDING = "evidence-pending";

// The pending upload also travels to the browser as a server-signed ticket, so step 2 works even
// when it reaches another server instance (temporary storage is per instance until Upstash is on).
// The browser cannot change it: the HMAC key never leaves the server.
const ticketKey = () => createHash("sha256").update("whitedon-pending|" + (process.env.TRUSTLESS_WORK_API_KEY ?? "") + "|" + (process.env.STELLAR_KEYS ?? "")).digest();
function makeTicket(ev: Evidence) {
  const body = Buffer.from(JSON.stringify(ev)).toString("base64url");
  return body + "." + createHmac("sha256", ticketKey()).update(body).digest("base64url");
}
function readTicket(ticket: unknown): Evidence | null {
  if (typeof ticket !== "string" || ticket.length > 200_000) return null;
  const [body, mac] = ticket.split(".");
  if (!body || !mac) return null;
  const want = createHmac("sha256", ticketKey()).update(body).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Evidence;
  } catch {
    return null;
  }
}

/** Step 1: hash, pin and audit the file; returns the anchor tx for the charity's wallet to sign. */
export async function addEvidence(input: { signer: string; campaign: number; milestone: number; kind: Evidence["kind"]; name: string; mime: string; bytes: Buffer; line?: InvoiceLine }) {
  assertCharity(input.signer);
  if (input.line?.order) await orderForInvoice(input.line.order, input.campaign, input.milestone);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const all = await listEvidence();
  const dup = all.find((e) => e.sha256 === sha256);
  if (dup) throw new Error(`This file was already uploaded (campaign #${dup.campaign}, milestone ${dup.milestone + 1}).`);
  const xdr = await proofXdr(input.signer, sha256);
  const cid = await pin(input.bytes, input.name, input.mime);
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
    anchorTx: null,
    at: Math.floor(Date.now() / 1000),
    line: input.line,
    audit: input.kind === "invoice" && input.line ? await audit(input, input.line, all.filter((e) => !e.withdrawn)) : undefined,
  };
  await update<Evidence[]>(PENDING, [], (l) => {
    const i = l.findIndex((x) => x.id === ev.id);
    if (i >= 0) l.splice(i, 1);
    l.push(ev);
    if (l.length > 40) l.splice(0, l.length - 40);
  });
  return { evidence: ev, xdr, ticket: makeTicket(ev) };
}

/** Step 2: the charity signed the anchor; submit it and publish the evidence. */
export async function anchorEvidence(id: string, signedXdr: unknown, ticket?: unknown) {
  const pending = (await store.get<Evidence[]>(PENDING)) ?? [];
  const fromTicket = readTicket(ticket);
  const ev = pending.find((e) => e.id === id) ?? (fromTicket?.id === id ? fromTicket : undefined);
  if (!ev) throw new Error("Upload not found; upload the file again.");
  ev.anchorTx = await submitProof(signedXdr, ev.sha256);
  await update<Evidence[]>(PENDING, [], (l) => void l.splice(0, l.length, ...l.filter((x) => x.id !== id)));
  await update<Evidence[]>(KEY, [], (l) => void (l.some((x) => x.sha256 === ev.sha256) || l.push(ev)));
  if (ev.line?.order) await linkInvoice(ev.line.order, ev.id).catch(() => {});
  return ev;
}

// ---------------------------------------------------------------- withdraw (two steps)
// The charity can withdraw an upload it made by mistake, but only while the milestone is not yet
// approved, released or disputed: after that the evidence is part of a decision and stays. The
// upload is not deleted: it stays visible as "withdrawn", with the reason, and the charity signs
// the withdrawal on Stellar (memo = sha256 of the withdrawal record).
export const withdrawRecord = (e: Evidence, reason: string) => `whitedon-evidence-withdrawn|${e.sha256}|campaign:${e.campaign}|milestone:${e.milestone}|reason:${reason}`;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function withdrawable(id: string) {
  const ev = (await listEvidence()).find((e) => e.id === id);
  if (!ev) throw new Error("Upload not found.");
  if (ev.withdrawn) throw new Error("This upload was already withdrawn.");
  const contractId = (await escrowIds())[String(ev.campaign)];
  const m = contractId ? (await getEscrow(contractId, 0)).milestones[ev.milestone] : undefined;
  if (m && (m.approved || m.released || m.disputed || m.resolved))
    throw new Error("This milestone was already approved or disputed, so its evidence stays on the record.");
  return ev;
}

export async function withdrawXdr(id: string, signer: string, reason: string) {
  assertCharity(signer);
  const r = reason.trim().slice(0, 200);
  if (r.length < 4) throw new Error("Say briefly why the upload is withdrawn.");
  const ev = await withdrawable(id);
  return { xdr: await proofXdr(signer, sha(withdrawRecord(ev, r))), reason: r };
}

export async function withdraw(id: string, reason: string, signedXdr: unknown) {
  const ev = await withdrawable(id);
  const r = reason.trim().slice(0, 200);
  const tx = await submitProof(signedXdr, sha(withdrawRecord(ev, r)));
  const w = { at: Math.floor(Date.now() / 1000), reason: r, tx };
  await update<Evidence[]>(KEY, [], (l) => {
    const x = l.find((e) => e.id === id);
    if (x) x.withdrawn = w;
  });
  if (ev.line?.order) await unlinkInvoice(ev.id).catch(() => {});
  return { ...ev, withdrawn: w };
}
