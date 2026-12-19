// Price index, server side: demo seed points (labelled "seed") plus every invoice whose escrow
// milestone was released (paid), across all charities, per item + unit. Optional market estimate
// from Gemini with Google Search grounding, only when the key's plan allows it (GEMINI_GROUNDING=1);
// it is labelled an estimate and never scraped from shops.
import "server-only";
import seed from "./price-seed.json";
import { metaById } from "./catalog";
import type { Order } from "./orderTypes";
import { unitOf } from "./orderTypes";
import { indexFor, normItem, normUnit, priceCheck, DISASTERS, type PricePoint } from "./priceRules";
import { store } from "./store";
import { listEvidence } from "./evidence";
import { escrowIds, getEscrow } from "./tw";

const SEED = (seed.points as Omit<PricePoint, "source">[]).map((p) => ({ ...p, source: "seed" as const }));

/** Seed points + invoices whose milestone the release signer paid. The unit comes from the linked order, else the catalogue name. */
export async function buildPoints(orders: Order[]): Promise<PricePoint[]> {
  const real: PricePoint[] = [];
  try {
    const [ev, ids] = await Promise.all([listEvidence(), escrowIds()]);
    const released = new Map<number, Set<number>>();
    await Promise.all(Object.entries(ids).map(async ([c, id]) => {
      const e = await getEscrow(id).catch(() => null);
      released.set(Number(c), new Set((e?.milestones ?? []).filter((m) => m.released).map((m) => m.index)));
    }));
    for (const inv of ev) {
      if (inv.kind !== "invoice" || !inv.line || inv.withdrawn || !inv.anchorTx) continue;
      if (!released.get(inv.campaign)?.has(inv.milestone)) continue;
      const po = orders.find((o) => o.invoice === inv.id);
      real.push({
        item: normItem(inv.line.item),
        unit: normUnit(po?.line.unit ?? unitOf(normItem(inv.line.item))),
        unitPrice: inv.line.unit,
        date: new Date(inv.at * 1000).toISOString().slice(0, 10),
        city: metaById(inv.campaign)?.location.split(",")[0],
        source: "invoice",
        ref: inv.anchorTx,
      });
    }
  } catch {}
  return [...SEED, ...real];
}

export function checkPrice(points: PricePoint[], item: string, unit: string, unitPrice: number, campaign?: number, at?: number) {
  return priceCheck(points, item, unit, unitPrice, { campaign, city: campaign ? metaById(campaign)?.location.split(",")[0] : undefined, at });
}

/** Index rows for the public page: one per item + unit, with the pre-disaster baseline where it applies. */
export function indexTable(points: PricePoint[]) {
  const keys = [...new Set(points.map((p) => `${normItem(p.item)}|${normUnit(p.unit)}`))];
  return keys
    .map((k) => {
      const [item, unit] = k.split("|");
      const stats = indexFor(points, item, unit)!;
      const baselines = DISASTERS.map((d) => {
        const s = Date.parse(d.start);
        const b = indexFor(points, item, unit, s - 1, s - 180 * 86_400_000);
        const after = indexFor(
          points.filter((p) => d.cities.includes(p.city ?? "")),
          item,
          unit,
          Math.min(Date.now(), s + d.days * 86_400_000),
          s,
        );
        return b && after ? { disaster: d.name, baseline: b.median, surge: after.median, surgeCount: after.count } : null;
      }).filter(Boolean);
      return { ...stats, realCount: stats.count - stats.seedCount, baselines };
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => a.item.localeCompare(b.item));
}

export type Estimate = { status: "ok"; low: number; high: number; typical: number; note: string; at: number } | { status: "off" | "failed"; note: string };

/** Market estimate with web grounding. Off unless GEMINI_GROUNDING=1 (the free tier refuses grounded calls). Cached a day. */
export async function marketEstimate(item: string, unit: string): Promise<Estimate> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || process.env.GEMINI_GROUNDING !== "1")
    return { status: "off", note: "Market estimate is off: it needs Gemini with Google Search grounding, which the free tier does not allow. The index and the quotes are the comparison." };
  const ck = `price-estimate:${normItem(item)}|${normUnit(unit)}`;
  const hit = await store.get<Estimate>(ck).catch(() => null);
  if (hit && hit.status === "ok" && Date.now() - hit.at < 86_400_000) return hit;
  try {
    const prompt = `Using web search, estimate the current typical retail price in Turkey, in US dollars, of one ${normUnit(unit)} of "${normItem(item)}" bought in bulk by a charity. Reply with JSON only: {"low":number,"high":number,"typical":number,"note":"one short sentence on the sources"}`;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-3.8-flash"}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { status: "failed", note: `Market estimate unavailable (Gemini ${res.status}).` };
    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    if (!(j.typical > 0)) return { status: "failed", note: "Market estimate unavailable." };
    const est: Estimate = { status: "ok", low: Number(j.low), high: Number(j.high), typical: Number(j.typical), note: String(j.note ?? "").slice(0, 200), at: Date.now() };
    await store.set(ck, est).catch(() => {});
    return est;
  } catch {
    return { status: "failed", note: "Market estimate unavailable." };
  }
}
