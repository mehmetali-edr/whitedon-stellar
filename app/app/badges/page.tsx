"use client";
import { useEffect, useState } from "react";
import { BadgeCard, useBadges } from "@/components/Badges";
import { LEVELS } from "@/lib/badges";
import { useStellarWallet } from "@/lib/useStellarWallet";


export default function BadgesPage() {
  const { address, connect } = useStellarWallet();
  const [param, setParam] = useState("");
  useEffect(() => setParam(new URLSearchParams(window.location.search).get("wallet") ?? ""), []);
  const wallet = param || address || "";
  const { badges, error } = useBadges(wallet);

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Badges</span>
          <h1 style={{ fontSize: 30 }}>Badges that grow with kindness</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Each badge is read from your own wallet's history on Stellar: the escrow deposits and zakat payments you signed, and
            goods a charity confirmed with a signed receipt. There is no badge token, so a badge cannot be bought, sold or moved.
            They grow through {LEVELS.map((l) => l.name).join(", ")} as you give.
          </p>
        </div>
      </div>
      {!wallet && (
        <div className="card pad row wrap" style={{ marginBottom: 18 }}>
          <button className="btn" onClick={() => connect().catch(() => {})}>Connect wallet</button>
          <span className="note">Connect the wallet you gave from, or open /badges?wallet=G… to see anyone's badges.</span>
        </div>
      )}
      {error && <div className="verdict hold" style={{ marginBottom: 18 }}>{error}</div>}
      {wallet && !badges && !error && <div className="card pad note">Reading your history from Stellar…</div>}
      {badges && (
        <section className="badge-stage">
          <div className="badge-grid">{badges.map((b) => <BadgeCard key={b.key} b={b} />)}</div>
        </section>
      )}
    </>
  );
}
