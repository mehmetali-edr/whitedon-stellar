// Purchase orders, server side (see orderTypes.ts). Every on-chain step is a wallet-signed proof
// (lib/proof.ts): the server builds a no-op transaction whose memo is the SHA-256 of the record, the
// right wallet signs it, and the server checks signer and hash before submitting. WhiteDon holds no
// key: the charity's wallet places and cancels orders, the supplier's wallet confirms them. With no
// wallet, the supplier can confirm with the one-time code the charity passed on; that confirmation
// is recorded by WhiteDon (off chain) and labelled so.
import "server-only";
import { createHash, randomInt } from "node:crypto";
import { metaById } from "./catalog";
import { PLANS } from "./milestones";
import { CHARITY, proofXdrFrom, submitProofFrom } from "./proof";
import { buildPoints, checkPrice } from "./priceIndex";
import { quoteChecks } from "./priceRules";
import { store, update } from "./store";
import { SUPPLIERS } from "./suppliers";
import { cancelRecord, confirmRecord, orderRecord, type Order, type OrderLine, type Quote } from "./orderTypes";

const KEY = "orders";
const PENDING = "orders-pending";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const codeHash = (id: string, code: string) => sha(`whitedon-po-code|${id}|${code.trim()}`);

export const listOrders = async () => (await store.get<Record<string, Order>>(KEY)) ?? {};
export const getOrder = async (id: string) => (await listOrders())[id];
async function put(o: Order) {
  await update<Record<string, Order>>(KEY, {}, (all) => void (all[o.id] = o));
  return o;
}

function newId(taken: Record<string, unknown>) {
  const abc = "ABCDEFGHJKLMNPRSTUVYZ23456789";
  let id = "";
  do id = "PO-" + Array.from({ length: 5 }, () => abc[randomInt(abc.length)]).join("");
  while (taken[id]);
  return id;
}

export type NewOrder = { campaign: number; milestone: number; line: OrderLine; quotes?: Quote[]; quoteReason?: string; signer: string };
type Pending = { order: Order; code: string; at: number };

/** Step 1: check the order and build the transaction the charity's wallet signs (memo = SHA-256 of the order record). */
export async function prepareOrder(b: NewOrder) {
  if (b.signer !== CHARITY) throw new Error("Only the charity's wallet (the escrow service provider) can place orders.");
  const meta = metaById(Number(b.campaign));
  if (!meta) throw new Error("Unknown campaign.");
  const plan = PLANS[meta.id]?.[Number(b.milestone)];
  if (!plan) throw new Error("Choose one of the campaign's deliveries.");
  const sup = SUPPLIERS[plan.supplier];
  if (!sup) throw new Error("This delivery has no registered supplier, so it cannot be ordered here.");
  const qty = Math.round(Number(b.line.qty));
  const unitPrice = Math.round(Number(b.line.unitPrice) * 100) / 100;
  const item = String(b.line.item ?? "").trim().slice(0, 60);
  const unit = String(b.line.unit ?? "piece").trim().slice(0, 20) || "piece";
  if (!item || !(qty > 0) || qty > 1_000_000 || !(unitPrice > 0) || unitPrice > 1_000_000) throw new Error("Enter the item, a quantity and a unit price.");
  const total = Math.round(qty * unitPrice * 100) / 100;
  if (total > plan.amount * 1.001) throw new Error(`The order total ($${total.toLocaleString("en-US")}) is more than this delivery's escrow milestone ($${plan.amount.toLocaleString("en-US")}).`);
  const all = await listOrders();
  const live = Object.values(all).find((o) => o.campaign === meta.id && o.milestone === Number(b.milestone) && o.status !== "cancelled");
  if (live) throw new Error(`Delivery ${Number(b.milestone) + 1} already has order ${live.id}. Cancel it first to place a new one.`);
  // Quotes: above the threshold, 2+ suppliers with files; a non-lowest pick needs a reason.
  const quotes: Quote[] = (Array.isArray(b.quotes) ? b.quotes : []).slice(0, 5).map((q) => {
    const s = SUPPLIERS[Number(q.supplier)];
    return { supplier: Number(q.supplier), supplierName: s?.name ?? "Unknown supplier", amount: Math.round(Number(q.amount) * 100) / 100, name: q.name ? String(q.name).slice(0, 80) : undefined, sha256: /^[0-9a-f]{64}$/.test(String(q.sha256 ?? "")) ? String(q.sha256) : undefined };
  }).filter((q) => SUPPLIERS[q.supplier] && q.amount > 0);
  const qc = quoteChecks(total, plan.supplier, quotes, b.quoteReason ?? "");
  if (!qc.ok) throw new Error(qc.errors.join(" "));
  const points = await buildPoints(Object.values(all));
  const price = checkPrice(points, item, unit, unitPrice, meta.id);
  const id = newId(all);
  const date = new Date().toISOString().slice(0, 10);
  const base = { id, campaign: meta.id, milestone: Number(b.milestone), supplierKey: sup.key, vkn: sup.vkn, line: { item, unit, qty, unitPrice }, total, date, quotes: quotes.length ? quotes : undefined };
  const record = orderRecord(base);
  const hash = sha(record);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const order: Order = {
    ...base,
    supplier: plan.supplier,
    supplierName: sup.name,
    createdAt: Date.now(),
    record,
    hash,
    anchorTx: "",
    status: "open",
    codeHash: codeHash(id, code),
    codeTries: 0,
    quoteReason: quotes.length && !qc.chosenIsLowest ? b.quoteReason?.trim().slice(0, 500) || undefined : undefined,
    price,
  };
  await update<Record<string, Pending>>(PENDING, {}, (m) => {
    for (const [k, v] of Object.entries(m)) if (Date.now() - v.at > 30 * 60_000) delete m[k];
    m[id] = { order, code, at: Date.now() };
  });
  return { id, xdr: await proofXdrFrom(CHARITY, hash), record };
}

/** Step 2: the charity signed; submit it and publish the order. Returns the one-time code (shown once). */
export async function placeOrder(id: string, signedXdr: unknown) {
  const p = (await store.get<Record<string, Pending>>(PENDING))?.[id];
  if (!p) throw new Error("This order draft expired. Place it again.");
  p.order.anchorTx = await submitProofFrom(CHARITY, signedXdr, p.order.hash);
  await put(p.order);
  await update<Record<string, Pending>>(PENDING, {}, (m) => void delete m[id]);
  return { order: p.order, code: p.code };
}

async function open(id: string) {
  const o = await getOrder(String(id));
  if (!o) throw new Error("Order not found.");
  if (o.status === "cancelled") throw new Error("This order was cancelled.");
  if (o.confirm) throw new Error("This order is already confirmed.");
  return o;
}

/** The supplier's wallet signs the confirmation (memo = SHA-256 of "whitedon-po-confirm|id|order hash"). */
export async function confirmXdr(id: string) {
  const o = await open(id);
  return { xdr: await proofXdrFrom(o.supplierKey, sha(confirmRecord(o))), signer: o.supplierKey };
}
export async function confirmByWallet(id: string, signedXdr: unknown) {
  const o = await open(id);
  const tx = await submitProofFrom(o.supplierKey, signedXdr, sha(confirmRecord(o)));
  o.confirm = { by: "wallet", at: Date.now(), tx, signer: o.supplierKey };
  if (o.status === "open") o.status = "confirmed";
  o.codeHash = undefined;
  return put(o);
}

/** No wallet: the one-time code the charity gave the supplier. Five tries. Recorded by WhiteDon, not on chain. */
export async function confirmByCode(id: string, code: string) {
  const o = await open(id);
  if ((o.codeTries ?? 0) >= 5) throw new Error("Too many wrong codes. Ask the charity for a new order.");
  if (!o.codeHash || codeHash(o.id, String(code)) !== o.codeHash) {
    o.codeTries = (o.codeTries ?? 0) + 1;
    await put(o);
    throw new Error(`Wrong code (${5 - o.codeTries} tries left).`);
  }
  o.confirm = { by: "code", at: Date.now() };
  if (o.status === "open") o.status = "confirmed";
  o.codeHash = undefined;
  return put(o);
}

/** Cancel: the charity's wallet signs the reason. */
export async function cancelXdr(id: string, reason: string, signer: string) {
  if (signer !== CHARITY) throw new Error("Only the charity's wallet can cancel an order.");
  const o = await getOrder(String(id));
  if (!o) throw new Error("Order not found.");
  if (o.invoice) throw new Error("This order already has an invoice; withdraw the invoice instead.");
  if (o.status === "cancelled") throw new Error("Already cancelled.");
  const r = reason.trim().slice(0, 200);
  if (r.length < 5) throw new Error("Give a short reason.");
  return { xdr: await proofXdrFrom(CHARITY, sha(cancelRecord(o, r))) };
}
export async function cancelOrder(id: string, reason: string, signedXdr: unknown) {
  const o = await getOrder(String(id));
  if (!o) throw new Error("Order not found.");
  if (o.invoice) throw new Error("This order already has an invoice.");
  const r = reason.trim().slice(0, 200);
  const tx = await submitProofFrom(CHARITY, signedXdr, sha(cancelRecord(o, r)));
  o.cancel = { at: Date.now(), reason: r, tx };
  o.status = "cancelled";
  return put(o);
}

/** Before an invoice is accepted against an order: refuse what can never be right. */
export async function orderForInvoice(id: string, campaign: number, milestone: number) {
  const o = await getOrder(id);
  if (!o) throw new Error(`Purchase order ${id} not found.`);
  if (o.campaign !== campaign || o.milestone !== milestone) throw new Error(`Purchase order ${id} is for another delivery.`);
  if (o.status === "cancelled") throw new Error(`Purchase order ${id} was cancelled.`);
  if (o.invoice) throw new Error(`Purchase order ${id} already has an invoice. One order, one invoice.`);
  return o;
}

export async function linkInvoice(id: string, invoice: string) {
  const o = await getOrder(id);
  if (!o) return;
  o.invoice = invoice;
  o.invoicedAt = Date.now();
  o.status = "invoiced";
  await put(o);
}

/** If the charity withdraws the invoice, the order takes a corrected one. */
export async function unlinkInvoice(invoice: string) {
  const all = await listOrders();
  const o = Object.values(all).find((x) => x.invoice === invoice);
  if (!o) return;
  o.invoice = undefined;
  o.invoicedAt = undefined;
  o.status = o.confirm ? "confirmed" : "open";
  await put(o);
}
