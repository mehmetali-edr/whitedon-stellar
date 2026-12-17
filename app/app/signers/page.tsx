"use client";
// Approvals panel: every campaign's milestones with the buttons the connected wallet's role allows.
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { useCampaigns } from "@/lib/useCampaigns";
import { useStellarWallet } from "@/lib/useStellarWallet";
import { Milestones, WalletLine, rolesOf } from "@/components/Escrow";
import { MultisigFlow, SIGNER_THEME, SignerIcon } from "@/components/SignerIcons";

export default function Signers() {
  const s = useCampaigns();
  const { address } = useStellarWallet();
  const roles = rolesOf(address, s);
  return (
    <>
      <div className="testnet-banner"><b>Testnet.</b> No real money. Every approval, release, dispute and resolution is signed in the role holder's own wallet; the server holds no role keys.</div>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Approvals</span>
          <h1 style={{ fontSize: 30 }}>Approve deliveries, release payments, dispute when needed</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Connect your wallet. You see the buttons for whatever role you hold in the escrow contracts: the charity uploads evidence and reports deliveries,
            the independent approver approves, a separate release signer releases the money, and the independent resolver settles disputes.
          </p>
        </div>
        <WalletLine />
      </div>
      <section className="badge-stage" style={{ marginBottom: 20 }}>
        <MultisigFlow />
        <div className="badge-grid">
          {SIGNER_THEME.map((t, i) => (
            <div key={t.name} className="bcard signer-card" style={{ ["--tint" as string]: t.tint }}>
              <div className="borb small"><SignerIcon i={i} /></div>
              <h3>{t.name}</h3>
              <span className="btag">{t.tag}</span>
            </div>
          ))}
        </div>
      </section>
      {address && !roles.length && <div className="card pad note">This wallet has no role in any escrow. To give, pick a <Link className="x" href="/#campaigns">campaign</Link>.</div>}
      {!s?.twReady && <div className="card pad note">The Trustless Work API key is not set; the buttons will work once the escrows are reachable.</div>}
      <div className="grid" style={{ gap: 18 }}>
        {(s?.campaigns ?? []).map((c) => (
          <div key={c.id} className="card pad grid" style={{ gap: 10 }}>
            <div className="row between wrap">
              <h2 style={{ fontSize: 18 }}><Link className="x" href={`/campaign/${c.slug}`}>{metaById(c.id)?.title}</Link></h2>
              {c.closedAt && <span className="chip">Closed</span>}
            </div>
            <Milestones c={c} />
          </div>
        ))}
      </div>
    </>
  );
}
