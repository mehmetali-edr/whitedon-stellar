"use client";
// Invoice review: every uploaded invoice with the AI auditor's flags and reasons.
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { expert } from "@/lib/stellar";
import { useCampaigns } from "@/lib/useCampaigns";
import { usdFmt } from "@/lib/activity";
import { ago } from "@/components/Bits";

export default function Review() {
  const s = useCampaigns();
  const rows = (s?.campaigns ?? []).flatMap((c) => c.evidence.filter((e) => e.kind === "invoice").map((e) => ({ c, e }))).sort((a, b) => b.e.at - a.e.at);
  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Fatura denetimi</span>
          <h1 style={{ fontSize: 30 }}>Yapay zekâ denetçisi işaretler, insanlar karar verir</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 720 }}>
            Denetçi kural tabanlı çalışır: piyasa fiyatı, kayıtlı tedarikçi, vergi numarası kontrol hanesi, sektör uyumu, aşama tutarı ve alıcı,
            fatura numarası tekrarı ve tarih. Her kontrolün sonucunu gerekçesiyle yazar. Parayı durduramaz ya da onaylayamaz;
            kararı bağımsız onaylayıcı ve ödeme imzacısı verir, anlaşmazlıkta bağımsız hakem.
          </p>
        </div>
      </div>
      {!rows.length && <div className="card pad note">Henüz fatura yüklenmedi. Kuruluş, kampanya sayfasında her aşama için fatura PDF&apos;i ve teslim fotoğrafı yükler.</div>}
      <div className="grid" style={{ gap: 14 }}>
        {rows.map(({ c, e }) => {
          const bad = e.audit?.flags.filter((f) => f.status === "warn" || f.status === "fail") ?? [];
          return (
            <div key={e.id} className="card pad grid" style={{ gap: 8 }}>
              <div className="row between wrap">
                <div>
                  <b>{c.plan[e.milestone]?.description}</b>
                  <div className="note"><Link className="x" href={`/campaign/${c.slug}`}>{metaById(c.id)?.title}</Link> · aşama {e.milestone + 1} · {e.line ? `${e.line.qty} × ${e.line.item} @ ${usdFmt(e.line.unit, 2)}` : ""} · {ago(e.at)}</div>
                </div>
                <span className={`chip ${bad.length ? "bad" : "ok"}`}>Risk {e.audit?.score ?? 0}/100 · {bad.length ? `${bad.length} işaret` : "sorun yok"}</span>
              </div>
              {e.audit && <div className="note">{e.audit.verdict}</div>}
              {e.audit?.flags.map((f) => (
                <div key={f.id} className="row note" style={{ gap: 8, alignItems: "start" }}>
                  <span>{f.status === "ok" ? "✅" : f.status === "warn" ? "⚠️" : f.status === "fail" ? "⛔" : "•"}</span>
                  <span><b style={{ color: "var(--text)" }}>{f.label}:</b> {f.detail}</span>
                </div>
              ))}
              <div className="row wrap note" style={{ gap: 12 }}>
                <span className="mono" style={{ fontSize: 11 }}>sha256 {e.sha256.slice(0, 24)}…</span>
                {e.cid && <a className="x" href={`https://ipfs.io/ipfs/${e.cid}`} target="_blank" rel="noreferrer">PDF (IPFS)</a>}
                {e.anchorTx && <a className="x verify" href={expert("tx", e.anchorTx)} target="_blank" rel="noreferrer">✓ Hash zincirde</a>}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
