"use client";
import RoleGate from "@/components/RoleGate";
// Approvals panel: every campaign's milestones with the buttons the connected wallet's role allows.
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { useCampaigns } from "@/lib/useCampaigns";
import { useStellarWallet } from "@/lib/useStellarWallet";
import { Milestones, WalletLine, rolesOf } from "@/components/Escrow";
import { MultisigFlow, SIGNER_THEME, SignerIcon } from "@/components/SignerIcons";
import RoleSandbox, { ROLE_NAME, SANDBOX_ROLES, type SandboxRole } from "@/components/RoleSandbox";
import { useState } from "react";

const ROLE_KEYS = ["approver", "releaseSigner", "disputeResolver"] as const;
const ROLE_DOES = [
  "Checks the invoice, the delivery photo and the auditor's flags, then approves the delivery (1st signature) or opens a dispute.",
  "A different person from the approver. Signs the release after approval, so the supplier is paid (2nd signature).",
  "Independent. Settles a dispute on chain: pay the supplier, or refund the donors. Returns what is left when a campaign closes.",
];

function SignersInner() {
  const s = useCampaigns();
  const { address } = useStellarWallet();
  const roles = rolesOf(address, s);
  const [pick, setPick] = useState<SandboxRole>("approver");
  const idx = (SANDBOX_ROLES as readonly string[]).indexOf(pick);
  const holder = idx >= 0 ? s?.roles[ROLE_KEYS[idx]] : pick === "org" ? s?.roles.serviceProvider : undefined;
  const holds = !!address && address === holder;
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
            <button key={t.name} type="button" aria-pressed={idx === i} className={`bcard signer-card ${idx === i ? "on" : ""}`} style={{ ["--tint" as string]: t.tint }} onClick={() => setPick(SANDBOX_ROLES[i])}>
              <div className="borb small"><SignerIcon i={i} /></div>
              <h3>{t.name}</h3>
              <span className="btag">{t.tag}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="card pad grid" style={{ gap: 10, marginBottom: 20 }}>
        <div className="row between wrap" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 19 }}>{idx >= 0 ? SIGNER_THEME[idx].name : ROLE_NAME[pick]}</h2>
          {holder && <a className="chip mono" href={`https://stellar.expert/explorer/testnet/account/${holder}`} target="_blank" rel="noreferrer">Live escrows: {holder.slice(0, 4)}…{holder.slice(-4)}</a>}
        </div>
        <div className="note">{idx >= 0 ? ROLE_DOES[idx] : pick === "org" ? "Places the purchase order first, uploads the invoice and the delivery photo, signs their hashes, and marks the delivery done." : pick === "supplier" ? "Confirms the purchase order with its own key; the escrow pays its account on release." : "Gives test USDC into the escrow; can follow every step on the ledger."}</div>
        <div className="note">
          {holds
            ? <>✓ Your connected wallet holds this role on the live escrows. Its buttons are in the campaign list below.</>
            : <>On the live escrows this role belongs to one account, and only its own wallet can sign (WhiteDon holds no role keys). Holding the key? Import it in Freighter and connect (<a className="x" href="https://github.com/mehmetali-edr/whitedon-stellar/blob/main/docs/DEMO.md#import-the-role-accounts-into-freighter" target="_blank" rel="noreferrer">how</a>). Everyone else: use the sandbox below, or the full-page <Link className="x" href="/sandbox">role sandbox</Link>.</>}
        </div>
        <RoleSandbox role={pick} onRole={setPick} />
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

export default function Signers() {
  return (
    <RoleGate need="signer" title="Approvals">
      <SignersInner />
    </RoleGate>
  );
}
