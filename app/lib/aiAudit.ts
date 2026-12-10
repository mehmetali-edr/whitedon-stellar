// The AI invoice reader (Gemini, optional). It reads the invoice PDF itself, compares it with what
// the charity typed in, and explains anything suspicious in plain English. It only adds flags with
// reasons; it cannot approve or stop money. Without a key, or when the free tier is busy, the rule
// engine's result stands alone and the UI says "Rules".
import "server-only";
import type { Flag, InvoiceLine } from "./audit";
import { geminiJson, hasGemini } from "./gemini";
import { PLANS } from "./milestones";
import { SUPPLIERS } from "./suppliers";

export type AiConcern = { title: string; why: string; severity: "low" | "medium" | "high" };
export type AiReview = {
  model: string;
  summary: string;
  read: { supplier: string; taxNumber: string; invoiceNo: string; date: string; total: number; items: string };
  mismatches: string[];
  concerns: AiConcern[];
};
export type AiStatus = "ran" | "busy" | "off";

const SYSTEM = `You are an invoice auditor for a charity escrow on Stellar. Donors' money is released to a supplier
only after two people approve. You read the attached invoice and help those people: you never approve or reject.
Be factual and brief. Write in plain English for non-accountants. If a field is not on the document, use "" or 0.`;

const str = (x: unknown, n = 200) => (typeof x === "string" ? x.slice(0, n) : "");
function check(x: unknown): Omit<AiReview, "model"> | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const r = (o.read ?? {}) as Record<string, unknown>;
  if (typeof o.summary !== "string") return null;
  const sev = (s: unknown) => (s === "high" || s === "medium" ? s : "low") as AiConcern["severity"];
  return {
    summary: str(o.summary, 400),
    read: { supplier: str(r.supplier, 80), taxNumber: str(r.taxNumber, 20), invoiceNo: str(r.invoiceNo, 40), date: str(r.date, 20), total: Number(r.total) || 0, items: str(r.items, 200) },
    mismatches: (Array.isArray(o.mismatches) ? o.mismatches : []).slice(0, 6).map((m) => str(m, 200)).filter(Boolean),
    concerns: (Array.isArray(o.concerns) ? o.concerns : []).slice(0, 6).map((c) => {
      const k = (c ?? {}) as Record<string, unknown>;
      return { title: str(k.title, 80), why: str(k.why, 300), severity: sev(k.severity) };
    }).filter((c) => c.title),
  };
}

export async function aiReview(input: {
  campaign: number; milestone: number; line: InvoiceLine; mime: string; bytes: Buffer;
  ruleFlags: Flag[]; recent: InvoiceLine[];
}): Promise<{ status: AiStatus; review?: AiReview }> {
  if (!hasGemini()) return { status: "off" };
  if (input.bytes.length > 7 * 1024 * 1024) return { status: "busy" };
  const plan = PLANS[input.campaign]?.[input.milestone];
  const sup = input.line.supplier >= 0 ? SUPPLIERS[input.line.supplier] : null;
  const typed = { ...input.line, supplierName: sup?.name ?? "(not on the register)", total: input.line.qty * input.line.unit };
  const prompt = `The charity typed these invoice fields: ${JSON.stringify(typed)}
The milestone being paid: ${JSON.stringify(plan ?? {})} (amount in USD).
Recent invoices for this campaign: ${JSON.stringify(input.recent.slice(-8))}
The rule engine already found: ${JSON.stringify(input.ruleFlags.filter((f) => f.status === "warn" || f.status === "fail").map((f) => f.label + ": " + f.detail))}

1. Read the attached invoice: supplier, tax number, invoice number, date, total, items.
2. List every difference between the document and the typed fields (mismatches). Empty if they agree or the document is unreadable.
3. List concerns a careful approver should check, each with a plain-English reason: odd prices, vague items, a total that does not add up, signs of one purchase split into several invoices, a duplicate of a recent invoice, a supplier unrelated to the milestone. Do not repeat the rule engine's findings unless you add something.
4. A one or two sentence summary.

Reply with JSON only: {"summary": string, "read": {"supplier": string, "taxNumber": string, "invoiceNo": string, "date": string, "total": number, "items": string}, "mismatches": string[], "concerns": [{"title": string, "why": string, "severity": "low"|"medium"|"high"}]}`;
  const r = await geminiJson(SYSTEM, [{ inline_data: { mime_type: input.mime, data: input.bytes.toString("base64") } }, { text: prompt }], check);
  return r ? { status: "ran", review: { ...r.data, model: r.model } } : { status: "busy" };
}

/** Turn the AI's findings into flags next to the rule engine's (labelled as AI). */
export function aiFlags(review: AiReview): Flag[] {
  const flags: Flag[] = [];
  if (review.mismatches.length)
    flags.push({ id: "ai-document", label: "AI: document vs typed fields", status: "warn", points: 20, detail: review.mismatches.join(" ") });
  for (const [i, c] of review.concerns.entries())
    flags.push({ id: `ai-${i}`, label: `AI: ${c.title}`, status: c.severity === "low" ? "na" : "warn", points: c.severity === "high" ? 15 : c.severity === "medium" ? 8 : 0, detail: c.why });
  return flags;
}
