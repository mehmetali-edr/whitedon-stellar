// Writes sample receipts to ../docs/sample-receipt*.pdf (to check the layout). Run: npx tsx scripts/receipt-pdf.mts
import fs from "node:fs";
import { buildReceipt } from "../lib/receiptPdf";
const donor = "GA37EZOPDOYIFT7LUMMGCMV5UZOI4UNU7QOPYID4ADASF6PVRRRYD3PK";
const a = await buildReceipt({ kind: "zakat", amount: 188.02, donor, campaign: "Earthquake emergency relief", madhhab: "Hanafi", tx: "60a5410b8805d25b603526ea158fb339bf7cbabafc83402da5030523f221cf8c", at: 1796842030 }, "https://whitedon-stellar.vercel.app");
fs.writeFileSync("../docs/sample-receipt.pdf", Buffer.from(a.output("arraybuffer")));
console.log("ok");
