// Deploys one Trustless Work multi-release escrow per demo campaign (testnet) and records the
// contract ids in lib/stellar-config.json. The org account signs the deploy as escrow admin.
// Needs TRUSTLESS_WORK_API_KEY in app/.env.local.   Run: npx tsx scripts/tw-setup.mts [campaignId...]
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { TrustlessWorkClient, development, formatApiErrorMessage } from "@trustless-work/escrow-js";
import { CAMPAIGNS } from "../lib/catalog";
import { APPROVALS_TARGET, PLANS, ROLES, STATUS } from "../lib/milestones";

const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
if (!env.TRUSTLESS_WORK_API_KEY) throw new Error("TRUSTLESS_WORK_API_KEY missing in app/.env.local");
const cfgPath = "lib/stellar-config.json";
const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
const secrets = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const org = Keypair.fromSecret(secrets.org);
const tw = new TrustlessWorkClient({ baseURL: env.TRUSTLESS_WORK_API_URL || development, apiKey: env.TRUSTLESS_WORK_API_KEY, timeoutMs: 60_000 });

const only = process.argv.slice(2).map(Number);
for (const meta of CAMPAIGNS.filter((m) => PLANS[m.id] && (!only.length || only.includes(m.id)))) {
  if (cfg.campaignEscrows[meta.id] && !only.length) { console.log(meta.id, "already", cfg.campaignEscrows[meta.id]); continue; }
  try {
    const r = await tw.rest.deployEscrow({
      signer: org.publicKey(),
      engagementId: `whitedon-${meta.slug}`,
      title: `WhiteDon · ${meta.title}`.slice(0, 80),
      description: `${meta.org} · ${meta.location}. Funds are released per delivery after two independent approvals.`,
      platformFee: 0,
      roles: ROLES,
      milestones: PLANS[meta.id].map((m) => ({ description: m.description, status: STATUS.pending, approvalsTarget: APPROVALS_TARGET, amount: m.amount, receiver: m.receiver })),
      trustline: { contractId: cfg.tokens.TUSDC.sac, symbol: "TUSDC" },
    }, "multi-release");
    const tx = TransactionBuilder.fromXDR(r.unsignedXdr, cfg.networkPassphrase);
    tx.sign(org);
    const sent = await tw.rest.sendTransaction(tx.toXDR());
    const id = sent.contractId ?? r.contractId;
    cfg.campaignEscrows[meta.id] = id;
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n");
    console.log(meta.id, meta.slug, id, "tx", sent.txHash);
  } catch (e) {
    console.error(meta.id, "FAILED:", formatApiErrorMessage(e));
  }
}
