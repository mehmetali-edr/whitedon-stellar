// Donation assistant: turns one sentence ("I have $200, I want to help kids and the quake") into a
// suggested split across campaigns, or answers a short question about how WhiteDon works.
// It only suggests. Each gift is a Trustless Work escrow deposit the donor signs in their own
// wallet; the server never signs for them. Gemini when a key is set, otherwise fixed rules, and
// the reply says which one ran.
import "server-only";
import { CAMPAIGNS, CATEGORIES, metaById, zakatEligible } from "./catalog";
import { escrowIds, getEscrow, twReady } from "./tw";
import { geminiJson, hasGemini } from "./gemini";

export type Allocation = { campaignId: number; amount: number; reason: string };
export type AssistantReply = {
  reply: string;
  allocations: Allocation[];
  budget: number;
  zakat: boolean;
  mode: "gemini" | "rules";
  model?: string;
  /** AI is set up but did not answer in time (busy or slow), so the rules answered. */
  busy?: boolean;
};

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

const KEYWORDS: [RegExp, number][] = [
  [/quake|earthquake|disaster|flood|emergency|relief|homeless|tent|refugee|deprem|afet|çadır/i, 0],
  [/librar|book|educat|school|kid|child|read|kütüphane|kitap|okul|çocuk/i, 1],
  [/mosque|masjid|prayer|roof|cami/i, 2],
  [/animal|dog|cat|pet|shelter|paw|hayvan|kedi|köpek/i, 3],
  [/tree|forest|sapling|climate|wildfire|green|plant|ağaç|fidan|orman/i, 4],
  [/scholar|student|university|stipend|engineer|burs|öğrenci/i, 5],
];

type Progress = Record<number, { raised: number; contractId: string | null; closed?: boolean }>;

async function progress(): Promise<Progress> {
  const ids = await escrowIds().catch(() => ({} as Record<string, string>));
  const out: Progress = {};
  await Promise.all(
    CAMPAIGNS.map(async (m) => {
      const contractId = ids[String(m.id)] ?? null;
      let raised = 0;
      if (contractId && twReady()) raised = await getEscrow(contractId, 60_000).then((e) => e.deposited).catch(() => 0);
      out[m.id] = { raised, contractId };
    })
  );
  return out;
}

const need = (p: Progress, id: number) => Math.max(0, metaById(id)!.goalUsd - (p[id]?.raised ?? 0));

function parseBudget(text: string) {
  const m = text.replace(/,/g, "").match(/\$\s?(\d+(?:\.\d+)?)(k\b)?|(\d+(?:\.\d+)?)\s?(k\b|usd|usdc|dollars?|bucks)/i);
  if (!m) return null;
  let v = Number(m[1] ?? m[3]);
  if ((m[2] ?? m[4])?.toLowerCase() === "k") v *= 1000;
  return v > 0 ? v : null;
}

const isZakat = (t: string) => /zakat|zakah|zekat|zekât/i.test(t);
const isQuestion = (t: string) => /\?\s*$|^(what|how|why|who|when|where|is|are|can|does|do|should)\b/i.test(t.trim()) && !parseBudget(t);

// Short answers for the common questions, used when Gemini is off or busy.
const FAQ: [RegExp, string][] = [
  [/zakat|zakah|zekat/i, "Zakat is paid through the Zakat wallet: you pick your madhhab, confirm your intention (niyyah), and the zakat contract on Stellar sends it into escrows of zakat-eligible campaigns only (emergency relief and student support here). Mosques, libraries, animals and trees take sadaqah, not zakat."],
  [/escrow|safe|trust|scam|stolen|steal|who (can|holds)|touch/i, "Your gift goes into a Trustless Work escrow contract on Stellar, one per campaign. Nobody, WhiteDon included, can move it alone: the charity uploads an invoice and a delivery photo, an independent approver approves, and a separate release signer pays the supplier."],
  [/refund|back|dispute|wrong|fraud|fake/i, "If something looks wrong, the approver opens a dispute and an independent resolver decides: pay the supplier, refund donors, or split. A closed campaign refunds what is left to donors, pro rata, on chain."],
  [/invoice|audit|flag|ai|check/i, "Every invoice is checked before money moves: market price, supplier register, tax number, milestone amount, reused or split invoices. Flags come with reasons; the auditor cannot stop or approve money, people decide."],
  [/fee|cost|cut|percent|commission/i, "WhiteDon takes no cut on this testnet demo. You pay only the Stellar network fee, a fraction of a cent, in XLM."],
  [/wallet|freighter|xbull|connect|usdc|test dollars|testnet/i, "This runs on Stellar testnet with test USDC, so no real money moves. Connect Freighter, xBull or another Stellar wallet on testnet; the 'Try in 60 seconds' page walks you through it."],
  [/track|see|where|receipt|proof/i, "Each gift has a public trail: open Track with your transaction to see the escrow, the invoice hash, the approvals and the payment to the supplier, each linked to stellar.expert."],
];

function ruleAnswer(text: string): AssistantReply {
  const hit = FAQ.find(([re]) => re.test(text));
  return {
    reply: hit ? hit[1] : "I can split a gift across campaigns (try \"$100 for kids and the quake\") or answer questions about escrow, zakat, invoices, refunds and fees.",
    allocations: [],
    budget: 0,
    zakat: false,
    mode: "rules",
  };
}

export function rulePlan(text: string, p: Progress): AssistantReply {
  const zakat = isZakat(text);
  const budget = Math.round(Math.min(10_000, parseBudget(text) ?? 50));
  const pool = CAMPAIGNS.filter((m) => p[m.id]?.contractId && need(p, m.id) > 0 && (!zakat || zakatEligible(m)));
  const cats = KEYWORDS.filter(([re]) => re.test(text)).map(([, c]) => c);
  let ids = pool.filter((m) => cats.includes(m.category)).map((m) => m.id);
  if (!ids.length || /most need|urgent|wherever|anywhere|best/i.test(text)) {
    const urgent = pool.filter((m) => m.urgent).map((m) => m.id);
    const gaps = pool.filter((m) => !m.urgent).sort((a, b) => need(p, b.id) / b.goalUsd - need(p, a.id) / a.goalUsd).slice(0, 2).map((m) => m.id);
    ids = [...new Set([...ids, ...urgent, ...gaps])];
  }
  ids = ids.slice(0, 4);
  const weights = ids.map((id) => (metaById(id)!.urgent ? 1.5 : 1));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let left = budget;
  const allocations = ids.map((id, i) => {
    const amount = i === ids.length - 1 ? left : Math.floor((budget * weights[i]) / total);
    left -= amount;
    const m = metaById(id)!;
    return {
      campaignId: id,
      amount,
      reason: m.urgent ? `Urgent: ${usd(need(p, id))} still needed in ${m.location}.` : `${CATEGORIES[m.category].label}: ${usd(need(p, id))} left to reach the goal.`,
    };
  });
  return {
    reply: zakat
      ? `For zakat I picked only zakat-eligible campaigns. Pay it through the Zakat wallet so your madhhab and niyyah are recorded on chain.`
      : `Here is a split of ${usd(budget)} across ${allocations.length} campaign${allocations.length === 1 ? "" : "s"}. Change any amount, then sign each gift in your own wallet.`,
    allocations,
    budget,
    zakat,
    mode: "rules",
  };
}

const SYSTEM = `You are WhiteDon's donation assistant on Stellar testnet (test USDC, no real money).
WhiteDon: each campaign has a Trustless Work escrow; a supplier is paid only after the charity uploads an invoice and delivery photo, an independent approver approves and a separate release signer releases. An auditor flags invoices with reasons but cannot move money. Disputes go to an independent resolver. Zakat goes through a zakat contract (madhhab + niyyah) and only to zakat-eligible campaigns.
If the donor wants to give, return allocations: only campaign ids from the list, whole dollars, at least $5 each, sum never above the budget (default $50 if none stated), at most 4 campaigns; prefer urgent ones and those far from their goal when the wish is broad. For zakat use only campaigns marked ZAKAT-OK. Each reason is one short line with a number.
If the donor asks a question, answer in at most 3 sentences in "reply" and return no allocations.
Plain English, warm, concrete. No religious rulings, legal, tax or investment advice. Never invent campaigns or numbers.
Return JSON: {"reply": string, "budget_usd": number, "allocations": [{"campaign_id": number, "amount_usd": number, "reason": string}]}`;

type Raw = { reply: string; budget_usd: number; allocations: { campaign_id: number; amount_usd: number; reason: string }[] };
const check = (x: unknown): Raw | null => {
  const r = x as Raw;
  if (!r || typeof r.reply !== "string" || !Array.isArray(r.allocations)) return null;
  if (r.allocations.some((a) => typeof a?.campaign_id !== "number" || typeof a?.amount_usd !== "number" || typeof a?.reason !== "string")) return null;
  return r;
};

export async function assist(text: string): Promise<AssistantReply> {
  const p = await progress();
  const fallback = isQuestion(text) ? ruleAnswer(text) : rulePlan(text, p);
  if (!hasGemini()) return fallback;
  const zakat = isZakat(text);
  const list = CAMPAIGNS.filter((m) => p[m.id]?.contractId)
    .map((m) => `- id ${m.id}: ${m.title} (${CATEGORIES[m.category].label}, ${m.location}${m.urgent ? ", URGENT" : ""}${zakatEligible(m) ? ", ZAKAT-OK" : ""}) raised ${usd(p[m.id].raised)} of ${usd(m.goalUsd)}`)
    .join("\n");
  const r = await geminiJson(SYSTEM, [{ text: `Campaigns:\n${list}\n\nDonor says: "${text.slice(0, 500)}"` }], check, 12_000).catch(() => null);
  if (!r) return { ...fallback, busy: true };
  const budget = Math.min(10_000, r.data.budget_usd > 0 ? r.data.budget_usd : 50);
  const allocations = r.data.allocations
    .filter((a) => p[a.campaign_id]?.contractId && a.amount_usd >= 1 && (!zakat || zakatEligible(metaById(a.campaign_id)!)))
    .slice(0, 4)
    .map((a) => ({ campaignId: a.campaign_id, amount: Math.round(a.amount_usd), reason: a.reason.slice(0, 200) }));
  if (allocations.reduce((s, a) => s + a.amount, 0) > budget + 1) return fallback;
  if (!allocations.length && !isQuestion(text) && fallback.allocations.length) return { ...fallback, reply: r.data.reply.slice(0, 600) || fallback.reply };
  return { reply: r.data.reply.slice(0, 600), allocations, budget, zakat, mode: "gemini", model: r.model };
}
