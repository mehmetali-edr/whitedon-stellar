// End-to-end Trustless Work test through the app's own API routes. Local testnet keys stand in
// for each role's wallet (donor, org, signer1, signer2, resolver). Dev server must be on :3500.
// Run: npx tsx scripts/tw-e2e.mts [campaignId=1]
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const APP = process.env.APP ?? "http://127.0.0.1:3500";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const secrets = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const kp = (n: string) => Keypair.fromSecret(secrets[n]);
const C = Number(process.argv[2] ?? 1);
const contractId = cfg.campaignEscrows[C];
if (!contractId) throw new Error("No escrow for campaign " + C + " (run tw-setup first)");

async function act(who: string, body: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const k = kp(who);
  const b = await fetch(APP + "/api/tw/build", { method: "POST", body: JSON.stringify({ ...body, contractId, signer: k.publicKey() }) }).then((r) => r.json());
  if (b.error) throw new Error(`${body.action} build: ${b.error}`);
  const tx = TransactionBuilder.fromXDR(b.unsignedXdr, cfg.networkPassphrase);
  tx.sign(k);
  const s = await fetch(APP + "/api/tw/send", { method: "POST", body: JSON.stringify({ signedXdr: tx.toXDR(), ...extra }) }).then((r) => r.json());
  if (s.error) throw new Error(`${body.action} send: ${s.error}`);
  console.log(`✓ ${who} ${body.action}`, s.txHash);
  return s;
}
const upload = async (milestone: number, kind: "invoice" | "delivery", fields: Record<string, string> = {}) => {
  const fd = new FormData();
  const bytes = kind === "invoice" ? `%PDF-1.4\n% invoice ${Date.now()} ${Math.random()}\n%%EOF\n` : `\xff\xd8\xff photo ${Date.now()} ${Math.random()}`;
  fd.append("file", new Blob([bytes], { type: kind === "invoice" ? "application/pdf" : "image/jpeg" }), kind === "invoice" ? "fatura.pdf" : "teslim.jpg");
  fd.append("campaign", String(C)); fd.append("milestone", String(milestone)); fd.append("kind", kind);
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const r = await fetch(APP + "/api/evidence", { method: "POST", body: fd }).then((x) => x.json());
  if (r.error) throw new Error(r.error);
  console.log(`✓ evidence ${kind} m${milestone}`, r.evidence.sha256.slice(0, 12), r.evidence.audit ? `risk ${r.evidence.audit.score}` : "");
};
const escrow = async () => (await fetch(APP + "/api/campaigns").then((r) => r.json())).campaigns.find((c: { id: number }) => c.id === C).escrow;

const plan = (await fetch(APP + "/api/campaigns").then((r) => r.json())).campaigns.find((c: { id: number }) => c.id === C).plan;
const need = plan[0].amount + plan[1].amount;
await act("donor", { action: "fund", amount: need });
await upload(0, "invoice", { qty: "160", item: "family tent", unit: String(plan[0].amount / 160), supplier: String(plan[0].supplier), vkn: "6018472637", invoiceNo: "E2E-" + Date.now(), date: new Date().toISOString().slice(0, 10) });
await upload(0, "delivery");
await act("org", { action: "deliver", index: 0, evidence: "e2e evidence sha256 anchored on stellar" });
await act("signer1", { action: "approve", index: 0 });
await act("signer2", { action: "approve", index: 0 });
await act("signer1", { action: "release", index: 0 });
await act("org", { action: "deliver", index: 1, evidence: "e2e second delivery" });
await act("signer2", { action: "dispute", index: 1, reason: "Fatura tutarı teslim edilen adetle uyuşmuyor" });
await act("resolver", { action: "resolve", index: 1, distributions: [{ address: kp("donor").publicKey(), amount: plan[1].amount }] });
const e = await escrow();
console.log("escrow now:", { balance: e?.balance, deposited: e?.deposited, released: e?.released, milestones: e?.milestones.map((m: { status: string; released: boolean; approvals: unknown; dispute: unknown }) => ({ s: m.status, r: m.released, a: m.approvals, d: m.dispute })) });
