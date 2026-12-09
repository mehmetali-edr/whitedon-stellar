// AI Auditor agent. Reads a pending invoice and runs a list of explainable
// checks: market price, arithmetic, supplier registry and tax number, sector
// fit, invoice number reuse, date, duplicate or split invoices and the vault
// balance. Each check says what it found. The sum is a 0-100 risk score; a
// score at or above HOLD_AT puts a HOLD on the invoice (every signer must then
// approve). The Auditor writes score and hold on chain with its own key and
// can never approve or move funds.
//
// Rules always run. When an LLM key is set, the model reads the same findings
// and writes the plain-language verdict; it may raise the score, never lower
// a rule hold.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { PublicKey, Transaction } from "@solana/web3.js";
import prices from "./prices.json";
import { metaById } from "./catalog";
import { geminiJson, hasGemini } from "./gemini";
import { usd, type AuditCheck, type AuditNote, type CampaignView, type ChainState, type InvoiceView } from "./chain";
import { keys, programAs, saveAuditNote, sendTx } from "./server";
import { readInvoiceMeta } from "./invoiceMeta";
import { SECTOR_TR, supplierByKey, validVkn } from "./suppliers";

export const HOLD_AT = 60;
const DAY = 86400;

type Parsed = { qty: number; item: string; unit: number } | null;
export function parseLine(desc: string): Parsed {
  const m = desc.match(/^\s*([\d,.]+)\s*[×x]\s*(.+?)\s*@\s*\$?([\d,.]+)/i);
  if (!m) return null;
  return { qty: Number(m[1].replace(/,/g, "")), item: m[2], unit: Number(m[3].replace(/,/g, "")) };
}
function priceFor(item: string) {
  return prices.items.find((p) => new RegExp(p.match, "i").test(item));
}

/** Deterministic checks. Cheap, explainable, always on. */
export function ruleAudit(inv: InvoiceView, c: CampaignView, state: ChainState) {
  const metas = readInvoiceMeta();
  const meta = metas[inv.pda];
  const checks: AuditCheck[] = [];
  const add = (id: string, label: string, status: AuditCheck["status"], detail: string, points = 0) =>
    checks.push({ id, label, status, detail, points });

  const line = parseLine(inv.description);
  const ref = line ? priceFor(line.item) : undefined;
  const reg = supplierByKey(inv.payee);

  // 1. Market price
  if (!line) {
    add("price", "Piyasa fiyatı", "fail", "Fatura kalem kalem yazılmamış (adet × kalem @ birim fiyat), fiyatı kontrol edilemiyor.", 25);
  } else if (!ref) {
    add("price", "Piyasa fiyatı", "warn", `"${line.item}" için referans fiyat yok; bir kişinin kontrol etmesi gerekiyor.`, 15);
  } else {
    const ratio = line.unit / ref.max;
    const range = `${usd(ref.min)}–${usd(ref.max)}`;
    if (ratio > 1.25)
      add("price", "Piyasa fiyatı", "fail", `Birim fiyat ${usd(line.unit)}, ${ref.tr} için makul aralığın (${range}) %${Math.round((ratio - 1) * 100)} üzerinde.`, Math.min(65, Math.round((ratio - 1) * 120)));
    else if (ratio > 1.05)
      add("price", "Piyasa fiyatı", "warn", `Birim fiyat ${usd(line.unit)}, ${ref.tr} için olağan ${range} aralığının biraz üzerinde.`, 15);
    else if (line.unit < ref.min * 0.5)
      add("price", "Piyasa fiyatı", "warn", `Birim fiyat ${usd(line.unit)}, piyasanın (${range}) çok altında. Kalite veya miktar sahada doğrulanmalı.`, 10);
    else add("price", "Piyasa fiyatı", "ok", `Birim fiyat ${usd(line.unit)}, ${ref.tr} için makul aralıkta (${range}).`);
  }

  // 2. Arithmetic
  if (line) {
    const expect = line.qty * line.unit;
    if (Math.abs(expect - inv.amount) > 1)
      add("math", "Tutar hesabı", "fail", `Toplam ${usd(inv.amount)}, ama ${line.qty} × ${usd(line.unit)} = ${usd(expect)}.`, 30);
    else add("math", "Tutar hesabı", "ok", `${line.qty} × ${usd(line.unit)} = ${usd(inv.amount)}, toplam doğru.`);
  } else add("math", "Tutar hesabı", "na", "Kalem bilgisi olmadığı için hesap kontrol edilemedi.");

  // 3. Supplier registry and tax number
  if (reg) {
    if (meta && meta.vkn && meta.vkn !== reg.vkn)
      add("supplier", "Tedarikçi ve VKN", "fail", `Faturadaki VKN (${meta.vkn}) kayıtlı tedarikçi ${reg.name} ile uyuşmuyor. Sahte fatura şüphesi.`, 60);
    else add("supplier", "Tedarikçi ve VKN", "ok", `${reg.name} kayıtlı tedarikçi (VKN ${reg.vkn}, ${reg.city}, kuruluş ${reg.since}).`);
  } else if (!meta) {
    add("supplier", "Tedarikçi ve VKN", "warn", "Ödeme kayıtlı olmayan bir tedarikçiye gidiyor.", 20);
  } else if (!validVkn(meta.vkn)) {
    add("supplier", "Tedarikçi ve VKN", "fail", `${meta.supplierName || "Tedarikçi"}: VKN ${meta.vkn || "yok"} geçersiz, kontrol hanesi tutmuyor. Sahte fatura şüphesi.`, 60);
  } else {
    add("supplier", "Tedarikçi ve VKN", "warn", `${meta.supplierName} kayıtlı değil. VKN biçimi geçerli ama ilk kez fatura kesiyor; sahada doğrulanmalı.`, 20);
  }

  // 4. Does this supplier normally sell this item?
  if (reg && ref) {
    if (reg.sectors.includes(ref.sector)) add("sector", "Tedarikçi–kalem uyumu", "ok", `${reg.name} ${reg.sectors.map((s) => SECTOR_TR[s]).join(" ve ")} alanında; ${ref.tr} satması olağan.`);
    else add("sector", "Tedarikçi–kalem uyumu", "warn", `${reg.name} ${reg.sectors.map((s) => SECTOR_TR[s]).join(" ve ")} firması; ${ref.tr} (${SECTOR_TR[ref.sector]}) satması olağan dışı.`, 20);
  } else add("sector", "Tedarikçi–kalem uyumu", "na", reg ? "Kalem katalogda yok, uyum kontrol edilemedi." : "Tedarikçi kayıtlı değil, sektörü bilinmiyor.");

  // 5. Invoice number reuse
  if (!meta) add("number", "Fatura numarası", "na", "Eski kayıt: fatura numarası girilmemiş.");
  else if (!meta.invoiceNo.trim()) add("number", "Fatura numarası", "warn", "Fatura numarası boş.", 10);
  else {
    const reused = Object.entries(metas).find(
      ([pda, m]) => pda !== inv.pda && m.vkn === meta.vkn && m.invoiceNo.trim().toUpperCase() === meta.invoiceNo.trim().toUpperCase() &&
        state.invoices.some((o) => o.pda === pda)
    );
    if (reused) add("number", "Fatura numarası", "fail", `${meta.invoiceNo} numaralı fatura bu tedarikçiden daha önce de gönderilmiş. Aynı fatura ikinci kez ödenmeye çalışılıyor olabilir.`, 60);
    else add("number", "Fatura numarası", "ok", `${meta.invoiceNo} numarası daha önce kullanılmamış.`);
  }

  // 6. Date
  if (!meta?.date) add("date", "Fatura tarihi", "na", "Fatura tarihi girilmemiş.");
  else {
    const t = Date.parse(meta.date) / 1000;
    const now = Date.now() / 1000;
    if (!Number.isFinite(t)) add("date", "Fatura tarihi", "warn", "Fatura tarihi okunamıyor.", 10);
    else if (t > now + DAY) add("date", "Fatura tarihi", "fail", `Fatura tarihi (${meta.date}) ileri bir tarih. Henüz kesilmemiş bir fatura ödenemez.`, 40);
    else if (t < now - 90 * DAY) add("date", "Fatura tarihi", "warn", `Fatura ${Math.round((now - t) / DAY)} gün önce kesilmiş; kampanyayla ilgisi kontrol edilmeli.`, 10);
    else add("date", "Fatura tarihi", "ok", `Fatura tarihi (${meta.date}) makul.`);
  }

  // 7. Duplicate or split invoices
  const others = state.invoices.filter((o) => o.pda !== inv.pda && o.campaign === inv.campaign && o.status !== "vetoed");
  const twin = others.find((o) => o.description.toLowerCase() === inv.description.toLowerCase());
  const split = ref && others.find((o) => o.payee === inv.payee && Math.abs(o.time - inv.time) < 3 * DAY && priceFor(parseLine(o.description)?.item ?? "")?.name === ref.name);
  if (twin) add("dup", "Mükerrer / bölünmüş fatura", "fail", "Bu kampanya için birebir aynı kalem daha önce de gönderilmiş.", 25);
  else if (split) add("dup", "Mükerrer / bölünmüş fatura", "warn", `Aynı tedarikçiden 3 gün içinde aynı kalem için ikinci fatura (${usd(split.amount)}). Onay sınırını aşmamak için bölünmüş olabilir.`, 20);
  else add("dup", "Mükerrer / bölünmüş fatura", "ok", "Benzer veya bölünmüş bir fatura yok.");

  // 8. Vault balance
  const available = c.raised - c.spent;
  if (inv.amount > available) add("vault", "Kasa ve bütçe", "fail", `Fatura (${usd(inv.amount)}) kilitli hesaptaki bakiyeyi (${usd(available)}) aşıyor.`, 10);
  else if (c.raised > 0 && inv.amount > 0.4 * c.raised) add("vault", "Kasa ve bütçe", "warn", `Fatura tek seferde toplanan paranın büyük kısmını istiyor (pay: %${Math.round((inv.amount / c.raised) * 100)}).`, 10);
  else add("vault", "Kasa ve bütçe", "ok", `Kasada ${usd(available)} var. Faturanın kasadaki payı: %${available > 0 ? Math.round((inv.amount / available) * 100) : 0}.`);

  const score = Math.max(0, Math.min(100, 5 + checks.reduce((s, k) => s + k.points, 0)));
  const reasons = checks.filter((k) => k.status === "fail" || k.status === "warn").map((k) => k.detail);
  return { score, hold: score >= HOLD_AT, reasons, checks, line, ref, meta };
}

const Verdict = z.object({
  risk_score: z.number().int().min(0).max(100),
  hold: z.boolean(),
  verdict: z.string().describe("One sentence a donor can read, in Turkish."),
  reasons: z.array(z.string()).describe("2-4 short, concrete findings with numbers, in Turkish."),
});

const SYSTEM = `You are WhiteDon's AI Auditor. A charity campaign has submitted a supplier invoice to be paid from donor funds.
Judge whether the invoice looks fairly priced and legitimate. You get the result of each deterministic check (price, arithmetic, supplier and tax number, sector fit, invoice number reuse, date, duplicates or split invoices, vault balance) and the campaign's history.
Score risk 0-100. Set hold=true when the price is clearly inflated, the math is wrong, the supplier or tax number looks fake, the invoice number was used before, it duplicates an earlier invoice, or it is otherwise suspicious; a hold means every signer, not just the threshold, must approve.
You cannot approve or pay; humans decide. Be concise and factual. Never invent facts that are not in the input.
Write the verdict and every reason in Turkish. Amounts in the input are Turkish lira (₺); keep them in ₺. Never mention crypto, blockchain or Solana.`;

async function llmAudit(inv: InvoiceView, c: CampaignView, state: ChainState, rules: ReturnType<typeof ruleAudit>) {
  const meta = metaById(c.id);
  const history = state.invoices
    .filter((o) => o.campaign === c.id && o.pda !== inv.pda)
    .slice(0, 10)
    .map((o) => `- ${displayDescription(o.description)} = ${usd(o.amount)} (${o.status})`)
    .join("\n");
  const input = `Campaign: ${meta?.title ?? c.title} (${meta?.location ?? ""}), raised ${usd(c.raised)}, spent ${usd(c.spent)}.
Invoice: "${displayDescription(inv.description)}" total ${usd(inv.amount)}.
Supplier on invoice: ${rules.meta ? `${rules.meta.supplierName}, VKN ${rules.meta.vkn}, invoice no ${rules.meta.invoiceNo}, date ${rules.meta.date}` : "not given"}.
Checks (rule score ${rules.score}):
${rules.checks.map((k) => `- [${k.status}] ${k.label}: ${k.detail}`).join("\n")}
Earlier invoices in this campaign:
${history || "(none)"}`;

  if (hasGemini()) return geminiJson(SYSTEM, input, Verdict);
  const res = await new Anthropic().messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(Verdict) },
    system: SYSTEM,
    messages: [{ role: "user", content: input }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) return null;
  return res.parsed_output;
}

/** One Turkish sentence a donor can read, from the rule findings. */
export function ruleVerdict(rules: { hold: boolean; checks: AuditCheck[] }) {
  const worst = [...rules.checks].filter((k) => k.status === "fail" || k.status === "warn").sort((a, b) => b.points - a.points);
  if (rules.hold) return `${worst[0]?.detail ?? "Bu fatura daha yakından incelenmeli."} Tüm yetkililer onaylayana kadar durduruldu.`;
  if (worst.length) return `Fatura genel olarak makul, ama dikkat: ${worst[0].detail} Normal onay kuralı geçerli.`;
  return "Tüm kontroller temiz. Normal onay kuralı geçerli.";
}

/** Invoice text for donors: Turkish item name and the unit price in TL. */
export function displayDescription(desc: string) {
  const line = parseLine(desc);
  if (!line) return desc;
  const ref = priceFor(line.item);
  return `${line.qty} × ${ref?.tr ?? line.item} @ ${usd(line.unit)}`;
}

/** Runs the Auditor on one invoice and writes the verdict on chain. */
export async function auditInvoice(inv: InvoiceView, state: ChainState): Promise<AuditNote> {
  const c = state.campaigns.find((x) => x.id === inv.campaign);
  if (!c) throw new Error("campaign not found");
  const rules = ruleAudit(inv, c, state);
  let note: AuditNote = {
    score: rules.score,
    hold: rules.hold,
    verdict: ruleVerdict(rules),
    reasons: rules.reasons,
    checks: rules.checks,
    mode: "rules",
    at: Date.now(),
  };

  if (process.env.ANTHROPIC_API_KEY || hasGemini()) {
    try {
      const v = await llmAudit(inv, c, state, rules);
      if (v) {
        // The model may raise the score but never drops a hard rule hold.
        const hold = v.hold || rules.hold;
        note = { ...note, score: Math.max(v.risk_score, rules.score, hold ? HOLD_AT : 0), hold, verdict: v.verdict, reasons: v.reasons, mode: hasGemini() ? "gemini" : "claude" };
      }
    } catch (e) {
      console.warn("[auditor] model unavailable, using rules:", (e as Error).message);
    }
  }

  const auditor = keys.auditor;
  const org = keys.org;
  const ix = await programAs(auditor)
    .methods.audit(note.score, note.hold)
    .accounts({ auditor: auditor.publicKey, campaign: new PublicKey(c.pda), invoice: new PublicKey(inv.pda) })
    .instruction();
  note.tx = await sendTx(new Transaction().add(ix), [org, auditor]);
  saveAuditNote(inv.pda, note);
  return note;
}
