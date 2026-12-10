// Unit tests for the pure rules: the invoice auditor, the tax-number check and the in-kind need math.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { auditLine, REVIEW_LIMIT } from "../lib/audit";
import { SUPPLIERS, validVkn } from "../lib/suppliers";
import { PLANS } from "../lib/milestones";
import { receiptRecord, remaining } from "../lib/inkindTypes";

const today = new Date().toISOString().slice(0, 10);
const clean = { qty: 2400, item: "children's book", unit: PLANS[2][0].amount / 2400, supplier: PLANS[2][0].supplier, vkn: SUPPLIERS[PLANS[2][0].supplier].vkn, invoiceNo: "A-1", date: today };

test("registered suppliers carry valid tax numbers; a wrong check digit fails", () => {
  for (const s of SUPPLIERS) assert.ok(validVkn(s.vkn), s.name);
  const v = SUPPLIERS[0].vkn;
  assert.equal(validVkn(v.slice(0, 9) + ((Number(v[9]) + 1) % 10)), false);
  assert.equal(validVkn("123"), false);
});

test("a clean invoice gets no fail or warn flags", () => {
  const a = auditLine(2, 0, clean, []);
  assert.deepEqual(a.flags.filter((f) => f.status === "fail" || f.status === "warn").map((f) => f.id), []);
  assert.equal(a.score, 0);
});

test("over plan, unregistered supplier and bad tax number are flagged with reasons", () => {
  const a = auditLine(2, 1, { ...clean, item: "reading corner furniture", qty: 1, unit: PLANS[2][1].amount * 1.6, supplier: -1, vkn: "1111111111" }, []);
  const bad = new Set(a.flags.filter((f) => f.status !== "ok").map((f) => f.id));
  for (const id of ["supplier", "vkn", "milestone"]) assert.ok(bad.has(id), id);
  assert.ok(a.score >= 60, String(a.score));
  assert.match(a.verdict, /flagged/);
});

test("a reused invoice number fails; a future date fails", () => {
  const reused = auditLine(2, 0, clean, [{ campaign: 3, line: clean }]);
  assert.equal(reused.flags.find((f) => f.id === "invoice-no")?.status, "fail");
  const future = auditLine(2, 0, { ...clean, date: "2099-01-01" }, []);
  assert.equal(future.flags.find((f) => f.id === "date")?.status, "fail");
});

test("a unit price far above the market range fails", () => {
  const a = auditLine(1, 0, { ...clean, item: "family tent", qty: 10, unit: 999 }, []);
  assert.equal(a.flags.find((f) => f.id === "price")?.status, "fail");
});

test("in-kind: what is on the way counts against the need", () => {
  const needs = [{ campaign: 1, item: "Hygiene kit", target: 100, received: 60 }];
  const ships = [
    { campaign: 1, item: "Hygiene kit", qty: 15, status: "shipped" as const },
    { campaign: 1, item: "Hygiene kit", qty: 99, status: "received" as const },
  ];
  assert.equal(remaining({ needs, shipments: ships }, 1, "Hygiene kit"), 25);
  assert.equal(remaining({ needs, shipments: [{ ...ships[0], qty: 80 }] }, 1, "Hygiene kit"), 0);
  assert.equal(remaining({ needs, shipments: [] }, 2, "Hygiene kit"), 0);
});

test("the signed receipt record is stable", () => {
  assert.equal(receiptRecord({ code: "WD-AAAAA", campaign: 1, item: "Hygiene kit", qty: 5, condition: "ok" }), "whitedon-inkind-receipt|WD-AAAAA|campaign:1|5 x Hygiene kit|ok");
});

test("invoices split under the review limit are flagged; a duplicate under a new number fails", () => {
  const part = { ...clean, item: "children's book", qty: 400, unit: (REVIEW_LIMIT * 0.9) / 400, invoiceNo: "S-2" };
  const a = auditLine(2, 0, part, [{ campaign: 2, line: { ...part, invoiceNo: "S-1", qty: 380 } }]);
  assert.equal(a.flags.find((f) => f.id === "split")?.status, "warn");
  const other = auditLine(2, 0, part, [{ campaign: 3, line: { ...part, invoiceNo: "S-1", qty: 380 } }]);
  assert.equal(other.flags.find((f) => f.id === "split")?.status, "ok");
  const dup = auditLine(2, 0, { ...clean, invoiceNo: "A-2" }, [{ campaign: 2, line: clean }]);
  assert.equal(dup.flags.find((f) => f.id === "duplicate")?.status, "fail");
  assert.equal(auditLine(2, 0, clean, []).flags.find((f) => f.id === "duplicate")?.status, "ok");
});
