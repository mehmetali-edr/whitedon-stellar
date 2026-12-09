// Deploys one Trustless Work multi-release escrow per demo campaign (testnet, v1 REST API) and
// records the contract ids in lib/stellar-config.json. The org account signs the deploy.
// Needs TRUSTLESS_WORK_API_KEY in app/.env.local.   Run: npx -y tsx scripts/tw-setup.mts [campaignId...]
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { CAMPAIGNS } from "../lib/catalog";
import { PLANS, ROLES } from "../lib/milestones";

const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
if (!env.TRUSTLESS_WORK_API_KEY) throw new Error("TRUSTLESS_WORK_API_KEY missing in app/.env.local");
const URL_ = env.TRUSTLESS_WORK_API_URL || "https://dev.api.trustlesswork.com";
const cfgPath = "lib/stellar-config.json";
const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
const secrets = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const org = Keypair.fromSecret(secrets.org);
if (org.publicKey() !== ROLES.serviceProvider) throw new Error("org key does not match ROLES.serviceProvider");

async function post(path: string, body: unknown) {
  const r = await fetch(URL_ + path, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": env.TRUSTLESS_WORK_API_KEY }, body: JSON.stringify(body) });
  const t = await r.text();
  let j: Record<string, unknown>;
  try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 600)}`);
  return j;
}

const only = process.argv.slice(2).map(Number);
const trustline = { address: cfg.tokens.USDC.issuer, symbol: cfg.tokens.USDC.code };
for (const meta of CAMPAIGNS.filter((m) => PLANS[m.id] && (!only.length || only.includes(m.id)))) {
  if (cfg.campaignEscrows[meta.id] && !only.length) { console.log(meta.id, "already", cfg.campaignEscrows[meta.id]); continue; }
  try {
    const r = await post("/deployer/multi-release", {
      signer: org.publicKey(),
      engagementId: `whitedon-${meta.slug}`,
      title: `WhiteDon · ${meta.title}`.slice(0, 80),
      description: `${meta.org} · ${meta.location}. Each delivery is paid only after the approver and a different release signer sign.`,
      platformFee: 0,
      roles: ROLES,
      milestones: PLANS[meta.id].map((m) => ({ description: m.description, amount: m.amount, receiver: m.receiver })),
      trustline,
    });
    const tx = TransactionBuilder.fromXDR(r.unsignedTransaction as string, cfg.networkPassphrase);
    tx.sign(org);
    const sent = await post("/helper/send-transaction", { signedXdr: tx.toXDR() });
    const id = (sent.contractId ?? (sent.escrow as { contractId?: string })?.contractId) as string | undefined;
    console.log(meta.id, meta.slug, "send keys:", Object.keys(sent).join(","), "contractId:", id, "tx", Buffer.from(tx.hash()).toString("hex"));
    if (id) {
      cfg.campaignEscrows[meta.id] = id;
      fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n");
    }
  } catch (e) {
    console.error(meta.id, "FAILED:", (e as Error).message);
  }
}
