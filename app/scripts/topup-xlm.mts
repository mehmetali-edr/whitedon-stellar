// Testnet only: adds ~10,000 XLM to a local demo account by funding a throwaway account with
// friendbot and merging it in. Run: npx -y tsx scripts/topup-xlm.mts donor [times=1]
import fs from "node:fs";
import { Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const secrets = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const who = process.argv[2] ?? "donor";
const times = Number(process.argv[3] ?? 1);
const dest = Keypair.fromSecret(secrets[who]).publicKey();
const h = new Horizon.Server(cfg.horizon);
for (let i = 0; i < times; i++) {
  const tmp = Keypair.random();
  const r = await fetch("https://friendbot.stellar.org/?addr=" + tmp.publicKey());
  if (!r.ok) throw new Error("friendbot " + r.status);
  const acct = await h.loadAccount(tmp.publicKey());
  const tx = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: cfg.networkPassphrase })
    .addOperation(Operation.accountMerge({ destination: dest })).setTimeout(60).build();
  tx.sign(tmp);
  await h.submitTransaction(tx);
}
const a = await h.loadAccount(dest);
console.log(who, "XLM", a.balances.find((b) => b.asset_type === "native")?.balance);
