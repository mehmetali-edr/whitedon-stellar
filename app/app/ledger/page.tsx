"use client";
// Open ledger: every deposit, evidence upload and escrow event, each linked to its Stellar transaction.
import { useMemo, useState, useSyncExternalStore } from "react";
import { metaById } from "@/lib/catalog";
import { SCFG, ZAKAT_ID, expert } from "@/lib/stellar";
import { useCampaigns } from "@/lib/useCampaigns";
import { activity } from "@/lib/activity";
import { ago } from "@/components/Bits";

const qs = () => (typeof location === "undefined" ? "" : new URLSearchParams(location.search).get("q") ?? "");

export default function Ledger() {
  const s = useCampaigns();
  const initial = useSyncExternalStore(() => () => {}, qs, () => "");
  const [q, setQ] = useState<string | null>(null);
  const query = (q ?? initial).toLowerCase();
  const items = useMemo(() => activity(s, 300).filter((a) => !query || `${a.title} ${a.sub} ${a.who} ${a.tx ?? ""}`.toLowerCase().includes(query)), [s, query]);
  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Open ledger</span>
          <h1 style={{ fontSize: 30 }}>Every move, on the public Stellar ledger</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>Gifts, evidence uploads, approvals, payments and disputes. Every row can be checked independently on stellar.expert.</p>
        </div>
        <input className="input" style={{ maxWidth: 280 }} placeholder="Search: campaign, transaction…" value={q ?? initial} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="card pad grid" style={{ gap: 6 }}>
        <h3 style={{ fontSize: 16 }}>Kontratlar</h3>
        <div className="row between note"><span>Zakat wallet (Soroban)</span><a className="x mono" href={expert("contract", ZAKAT_ID)} target="_blank" rel="noreferrer">{ZAKAT_ID.slice(0, 8)}…</a></div>
        {(s?.campaigns ?? []).filter((c) => c.contractId).map((c) => (
          <div key={c.id} className="row between note"><span>Escrow · {metaById(c.id)?.title}</span><a className="x mono" href={expert("contract", c.contractId!)} target="_blank" rel="noreferrer">{c.contractId!.slice(0, 8)}…</a></div>
        ))}
        <div className="row between note"><span>Gold price (Reflector FX oracle)</span><a className="x mono" href={expert("contract", SCFG.reflector.fxOracle)} target="_blank" rel="noreferrer">{SCFG.reflector.fxOracle.slice(0, 8)}…</a></div>
      </div>
      <div className="card pad" style={{ marginTop: 16 }}>
        {items.map((a) => (
          <div className="li" key={a.id}>
            <div style={{ minWidth: 0 }}>
              <b>{a.title}</b> · {a.sub}
              <div className="note">{a.who} · {a.t ? ago(a.t) : ""}</div>
            </div>
            {a.tx && <a className="x verify" href={expert("tx", a.tx)} target="_blank" rel="noreferrer">✓ Verify</a>}
          </div>
        ))}
        {s && !items.length && <div className="note">No records.</div>}
        {!s && <div className="note">Loading…</div>}
      </div>
    </>
  );
}
