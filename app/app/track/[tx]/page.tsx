"use client";
// "Track your donation": from one donation transaction to the suppliers it paid, step by step,
// each step with its Stellar transaction.
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { expert } from "@/lib/stellar";
import { ago } from "@/components/Bits";
import type { Track } from "@/lib/track";

const ICON: Record<string, string> = { donation: "💛", escrow: "🔒", invoice: "🧾", photo: "📷", delivered: "📦", approved: "✍️", released: "✅", disputed: "⚠️", resolved: "⚖️", waiting: "⏳", closed: "↩️" };

export default function TrackPage({ params }: { params: Promise<{ tx: string }> }) {
  const { tx } = use(params);
  const [t, setT] = useState<Track | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch("/api/track/" + tx, { cache: "no-store" })
        .then(async (r) => { const j = await r.json(); if (!live) return; if (r.ok) { setT(j); setErr(null); } else setErr(j.error); })
        .catch(() => {});
    load();
    const id = setInterval(load, 15000);
    return () => { live = false; clearInterval(id); };
  }, [tx]);

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Track your donation</span>
          <h1 style={{ fontSize: 30 }}>Where your money went</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            From your transaction to the escrow, the supplier's invoice and the auditor's check, the two signatures, the payment and the delivery photo. Each step links to Stellar, so you don't have to take our word for it.
          </p>
          <div className="note mono" style={{ marginTop: 8, color: "#ddd3ff" }}>tx <a className="x" style={{ color: "#ddd3ff" }} href={expert("tx", tx)} target="_blank" rel="noreferrer">{tx.slice(0, 12)}…{tx.slice(-6)}</a></div>
        </div>
      </div>
      {err && <div className="card pad note">{err} <Link className="x" href="/impact">My donations →</Link></div>}
      {!t && !err && <div className="card pad note">Loading…</div>}
      {t?.parts.map((p) => (
        <div key={p.contractId} className="card pad grid" style={{ gap: 12, marginBottom: 16 }}>
          <div className="row between wrap" style={{ gap: 8 }}>
            <h2 style={{ fontSize: 20 }}><Link className="x" href={`/campaign/${p.slug}`}>{p.title}</Link></h2>
            <span className="note">{p.kind} ${p.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{p.share > 0 ? ` · ${(p.share * 100).toFixed(p.share < 0.01 ? 2 : 1)}% of everything given to this escrow` : ""}</span>
          </div>
          <ol className="track">
            {p.steps.map((s, i) => (
              <li key={i} className={s.tone ?? ""}>
                <span className="track-dot">{ICON[s.kind] ?? "•"}</span>
                <div>
                  <b>{s.title}</b>
                  {s.detail && <div className="note">{s.detail}</div>}
                  <div className="note">
                    {s.who && <>by {s.who.startsWith("G") ? <span className="mono">{s.who.slice(0, 4)}…{s.who.slice(-4)}</span> : s.who} · </>}
                    {s.at ? ago(s.at) : ""}
                    {s.tx && <> · <a className="x" href={expert("tx", s.tx)} target="_blank" rel="noreferrer">✓ on Stellar</a></>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <div className="note" style={{ fontSize: 12 }}>
            Escrow contract <a className="x mono" href={expert("contract", p.contractId)} target="_blank" rel="noreferrer">{p.contractId.slice(0, 6)}…{p.contractId.slice(-6)}</a>. Money in one escrow is pooled, so your share follows every delivery of the campaign.
          </div>
        </div>
      ))}
    </>
  );
}
