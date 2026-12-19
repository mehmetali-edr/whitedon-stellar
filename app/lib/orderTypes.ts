// Purchase orders, shared by the browser and the server. The flow that answers "how do you know it
// isn't an old receipt?": the charity places the order FIRST (its hash goes on Stellar with a date,
// signed in the charity's own wallet), the supplier confirms it with its own wallet (or a one-time
// code), and only an invoice that matches an open, confirmed order (same supplier, same item, no
// more units, no higher price, dated on or after the order) passes without a hold. Each order belongs
// to one escrow milestone, whose receiver is the supplier: the release pays the supplier directly.

export type OrderLine = { item: string; unit: string; qty: number; unitPrice: number };
export type Quote = { supplier: number; supplierName: string; amount: number; name?: string; sha256?: string };
export type OrderStatus = "open" | "confirmed" | "invoiced" | "cancelled";

export type Order = {
  id: string;
  campaign: number;
  /** The escrow milestone this order buys for (its receiver is the supplier). */
  milestone: number;
  /** Index into SUPPLIERS. */
  supplier: number;
  supplierKey: string;
  supplierName: string;
  vkn: string;
  line: OrderLine;
  total: number;
  /** Order date, YYYY-MM-DD (the day it was anchored). */
  date: string;
  createdAt: number;
  /** The exact text whose SHA-256 the charity's wallet signed into a memo. */
  record: string;
  hash: string;
  anchorTx: string;
  status: OrderStatus;
  confirm?: { by: "wallet" | "code"; at: number; tx?: string; signer?: string };
  codeHash?: string;
  codeTries?: number;
  /** Evidence id of the invoice matched to this order. */
  invoice?: string;
  invoicedAt?: number;
  /** Supplier quotes collected before the order (required above the quote threshold). Their hashes are part of the signed record. */
  quotes?: Quote[];
  /** Why a quote other than the lowest was picked (shown to the signers). */
  quoteReason?: string;
  /** Price comparison when the order was placed (see priceRules.ts). */
  price?: import("./priceRules").PriceCheck;
  cancel?: { at: number; reason: string; tx: string };
};

const quotesText = (q?: Quote[]) => (q?.length ? `|quotes:${q.map((x) => `${x.supplier}:${x.amount}:${x.sha256 ?? ""}`).join(",")}` : "");

export const orderRecord = (o: Pick<Order, "id" | "campaign" | "milestone" | "supplierKey" | "vkn" | "line" | "total" | "date" | "quotes">) =>
  `whitedon-po|${o.id}|campaign:${o.campaign}|milestone:${o.milestone}|supplier:${o.supplierKey}|vkn:${o.vkn}|${o.line.qty} x ${o.line.item} (${o.line.unit}) @ ${o.line.unitPrice}|total:${o.total}|date:${o.date}${quotesText(o.quotes)}`;
export const confirmRecord = (o: Pick<Order, "id" | "hash">) => `whitedon-po-confirm|${o.id}|${o.hash}`;
export const cancelRecord = (o: Pick<Order, "id" | "hash">, reason: string) => `whitedon-po-cancel|${o.id}|${o.hash}|${reason}`;

export const STATUS_TEXT: Record<OrderStatus | "paid", string> = {
  open: "Waiting for the supplier",
  confirmed: "Confirmed by the supplier",
  invoiced: "Invoiced, waiting for delivery and signers",
  paid: "Paid to the supplier",
  cancelled: "Cancelled",
};

/** Public view: never the one-time code's hash. */
export type PublicOrder = Omit<Order, "codeHash" | "codeTries">;
export const publicOrder = ({ codeHash: _c, codeTries: _t, ...o }: Order): PublicOrder => o;

/** The unit an item is sold in, read from its catalogue name ("Roof insulation (m²)" → m²). */
export function unitOf(name: string) {
  const m = name.match(/\(([^)]+)\)\s*$/);
  if (!m) return "piece";
  const u = m[1].trim();
  if (/^m²$|^m2$/i.test(u)) return "m²";
  const bag = u.match(/(\d+\s*kg)\s*bag/i);
  if (bag) return `${bag[1].replace(/\s+/g, " ")} bag`;
  return /person|week|oak/i.test(u) ? "piece" : u;
}

/** The steps an order goes through, for the timeline. */
export const ORDER_STEPS = ["Order on Stellar", "Supplier confirmed", "Invoice matched", "Delivery photo", "Paid to supplier"] as const;
export function stepOf(o: Pick<Order, "status" | "confirm">, photo: boolean, paid: boolean) {
  if (paid) return 5;
  if (o.status === "invoiced") return photo ? 4 : 3;
  return o.confirm ? 2 : 1;
}
