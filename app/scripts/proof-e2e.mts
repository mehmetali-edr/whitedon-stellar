// Real document hash + delivery photo after payment, end to end. No money moves.
// 1. a file whose browser hash does not match is refused; 2. a delivery photo for a milestone that is
// already paid is hashed, signed by the charity's wallet and anchored; 3. the public verifier matches the
// exact file against the memo on Stellar; 4. one changed byte gives no match; 5. it shows on the track data.
// Run: APP=https://whitedon.tech npx -y tsx scripts/proof-e2e.mts [campaign=2]
import fs from "node:fs";
import { createHash } from "node:crypto";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const APP = process.env.APP ?? "http://127.0.0.1:3600";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const org = Keypair.fromSecret(JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8")).org);
const C = Number(process.argv[2] ?? 2);
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "✓" : "✗"} ${name} ${extra}`); };
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

// a tiny valid PNG with a unique trailing chunk, so each run is a new file
const png = Buffer.concat([
  Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a6a40000000049454e44ae426082", "hex"),
  Buffer.from(`delivery ${Date.now()} ${Math.random()}`),
]);
const form = (claimed: string) => {
  const fd = new FormData();
  fd.append("file", new Blob([png], { type: "image/png" }), `delivery-${Date.now()}.png`);
  for (const [k, v] of Object.entries({ campaign: C, milestone: 0, kind: "delivery", signer: org.publicKey(), sha256: claimed })) fd.append(k, String(v));
  return fd;
};

const bad = await fetch(APP + "/api/evidence", { method: "POST", body: form("0".repeat(64)) }).then((r) => r.json());
ok("a wrong browser hash is refused", !!bad.error && /hash/.test(bad.error), bad.error?.slice(0, 60));

const h = sha(png);
const u = await fetch(APP + "/api/evidence", { method: "POST", body: form(h) }).then((r) => r.json());
if (u.error) throw new Error(u.error);
const t = TransactionBuilder.fromXDR(u.xdr, cfg.networkPassphrase);
const memo = "memo" in t && t.memo.value && typeof t.memo.value !== "string" ? Buffer.from(t.memo.value).toString("hex") : "";
ok("record and memo carry the file's own SHA-256", u.evidence.sha256 === h && memo === h);
t.sign(org);
const a = await fetch(APP + "/api/evidence/anchor", { method: "POST", body: JSON.stringify({ id: u.evidence.id, signedXdr: t.toXDR(), ticket: u.ticket }) }).then((r) => r.json());
ok("charity-signed photo anchored on a paid milestone", !!a.evidence?.anchorTx, a.evidence?.anchorTx ?? a.error);

const v = await fetch(APP + "/api/evidence/verify?sha256=" + h).then((r) => r.json());
ok("verifier: exact file matches the memo on Stellar", v.found && v.onChain?.memoMatches && v.onChain.source === org.publicKey(), v.evidence?.campaignTitle);

const changed = Buffer.from(png);
changed[changed.length - 1] ^= 1;
const n = await fetch(APP + "/api/evidence/verify?sha256=" + sha(changed)).then((r) => r.json());
ok("verifier: one changed byte gives no match", n.found === false);

const camp = await fetch(APP + "/api/campaigns").then((r) => r.json());
const c = camp.campaigns.find((x: { id: number }) => x.id === C);
ok("photo listed on the campaign", c.evidence.some((e: { sha256: string }) => e.sha256 === h), `milestone released: ${!!c.escrow?.milestones?.[0]?.released}`);

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
