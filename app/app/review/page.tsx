"use client";
import RoleGate from "@/components/RoleGate";
// Invoice review: every uploaded invoice with the AI auditor's flags and reasons.
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { expert } from "@/lib/stellar";
import { useCampaigns } from "@/lib/useCampaigns";
import { usdFmt } from "@/lib/activity";
import { ago } from "@/components/Bits";
import { AuditBody, AuditMode } from "@/components/AuditView";
import VerifyFile from "@/components/VerifyFile";
import PriceCompare from "@/components/PriceCompare";
import { unitOf } from "@/lib/orderTypes";
import { normItem } from "@/lib/priceRules";
import { useOrders } from "@/lib/useOrders";

function ReviewInner() {
  const s = useCampaigns();
  const orders = useOrders() ?? [];
  const rows = (s?.campaigns ?? []).flatMap((c) => c.evidence.filter((e) => e.kind === "invoice").map((e) => ({ c, e }))).sort((a, b) => b.e.at - a.e.at);
  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Invoice review</span>
          <h1 style={{ fontSize: 30 }}>The auditor flags, people decide</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 720 }}>
            Fixed rules check the market price and the platform's price index (over 20% flags, over 50% holds; in a disaster the pre-disaster price is the baseline), the purchase order, the supplier register, the tax number check digit, sector fit, the milestone amount and receiver,
            reused invoice numbers, invoice splitting, duplicate billing and the date. When the AI reader is on, it also reads the PDF itself,
            compares it with what the charity typed and explains anything odd. Each invoice says which auditor ran. The auditor cannot stop
            or approve money: the independent approver and the release signer decide, and an independent resolver settles disputes.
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
                  <b style={{ textDecoration: e.withdrawn ? "line-through" : "none" }}>{c.plan[e.milestone]?.description}</b>{e.withdrawn && <span className="chip" style={{ marginLeft: 8 }}>Withdrawn: {e.withdrawn.reason}</span>}
                  <div className="note"><Link className="x" href={`/campaign/${c.slug}`}>{metaById(c.id)?.title}</Link> · milestone {e.milestone + 1} · {e.line ? `${e.line.qty} × ${e.line.item} @ ${usdFmt(e.line.unit, 2)}` : ""} · {ago(e.at)}</div>
                </div>
                <span className="row" style={{ gap: 6 }}>{e.audit && <AuditMode a={e.audit} />}<span className={`chip ${bad.length ? "bad" : "ok"}`}>Risk {e.audit?.score ?? 0}/100 · {bad.length ? `${bad.length} flags` : "no issues"}</span></span>
              </div>
              {e.audit && <AuditBody a={e.audit} />}
              {e.line && !e.withdrawn && (() => {
                const po = orders.find((o) => o.id === e.line!.order);
                return <PriceCompare item={e.line.item} unit={po?.line.unit ?? unitOf(normItem(e.line.item))} unitPrice={e.line.unit} campaign={c.id} quotes={po?.quotes} quoteReason={po?.quoteReason} chosen={po?.supplier} compact />;
              })()}
              {e.line?.order && <div className="note">Purchase order <Link className="x mono" href={`/supplier/${e.line.order}`}>{e.line.order}</Link></div>}
              <div className="row wrap note" style={{ gap: 12 }}>
                <span className="mono" style={{ fontSize: 11 }}>sha256 {e.sha256.slice(0, 24)}…</span>
                {e.cid && <a className="x" href={`https://ipfs.io/ipfs/${e.cid}`} target="_blank" rel="noreferrer">PDF (IPFS)</a>}
                {e.anchorTx && <a className="x verify" href={expert("tx", e.anchorTx)} target="_blank" rel="noreferrer">✓ Hash on chain</a>}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 20 }}><VerifyFile /></div>
    </>
  );
}

export default function Review() {
  return (
    <RoleGate need="charity-or-signer" title="Invoice review">
      <ReviewInner />
    </RoleGate>
  );
}
