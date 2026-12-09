// Organiser-entered invoice details (supplier name, tax number, invoice no,
// date). Off chain, next to the Auditor's notes; the on-chain invoice keeps the
// line item, amount, payee and the hash of the document.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { InvoiceMeta } from "./suppliers";

const DATA_DIR = process.env.VERCEL ? "/tmp/whitedon-data" : path.resolve(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "invoice-meta.json");

export function readInvoiceMeta(): Record<string, InvoiceMeta> {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return {};
  }
}

export function saveInvoiceMeta(pda: string, meta: InvoiceMeta) {
  const all = readInvoiceMeta();
  all[pda] = meta;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(all, null, 2));
}
