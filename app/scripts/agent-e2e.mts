// Campaign agent: draft from one sentence, a random wallet is refused, a changed draft is refused,
// the verified charity's own wallet signs the proposal. Run: APP=... npx -y tsx scripts/agent-e2e.mts
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const APP = process.env.APP ?? "http://127.0.0.1:3500";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const org = Keypair.fromSecret(JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8")).org);
const post = (b: object) => fetch(APP + "/api/campaign-agent", { method: "POST", body: JSON.stringify(b) }).then((r) => r.json());
const signed = (x: string) => {
  const t = TransactionBuilder.fromXDR(x, cfg.networkPassphrase);
  t.sign(org);
  return t.toXDR();
};
let ok = 0;
let bad = 0;
const check = (n: string, c: boolean, x = "") => {
  console.log(c ? "✓" : "✗", n, x);
  if (c) ok++;
  else bad++;
};

const d = await post({ action: "draft", text: "Flash floods hit Rize tonight, 80 families need tents, blankets and hot meals" });
check("draft from one sentence", !!d.title && d.lines?.length > 0 && d.goalUsd > 0, `${d.title} · $${d.goalUsd} · ${d.mode}`);
const stranger = await post({ action: "propose", draft: d, wallet: Keypair.random().publicKey() });
check("unverified wallet is refused", !!stranger.error, String(stranger.error).slice(0, 60));
const p = await post({ action: "propose", draft: d, wallet: org.publicKey() });
check("verified charity gets a proposal to sign", !!p.xdr, p.error ?? p.draft?.org);
const changed = { ...p.draft, lines: [{ item: "Family tent (4-person)", qty: 9999, unit: 999 }] };
const forged = await post({ action: "submit", draft: changed, wallet: org.publicKey(), signedXdr: signed(p.xdr) });
check("a draft changed after signing is refused", !!forged.error, String(forged.error).slice(0, 60));
const p2 = await post({ action: "propose", draft: d, wallet: org.publicKey() });
const s = await post({ action: "submit", draft: p2.draft, wallet: org.publicKey(), signedXdr: signed(p2.xdr) });
check("signed proposal recorded on Stellar", !!s.proposal?.tx, s.proposal?.tx ?? s.error);
const list = await fetch(APP + "/api/campaign-agent").then((r) => r.json());
check("proposal is listed", !!list.proposals?.some((x: { tx: string }) => x.tx === s.proposal?.tx));
console.log(`${ok}/${ok + bad} passed`);
process.exit(bad ? 1 : 0);
