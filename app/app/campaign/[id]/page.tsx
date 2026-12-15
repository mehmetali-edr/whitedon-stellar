"use client";
import { use } from "react";
import Link from "next/link";
import { CATEGORIES, metaBySlug } from "@/lib/catalog";
import { expert } from "@/lib/stellar";
import { useCampaigns } from "@/lib/useCampaigns";
import { InkindSection } from "@/components/Inkind";
import { OrgBadge, useVerified } from "@/components/OrgBadge";
import { PhoneGiveCard } from "@/components/PhoneGive";
import { CloseCampaign, DonateBox, EscrowStats, Milestones, WalletLine, $ } from "@/components/Escrow";

const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);

export default function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const meta = metaBySlug(id);
  const verified = useVerified(meta?.org);
  const s = useCampaigns();
  if (!meta) return <div className="card pad">Campaign not found. <Link className="x" href="/">Back to home</Link></div>;
  const c = s?.campaigns.find((x) => x.id === meta.id);

  return (
    <>
      <div className="testnet-banner"><b>Testnet.</b> No real money: amounts are Circle testnet USDC, which has no value. Platform fee 0%.</div>
      <section className="c-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={meta.photo.replace("w=800", "w=1400")} alt="" fetchPriority="high" />
        <div className="grid" style={{ gap: 12 }}>
          <div className="row wrap">
            {meta.urgent && <span className="chip urgent">Urgent</span>}
            <span className="chip">{CATEGORIES[meta.category].icon} {CATEGORIES[meta.category].label}</span>
            <span className="chip">{c?.zakatEligible ? "Accepts zakat" : "Sadaqah only (no zakat)"}</span>
            <span className="chip">{meta.location}</span>
          </div>
          <h1>{meta.title}</h1>
          <div style={{ color: "#ddd3ff" }}>Run by {meta.org}</div>
          <OrgBadge name={meta.org} light />
        </div>
      </section>

      <div className="c-grid">
        <div className="grid">
          <div className="card pad grid" style={{ gap: 16 }}>
            <p style={{ margin: 0, fontSize: 16 }}>{meta.blurb}</p>
            {c ? <EscrowStats c={c} /> : <div className="note">Loading…</div>}
          </div>

          <div className="card pad grid" style={{ gap: 12 }}>
            <div className="row between wrap">
              <h2 style={{ fontSize: 19 }}>Where the money goes, milestone by milestone</h2>
              <WalletLine />
            </div>
            <p className="note" style={{ margin: 0 }}>
              Each milestone is one supplier delivery. The charity uploads the invoice (PDF) and a delivery photo, and the files' hashes are written to Stellar.
              The auditor checks the invoice with clear rules and flags problems with reasons. Money leaves only when the independent approver approves and a separate release signer releases it (two different people, each with their own wallet).
              If something is wrong, a dispute is opened and an independent resolver decides.
            </p>
            {c && <Milestones c={c} />}
          </div>

          {verified !== false && <InkindSection campaign={meta.id} />}

          {s && (
            <div className="card pad grid" style={{ gap: 8 }}>
              <h2 style={{ fontSize: 19 }}>Who can do what</h2>
              <div className="row between"><span>Charity (reports the delivery and evidence)</span><a className="x mono" href={expert("account", s.roles.serviceProvider)} target="_blank" rel="noreferrer">{short(s.roles.serviceProvider)}</a></div>
              <div className="row between"><span>Independent approver (approves the delivery or disputes it)</span><a className="x mono" href={expert("account", s.roles.approver)} target="_blank" rel="noreferrer">{short(s.roles.approver)}</a></div>
              <div className="row between"><span>Release signer (releases the money after approval)</span><a className="x mono" href={expert("account", s.roles.releaseSigner)} target="_blank" rel="noreferrer">{short(s.roles.releaseSigner)}</a></div>
              <div className="row between"><span>Independent resolver (settles disputes, refunds on close)</span><a className="x mono" href={expert("account", s.roles.disputeResolver)} target="_blank" rel="noreferrer">{short(s.roles.disputeResolver)}</a></div>
              <div className="row between"><span>Auditor (only flags; cannot move money)</span><span className="note">no role</span></div>
              <div className="note">Every payment needs two different people to sign: first the approver, then the release signer. The roles are written into the escrow contract; WhiteDon never signs for anyone.</div>
            </div>
          )}
        </div>

        <aside className="stack" style={{ position: "sticky", top: 90 }}>
          {c && <DonateBox c={c} title={meta.title} verified={verified !== false} />}
          {c && <PhoneGiveCard slug={meta.slug} disabled={verified === false || !c.contractId || !!c.closedAt} />}
          {c && <CloseCampaign c={c} />}
          <div className="card pad">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Latest gifts</h3>
            {(c?.escrow?.deposits ?? []).slice(-6).reverse().map((d, i) => (
              <div className="li" key={i}>
                <span>Donor #{d.from.slice(1, 5)} {d.tx && <><a className="x note" href={expert("tx", d.tx)} target="_blank" rel="noreferrer">✓</a> <Link className="x note" href={`/track/${d.tx}`}>track</Link></>}</span>
                <b>{$(d.amount)}</b>
              </div>
            ))}
            {!c?.escrow?.deposits.length && <div className="note">Be the first to give.</div>}
          </div>
        </aside>
      </div>
    </>
  );
}
