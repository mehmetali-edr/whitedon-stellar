// Campaign agent: one sentence from a charity becomes a campaign draft (title, cause, goal,
// priced budget lines). The charity checks every field, then submits it as a proposal that its
// own verified wallet signs on Stellar (memo = sha256 of the proposal). WhiteDon holds no keys
// for it. The review desk then deploys the campaign's Trustless Work escrow.
// Gemini when a key is set, otherwise fixed rules; the draft says which one ran.
import "server-only";
import { createHash } from "node:crypto";
import { CATEGORIES } from "./catalog";
import prices from "./prices.json";
import { geminiJson, hasGemini } from "./gemini";
import { listOrgs } from "./orgs";
import { proofXdrFrom, submitProofFrom } from "./proof";
import { store, update } from "./store";

export type Draft = {
  title: string;
  category: number;
  urgent: boolean;
  goalUsd: number;
  location: string;
  org: string;
  blurb: string;
  lines: { item: string; qty: number; unit: number }[];
  mode: "gemini" | "rules";
  model?: string;
  busy?: boolean;
};
export type Proposal = Draft & { id: string; wallet: string; hash: string; tx: string; at: number; status: "submitted" };

const CAT_WORDS: [RegExp, number][] = [
  [/quake|flood|fire|storm|disaster|evacu|refugee|tent|relief|homeless/i, 0],
  [/librar|book|school|educat|classroom/i, 1],
  [/mosque|masjid|prayer hall/i, 2],
  [/animal|dog|cat|shelter|vet|pet/i, 3],
  [/tree|forest|sapling|plant|wildfire/i, 4],
  [/scholar|student|stipend|university/i, 5],
];
const LINES_BY_CAT: string[][] = [
  ["Family tent (4-person)", "Thermal blanket", "Hot meal", "Hygiene kit"],
  ["Bookshelf (oak)", "Children's book"],
  ["Roof tile bundle", "Roof insulation (m²)"],
  ["Insulated kennel", "Pet food (15 kg bag)"],
  ["Pine / oak sapling"],
  ["Monthly student stipend"],
];

export function ruleDraft(text: string): Draft {
  const category = CAT_WORDS.find(([re]) => re.test(text))?.[1] ?? 0;
  const people = Number(text.match(/(\d[\d,.]*)\s*(famil|people|kids|children|students|dogs|cats|animals|trees|saplings)/i)?.[1]?.replace(/[,.]/g, "")) || 100;
  const place = text.match(/\b(?:in|at|near|hit|hits|of)\s+(?:the\s+\w+\s+(?:hills\s+)?of\s+)?([A-Z][\w-]+)/)?.[1] ?? "Türkiye";
  const kind = /flood/i.test(text) ? "Flood relief" : /quake/i.test(text) ? "Earthquake relief" : /fire/i.test(text) ? "Wildfire relief" : CATEGORIES[category].label;
  const lines = LINES_BY_CAT[category].map((name) => {
    const p = prices.items.find((x) => x.name === name)!;
    const unit = Math.round(((p.min + p.max) / 2) * 100) / 100;
    const qty = category === 4 ? people : category === 5 ? people * 10 : Math.max(1, Math.round(people / (name.includes("tent") ? 1 : 0.5)));
    return { item: name, qty, unit };
  });
  return {
    title: `${kind} in ${place}`.slice(0, 64),
    category,
    urgent: category === 0 && /urgent|now|tonight|today|emergency|quake|flood/i.test(text),
    goalUsd: Math.ceil(lines.reduce((s, l) => s + l.qty * l.unit, 0) / 100) * 100,
    location: place,
    org: "",
    blurb: text.slice(0, 220),
    lines,
    mode: "rules",
  };
}

type Raw = { title: string; category: number; urgent: boolean; location: string; blurb: string; lines: { item: string; qty: number; unit_usd: number }[] };
const check = (x: unknown): Raw | null => {
  const r = x as Raw;
  if (!r || typeof r.title !== "string" || typeof r.category !== "number" || !Array.isArray(r.lines) || !r.lines.length) return null;
  if (r.lines.some((l) => typeof l?.item !== "string" || typeof l?.qty !== "number" || typeof l?.unit_usd !== "number")) return null;
  return r;
};

export async function draftCampaign(text: string): Promise<Draft> {
  const fallback = ruleDraft(text);
  if (!hasGemini()) return fallback;
  const ref = prices.items.map((p) => `${p.name}: $${p.min}-$${p.max}`).join("\n");
  const system =
    "You turn one sentence from a charity into a WhiteDon campaign draft. Use realistic quantities and unit prices inside the reference ranges; prefer items from the list. " +
    "Do not invent organisations or facts that are not in the sentence. Mark urgent only for active disasters. English. " +
    'Return JSON: {"title": string (max 60 chars), "category": 0 disaster | 1 library/education | 2 mosque | 3 animals | 4 trees | 5 scholarships, "urgent": boolean, "location": string, "blurb": string (1-2 sentences for donors), "lines": [{"item": string, "qty": integer, "unit_usd": number}] (2-4 lines)}';
  const r = await geminiJson(system, [{ text: `Reference prices (USD per unit):\n${ref}\n\nCharity says: "${text.slice(0, 600)}"` }], check, 12_000).catch(() => null);
  if (!r || r.data.category < 0 || r.data.category > 5) return { ...fallback, busy: true };
  const d = r.data;
  const lines = d.lines.slice(0, 4).map((l) => ({ item: l.item.slice(0, 50), qty: Math.max(1, Math.round(l.qty)), unit: Math.max(0.01, l.unit_usd) }));
  return {
    title: d.title.slice(0, 64),
    category: d.category,
    urgent: !!d.urgent,
    location: String(d.location ?? "").slice(0, 60),
    org: "",
    blurb: String(d.blurb ?? "").slice(0, 280),
    lines,
    goalUsd: Math.ceil(lines.reduce((s, l) => s + l.qty * l.unit, 0) / 100) * 100,
    mode: "gemini",
    model: r.model,
  };
}

/** The exact text the charity's wallet signs (its sha256 goes into the memo). */
export const proposalRecord = (d: Draft, wallet: string) =>
  `whitedon-campaign-proposal|${wallet}|${d.org}|${d.title}|cat:${d.category}|goal:${d.goalUsd}|${d.location}|` +
  d.lines.map((l) => `${l.qty}x${l.item}@${l.unit}`).join(";");
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

function clean(d: Draft): Draft {
  const lines = (d.lines ?? []).slice(0, 6).map((l) => ({ item: String(l.item).slice(0, 50), qty: Math.max(1, Math.round(Number(l.qty) || 1)), unit: Math.max(0.01, Number(l.unit) || 0.01) }));
  return {
    title: String(d.title ?? "").slice(0, 64),
    category: Math.min(5, Math.max(0, Math.round(Number(d.category) || 0))),
    urgent: !!d.urgent,
    location: String(d.location ?? "").slice(0, 60),
    org: String(d.org ?? "").slice(0, 80),
    blurb: String(d.blurb ?? "").slice(0, 280),
    lines,
    goalUsd: Math.ceil(lines.reduce((s, l) => s + l.qty * l.unit, 0) / 100) * 100,
    mode: d.mode === "gemini" ? "gemini" : "rules",
    model: d.model,
  };
}

/** Only a verified organization's own wallet may propose a campaign. */
async function verifiedOrg(wallet: string) {
  const orgs = await listOrgs();
  const o = Object.values(orgs).find((x) => x.wallet === wallet && x.status === "verified");
  if (!o) throw new Error("Only a verified organization can propose a campaign. Connect the wallet your organization verified with, or apply on the Verify charities page.");
  return o;
}

export async function proposalXdr(draft: Draft, wallet: string) {
  const o = await verifiedOrg(wallet);
  const d = { ...clean(draft), org: o.name };
  if (!d.title || !d.lines.length || !(d.goalUsd > 0)) throw new Error("The draft is incomplete.");
  return { xdr: await proofXdrFrom(wallet, sha(proposalRecord(d, wallet))), draft: d };
}

export async function submitProposal(draft: Draft, wallet: string, signedXdr: unknown) {
  const o = await verifiedOrg(wallet);
  const d = { ...clean(draft), org: o.name };
  const hash = sha(proposalRecord(d, wallet));
  const tx = await submitProofFrom(wallet, signedXdr, hash);
  const p: Proposal = { ...d, id: hash.slice(0, 12), wallet, hash, tx, at: Math.floor(Date.now() / 1000), status: "submitted" };
  await update<Proposal[]>("proposals", [], (list) => [p, ...list.filter((x) => x.hash !== hash)].slice(0, 100));
  return p;
}

export const listProposals = async () => (await store.get<Proposal[]>("proposals")) ?? [];
