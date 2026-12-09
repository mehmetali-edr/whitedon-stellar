"use client";
import Link from "next/link";
import { CATEGORIES, metaById, type CampaignMeta } from "@/lib/catalog";
import { explorer, short, usd, type CampaignView, type InvoiceView } from "@/lib/chain";

export function Progress({ c }: { c: Pick<CampaignView, "raised" | "goal" | "spent"> }) {
  const pct = Math.min(100, (c.raised / c.goal) * 100);
  const spentPct = Math.min(100, (c.spent / c.goal) * 100);
  return (
    <div className="grid" style={{ gap: 8 }}>
      <div className="bar">
        <i style={{ width: pct + "%" }} />
        <i className="spent" style={{ width: spentPct + "%" }} />
      </div>
      <div className="row between note">
        <span>
          <b style={{ color: "var(--text)" }}>{usd(c.raised)}</b> / {usd(c.goal)}
        </span>
        <span>{usd(c.spent)} harcandı</span>
      </div>
    </div>
  );
}

export function CampaignCard({ meta, c }: { meta: CampaignMeta; c?: CampaignView }) {
  const view = c ?? { raised: 0, goal: meta.goalUsd, spent: 0 };
  return (
    <Link href={`/campaign/${meta.slug}`} className="card ccard">
      <div className="ph">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={meta.photo} alt="" loading="lazy" />
        <div className="chips">
          {meta.urgent && <span className="chip urgent">Acil</span>}
          <span className="chip">{CATEGORIES[meta.category].icon} {CATEGORIES[meta.category].label}</span>
        </div>
      </div>
      <div className="body">
        <h3>{meta.title}</h3>
        <div className="note">{meta.location} · {meta.org}</div>
        <div style={{ marginTop: "auto" }}>
          <Progress c={view} />
        </div>
      </div>
    </Link>
  );
}

export function StatusChip({ inv, required }: { inv: InvoiceView; required?: number }) {
  if (inv.status === "paid") return <span className="chip ok">Ödendi</span>;
  if (inv.status === "vetoed") return <span className="chip bad">Reddedildi</span>;
  if (!inv.audited) return <span className="chip">Denetim bekliyor</span>;
  if (inv.aiHeld) return <span className="chip bad">Denetimde durduruldu · {inv.approvals.length}/{required ?? "hepsi"}</span>;
  return <span className="chip warn">Onay bekliyor · {inv.approvals.length}/{required ?? "?"}</span>;
}

/** Proof stays one click away, but in plain words. */
export function TxLink({ sig, label = "Doğrula" }: { sig: string; label?: string }) {
  return (
    <a className="x verify" href={explorer("tx", sig)} target="_blank" rel="noreferrer" title="Bu kaydı bağımsız, herkese açık kayıt defterinde gör">
      ✓ {label}
    </a>
  );
}

/** A receipt number that opens its public record. */
export function ReceiptLink({ pda, n }: { pda: string; n?: number }) {
  return (
    <a className="x" href={explorer("address", pda)} target="_blank" rel="noreferrer" title="Makbuzu herkese açık kayıtta doğrula">
      {n !== undefined ? `Makbuz #${n}` : `Makbuz ${short(pda).toUpperCase()}`} ✓
    </a>
  );
}

export function AddrLink({ addr, children }: { addr: string; children: React.ReactNode }) {
  return (
    <a className="x mono" href={explorer("address", addr)} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

export const campaignName = (id: number) => metaById(id)?.title ?? `Kampanya #${id}`;

export function ago(unix: number) {
  const s = Math.max(1, Math.floor(Date.now() / 1000 - unix));
  if (s < 60) return `${s} sn önce`;
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
  return `${Math.floor(s / 86400)} gün önce`;
}
