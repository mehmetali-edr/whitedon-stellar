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
          <span className="eyebrow">Invoice review</span>
          <h1 style={{ fontSize: 30 }}>The auditor flags, people decide</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 720 }}>
            The auditor is rule-based. It checks the market price, the supplier register, the tax number check digit, sector fit, the milestone amount and receiver,
            reused invoice numbers and the date, and writes down the reason for every result. It cannot stop or approve money;
            the independent approver and the release signer decide, and an independent resolver settles disputes.
          </p>
        </div>
      </div>
      {!rows.length && <div className="card pad note">No invoices yet. On the campaign page the charity uploads an invoice PDF and a delivery photo for each milestone.</div>}
      <div className="grid" style={{ gap: 14 }}>
        {rows.map(({ c, e }) => {
          const bad = e.audit?.flags.filter((f) => f.status === "warn" || f.status === "fail") ?? [];
          return (
            <div key={e.id} className="card pad grid" style={{ gap: 8 }}>
              <div className="row between wrap">
                <div>
                  <b>{c.plan[e.milestone]?.description}</b>
                  <div className="note"><Link className="x" href={`/campaign/${c.slug}`}>{metaById(c.id)?.title}</Link> · milestone {e.milestone + 1} · {e.line ? `${e.line.qty} × ${e.line.item} @ ${usdFmt(e.line.unit, 2)}` : ""} · {ago(e.at)}</div>
                </div>
                <span className={`chip ${bad.length ? "bad" : "ok"}`}>Risk {e.audit?.score ?? 0}/100 · {bad.length ? `${bad.length} flags` : "no issues"}</span>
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
                {e.anchorTx && <a className="x verify" href={expert("tx", e.anchorTx)} target="_blank" rel="noreferrer">✓ Hash on chain</a>}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
