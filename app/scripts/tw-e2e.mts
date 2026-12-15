// End-to-end Trustless Work test through the app's own API routes. Local testnet keys stand in
// for each role's wallet (donor, org, signer1, signer2, resolver). Dev server must be on :3500.
// Run: npx -y tsx scripts/tw-e2e.mts [campaignId=5]  (NO_CLOSE=1 keeps the campaign open)
// Flow: buy USDC on the testnet DEX → fund → invoice + photo → deliver → approve (signer1) →
// release (signer2) → deliver #2 → dispute (signer1) → resolve (resolver) → withdraw remainder.
import fs from "node:fs";
import { Asset, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { SUPPLIERS } from "../lib/suppliers";

const APP = process.env.APP ?? "http://127.0.0.1:3500";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const secrets = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const kp = (n: string) => Keypair.fromSecret(secrets[n]);
const C = Number(process.argv[2] ?? 5);
// the escrow the app uses for this campaign (the store may point it at a fresh one, see demo-reset)
const contractId: string = (await (await fetch(APP + "/api/campaigns")).json()).campaigns.find((c: { id: number }) => c.id === C)?.contractId;
if (!contractId) throw new Error("No escrow for campaign " + C + " (run tw-setup first)");
const expert = (k: string, id: string) => `https://stellar.expert/explorer/testnet/${k}/${id}`;

async function act(who: string, body: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const k = kp(who);
  const full = { ...body, contractId, signer: k.publicKey() };
  const b = await fetch(APP + "/api/tw/build", { method: "POST", body: JSON.stringify(full) }).then((r) => r.json());
  if (b.error) throw new Error(`${body.action} build: ${b.error}`);
  const tx = TransactionBuilder.fromXDR(b.unsignedXdr, cfg.networkPassphrase);
  tx.sign(k);
  const log = { action: body.action, contractId, actor: k.publicKey(), amount: body.amount, index: body.index, reason: body.reason };
  const s = await fetch(APP + "/api/tw/send", { method: "POST", body: JSON.stringify({ signedXdr: tx.toXDR(), log, ...extra }) }).then((r) => r.json());
  if (s.error) throw new Error(`${body.action} send: ${s.error}`);
  console.log(`✓ ${who.padEnd(8)} ${String(body.action).padEnd(8)} ${expert("tx", s.txHash)}`);
  return s;
}
const upload = async (milestone: number, kind: "invoice" | "delivery", fields: Record<string, string> = {}) => {
  const fd = new FormData();
  const bytes = kind === "invoice" ? `%PDF-1.4\n% invoice ${Date.now()} ${Math.random()}\n%%EOF\n` : `\xff\xd8\xff photo ${Date.now()} ${Math.random()}`;
  fd.append("file", new Blob([bytes], { type: kind === "invoice" ? "application/pdf" : "image/jpeg" }), kind === "invoice" ? "invoice.pdf" : "delivery.jpg");
  fd.append("campaign", String(C)); fd.append("milestone", String(milestone)); fd.append("kind", kind);
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  fd.append("signer", kp("org").publicKey());
  const u = await fetch(APP + "/api/evidence", { method: "POST", body: fd }).then((x) => x.json());
  if (u.error) throw new Error(u.error);
  // the charity signs the anchor (memo = file sha256) in its own wallet
  const t = TransactionBuilder.fromXDR(u.xdr, cfg.networkPassphrase);
  t.sign(kp("org"));
  const r = await fetch(APP + "/api/evidence/anchor", { method: "POST", body: JSON.stringify({ id: u.evidence.id, signedXdr: t.toXDR(), ticket: u.ticket }) }).then((x) => x.json());
  if (r.error) throw new Error(r.error);
  console.log(`✓ evidence ${kind} m${milestone} sha256 ${r.evidence.sha256.slice(0, 12)}… ${r.evidence.audit ? `risk ${r.evidence.audit.score}` : ""} ${r.evidence.anchorTx ? expert("tx", r.evidence.anchorTx) : ""}`);
  return r.evidence;
};
const campaign = async () => (await fetch(APP + "/api/campaigns").then((r) => r.json())).campaigns.find((c: { id: number }) => c.id === C);

// 1. donor buys enough Circle testnet USDC on the DEX
const c0 = await campaign();
const plan = c0.plan as { amount: number; supplier: number; receiver: string }[];
const extra = 10;
const need = plan[0].amount + plan[1].amount + extra;
const h = new Horizon.Server(cfg.horizon);
const donor = kp("donor");
const USDC = new Asset(cfg.tokens.USDC.code, cfg.tokens.USDC.issuer);
const have = Number((await h.loadAccount(donor.publicKey())).balances.find((b: any) => b.asset_code === "USDC" && b.asset_issuer === USDC.issuer)?.balance ?? 0);
if (have < need) {
  const acct = await h.loadAccount(donor.publicKey());
  const tx = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: cfg.networkPassphrase })
    .addOperation(Operation.pathPaymentStrictReceive({ sendAsset: Asset.native(), sendMax: String(Math.ceil((need - have) * 0.6)), destination: donor.publicKey(), destAsset: USDC, destAmount: (need - have).toFixed(7), path: [] }))
    .setTimeout(60).build();
  tx.sign(donor);
  const r = await h.submitTransaction(tx);
  console.log(`✓ donor bought ${(need - have).toFixed(2)} USDC on the DEX ${expert("tx", r.hash)}`);
}

// 2. escrow flow
await act("donor", { action: "fund", amount: need });
// first invoice: a clean one (matching reference item, registered supplier, its real tax number)
const ITEM: Record<number, [string, number]> = { 1: ["family tent", 160], 2: ["children's book", 2400], 5: ["pine sapling", 10000] };
const [item0, qty0] = ITEM[C] ?? ["delivery", 1];
await upload(0, "invoice", { qty: String(qty0), item: item0, unit: String(plan[0].amount / qty0), supplier: String(plan[0].supplier), vkn: plan[0].supplier >= 0 ? SUPPLIERS[plan[0].supplier].vkn : "", invoiceNo: "E2E-" + Date.now(), date: new Date().toISOString().slice(0, 10) });
await upload(0, "delivery");
await act("org", { action: "deliver", index: 0, evidence: "invoice+photo sha256 anchored on Stellar (see WhiteDon evidence log)" });
await act("signer1", { action: "approve", index: 0 });
// release signer must be a different person than the approver
await act("signer2", { action: "release", index: 0 });
await upload(1, "invoice", { qty: "1", item: "planting crew and furniture", unit: String(plan[1].amount * 1.6), supplier: "-1", vkn: "1111111111", invoiceNo: "E2E-B-" + Date.now(), date: new Date().toISOString().slice(0, 10) });
await act("org", { action: "deliver", index: 1, evidence: "second delivery evidence" });
await act("signer1", { action: "dispute", index: 1, reason: "Invoice is above plan and the supplier is unregistered (flagged by the auditor)" });
await act("resolver", { action: "resolve", index: 1, distributions: [{ address: donor.publicKey(), amount: plan[1].amount }] });
if (!process.env.NO_CLOSE) await act("resolver", { action: "withdraw", distributions: [{ address: donor.publicKey(), amount: extra }] }, { closeCampaign: C });

const c = await campaign();
const e = c.escrow;
console.log("escrow", expert("contract", contractId));
console.log({ balance: e?.balance, deposited: e?.deposited, released: e?.released, closedAt: c.closedAt, milestones: e?.milestones.map((m: any) => ({ status: m.status, approved: m.approved, released: m.released, disputed: m.disputed, resolved: m.resolved, reason: m.disputeReason })) });
