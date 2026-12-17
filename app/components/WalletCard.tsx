"use client";
// Home card (restored from the original WhiteDon): what this donor has given so far, read from
// the connected wallet's own history on Stellar, and a way to follow it.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStellarWallet } from "@/lib/useStellarWallet";

const usd = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export default function WalletCard() {
  const { address, connect } = useStellarWallet();
  const [gifts, setGifts] = useState<{ campaign: number | null; amount: number }[] | null>(null);
  useEffect(() => {
    if (!address) return;
    let live = true;
    fetch("/api/badges?wallet=" + encodeURIComponent(address))
      .then((r) => r.json())
      .then((j) => live && setGifts(j.gifts ?? []))
      .catch(() => live && setGifts([]));
    return () => {
      live = false;
    };
  }, [address]);
  const mine = address ? gifts : null;
  const total = (mine ?? []).reduce((s, g) => s + g.amount, 0);
  const campaigns = new Set((mine ?? []).map((g) => g.campaign)).size;

  return (
    <div className="card pad wallet-card grid" style={{ gap: 14 }}>
      <div className="row between">
        <span style={{ fontWeight: 700 }}>Your gifts</span>
        <span className="muted">{mine ? `${mine.length} receipt${mine.length === 1 ? "" : "s"}` : ""}</span>
      </div>
      <div>
        <div className="muted" style={{ fontSize: 13 }}>{!address ? "Connect your wallet to see them" : campaigns ? `to ${campaigns} campaign${campaigns === 1 ? "" : "s"}` : mine ? "No gifts yet" : "Reading Stellar…"}</div>
        <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.02em" }}>{mine ? usd(total) : "—"}</div>
      </div>
      {!address ? (
        <button className="btn white" onClick={() => connect().catch(() => {})}>Connect wallet →</button>
      ) : mine?.length ? (
        <Link href="/impact" className="btn white">Where did my money go? →</Link>
      ) : (
        <a href="#campaigns" className="btn white">Make your first gift →</a>
      )}
      <div className="muted" style={{ fontSize: 12 }}>
        Every gift has a public receipt on Stellar, and you can follow it to the invoice and the supplier it paid.
      </div>
    </div>
  );
}
