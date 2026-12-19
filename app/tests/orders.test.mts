// Invoice ↔ purchase-order matching (pure rules in lib/audit.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { orderFlags, priceIndexFlag, type MatchOrder, type InvoiceLine } from "../lib/audit";
import { SUPPLIERS } from "../lib/suppliers";

const order: MatchOrder = { id: "PO-TEST1", campaign: 1, milestone: 1, supplierKey: SUPPLIERS[0].key, vkn: SUPPLIERS[0].vkn, line: { item: "Hygiene kit", qty: 10, unitPrice: 18 }, total: 180, date: "2026-12-10", status: "confirmed", confirm: { by: "wallet" } };
const line = (p: Partial<InvoiceLine> = {}): InvoiceLine => ({ qty: 10, item: "Hygiene kit", unit: 18, supplier: 0, vkn: SUPPLIERS[0].vkn, invoiceNo: "A1", date: "2026-12-12", order: "PO-TEST1", ...p });

test("a matching invoice passes", () => {
  const [f] = orderFlags(1, 1, line(), [order]);
  assert.equal(f.status, "ok");
  assert.equal(f.points, 0);
});
test("no order is flagged, not held", () => {
  const [f] = orderFlags(1, 1, line({ order: undefined }), [order]);
  assert.equal(f.status, "warn");
});
test("an invoice dated before the order fails (old receipt)", () => {
  const [f] = orderFlags(1, 1, line({ date: "2026-12-01" }), [order]);
  assert.equal(f.status, "fail");
  assert.match(f.detail, /old receipt/);
});
test("more units, higher price or another supplier fail", () => {
  assert.equal(orderFlags(1, 1, line({ qty: 11 }), [order])[0].status, "fail");
  assert.equal(orderFlags(1, 1, line({ unit: 20 }), [order])[0].status, "fail");
  assert.equal(orderFlags(1, 1, line({ supplier: 1, vkn: SUPPLIERS[1].vkn }), [order])[0].status, "fail");
});
test("an unconfirmed order is a warning", () => {
  const [f] = orderFlags(1, 1, line(), [{ ...order, confirm: undefined, status: "open" }]);
  assert.equal(f.status, "warn");
});
test("price index levels map to flags", () => {
  assert.deepEqual(priceIndexFlag(null), []);
  assert.equal(priceIndexFlag({ level: "hold", reason: "x" } as never)[0].status, "fail");
  assert.equal(priceIndexFlag({ level: "flag", reason: "x" } as never)[0].status, "warn");
});
