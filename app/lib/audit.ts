// The invoice auditor: clear rules, each flag with its reason and points. It only flags; the
// approver and the release signer decide. Pure (no server code), so it is unit-tested.
import prices from "./prices.json";
import { SUPPLIERS, SECTOR_LABEL, validVkn } from "./suppliers";
import { PLANS } from "./milestones";
import { pricePoints, type PriceCheck } from "./priceRules";

export type Flag = { id: string; label: string; status: "ok" | "warn" | "fail" | "na"; detail: string; points: number };
export type InvoiceLine = { qty: number; item: string; unit: number; supplier: number; vkn: string; invoiceNo: string; date: string; /** Purchase order this invoice answers (see orders). */ order?: string };
/** What the auditor needs to know about earlier invoices (to catch a reused invoice number). */
type Prior = { campaign: number; line?: InvoiceLine };
/** Invoices above this need a closer look; several just under it from one supplier look like a split. */
export const REVIEW_LIMIT = 5000;

function priceFor(item: string) {
  return prices.items.find((p) => new RegExp(p.match, "i").test(item));
}
/** The purchase order an invoice is matched against (a subset of orderTypes.Order, so this file stays pure). */
export type MatchOrder = { id: string; campaign: number; milestone: number; supplierKey: string; vkn: string; line: { item: string; qty: number; unitPrice: number }; total: number; date: string; status: string; confirm?: unknown; invoice?: string };
const ORDER_HOLD = 60;
const sameItem = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase() || (priceFor(a)?.name ?? a) === (priceFor(b)?.name ?? b);

/** Purchase-order matching: same supplier, same item, no more units, no higher price, dated on or after the order. */
export function orderFlags(campaign: number, milestone: number, line: InvoiceLine, orders: MatchOrder[], invoiceId?: string): Flag[] {
  const label = "Purchase order";
  if (!line.order) return [{ id: "order", label, status: "warn", points: 25, detail: "No purchase order: this invoice was not matched to an order placed (and put on Stellar) before the purchase." }];
  const o = orders.find((x) => x.id === line.order);
  if (!o) return [{ id: "order", label, status: "fail", points: ORDER_HOLD, detail: `Purchase order ${line.order} does not exist.` }];
  const bad: string[] = [];
  let points = 0;
  const add = (pts: number, why: string) => { points += pts; bad.push(why); };
  if (o.campaign !== campaign || o.milestone !== milestone) add(ORDER_HOLD, `order ${o.id} is for another delivery`);
  if (o.status === "cancelled") add(ORDER_HOLD, `order ${o.id} was cancelled`);
  if (o.invoice && o.invoice !== invoiceId) add(ORDER_HOLD, `order ${o.id} was already invoiced once`);
  const sup = line.supplier >= 0 ? SUPPLIERS[line.supplier] : null;
  if (!sup || sup.key !== o.supplierKey) add(ORDER_HOLD, "the invoice is from a different supplier than the order");
  if (!o.confirm) add(30, "the supplier has not confirmed the order");
  const d = Date.parse(line.date), od = Date.parse(o.date);
  if (!isNaN(d) && !isNaN(od) && d < od) add(ORDER_HOLD, `the invoice is dated ${line.date}, before the order (${o.date}); it may be an old receipt`);
  if (line.vkn && o.vkn && line.vkn !== o.vkn) add(40, "the tax number is not the one on the order");
  if (!sameItem(line.item, o.line.item)) add(ORDER_HOLD, `the invoice is for "${line.item}", the order for "${o.line.item}"`);
  if (line.qty > o.line.qty) add(ORDER_HOLD, `it bills ${line.qty} units, the order was for ${o.line.qty}`);
  if (line.unit > o.line.unitPrice * 1.005) add(ORDER_HOLD, `unit price ${line.unit} is above the ${o.line.unitPrice} agreed`);
  if (line.qty * line.unit > o.total * 1.01) add(ORDER_HOLD, `the total is more than the order's ${o.total.toLocaleString("en-US")}`);
  return bad.length
    ? [{ id: "order", label, status: points >= ORDER_HOLD ? "fail" : "warn", points: Math.min(points, 80), detail: `Order ${o.id}: ${bad.join("; ")}.` }]
    : [{ id: "order", label, status: "ok", points: 0, detail: `Matches order ${o.id} (placed ${o.date}, confirmed by the supplier): same supplier, item, quantity and price.` }];
}

/** Price-index finding (pre-disaster baseline in a surge): more than 20% above flags, more than 50% holds. */
export function priceIndexFlag(price: PriceCheck | null): Flag[] {
  if (!price || price.level === "unknown") return [];
  const status = price.level === "hold" ? "fail" : price.level === "flag" ? "warn" : "ok";
  return [{ id: "price-index", label: "Price index", status, points: pricePoints(price), detail: price.reason }];
}

export function auditLine(campaign: number, milestone: number, line: InvoiceLine, others: Prior[], extra: Flag[] = []) {
  const flags: Flag[] = [];
  const total = line.qty * line.unit;
  const plan = PLANS[campaign]?.[milestone];
  const p = priceFor(line.item);
  if (p) {
    const st = line.unit > p.max * 1.5 ? "fail" : line.unit > p.max ? "warn" : line.unit < p.min * 0.5 ? "warn" : "ok";
    flags.push({ id: "price", label: "Market price", status: st, points: st === "fail" ? 40 : st === "warn" ? 15 : 0,
      detail: `${p.name}: unit $${line.unit}, market range $${p.min}–$${p.max}.` });
  } else flags.push({ id: "price", label: "Market price", status: "na", points: 5, detail: "No reference price for this item; a person should check it." });

  const sup = line.supplier >= 0 ? SUPPLIERS[line.supplier] : null;
  flags.push(sup
    ? { id: "supplier", label: "Registered supplier", status: "ok", points: 0, detail: `${sup.name}, ${sup.city}, registered since ${sup.since}.` }
    : { id: "supplier", label: "Registered supplier", status: "warn", points: 20, detail: "The supplier is not on the registered list." });
  const vknOk = validVkn(line.vkn);
  flags.push({ id: "vkn", label: "Tax number", status: vknOk ? (sup && sup.vkn !== line.vkn ? "fail" : "ok") : "fail", points: vknOk ? (sup && sup.vkn !== line.vkn ? 30 : 0) : 30,
    detail: !vknOk ? "The tax number's check digit is wrong." : sup && sup.vkn !== line.vkn ? "The tax number does not match the registered supplier's." : "The check digit is valid." });
  if (sup && p) {
    const fit = sup.sectors.includes(p.sector);
    flags.push({ id: "sector", label: "Sector fit", status: fit ? "ok" : "warn", points: fit ? 0 : 15,
      detail: fit ? `The supplier works in ${SECTOR_LABEL[p.sector] ?? p.sector}.` : `The supplier is not registered for this sector (${SECTOR_LABEL[p.sector] ?? p.sector}).` });
  }
  if (plan) {
    const ok = total <= plan.amount * 1.001;
    const recv = sup ? sup.key === plan.receiver : plan.supplier === -1;
    flags.push({ id: "milestone", label: "Milestone amount and receiver", status: ok && recv ? "ok" : "fail", points: ok && recv ? 0 : 35,
      detail: `Invoice $${total.toLocaleString("en-US")}, milestone $${plan.amount.toLocaleString("en-US")}.${recv ? "" : " The payment would go to someone other than the milestone's receiver."}` });
  }
  const reused = others.find((o) => o.line && o.line.invoiceNo && o.line.invoiceNo === line.invoiceNo && o.line.vkn === line.vkn);
  flags.push({ id: "invoice-no", label: "Invoice number", status: !line.invoiceNo ? "warn" : reused ? "fail" : "ok", points: !line.invoiceNo ? 10 : reused ? 40 : 0,
    detail: !line.invoiceNo ? "No invoice number given." : reused ? `This number was already used for campaign #${reused.campaign}.` : "Not used before." });
  // Invoice splitting: several invoices from the same supplier for this campaign within 14 days,
  // each under the single-invoice review limit but together above it.
  const sameSupplier = others.filter((o) => o.campaign === campaign && o.line && o.line.vkn === line.vkn && line.vkn && Math.abs(Date.parse(o.line.date) - Date.parse(line.date)) <= 14 * 86400000);
  const group = [total, ...sameSupplier.map((o) => o.line!.qty * o.line!.unit)];
  const split = group.length >= 2 && group.every((t) => t < REVIEW_LIMIT && t >= REVIEW_LIMIT * 0.5) && group.reduce((a, b) => a + b, 0) > REVIEW_LIMIT;
  flags.push({ id: "split", label: "Invoice splitting", status: split ? "warn" : "ok", points: split ? 25 : 0,
    detail: split
      ? `${group.length} invoices from this supplier within 14 days, each under the ${REVIEW_LIMIT.toLocaleString("en-US")} review limit, together ${group.reduce((a, b) => a + b, 0).toLocaleString("en-US")}. This can be one purchase split to stay under the limit.`
      : "No sign of one purchase split into smaller invoices." });
  // Duplicate billing: same supplier, same items and same total for this campaign under another number.
  const dup = others.find((o) => o.campaign === campaign && o.line && o.line.vkn === line.vkn && o.line.invoiceNo !== line.invoiceNo &&
    o.line.item.trim().toLowerCase() === line.item.trim().toLowerCase() && Math.abs(o.line.qty * o.line.unit - total) < 0.01);
  flags.push({ id: "duplicate", label: "Duplicate billing", status: dup ? "fail" : "ok", points: dup ? 35 : 0,
    detail: dup ? `Same supplier, items and total as invoice ${dup.line!.invoiceNo || "(no number)"} for this campaign, under a different number.` : "No earlier invoice with the same supplier, items and total." });
  const d = Date.parse(line.date);
  const age = (Date.now() - d) / 86400000;
  flags.push({ id: "date", label: "Invoice date", status: isNaN(d) ? "warn" : age < -1 ? "fail" : age > 90 ? "warn" : "ok", points: isNaN(d) ? 10 : age < -1 ? 30 : age > 90 ? 10 : 0,
    detail: isNaN(d) ? "No date." : age < -1 ? "The date is in the future." : age > 90 ? "The invoice is older than 90 days." : "The date is plausible." });
  flags.push(...extra);
  const score = Math.min(100, flags.reduce((s, f) => s + f.points, 0));
  const bad = flags.filter((f) => f.status === "fail" || f.status === "warn");
  const verdict = bad.length === 0
    ? "The auditor found no issue. The approver and the release signer still decide."
    : `The auditor flagged ${bad.length} issue${bad.length > 1 ? "s" : ""}: ${bad.map((f) => f.label.toLowerCase()).join(", ")}. The approver should check before approving and can open a dispute.`;
  return { score, flags, verdict, mode: "rules" as const };
}

