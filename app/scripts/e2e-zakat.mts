// End-to-end check of the zakat wallet path with a brand-new testnet wallet, using the same
// helpers as the browser (lib/stellar.ts) and the app's faucet API. The local key below
// stands in for Freighter. Run with the dev server up:  npx tsx scripts/e2e-zakat.mts
import { Asset, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { HORIZON, NISAB_GOLD_G, PASSPHRASE, SCFG, USDC, TXAU, ZAKAT_ID, a, buildCall, readContract, submitSigned, toUnits } from "../lib/stellar";

const APP = process.env.APP ?? "http://127.0.0.1:3500";
const kp = Keypair.random();
const me = kp.publicKey();
const sign = async (xdrStr: string) => {
  const tx = TransactionBuilder.fromXDR(xdrStr, PASSPHRASE);
  tx.sign(kp);
  return submitSigned(tx.toXDR());
};
const call = async (method: string, args: Parameters<typeof buildCall>[3]) => sign((await buildCall(me, ZAKAT_ID, method, args)).toXDR());
const faucet = () => fetch(APP + "/api/stellar/faucet", { method: "POST", body: JSON.stringify({ address: me }) }).then((r) => r.json());
const wallet = () => fetch(APP + "/api/stellar/wallet?address=" + me).then((r) => r.json());

console.log("wallet", me);
console.log("faucet 1:", await faucet());
const acct = await new Horizon.Server(HORIZON).loadAccount(me);
const trust = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: PASSPHRASE })
  .addOperation(Operation.changeTrust({ asset: new Asset("TXAU", TXAU.issuer) }))
  .addOperation(Operation.changeTrust({ asset: new Asset("USDC", USDC.issuer) }))
  .setTimeout(120).build();
trust.sign(kp);
await new Horizon.Server(HORIZON).submitTransaction(trust);
console.log("faucet 2:", await faucet());
const { price, wallet: w } = await wallet();
const net = w.txau * price.usdPerGram + w.usdc;
const nisab = NISAB_GOLD_G * price.usdPerGram;
console.log({ gold: w.txau, cash: w.usdc, gram: price.usdPerGram.toFixed(2), net: net.toFixed(2), nisab: nisab.toFixed(2) });
console.log("start_hawl (Shafii):", (await call("start_hawl", [a.addr(me), a.u32(1), a.i128(toUnits(net)), a.i128(toUnits(nisab))])).hash);
const left = Number(await readContract(ZAKAT_ID, "seconds_left", [a.addr(me)]));
console.log("waiting", left + 8, "s");
await new Promise((r) => setTimeout(r, (left + 8) * 1000));
const due = Math.floor(net * 0.025 * 100) / 100;
const r = await call("pay_zakat", [
  a.addr(me), a.addr(USDC.sac),
  a.splits([
    { to: SCFG.campaignEscrows["1"], amount: Math.round(due * 0.6 * 100) / 100, kind: 0 },
    { to: SCFG.accounts.signer1, amount: Math.round((due - Math.round(due * 0.6 * 100) / 100) * 100) / 100, kind: 0 },
    { to: SCFG.campaignEscrows["4"], amount: 5, kind: 1 },
  ]),
  a.bool(true),
]);
console.log("pay_zakat:", r.hash, r.value);
console.log("receipts:", (await wallet()).wallet.receipts);
console.log("record:", await fetch(APP + "/api/stellar/zakat-record", { method: "POST", body: JSON.stringify({ hash: r.hash }) }).then((x) => x.json()));
const cs = (await fetch(APP + "/api/campaigns").then((x) => x.json())).campaigns;
for (const id of [1, 4]) { const c = cs.find((x: { id: number }) => x.id === id); console.log("escrow", id, { balance: c.escrow?.balance, deposited: c.escrow?.deposited }); }
