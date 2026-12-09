// SEP-7 e2e: acts as the phone wallet. Creates a web+stellar:tx request for the donor, parses the URI
// as a wallet would, signs the XDR with the donor's key and POSTs it (form-encoded `xdr`) to the
// callback. Also checks that a different transaction is refused by the callback.
// Run: APP=http://localhost:3500 npx -y tsx scripts/sep7-e2e.mts [campaign=1] [amount=5]
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const APP = process.env.APP ?? "http://localhost:3500";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const donor = Keypair.fromSecret(JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8")).donor);
const campaign = Number(process.argv[2] ?? 1), amount = Number(process.argv[3] ?? 5);

const r = await fetch(APP + "/api/sep7", { method: "POST", body: JSON.stringify({ campaign, donor: donor.publicKey(), amount }) }).then((x) => x.json());
if (r.error) throw new Error(r.error);
// --- the wallet's side
if (!r.uri.startsWith("web+stellar:tx?")) throw new Error("not a SEP-7 tx request");
const q = new URLSearchParams(r.uri.slice("web+stellar:tx?".length));
const xdr = q.get("xdr")!, callback = q.get("callback")!, passphrase = q.get("network_passphrase")!;
console.log("uri ok · params:", [...q.keys()].join(","), "· msg:", q.get("msg")?.slice(0, 60) + "…");
if (passphrase !== cfg.networkPassphrase) throw new Error("wrong network passphrase");
if (!callback.startsWith("url:")) throw new Error("callback must start with url:");
const tx = TransactionBuilder.fromXDR(xdr, passphrase);
// a forged transaction (same request id, different tx) must be refused
const other = await fetch(APP + "/api/sep7", { method: "POST", body: JSON.stringify({ campaign, donor: donor.publicKey(), amount: amount + 1 }) }).then((x) => x.json());
const otherTx = TransactionBuilder.fromXDR(other.xdr, passphrase);
otherTx.sign(donor);
const bad = await fetch(callback.slice(4), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ xdr: otherTx.toXDR() }).toString() }).then((x) => x.json());
console.log("forged tx refused:", bad.error);
tx.sign(donor);
const cb = await fetch(callback.slice(4), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ xdr: tx.toXDR() }).toString() }).then((x) => x.json());
console.log("callback:", cb);
const st = await fetch(APP + "/api/sep7?id=" + r.id).then((x) => x.json());
console.log("status:", st.status, st.tx ? `https://stellar.expert/explorer/testnet/tx/${st.tx}` : st.error);
const t = await fetch(APP + "/api/track/" + st.tx).then((x) => x.json());
console.log("track:", t.parts?.[0]?.title, t.parts?.[0]?.amount);
