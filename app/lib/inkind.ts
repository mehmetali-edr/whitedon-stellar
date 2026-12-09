// In-kind giving, server side. Need lists and shipments live in the store (off chain).
// When the charity's depot confirms a delivery (or moves a surplus on), the charity signs a
// Stellar transaction in its own wallet whose memo is the sha256 of the receipt record, so the
// receipt has the same public "Verify" proof as a cash gift. The server never signs it.
import "server-only";
import { createHash } from "node:crypto";
import { Memo, Operation, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import { metaById } from "./catalog";
import { ROLES } from "./milestones";
import { PASSPHRASE } from "./stellar";
import { horizon } from "./stellarServer";
import { store } from "./store";
import { receiptRecord, redirectRecord, remaining, type InkindState, type Need, type Shipment } from "./inkindTypes";

/** Starting need lists (item = prices.json name). Some are nearly full so the surplus check is easy to show. */
const SEED: Need[] = [
  { campaign: 1, item: "Thermal blanket", target: 400, received: 372 },
  { campaign: 1, item: "Family tent (4-person)", target: 120, received: 64 },
  { campaign: 1, item: "Hygiene kit", target: 600, received: 210 },
  { campaign: 1, item: "Food parcel (family, 1 week)", target: 300, received: 140 },
  { campaign: 2, item: "Children's book", target: 2500, received: 1180 },
  { campaign: 2, item: "Bookshelf (oak)", target: 20, received: 6 },
  { campaign: 3, item: "Roof tile bundle", target: 400, received: 150 },
  { campaign: 3, item: "Roof insulation (m²)", target: 600, received: 0 },
  { campaign: 4, item: "Pet food (15 kg bag)", target: 200, received: 88 },
  { campaign: 4, item: "Insulated kennel", target: 120, received: 41 },
  { campaign: 4, item: "Thermal blanket", target: 150, received: 30 },
  { campaign: 5, item: "Pine / oak sapling", target: 10000, received: 4200 },
];

const KEY = "inkind";
export async function readInkind(): Promise<InkindState> {
  return (await store.get<InkindState>(KEY)) ?? { needs: structuredClone(SEED), shipments: [] };
}
const save = (s: InkindState) => store.set(KEY, s);

const city = (campaign: number) => metaById(campaign)?.location.split(",")[0] ?? "the campaign depot";
const title = (campaign: number) => metaById(campaign)?.title ?? `Campaign #${campaign}`;
const place = (campaign: number) => `${title(campaign)} (${city(campaign)})`;

function newCode(s: InkindState) {
  const abc = "ABCDEFGHJKLMNPRSTUVYZ23456789";
  let c = "";
  do c = "WD-" + Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
  while (s.shipments.some((x) => x.code === c));
  return c;
}

/** Other campaigns that still need this item, most-needed first. */
export function alternatives(s: InkindState, item: string, except: number) {
  return s.needs
    .filter((n) => n.item === item && n.campaign !== except && metaById(n.campaign))
    .map((n) => ({ campaign: n.campaign, title: title(n.campaign), city: city(n.campaign), left: remaining(s, n.campaign, item) }))
    .filter((a) => a.left > 0)
    .sort((a, b) => b.left - a.left);
}

/** The auditor's look at a pledge before it is accepted: is it still needed here? */
export async function checkPledge(campaign: number, item: string, qty: number) {
  const s = await readInkind();
  const left = remaining(s, campaign, item);
  const alts = alternatives(s, item, campaign);
  if (!s.needs.some((n) => n.campaign === campaign && n.item === item))
    return { ok: false, left: 0, alts, note: `${title(campaign)} does not need ${item.toLowerCase()}.` };
  if (qty <= left) return { ok: true, left, alts, note: `${title(campaign)} still needs ${left} × ${item.toLowerCase()}.` };
  return {
    ok: false,
    left,
    alts,
    note: left > 0
      ? `This campaign needs only ${left} more. The rest would sit in the depot.${alts[0] ? ` ${place(alts[0].campaign)} is waiting for ${alts[0].left}.` : ""}`
      : `This campaign's need for ${item.toLowerCase()} is met.${alts[0] ? ` ${place(alts[0].campaign)} still needs ${alts[0].left}.` : ""}`,
  };
}

export async function pledge(donor: string, campaign: number, item: string, qty: number) {
  qty = Math.floor(qty);
  if (!(qty > 0) || qty > 10000) throw new Error("Enter a valid quantity.");
  const chk = await checkPledge(campaign, item, qty);
  if (!chk.ok) throw Object.assign(new Error(chk.note), { alts: chk.alts, left: chk.left });
  const s = await readInkind();
  const sh: Shipment = { code: newCode(s), donor, campaign, item, qty, status: "pledged", createdAt: Date.now(), notes: [`Auditor: ${chk.note}`] };
  s.shipments.push(sh);
  await save(s);
  return sh;
}

export async function markShipped(donor: string, code: string, tracking: string) {
  const s = await readInkind();
  const sh = s.shipments.find((x) => x.code === code && x.donor === donor);
  if (!sh) throw new Error("Shipment not found for this wallet.");
  if (sh.status !== "pledged") throw new Error("This shipment is already on its way.");
  sh.status = "shipped";
  sh.tracking = tracking.trim().slice(0, 40) || undefined;
  sh.shippedAt = Date.now();
  await save(s);
  return sh;
}

// ---------------------------------------------------------------- charity-signed proofs
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

/** Unsigned no-op tx from the charity's account carrying the record hash as its memo. */
async function proofXdr(signer: string, hash: string) {
  if (signer !== ROLES.serviceProvider) throw new Error("Only the charity's wallet (the escrow service provider) can confirm deliveries.");
  const acct = await horizon().loadAccount(signer);
  return new TransactionBuilder(acct, { fee: "1000", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.bumpSequence({ bumpTo: acct.sequenceNumber() }))
    .addMemo(Memo.hash(hash))
    .setTimeout(300)
    .build()
    .toXDR();
}

/** Checks the signed tx is the charity's and carries exactly this hash, then submits it. */
async function submitProof(signedXdr: string, hash: string) {
  const tx = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE) as Transaction;
  if (tx.source !== ROLES.serviceProvider) throw new Error("The transaction is not from the charity's account.");
  const memo = tx.memo.type === "hash" && tx.memo.value ? Buffer.from(tx.memo.value as Buffer).toString("hex") : "";
  if (memo !== hash) throw new Error("The signed record does not match this delivery.");
  const r = await horizon().submitTransaction(tx);
  return r.hash;
}

type ReceiptIn = { code: string; qty: number; condition: "ok" | "damaged" };
async function receiptFor(i: ReceiptIn) {
  const s = await readInkind();
  const sh = s.shipments.find((x) => x.code === i.code.trim().toUpperCase());
  if (!sh) throw new Error("No shipment with this code.");
  if (sh.status === "received") throw new Error("This shipment was already received.");
  const qty = Math.max(0, Math.floor(i.qty));
  const record = receiptRecord({ code: sh.code, campaign: sh.campaign, item: sh.item, qty, condition: i.condition });
  return { s, sh, qty, record, hash: sha(record) };
}

/** Step 1: the depot asks for the transaction to sign. */
export async function receiveXdr(signer: string, i: ReceiptIn) {
  const { record, hash } = await receiptFor(i);
  return { xdr: await proofXdr(signer, hash), record, hash };
}

/** Step 2: the charity signed it; submit and record what actually arrived. Surplus is flagged. */
export async function receive(i: ReceiptIn & { signedXdr: string }) {
  const { sh, qty, hash } = await receiptFor(i);
  const memoTx = await submitProof(i.signedXdr, hash);
  const s = await readInkind();
  const x = s.shipments.find((y) => y.code === sh.code)!;
  const n = s.needs.find((y) => y.campaign === x.campaign && y.item === x.item)!;
  const usable = i.condition === "damaged" ? 0 : qty;
  const counted = Math.min(usable, Math.max(0, n.target - n.received));
  const surplus = usable - counted;
  n.received += counted;
  if (qty !== x.qty) x.notes.push(`Auditor: ${x.qty} were pledged, ${qty} arrived.`);
  if (i.condition === "damaged") x.notes.push("Auditor: the depot marked the parcel as damaged; it was not counted against the need.");
  if (surplus > 0) {
    const alt = alternatives(s, x.item, x.campaign)[0];
    x.notes.push(`Auditor: ${surplus} over the need.${alt ? ` Suggestion: ${place(alt.campaign)} is waiting for ${alt.left}.` : " No other campaign needs this item right now."}`);
  }
  Object.assign(x, { status: "received", surplus, receivedQty: qty, condition: i.condition, receivedAt: Date.now(), memoTx, recordHash: hash });
  await save(s);
  return { shipment: x, surplus, alts: alternatives(s, x.item, x.campaign) };
}

async function redirectFor(code: string, to: number) {
  const s = await readInkind();
  const sh = s.shipments.find((x) => x.code === code);
  if (!sh || sh.status !== "received") throw new Error("The shipment must be received first.");
  if (sh.redirect) throw new Error("The surplus was already moved on.");
  const dest = s.needs.find((x) => x.campaign === to && x.item === sh.item);
  if (!dest) throw new Error("That campaign does not need this item.");
  const qty = Math.min(sh.surplus ?? 0, Math.max(0, dest.target - dest.received));
  if (!(qty > 0)) throw new Error("There is no surplus to move.");
  const record = redirectRecord({ code: sh.code, from: sh.campaign, to, item: sh.item, qty });
  return { s, sh, dest, qty, hash: sha(record), record };
}

export async function redirectXdr(signer: string, code: string, to: number) {
  const { hash, record } = await redirectFor(code, to);
  return { xdr: await proofXdr(signer, hash), record, hash };
}

/** Moves the surplus of a received shipment to another campaign that needs the item. */
export async function redirectSurplus(code: string, to: number, signedXdr: string) {
  const { hash, qty } = await redirectFor(code, to);
  const memoTx = await submitProof(signedXdr, hash);
  const s = await readInkind();
  const sh = s.shipments.find((x) => x.code === code)!;
  s.needs.find((x) => x.campaign === to && x.item === sh.item)!.received += qty;
  sh.redirect = { to, qty, at: Date.now(), memoTx, recordHash: hash };
  sh.notes.push(`Auditor: ${qty} surplus moved on to ${title(to)}.`);
  await save(s);
  return sh;
}
