"use client";
// Pages for charities, signers, suppliers and the verification desk open only to a wallet that holds
// the role: connect it, sign in with Stellar (a free signed message), and the server checks the role
// against the escrow roles. The API routes behind these pages check the same thing, so hiding the
// page is not the protection.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useSession } from "@/lib/useSession";
import type { Roles } from "@/lib/siws";

export type Need = "charity" | "signer" | "supplier" | "desk" | "charity-or-signer" | "charity-or-supplier";
const holds = (r: Roles, need: Need) =>
  need === "desk" ? r.desk
  : need === "charity" ? r.charity.length > 0
  : need === "signer" ? r.signer.length > 0
  : need === "supplier" ? r.supplier.length > 0
  : need === "charity-or-supplier" ? r.charity.length + r.supplier.length > 0
  : r.charity.length + r.signer.length > 0;
const WHO: Record<Need, string> = {
  charity: "the charity's wallet (the escrows' service provider, or a verified organisation's wallet)",
  signer: "an escrow signer's wallet (approver, release signer or resolver)",
  supplier: "a registered supplier's wallet",
  desk: "the verification desk's wallet",
  "charity-or-signer": "a charity's or a signer's wallet",
  "charity-or-supplier": "the charity's wallet, or a registered supplier's wallet (to see its orders)",
};

export function SignInButton({ className = "btn" }: { className?: string }) {
  const { wallet, signIn } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <>
      <button
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr("");
          try {
            if (!wallet) await (await import("@/lib/useStellarWallet")).connectWallet();
            await signIn();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Check your wallet…" : wallet ? "Sign in with Stellar" : "Connect wallet & sign in"}
      </button>
      {err && <div className="verdict hold" style={{ marginTop: 8 }}>{err}</div>}
    </>
  );
}

export default function RoleGate({ need, title, children }: { need: Need; title: string; children: ReactNode }) {
  const s = useSession();
  if (s.active && holds(s.roles, need)) return <>{children}</>;
  return (
    <div className="card pad gate" style={{ maxWidth: 640, margin: "40px auto", display: "grid", gap: 14 }}>
      <span className="eyebrow">🔒 {title}</span>
      <h2 style={{ fontSize: 26 }}>Sign in with the authorised wallet</h2>
      <p className="muted">
        This page is for {WHO[need]}. Donors never need to sign in: giving, zakat, tracking and the open ledger stay open to everyone.
      </p>
      {!s.loaded ? (
        <div className="note">Checking your session…</div>
      ) : s.active ? (
        <div className="verdict warn">
          Signed in as <span className="mono">{s.address!.slice(0, 4)}…{s.address!.slice(-4)}</span>, but this wallet does not hold this role.
        </div>
      ) : (
        <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <SignInButton />
          <span className="note">Signing in is a free message signature; it moves no funds.</span>
        </div>
      )}
      <div className="note" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
        Judging or just curious? <Link className="x" href="/sandbox">Open the role sandbox →</Link> Your browser makes a test wallet for each role
        (donor, charity, approver, release signer, resolver, supplier) on its own Trustless Work escrow and plays the whole story on testnet.
      </div>
    </div>
  );
}
