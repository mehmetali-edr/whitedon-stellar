"use client";
// Top-bar wallet button: connect, or the short address with a menu (copy, network, switch, disconnect).
// It uses the same wallet store as every page, so connecting here or on a page updates both.
import { useEffect, useRef, useState } from "react";
import { PASSPHRASE } from "@/lib/stellar";
import Link from "next/link";
import { syncWalletAccount, useStellarWallet, walletNetwork } from "@/lib/useStellarWallet";
import { useSession } from "@/lib/useSession";
import { SIGNER_LABEL, type Roles } from "@/lib/siws";

/** What the signed-in wallet may open, in words, with a link to each panel. */
function roleLinks(r: Roles): { label: string; href: string }[] {
  const out: { label: string; href: string }[] = [];
  if (r.charity.length) out.push({ label: "Charity panel", href: "/org" }, { label: "Purchase orders", href: "/orders" });
  if (r.signer.length) out.push({ label: `Approvals (${r.signer.map((k) => SIGNER_LABEL[k] ?? k).join(", ")})`, href: "/signers" });
  if (r.supplier.length) out.push({ label: "Supplier orders", href: "/orders" });
  if (r.desk) out.push({ label: "Verification desk", href: "/verify" });
  return out;
}

export default function HeaderWallet() {
  const { address, connect, disconnect } = useStellarWallet();
  const session = useSession();
  const [signing, setSigning] = useState(false);
  const [authErr, setAuthErr] = useState("");
  const signIn = async () => {
    setSigning(true);
    setAuthErr("");
    try {
      await session.signIn();
    } catch (e) {
      setAuthErr((e as Error).message);
    } finally {
      setSigning(false);
    }
  };
  const [open, setOpen] = useState(false);
  const [net, setNet] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // follow account and network changes made inside the wallet
  useEffect(() => {
    if (!address) return setNet(null);
    const check = () => {
      syncWalletAccount();
      walletNetwork().then(setNet);
    };
    check();
    window.addEventListener("focus", check);
    const t = setInterval(check, 20_000);
    return () => {
      window.removeEventListener("focus", check);
      clearInterval(t);
    };
  }, [address]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (!address)
    return (
      <button className="btn sm wallet-pill" onClick={() => connect().catch(() => {})}>
        Connect wallet
      </button>
    );

  const wrong = !!net && net !== PASSPHRASE;
  const short = address.slice(0, 1) + "…" + address.slice(-4);
  return (
    <div className="wallet-menu-wrap" ref={box}>
      <button className={"btn sm wallet-pill" + (wrong ? " wrong" : "")} aria-expanded={open} onClick={() => setOpen(!open)} title={address}>
        <span className={"net-dot " + (wrong ? "bad" : "ok")} aria-hidden /> <span className="mono">{short}</span>
      </button>
      {open && (
        <div className="wallet-menu card" role="menu">
          <div className="mono note" style={{ wordBreak: "break-all", fontSize: 11 }}>{address}</div>
          <button className="wm-item" onClick={() => navigator.clipboard.writeText(address).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
            {copied ? "Copied ✓" : "Copy address"}
          </button>
          {wrong ? (
            <div className="wm-warn">Your wallet is not on Testnet. Switch Freighter to Test Net: Settings → Network → Test Net.</div>
          ) : (
            <div className="wm-net"><span className="net-dot ok" /> {net ? "Testnet" : "Testnet (WhiteDon's network)"}</div>
          )}
          {session.active ? (
            <div className="wm-auth">
              <div className="note">✓ Signed in with Stellar{session.anyRole ? "" : " · no role on this wallet"}</div>
              {roleLinks(session.roles).map((l) => <Link key={l.href} className="wm-item" href={l.href} onClick={() => setOpen(false)}>{l.label} →</Link>)}
              <button className="wm-item" onClick={() => session.signOut()}>Sign out</button>
            </div>
          ) : (
            <button className="wm-item" disabled={signing} onClick={signIn} title="A free message signature that proves you hold this wallet; it unlocks the charity, approvals and supplier pages for the roles it holds.">
              {signing ? "Check your wallet…" : "Sign in with Stellar"}
            </button>
          )}
          {authErr && <div className="wm-warn">{authErr}</div>}
          <button className="wm-item" onClick={() => { setOpen(false); connect().catch(() => {}); }}>Switch wallet</button>
          <button className="wm-item" onClick={() => { setOpen(false); if (session.active) session.signOut(); disconnect(); }}>Disconnect</button>
        </div>
      )}
    </div>
  );
}

/** One line inside a card: which wallet will sign, with Switch and Disconnect (or a Connect button). */
export function WalletBar({ label = "Connect wallet" }: { label?: string }) {
  const { address, connect, disconnect } = useStellarWallet();
  if (!address) return <button className="btn" onClick={() => connect().catch(() => {})}>{label}</button>;
  return (
    <div className="row wrap note" style={{ gap: 8, alignItems: "center" }}>
      <span className="net-dot ok" aria-hidden />
      <span>Signing with <b className="mono" title={address}>{address.slice(0, 4)}…{address.slice(-4)}</b></span>
      <button className="chip" onClick={() => connect().catch(() => {})}>Switch</button>
      <button className="chip" onClick={() => disconnect()}>Disconnect</button>
    </div>
  );
}
