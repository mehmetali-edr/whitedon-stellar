// Clean slate for recording the demo (testnet only).
//
//   npx -y tsx scripts/demo-reset.mts --escrows 2,5     fresh escrows for these campaigns + drop their log/evidence
//   npx -y tsx scripts/demo-reset.mts --inkind          need lists back to the seed, parcels cleared
//   npx -y tsx scripts/demo-reset.mts --orgs            verification back to lib/orgs-verified.json (drops new applications/approvals)
//   npx -y tsx scripts/demo-reset.mts --all             all six escrows, all logs and evidence, in-kind
//   add --env .env.live to act on the hosted store     (first: npx vercel env pull .env.live)
//
// Escrows already on chain stay there (with their history); the app simply points the campaign at
// the new contract through the store's "escrows" map, so no redeploy of the site is needed.
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { CAMPAIGNS } from "../lib/catalog";
import { PLANS, ROLES } from "../lib/milestones";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] ?? "" : null; };
const all = args.includes("--all");
const escrowList = all ? CAMPAIGNS.filter((m) => PLANS[m.id]).map((m) => m.id) : (opt("--escrows") ?? "").split(",").filter(Boolean).map(Number);
const inkind = all || args.includes("--inkind");
const orgs = all || args.includes("--orgs");
if (!escrowList.length && !inkind && !orgs) {
  console.log("Nothing to do. Use --escrows 2,5, --inkind and/or --orgs, or --all. Add --env .env.live for the hosted site.");
  process.exit(0);
}

const readEnv = (f: string) => fs.existsSync(f)
  ? Object.fromEntries(fs.readFileSync(f, "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"(.*)"$/, "$1")]))
  : {};
const env: Record<string, string> = { ...readEnv(".env.local"), ...readEnv(opt("--env") ?? "") };

// ---------------------------------------------------------------- the same store the app uses
const REDIS_URL = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
const REDIS_TOKEN = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
const DIR = ".data/store";
const redis = async (cmd: unknown[]) => {
  const r = await fetch(REDIS_URL!, { method: "POST", headers: { Authorization: `Bearer ${REDIS_TOKEN}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error("Storage error: " + (j.error ?? r.status));
  return j.result;
};
const get = async <T,>(k: string): Promise<T | null> => {
  if (REDIS_URL && REDIS_TOKEN) { const v = await redis(["GET", "whitedon:" + k]); return v == null ? null : JSON.parse(v); }
  try { return JSON.parse(fs.readFileSync(`${DIR}/${k}.json`, "utf8")); } catch { return null; }
};
const set = async (k: string, v: unknown) => {
  if (REDIS_URL && REDIS_TOKEN) return void (await redis(["SET", "whitedon:" + k, JSON.stringify(v)]));
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(`${DIR}/${k}.json`, JSON.stringify(v, null, 2));
};
const del = async (k: string) => {
  if (REDIS_URL && REDIS_TOKEN) return void (await redis(["DEL", "whitedon:" + k]));
  fs.rmSync(`${DIR}/${k}.json`, { force: true });
};
console.log("store:", REDIS_URL && REDIS_TOKEN ? "upstash" : `local files (${DIR})`);
if (opt("--env") !== null && !(REDIS_URL && REDIS_TOKEN)) throw new Error("No Upstash credentials in " + opt("--env") + "; the hosted site has no shared store to reset.");

// ---------------------------------------------------------------- fresh escrows
if (escrowList.length) {
  if (!env.TRUSTLESS_WORK_API_KEY) throw new Error("TRUSTLESS_WORK_API_KEY missing in app/.env.local");
  const TW = env.TRUSTLESS_WORK_API_URL || "https://dev.api.trustlesswork.com";
  const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
  const org = Keypair.fromSecret(JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8")).org);
  if (org.publicKey() !== ROLES.serviceProvider) throw new Error("org key does not match ROLES.serviceProvider");
  const post = async (path: string, body: unknown) => {
    const r = await fetch(TW + path, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": env.TRUSTLESS_WORK_API_KEY }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 400)}`);
    return j as Record<string, any>;
  };
  const map = (await get<Record<string, string>>("escrows")) ?? {};
  const old = new Set<string>();
  for (const id of escrowList) {
    const meta = CAMPAIGNS.find((m) => m.id === id);
    if (!meta || !PLANS[id]) throw new Error("Unknown campaign " + id);
    old.add(map[String(id)] ?? cfg.campaignEscrows[id]);
    const r = await post("/deployer/multi-release", {
      signer: org.publicKey(),
      engagementId: `whitedon-${meta.slug}-${Date.now().toString(36)}`,
      title: `WhiteDon · ${meta.title}`.slice(0, 80),
      description: `${meta.org} · ${meta.location}. Each delivery is paid only after the approver and a different release signer sign.`,
      platformFee: 0,
      roles: ROLES,
      milestones: PLANS[id].map((m) => ({ description: m.description, amount: m.amount, receiver: m.receiver })),
      trustline: { address: cfg.tokens.USDC.issuer, symbol: cfg.tokens.USDC.code },
    });
    const tx = TransactionBuilder.fromXDR(r.unsignedTransaction, cfg.networkPassphrase);
    tx.sign(org);
    const sent = await post("/helper/send-transaction", { signedXdr: tx.toXDR() });
    const cid = sent.contractId ?? sent.escrow?.contractId;
    if (!cid) throw new Error("No contract id for campaign " + id);
    map[String(id)] = cid;
    await set("escrows", map);
    console.log(`campaign ${id} → new escrow ${cid}`);
  }
  // drop the action log, evidence and "closed" mark of those campaigns
  const log = (await get<{ campaign: number; contractId: string }[]>("twlog")) ?? [];
  await set("twlog", log.filter((l) => !escrowList.includes(l.campaign) && !old.has(l.contractId)));
  const ev = (await get<{ campaign: number }[]>("evidence")) ?? [];
  await set("evidence", ev.filter((e) => !escrowList.includes(e.campaign)));
  await del("evidence-pending");
  const closed = (await get<Record<string, number>>("closed")) ?? {};
  for (const id of escrowList) delete closed[String(id)];
  await set("closed", closed);
  console.log("cleared log, evidence and close marks for", escrowList.join(", "));
}

if (inkind) {
  await del("inkind");
  console.log("in-kind: need lists back to the seed, parcels cleared");
}
if (orgs) {
  await del("orgs");
  console.log("orgs: back to the verified list in the repo");
}
console.log("done. The site picks this up within a minute (escrow reads are cached briefly).");
