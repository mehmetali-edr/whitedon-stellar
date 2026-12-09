// Invoice PDFs and delivery photos: hash, optional IPFS pin, the auditor's flags, and a Stellar
// anchor transaction that the charity signs in its own wallet (memo = the file's sha256).
// An upload stays pending (and hidden) until the charity has signed its anchor.
// The auditor only flags with reasons; the two human approvers decide in their own wallets.
import "server-only";
import { createHash } from "node:crypto";
import { auditLine, type Flag, type InvoiceLine } from "./audit";
import { assertCharity, proofXdr, submitProof } from "./proof";
import { store, update } from "./store";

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

// ---------------------------------------------------------------- add (two steps)
const PENDING = "evidence-pending";

/** Step 1: hash, pin and audit the file; returns the anchor tx for the charity's wallet to sign. */
export async function addEvidence(input: { signer: string; campaign: number; milestone: number; kind: Evidence["kind"]; name: string; mime: string; bytes: Buffer; line?: InvoiceLine }) {
  assertCharity(input.signer);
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
    audit: input.kind === "invoice" && input.line ? auditLine(input.campaign, input.milestone, input.line, all) : undefined,
  };
  await update<Evidence[]>(PENDING, [], (l) => {
    const i = l.findIndex((x) => x.id === ev.id);
    if (i >= 0) l.splice(i, 1);
    l.push(ev);
    if (l.length > 40) l.splice(0, l.length - 40);
  });
  return { evidence: ev, xdr };
}

/** Step 2: the charity signed the anchor; submit it and publish the evidence. */
export async function anchorEvidence(id: string, signedXdr: unknown) {
  const pending = (await store.get<Evidence[]>(PENDING)) ?? [];
  const ev = pending.find((e) => e.id === id);
  if (!ev) throw new Error("Upload not found; upload the file again.");
  ev.anchorTx = await submitProof(signedXdr, ev.sha256);
  await update<Evidence[]>(PENDING, [], (l) => void l.splice(0, l.length, ...l.filter((x) => x.id !== id)));
  await update<Evidence[]>(KEY, [], (l) => void (l.some((x) => x.sha256 === ev.sha256) || l.push(ev)));
  return ev;
}
