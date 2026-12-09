// Derived views over the Stellar campaign snapshot: totals, per-campaign progress and a
// single activity stream (deposits, evidence uploads, escrow events) for feeds and the ledger.
import { metaById } from "./catalog";
import type { CampaignsState, CampaignStellar } from "./useCampaigns";

export const usdFmt = (n: number, d = 0) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const donorTag = (addr: string) => "Donor #" + addr.slice(1, 5);
export const campaignName = (id: number) => metaById(id)?.title ?? `Campaign #${id}`;
export const unix = (iso?: string) => (iso ? Math.floor(Date.parse(iso) / 1000) : 0);

export function progress(c?: CampaignStellar) {
  const goal = c?.plan.reduce((s, m) => s + m.amount, 0) ?? 0;
  const raised = c?.escrow?.deposited ?? 0;
  const spent = c?.escrow?.released ?? c?.escrow?.milestones.filter((m) => m.released).reduce((s, m) => s + m.amount, 0) ?? 0;
  return { goal, raised, spent };
}

export function totals(s: CampaignsState | null) {
  const cs = s?.campaigns ?? [];
  const donors = new Set(cs.flatMap((c) => c.escrow?.deposits.map((d) => d.from) ?? []));
  return {
    raised: cs.reduce((a, c) => a + progress(c).raised, 0),
    spent: cs.reduce((a, c) => a + progress(c).spent, 0),
    donors: donors.size,
    flagged: cs.flatMap((c) => c.evidence).filter((e) => e.audit?.flags.some((f) => f.status === "fail" || f.status === "warn")).length,
  };
}

export type Activity = { id: string; t: number; k: "in" | "paid" | "held" | "pending" | "veto" | "zakat"; title: string; sub: string; who: string; tx?: string };

const EVENT_TR: Record<string, { k: Activity["k"]; t: string }> = {
  fund: { k: "in", t: "Donation deposited into escrow" },
  release: { k: "paid", t: "Supplier paid" },
  approve: { k: "pending", t: "Approver approved the delivery" },
  deliver: { k: "pending", t: "Charity reported the delivery and evidence" },
  dispute: { k: "veto", t: "Dispute opened" },
  resolve: { k: "held", t: "Resolver settled the dispute" },
  withdraw: { k: "veto", t: "Remaining funds refunded to donors" },
  status: { k: "pending", t: "Delivery reported" },
  deploy: { k: "pending", t: "Escrow created" },
};
function eventLabel(kind: string) {
  const key = Object.keys(EVENT_TR).find((k) => kind.toLowerCase().includes(k));
  return key ? EVENT_TR[key] : { k: "pending" as const, t: kind };
}

export function activity(s: CampaignsState | null, limit = 30): Activity[] {
  if (!s) return [];
  const out: Activity[] = [];
  for (const c of s.campaigns) {
    const name = campaignName(c.id);
    c.escrow?.deposits.forEach((d, i) =>
      out.push({ id: `d-${c.id}-${i}-${d.tx}`, t: unix(d.at), k: (d.kind === "zakat" ? "zakat" : "in") as Activity["k"], title: `${usdFmt(d.amount)} ${d.kind === "zakat" ? "zakat" : d.kind === "sadaqah" ? "sadaqah" : "donation"}`, sub: name, who: donorTag(d.from), tx: d.tx })
    );
    c.escrow?.events
      .filter((e) => !/fund|deposit/i.test(e.kind))
      .forEach((e, i) => {
        const l = eventLabel(e.kind);
        out.push({ id: `e-${c.id}-${i}-${e.tx}`, t: unix(e.at), k: l.k, title: l.t, sub: name, who: "escrow", tx: e.tx });
      });
    c.evidence.forEach((e) => {
      const flagged = e.audit?.flags.some((f) => f.status === "fail" || f.status === "warn");
      out.push({
        id: `v-${e.id}`,
        t: e.at,
        k: flagged ? "held" : "pending",
        title: e.kind === "invoice" ? (flagged ? `Invoice flagged · risk ${e.audit!.score}` : "Invoice uploaded") : "Delivery photo uploaded",
        sub: c.plan[e.milestone]?.description ?? name,
        who: name,
        tx: e.anchorTx ?? undefined,
      });
    });
  }
  return out.sort((a, b) => b.t - a.t).slice(0, limit);
}
