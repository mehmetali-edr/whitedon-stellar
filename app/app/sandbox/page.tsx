"use client";
// The role sandbox, full page: every role of the WhiteDon story (donor, charity, supplier, approver,
// release signer, resolver) played with test keys made in this browser, on a Trustless Work escrow of
// its own, on Stellar testnet. Linked from every locked page ("Open the role sandbox").
import { useState } from "react";
import Link from "next/link";
import RoleSandbox, { type SandboxRole } from "@/components/RoleSandbox";

const STORY: { role: string; does: string }[] = [
  { role: "Donor", does: "Gives test USDC into the campaign's escrow. The money waits there; nobody can take it alone." },
  { role: "Charity", does: "Places a purchase order before buying: its hash goes on Stellar with the date. An old receipt can't pass later." },
  { role: "Supplier", does: "Confirms the order with its own key. Only an invoice that matches it goes through without a flag." },
  { role: "Charity", does: "Delivers: the order and invoice hashes go into the escrow's evidence, with a delivery photo." },
  { role: "Approver", does: "Checks the evidence and approves (1st signature), or opens a dispute." },
  { role: "Release signer", does: "A different person signs the release (2nd signature). The escrow pays the supplier's account directly." },
  { role: "Resolver", does: "Only after a dispute: rules to pay the supplier or refund the donor, on chain." },
];

export default function SandboxPage() {
  const [role, setRole] = useState<SandboxRole>("donor");
  return (
    <>
      <div className="testnet-banner"><b>Testnet.</b> No real money. The sandbox keys live only in this browser; the server sees public addresses only.</div>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Role sandbox</span>
          <h1 style={{ fontSize: 30 }}>Play the whole story, one role at a time</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 720 }}>
            The live campaigns&apos; roles belong to real accounts, so their pages open only to those wallets (Sign in with Stellar). Here your browser
            makes a test key for every role and a $10 Trustless Work escrow of its own. Pick the role marked ● and sign its step: each transaction
            is real, on Stellar testnet, and links to the public ledger.
          </p>
        </div>
      </div>
      <div className="c-grid" style={{ marginTop: 0 }}>
        <div className="grid" style={{ gap: 14, alignContent: "start" }}>
          <RoleSandbox role={role} onRole={setRole} />
        </div>
        <aside className="card pad grid" style={{ gap: 10, alignContent: "start" }}>
          <h3 style={{ fontSize: 17 }}>The story</h3>
          <ol className="try-links note">
            {STORY.map((s, i) => <li key={i}><b>{s.role}.</b> {s.does}</li>)}
          </ol>
          <div className="note">
            On the live campaigns the same steps run through <Link className="x" href="/orders">purchase orders</Link>, the <Link className="x" href="/review">invoice review</Link> and
            the <Link className="x" href="/signers">approvals panel</Link>, signed in each role holder&apos;s own wallet. The prices are checked against the <Link className="x" href="/prices">price index</Link>.
          </div>
        </aside>
      </div>
    </>
  );
}
