// Organization verification, server side. Verified records ship with the repo
// (lib/orgs-verified.json, made by scripts/verify-orgs.mts, every entry pointing at its two signed
// Stellar transactions); new applications and approvals live in the store on top of them.
import "server-only";
import { createHash } from "node:crypto";
import baseline from "./orgs-verified.json";
import { CAMPAIGNS } from "./catalog";
import { ROLES } from "./milestones";
import { proofXdrFrom, submitProofFrom } from "./proof";
import { store, update } from "./store";
import { VERIFIER, applicationRecord, approvalRecord, type OrgRecord } from "./orgTypes";

const KEY = "orgs";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

export async function listOrgs(): Promise<Record<string, OrgRecord>> {
  return { ...(baseline as Record<string, OrgRecord>), ...((await store.get<Record<string, OrgRecord>>(KEY)) ?? {}) };
}

/** Organizations that run a campaign here, with the wallet that runs its escrows. */
export const KNOWN_ORGS = [...new Set(CAMPAIGNS.map((c) => c.org))];

type AppIn = { name: string; wallet: string; licenseNo: string; authority: string };
function cleanApp(b: Partial<AppIn>): AppIn {
  const a = {
    name: String(b.name ?? "").trim(),
    wallet: String(b.wallet ?? ""),
    licenseNo: String(b.licenseNo ?? "").trim().slice(0, 40),
    authority: String(b.authority ?? "").trim().slice(0, 80),
  };
  if (!KNOWN_ORGS.includes(a.name)) throw new Error("Unknown organization.");
  if (a.wallet !== ROLES.serviceProvider) throw new Error("Apply from the wallet that runs this organization's escrows.");
  if (!/^[A-Za-z0-9./-]{3,40}$/.test(a.licenseNo)) throw new Error("Enter the licence or registration number (letters, digits, . / -).");
  if (a.authority.length < 3) throw new Error("Enter the authority that issued the licence.");
  return a;
}

export async function applyXdr(b: Partial<AppIn>) {
  const a = cleanApp(b);
  const cur = (await listOrgs())[a.name];
  if (cur?.status === "verified") throw new Error("This organization is already verified.");
  return { xdr: await proofXdrFrom(a.wallet, sha(applicationRecord(a))) };
}

export async function apply(b: Partial<AppIn> & { signedXdr?: unknown }) {
  const a = cleanApp(b);
  const applyTx = await submitProofFrom(a.wallet, b.signedXdr, sha(applicationRecord(a)));
  const rec: OrgRecord = { ...a, status: "pending", appliedAt: Math.floor(Date.now() / 1000), applyTx };
  await update<Record<string, OrgRecord>>(KEY, {}, (m) => void (m[a.name] = rec));
  return rec;
}

async function pending(name: string) {
  const o = (await listOrgs())[name];
  if (!o) throw new Error("No application from this organization.");
  if (o.status === "verified") throw new Error("Already verified.");
  return o;
}

export async function approveXdr(name: string, signer: unknown) {
  if (signer !== VERIFIER) throw new Error("Only WhiteDon's verification desk wallet can approve organizations.");
  const o = await pending(name);
  return { xdr: await proofXdrFrom(VERIFIER, sha(approvalRecord(o))) };
}

export async function approve(name: string, signedXdr: unknown) {
  const o = await pending(name);
  const verifyTx = await submitProofFrom(VERIFIER, signedXdr, sha(approvalRecord(o)));
  const rec: OrgRecord = { ...o, status: "verified", verifiedAt: Math.floor(Date.now() / 1000), verifyTx };
  await update<Record<string, OrgRecord>>(KEY, {}, (m) => void (m[name] = rec));
  return rec;
}
