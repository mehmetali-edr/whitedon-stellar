// A brand-new wallet donates: no account, no USDC trustline. Mirrors what the donate card does:
// the fund call fails with a trustline error, "Get test USDC" (friendbot + trustline signed by
// the wallet + faucet) fixes it, then the donation goes through. Run: APP=... npx -y tsx scripts/newwallet-e2e.mts [campaign=1]
import fs from "node:fs";
import { Asset, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const APP = process.env.APP ?? "http://127.0.0.1:3500";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const C = String(process.argv[2] ?? 1);
const kp = Keypair.random();
const me = kp.publicKey();
const post = (p: string, b: object) => fetch(APP + p, { method: "POST", body: JSON.stringify(b) }).then((r) => r.json());
const escrows = (await fetch(APP + "/api/campaigns").then((r) => r.json())).campaigns;
const contractId = escrows.find((c: { id: number }) => String(c.id) === C).contractId;
let ok = 0, bad = 0;
const check = (name: string, cond: boolean, extra = "") => { console.log(cond ? "✓" : "✗", name, extra); cond ? ok++ : bad++; };

const before = await post("/api/tw/build", { action: "fund", contractId, signer: me, amount: 5 });
check("fund from a new wallet is refused before setup", !!before.error, String(before.error).slice(0, 90));
let f = await post("/api/stellar/faucet", { address: me });
check("faucet creates the account and asks for the trustline", f.step === "trust", JSON.stringify(f).slice(0, 80));
const h = new Horizon.Server(cfg.horizon);
const acct = await h.loadAccount(me);
const usdc = { code: "USDC", issuer: cfg.tokens.USDC.issuer };
const tx = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: cfg.networkPassphrase })
  .addOperation(Operation.changeTrust({ asset: new Asset("TXAU", cfg.tokens.TXAU.issuer) }))
  .addOperation(Operation.changeTrust({ asset: new Asset(usdc.code, usdc.issuer) }))
  .setTimeout(120).build();
tx.sign(kp);
await h.submitTransaction(tx);
check("wallet signs the trustlines (one signature)", true);
f = await post("/api/stellar/faucet", { address: me });
check("faucet sends test USDC", !f.error && !!f.txs?.length, JSON.stringify(f).slice(0, 80));
const b = await post("/api/tw/build", { action: "fund", contractId, signer: me, amount: 5 });
check("fund builds after setup", !!b.unsignedXdr, b.error ?? "");
const t = TransactionBuilder.fromXDR(b.unsignedXdr, cfg.networkPassphrase);
t.sign(kp);
const s = await post("/api/tw/send", { signedXdr: t.toXDR(), log: { action: "fund", contractId, actor: me, amount: 5 } });
check("donation of $5 lands in the escrow", !s.error && !!s.txHash, s.txHash ?? s.error);
console.log(`${ok}/${ok + bad} passed`);
process.exit(bad ? 1 : 0);
