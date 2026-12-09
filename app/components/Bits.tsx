"use client";
import Link from "next/link";
import { CATEGORIES, metaById, type CampaignMeta } from "@/lib/catalog";
import { expert } from "@/lib/stellar";
import { usdFmt } from "@/lib/activity";

type P = { raised: number; goal: number; spent: number };

export function Progress({ c }: { c: P }) {
  const pct = c.goal ? Math.min(100, (c.raised / c.goal) * 100) : 0;
  const spentPct = c.goal ? Math.min(100, (c.spent / c.goal) * 100) : 0;
  return (
    <div className="grid" style={{ gap: 8 }}>
      <div className="bar">
        <i style={{ width: pct + "%" }} />
        <i className="spent" style={{ width: spentPct + "%" }} />
      </div>
      <div className="row between note">
        <span>
          <b style={{ color: "var(--text)" }}>{usdFmt(c.raised)}</b> / {usdFmt(c.goal)}
        </span>
        <span>{usdFmt(c.spent)} harcandı</span>
      </div>
    </div>
  );
}

export function CampaignCard({ meta, p }: { meta: CampaignMeta; p: P }) {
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
          <Progress c={p} />
        </div>
      </div>
    </Link>
  );
}

/** Proof stays one click away, but in plain words. */
export function TxLink({ sig, label = "Doğrula" }: { sig: string; label?: string }) {
  return (
    <a className="x verify" href={expert("tx", sig)} target="_blank" rel="noreferrer" title="Bu kaydı herkese açık Stellar kaydında gör">
      ✓ {label}
    </a>
  );
}

export function AddrLink({ addr, children }: { addr: string; children: React.ReactNode }) {
  return (
    <a className="x mono" href={expert(addr.startsWith("C") ? "contract" : "account", addr)} target="_blank" rel="noreferrer">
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
