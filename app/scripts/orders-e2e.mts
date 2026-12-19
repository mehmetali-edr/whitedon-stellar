// Purchase orders + Sign in with Stellar, end to end against a running app (testnet):
// role checks, charity sign-in (SEP-53), order placed with the charity's key, supplier confirms
// with its own key, wrong code refused, price check present, then the order is cancelled (signed).
// Uses the local role keys in ../.keys (never committed). Run: APP=http://localhost:3500 npx tsx scripts/orders-e2e.mts
import fs from "node:fs";
import { createHash } from "node:crypto";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { PASSPHRASE } from "../lib/stellar";
import { PLANS } from "../lib/milestones";

const APP = process.env.APP ?? "http://localhost:3500";
const K = JSON.parse(fs.readFileSync("../.keys/stellar-secrets.json", "utf8"));
const org = Keypair.fromSecret(K.org);
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { cond ? pass++ : fail++; console.log(cond ? "ok  " : "FAIL", name, extra); };
const sign = (xdr: string, kp: Keypair) => { const t = TransactionBuilder.fromXDR(xdr, PASSPHRASE); t.sign(kp); return t.toXDR(); };

async function signIn(kp: Keypair) {
  const c = await fetch(APP + "/api/auth", { method: "POST", body: JSON.stringify({ action: "challenge", address: kp.publicKey() }) }).then((r) => r.json());
  const sig = Buffer.from(kp.sign(createHash("sha256").update("Stellar Signed Message:\n" + c.message).digest())).toString("base64");
  const r = await fetch(APP + "/api/auth", { method: "POST", body: JSON.stringify({ action: "verify", message: c.message, signature: sig }) });
  const j = await r.json();
  return { cookie: (r.headers.get("set-cookie") ?? "").split(";")[0], roles: j.roles, error: j.error };
}
const post = (body: unknown, cookie = "") => fetch(APP + "/api/orders", { method: "POST", headers: cookie ? { cookie } : {}, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));

// pick a delivery with a registered supplier and no live order yet
const existing = (await fetch(APP + "/api/orders").then((r) => r.json())).orders as { campaign: number; milestone: number; status: string }[];
const target = Object.entries(PLANS).flatMap(([c, ms]) => ms.map((m, i) => ({ c: Number(c), i, m }))).find((x) => x.m.supplier >= 0 && !existing.some((o) => o.campaign === x.c && o.milestone === x.i && o.status !== "cancelled"));
if (!target) throw new Error("No free delivery to order for.");
const supplier = Keypair.fromSecret(K[`supplier${target.m.supplier + 1}`]);
const line = { item: "Hygiene kit", unit: "piece", qty: 2, unitPrice: 18 };

const anon = await post({ action: "prepare", campaign: target.c, milestone: target.i, line });
ok("no session: placing an order is refused (401)", anon.status === 401, anon.error);
const stranger = await signIn(Keypair.random());
ok("a random wallet can sign in", !!stranger.cookie && !stranger.error);
const strangerTry = await post({ action: "prepare", campaign: target.c, milestone: target.i, line }, stranger.cookie);
ok("a wallet without the role is refused (403)", strangerTry.status === 403, strangerTry.error);
const me = await signIn(org);
ok("the charity signs in and gets its role", !!me.cookie && me.roles?.charity?.length > 0, JSON.stringify(me.roles));
const auth = await fetch(APP + "/api/auth", { headers: { cookie: me.cookie } }).then((r) => r.json());
ok("the session cookie is read back", auth.address === org.publicKey());

const prep = await post({ action: "prepare", campaign: target.c, milestone: target.i, line }, me.cookie);
ok("order prepared (unsigned proof transaction)", !!prep.xdr, prep.error ?? prep.id);
const placed = await post({ action: "place", id: prep.id, signedXdr: sign(prep.xdr, org) }, me.cookie);
ok("order placed: the charity's signed hash is on Stellar", !!placed.order?.anchorTx, placed.error ?? placed.order?.anchorTx);
ok("one-time code returned once", /^\d{6}$/.test(placed.code ?? ""));
ok("price check stored with the order", !!placed.order?.price?.level, placed.order?.price?.reason);
ok("the public order hides the code hash", placed.order && !("codeHash" in placed.order));
const rec = placed.order.record as string;
ok("the record hashes to the anchored hash", createHash("sha256").update(rec).digest("hex") === placed.order.hash);

const wrong = await post({ action: "confirm-code", id: prep.id, code: placed.code === "000000" ? "111111" : "000000" });
ok("a wrong code is refused", wrong.status === 400 && /Wrong code/.test(wrong.error), wrong.error);
const cx = await post({ action: "confirm-xdr", id: prep.id });
const bySomeoneElse = await post({ action: "confirm-wallet", id: prep.id, signedXdr: sign(cx.xdr, org) });
ok("a confirmation signed by another key is refused", bySomeoneElse.status === 400, bySomeoneElse.error);
const conf = await post({ action: "confirm-wallet", id: prep.id, signedXdr: sign(cx.xdr, supplier) });
ok("the supplier confirms with its own key", conf.order?.confirm?.by === "wallet" && !!conf.order?.confirm?.tx, conf.error ?? conf.order?.confirm?.tx);

const view = (await fetch(APP + "/api/orders?id=" + prep.id).then((r) => r.json())).orders[0];
ok("the order list shows it confirmed", view?.status === "confirmed");

const reason = "e2e test order, not a real purchase";
const cxx = await post({ action: "cancel-xdr", id: prep.id, reason }, me.cookie);
const cancelled = await post({ action: "cancel", id: prep.id, reason, signedXdr: sign(cxx.xdr, org) }, me.cookie);
ok("the charity cancels it with a signed reason", cancelled.order?.status === "cancelled" && !!cancelled.order?.cancel?.tx, cancelled.error);
console.log(`\n${pass} passed, ${fail} failed · order ${prep.id}`);
process.exit(fail ? 1 : 0);
