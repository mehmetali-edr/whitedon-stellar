// In-kind e2e: the donor pledges and ships; the charity's key signs the depot receipt (memo = record hash);
// a surplus is moved on with a second signed record. Run: APP=http://localhost:3500 npx -y tsx scripts/inkind-e2e.mts
import fs from "node:fs";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const APP = process.env.APP ?? "http://localhost:3500";
const cfg = JSON.parse(fs.readFileSync("lib/stellar-config.json", "utf8"));
const sec = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const donor = Keypair.fromSecret(sec.donor), org = Keypair.fromSecret(sec.org);
const post = async (b: object) => {
  const r = await fetch(APP + "/api/inkind", { method: "POST", body: JSON.stringify(b) });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  return j;
};
const sign = (xdr: string) => { const t = TransactionBuilder.fromXDR(xdr, cfg.networkPassphrase); t.sign(org); return t.toXDR(); };

// Pick an open need, preferably one another campaign also wants (so the surplus has somewhere to go).
const state = await fetch(APP + "/api/inkind").then((r) => r.json());
const left0 = (n: { campaign: number; item: string; target: number; received: number }) =>
  n.target - n.received - state.shipments.filter((s: any) => s.campaign === n.campaign && s.item === n.item && s.status !== "received").reduce((x: number, s: any) => x + s.qty, 0);
const need = state.needs
  .filter((n: any) => left0(n) >= 2 && left0(n) <= 600)
  .map((n: any) => ({ ...n, alt: state.needs.some((m: any) => m.item === n.item && m.campaign !== n.campaign && left0(m) > 20) }))
  .sort((x: any, y: any) => Number(y.alt) - Number(x.alt) || left0(x) - left0(y))[0];
if (!need) throw new Error("No open need left; reset the demo data first (scripts/demo-reset.mts).");
const { campaign: C, item } = need;
// Pledging more than is needed is refused; the auditor offers the missing amount and alternatives.
const over = await post({ action: "check", campaign: C, item, qty: left0(need) + 12 });
console.log("check", left0(need) + 12, "→", over.ok, "|", over.note);
const left = over.left as number;
const { shipment } = await post({ action: "pledge", address: donor.publicKey(), campaign: C, item, qty: left });
console.log("pledged", shipment.code, shipment.qty);
await post({ action: "ship", address: donor.publicKey(), code: shipment.code, tracking: "TR-12345" });
// The parcel actually had 6 extra units in it.
const got = left + 6;
const b1 = await post({ action: "receive-build", signer: org.publicKey(), code: shipment.code, qty: got, condition: "ok" });
const r1 = await post({ action: "receive", code: shipment.code, qty: got, condition: "ok", signedXdr: sign(b1.xdr) });
console.log("received", r1.shipment.receivedQty, "surplus", r1.surplus, "tx", r1.shipment.memoTx);
const to = r1.alts[0]?.campaign;
if (to) {
  const b2 = await post({ action: "redirect-build", signer: org.publicKey(), code: shipment.code, to });
  const r2 = await post({ action: "redirect", code: shipment.code, to, signedXdr: sign(b2.xdr) });
  console.log("surplus moved to", to, r2.shipment.redirect.qty, "tx", r2.shipment.redirect.memoTx);
}
// A second pledge left open (pledged, not shipped) so the depot screen has something to show.
const p2 = await post({ action: "pledge", address: donor.publicKey(), campaign: 2, item: "Children's book", qty: 120 });
await post({ action: "ship", address: donor.publicKey(), code: p2.shipment.code, tracking: "" });
console.log("open parcel", p2.shipment.code);
// A wrong signer is refused.
try { await post({ action: "receive-build", signer: donor.publicKey(), code: p2.shipment.code, qty: 1, condition: "ok" }); console.log("BAD: donor allowed"); }
catch (e) { console.log("donor as depot refused ✓", (e as Error).message.slice(0, 80)); }
