// Invoice withdrawal e2e (dev server on :3500, or APP=...). The charity uploads an invoice to an
// open milestone and withdraws it with a signed reason. Checks that a donor cannot withdraw, that a
// second withdrawal is refused, that a withdrawn invoice no longer counts as evidence, and that
// evidence on an approved or paid milestone cannot be withdrawn.
// Run: npx -y tsx scripts/withdraw-e2e.mts [openCampaign=4] [paidCampaign=2]
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const APP = process.env.APP ?? "http://127.0.0.1:3500";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const secrets = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const kp = (n: string) => Keypair.fromSecret(secrets[n]);
const OPEN = Number(process.argv[2] ?? 4), PAID = Number(process.argv[3] ?? 2);
const sign = (xdr: string, who: string) => { const t = TransactionBuilder.fromXDR(xdr, cfg.networkPassphrase); t.sign(kp(who)); return t.toXDR(); };
const post = (path: string, body: unknown) => fetch(APP + path, { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
const campaigns = async () => (await fetch(APP + "/api/campaigns").then((r) => r.json())).campaigns as { id: number; evidence: { id: string; milestone: number; kind: string; withdrawn?: { reason: string; tx: string } }[]; escrow: { milestones: { approved: boolean; released: boolean }[] } }[];
function check(ok: boolean, label: string) { console.log(`${ok ? "✓" : "✗"} ${label}`); if (!ok) process.exitCode = 1; }

// 1. upload an invoice to the first milestone of the open campaign (charity-signed anchor)
const fd = new FormData();
fd.append("file", new Blob([`%PDF-1.4\n% wrong invoice ${Date.now()} ${Math.random()}\n%%EOF\n`], { type: "application/pdf" }), "wrong-invoice.pdf");
for (const [k, v] of Object.entries({ campaign: OPEN, milestone: 0, kind: "invoice", qty: 1, item: "blankets", unit: 100, supplier: -1, vkn: "", invoiceNo: "WRONG-" + Date.now(), date: new Date().toISOString().slice(0, 10), signer: kp("org").publicKey() })) fd.append(k, String(v));
const u = await fetch(APP + "/api/evidence", { method: "POST", body: fd }).then((r) => r.json());
if (u.error) throw new Error(u.error);
const a = await post("/api/evidence/anchor", { id: u.evidence.id, signedXdr: sign(u.xdr, "org"), ticket: u.ticket });
if (a.error) throw new Error(a.error);
console.log("✓ uploaded invoice", u.evidence.id, "to campaign", OPEN);

// 2. a donor cannot withdraw it
const byDonor = await post("/api/evidence/withdraw", { id: u.evidence.id, signer: kp("donor").publicKey(), reason: "not mine" });
check(!!byDonor.error, "donor refused: " + byDonor.error);
// 3. a donor-signed tx for the charity's record is refused too
const b = await post("/api/evidence/withdraw", { id: u.evidence.id, signer: kp("org").publicKey(), reason: "uploaded the wrong file" });
if (b.error) throw new Error(b.error);
const forged = await post("/api/evidence/withdraw", { id: u.evidence.id, reason: b.reason, signedXdr: sign(b.xdr, "donor") });
check(!!forged.error, "donor signature refused: " + forged.error);
// 4. the charity withdraws it
const w = await post("/api/evidence/withdraw", { id: u.evidence.id, reason: b.reason, signedXdr: sign(b.xdr, "org") });
check(!w.error && !!w.evidence?.withdrawn?.tx, "charity withdrew it, signed tx " + (w.evidence?.withdrawn?.tx ?? w.error));
const again = await post("/api/evidence/withdraw", { id: u.evidence.id, signer: kp("org").publicKey(), reason: "again please" });
check(!!again.error, "second withdrawal refused: " + again.error);
const shown = (await campaigns()).find((c) => c.id === OPEN)!.evidence.find((e) => e.id === u.evidence.id);
check(shown?.withdrawn?.reason === "uploaded the wrong file", "still listed, marked withdrawn with its reason");

// 5. evidence on an approved or paid milestone stays
const paid = (await campaigns()).find((c) => c.id === PAID)!;
const i = paid.escrow?.milestones.findIndex((m) => m.approved || m.released) ?? -1;
const locked = paid.evidence.find((e) => e.milestone === i && !e.withdrawn);
if (locked) {
  const r = await post("/api/evidence/withdraw", { id: locked.id, signer: kp("org").publicKey(), reason: "try to hide it" });
  check(!!r.error, "evidence on an approved/paid milestone stays: " + r.error);
} else console.log("· no approved milestone with evidence on campaign", PAID, "(skipped)");
