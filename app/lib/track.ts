// "Track your donation": one timeline from a donation transaction to the suppliers it paid.
// Joins our action log (which milestone each signature was for), the escrow read from Trustless
// Work, and the evidence records. Every step carries its Stellar transaction.
import "server-only";
import { metaById } from "./catalog";
import { listEvidence } from "./evidence";
import { ROLES } from "./milestones";
import { SUPPLIERS } from "./suppliers";
import { escrowIds, getEscrow, readLog } from "./tw";

export type Step = {
  kind: "donation" | "escrow" | "invoice" | "photo" | "delivered" | "approved" | "released" | "disputed" | "resolved" | "waiting" | "closed";
  title: string;
  detail?: string;
  who?: string;
  tx?: string;
  at?: number;
  tone?: "ok" | "warn" | "bad";
};
export type Track = {
  tx: string;
  donor: string;
  parts: { campaign: number; title: string; slug: string; contractId: string; amount: number; kind: string; share: number; steps: Step[] }[];
};

const usd = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const supplierName = (addr: string) => SUPPLIERS.find((s) => s.key === addr)?.name ?? addr.slice(0, 4) + "…" + addr.slice(-4);
const ROLE_NAME: Record<string, string> = {
  [ROLES.serviceProvider]: "the charity",
  [ROLES.approver]: "the independent approver",
  [ROLES.releaseSigner]: "the release signer",
  [ROLES.disputeResolver]: "the independent resolver",
};
const roleName = (a: string) => ROLE_NAME[a] ?? a.slice(0, 4) + "…" + a.slice(-4);

export async function track(tx: string): Promise<Track | null> {
  const log = await readLog();
  const funds = log.filter((l) => l.action === "fund" && l.tx === tx);
  if (!funds.length) return null;
  const ids = await escrowIds();
  const evidence = await listEvidence();
  const parts: Track["parts"] = [];
  for (const f of funds) {
    const meta = metaById(f.campaign);
    if (!meta) continue;
    const contractId = f.contractId || ids[String(f.campaign)];
    const esc = await getEscrow(contractId).catch(() => null);
    const clog = log.filter((l) => l.contractId === contractId);
    const kind = f.reason === "zakat" ? "Zakat" : f.reason === "sadaqah" ? "Sadaqah" : "Gift";
    const steps: Step[] = [
      { kind: "donation", title: `${kind} of ${usd(f.amount ?? 0)} sent from your wallet`, who: f.actor, tx: f.tx, at: f.at, tone: "ok" },
      {
        kind: "escrow",
        title: "Held in the campaign's Trustless Work escrow",
        detail: esc ? `Escrow balance now ${usd(esc.balance)} of ${usd(esc.deposited)} given; ${usd(esc.released)} paid to suppliers. Nobody can move it alone.` : "Escrow could not be read right now.",
        at: f.at,
      },
    ];
    (esc?.milestones ?? []).forEach((m, i) => {
      const n = `Delivery ${i + 1}: ${m.description}`;
      const ev = evidence.filter((e) => e.campaign === f.campaign && e.milestone === i && !e.withdrawn);
      const inv = ev.find((e) => e.kind === "invoice");
      const photo = ev.find((e) => e.kind === "delivery");
      const act = (a: string) => clog.filter((l) => l.action === a && l.index === i).at(-1);
      const del = act("deliver"), apr = act("approve"), rel = act("release"), dis = act("dispute"), res = act("resolve");
      if (!inv && !photo && !del && !m.approved && !m.released) {
        steps.push({ kind: "waiting", title: n, detail: `Waiting for the delivery ($${m.amount.toLocaleString("en-US")} to ${supplierName(m.receiver)}).` });
        return;
      }
      if (inv) {
        const bad = inv.audit?.flags.filter((x) => x.status === "fail" || x.status === "warn") ?? [];
        steps.push({
          kind: "invoice", title: `${n}: invoice uploaded`, tx: inv.anchorTx ?? undefined, at: inv.at, tone: bad.length ? "warn" : "ok",
          detail: `sha256 ${inv.sha256.slice(0, 16)}… · auditor risk ${inv.audit?.score ?? "–"}/100${bad.length ? ` · flagged: ${bad.map((x) => x.label.toLowerCase()).join(", ")}` : " · no issues"}`,
        });
      }
      const photos = ev.filter((e) => e.kind === "delivery");
      const paidAt = rel?.at ?? (m.released ? Infinity : undefined);
      const before = photos.filter((p) => paidAt === undefined || p.at < paidAt);
      const after = photos.filter((p) => !before.includes(p));
      for (const p of before) steps.push({ kind: "photo", title: `${n}: delivery photo`, detail: `sha256 ${p.sha256.slice(0, 16)}…`, tx: p.anchorTx ?? undefined, at: p.at, tone: "ok" });
      if (del) steps.push({ kind: "delivered", title: `${n}: marked delivered`, who: roleName(del.actor), tx: del.tx, at: del.at });
      if (dis || m.disputed) steps.push({ kind: "disputed", title: `${n}: disputed`, detail: dis?.reason || m.disputeReason, who: dis ? roleName(dis.actor) : undefined, tx: dis?.tx, at: dis?.at, tone: "bad" });
      if (res || m.resolved) steps.push({ kind: "resolved", title: `${n}: settled by the independent resolver`, detail: res?.reason, who: res ? roleName(res.actor) : undefined, tx: res?.tx, at: res?.at, tone: "warn" });
      if (apr || m.approved) steps.push({ kind: "approved", title: `${n}: approved (1st signature)`, who: apr ? roleName(apr.actor) : undefined, tx: apr?.tx, at: apr?.at, tone: "ok" });
      if (rel || m.released) steps.push({ kind: "released", title: `${n}: $${m.amount.toLocaleString("en-US")} paid to ${supplierName(m.receiver)} (2nd signature)`, who: rel ? roleName(rel.actor) : undefined, tx: rel?.tx, at: rel?.at, tone: "ok" });
      for (const p of after) steps.push({ kind: "photo", title: `${n}: photo of the goods delivered, after payment`, detail: `sha256 ${p.sha256.slice(0, 16)}… · signed by the charity`, tx: p.anchorTx ?? undefined, at: p.at, tone: "ok" });
    });
    const closed = clog.filter((l) => l.action === "withdraw").at(-1);
    if (closed) steps.push({ kind: "closed", title: "Campaign closed; what was left went back to the donors", who: roleName(closed.actor), tx: closed.tx, at: closed.at });
    const share = esc && esc.deposited > 0 ? (f.amount ?? 0) / esc.deposited : 0;
    parts.push({ campaign: f.campaign, title: meta.title, slug: meta.slug, contractId, amount: f.amount ?? 0, kind, share, steps });
  }
  return { tx, donor: funds[0].actor, parts };
}
