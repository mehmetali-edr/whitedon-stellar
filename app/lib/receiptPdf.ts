// Donation / zakat receipt as a PDF, made in the browser (nothing is sent anywhere).
// It carries the Stellar transaction and a QR code to the tracking page, so anyone can check it.
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { expert } from "./stellar";

export type ReceiptInput = {
  kind: "zakat" | "sadaqah" | "donation";
  amount: number;
  donor: string;
  campaign?: string;
  /** For a zakat-year receipt: the whole year's zakat and sadaqah and the number of campaigns. */
  year?: { year: number; zakat: number; sadaqah: number; splits: number };
  madhhab?: string;
  tx?: string;
  contract?: string;
  at: number;
};

const money = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " USDC (testnet)";

export async function downloadReceipt(r: ReceiptInput) {
  const doc = await buildReceipt(r, location.origin);
  doc.save(`whitedon-${r.kind}-receipt-${(r.tx ?? String(r.year?.year ?? r.at)).slice(0, 10)}.pdf`);
}

export async function buildReceipt(r: ReceiptInput, origin: string) {
  const doc = new jsPDF({ unit: "mm", format: "a5" });
  const W = doc.internal.pageSize.getWidth();
  const brand: [number, number, number] = [122, 52, 26];
  doc.setFillColor(...brand);
  doc.rect(0, 0, W, 26, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("WhiteDon", 12, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(r.kind === "zakat" ? "Zakat receipt" : r.kind === "sadaqah" ? "Sadaqah receipt" : "Donation receipt", 12, 19);
  doc.text(new Date(r.at * 1000).toLocaleString("en-GB", { timeZone: "UTC" }) + " UTC", W - 12, 19, { align: "right" });

  doc.setTextColor(30, 20, 16);
  let y = 38;
  const row = (label: string, value: string, mono = false) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(120, 100, 90);
    doc.text(label.toUpperCase(), 12, y);
    doc.setTextColor(30, 20, 16);
    doc.setFont(mono ? "courier" : "helvetica", mono ? "normal" : "normal");
    doc.setFontSize(mono ? 8 : 10.5);
    const lines = doc.splitTextToSize(value, W - 24);
    doc.text(lines, 12, y + 5);
    y += 6 + lines.length * (mono ? 3.6 : 4.6) + 3;
  };
  row("Amount", money(r.amount));
  if (r.year) row("Zakat year " + r.year.year, `${money(r.year.zakat)} zakat${r.year.sadaqah ? ` + ${money(r.year.sadaqah)} sadaqah` : ""}, split over ${r.year.splits} campaigns`);
  row("Type", r.kind === "zakat" ? "Zakat (paid with the intention of zakat, niyyah confirmed in the contract)" : r.kind === "sadaqah" ? "Sadaqah (voluntary charity)" : "Donation to a campaign escrow");
  if (r.madhhab) row("Madhhab chosen", r.madhhab);
  if (r.campaign) row("Campaign", r.campaign);
  row("Donor wallet", r.donor, true);
  if (r.tx) row("Stellar transaction", r.tx, true);
  else if (r.contract) row("Zakat contract", r.contract, true);

  const qrTarget = r.tx ? `${origin}/track/${r.tx}` : r.contract ? expert("contract", r.contract) : origin;
  const qr = await QRCode.toDataURL(qrTarget, { margin: 1, width: 300 });
  const qy = Math.max(y + 2, 120);
  doc.addImage(qr, "PNG", 12, qy, 34, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(doc.splitTextToSize(r.tx ? "Scan to see where this money went, step by step, with every Stellar transaction." : "Scan to open the zakat contract on Stellar.", W - 62), 50, qy + 6);
  doc.setTextColor(122, 52, 26);
  doc.textWithLink(r.tx ? "Open on stellar.expert" : "Open the contract", 50, qy + 20, { url: r.tx ? expert("tx", r.tx) : qrTarget });

  doc.setTextColor(120, 100, 90);
  doc.setFontSize(7.5);
  const foot = "Not a tax receipt. This is a Stellar TESTNET demo: no real money moved. The transaction above is the proof of payment; anyone can verify it on the public ledger.";
  doc.text(doc.splitTextToSize(foot, W - 24), 12, doc.internal.pageSize.getHeight() - 14);
  return doc;
}
