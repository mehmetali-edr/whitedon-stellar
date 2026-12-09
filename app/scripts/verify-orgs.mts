// Seeds organization verification for the demo (testnet). For each organization below, the charity's
// key signs its application and the verification desk's key signs the approval: two Stellar txs
// whose memos are the sha256 of the records. The result is written to lib/orgs-verified.json.
// "Mevlana District Trust" is left unverified on purpose, so the demo can show the apply → approve flow.
// Run: npx -y tsx scripts/verify-orgs.mts
import fs from "node:fs";
import { createHash } from "node:crypto";
import { Horizon, Keypair, Memo, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { CAMPAIGNS } from "../lib/catalog";
import { applicationRecord, approvalRecord, type OrgRecord } from "../lib/orgTypes";

const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const sec = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const org = Keypair.fromSecret(sec.org), verifier = Keypair.fromSecret(sec.verifier);
const h = new Horizon.Server(cfg.horizon);
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
async function proof(k: Keypair, record: string) {
  const acct = await h.loadAccount(k.publicKey());
  const tx = new TransactionBuilder(acct, { fee: "1000", networkPassphrase: cfg.networkPassphrase })
    .addOperation(Operation.bumpSequence({ bumpTo: acct.sequenceNumber() }))
    .addMemo(Memo.hash(sha(record))).setTimeout(60).build();
  tx.sign(k);
  return (await h.submitTransaction(tx)).hash;
}
const LEAVE_OUT = "Mevlana District Trust";
const out: Record<string, OrgRecord> = {};
let n = 0;
for (const name of [...new Set(CAMPAIGNS.map((c) => c.org))]) {
  if (name === LEAVE_OUT) continue;
  n++;
  const a = { name, wallet: org.publicKey(), licenseNo: `DEMO-TR-2026-${String(100 + n).padStart(4, "0")}`, authority: "Demo charity registry (testnet, not a real licence)" };
  const applyTx = await proof(org, applicationRecord(a));
  const verifyTx = await proof(verifier, approvalRecord({ ...a, applyTx }));
  const now = Math.floor(Date.now() / 1000);
  out[name] = { ...a, status: "verified", appliedAt: now, applyTx, verifiedAt: now, verifyTx };
  console.log("✓", name, applyTx.slice(0, 10), verifyTx.slice(0, 10));
}
fs.writeFileSync("lib/orgs-verified.json", JSON.stringify(out, null, 2) + "\n");
console.log("wrote lib/orgs-verified.json");
