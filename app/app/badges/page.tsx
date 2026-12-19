"use client";
// Badges: always shows the full gallery. Without a wallet: every badge locked with how to earn it,
// an "Example donor" set (clearly labelled, made-up numbers, no chain proof) so visitors see what
// earned badges look like, and Connect wallet. With a wallet (or ?wallet=G…): earned badges lit,
// the rest locked, read from that wallet's own history on Stellar.
import { useEffect, useMemo, useState } from "react";
import { BadgeCard, useBadges } from "@/components/Badges";
import { LEVELS, badgesFor, type Gift } from "@/lib/badges";
import { CAMPAIGNS } from "@/lib/catalog";
import { useStellarWallet } from "@/lib/useStellarWallet";

const campaignIn = (category: number) => CAMPAIGNS.find((c) => c.category === category)?.id ?? null;
/** Example donor: illustrative numbers only, not a real wallet (no proof links). */
const EXAMPLE_GIFTS: Gift[] = [
  { campaign: campaignIn(0), amount: 620, tx: "", kind: "gift", t: 0 },
  { campaign: campaignIn(1), amount: 140, tx: "", kind: "gift", t: 0 },
  { campaign: campaignIn(3), amount: 35, tx: "", kind: "gift", t: 0 },
  { campaign: null, amount: 120, tx: "", kind: "zakat", t: 0 },
];
const EXAMPLE_GOODS = [{ campaign: campaignIn(0) ?? 1, item: "Thermal blanket", qty: 6, memoTx: "example" }];

export default function BadgesPage() {
  const { address, connect } = useStellarWallet();
  const [param, setParam] = useState("");
  useEffect(() => setParam(new URLSearchParams(window.location.search).get("wallet") ?? ""), []);
  const wallet = param || address || "";
  const { badges, error } = useBadges(wallet);
  const gallery = useMemo(() => badgesFor([], []), []);
  const example = useMemo(() => badgesFor(EXAMPLE_GIFTS, EXAMPLE_GOODS).map((b) => ({ ...b, proof: undefined })), []);
  const shown = wallet ? badges ?? gallery : gallery;
  const owned = badges?.filter((b) => b.owned).length ?? 0;

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Badges</span>
          <h1 style={{ fontSize: 30 }}>Badges that grow with kindness</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Each badge is read from your own wallet&apos;s history on Stellar: the escrow deposits and zakat payments you signed, and
            goods a charity confirmed with a signed receipt. There is no badge token, so a badge cannot be bought, sold or moved.
            They grow through {LEVELS.map((l) => `${l.name}${l.min ? ` ($${l.min}+)` : ""}`).join(", ")} as you give.
          </p>
        </div>
      </div>
      {!wallet ? (
        <div className="card pad row wrap" style={{ marginBottom: 18, gap: 12, alignItems: "center" }}>
          <button className="btn" onClick={() => connect().catch(() => {})}>Connect wallet to see your badges</button>
          <span className="note">Or open /badges?wallet=G… to see anyone&apos;s badges. Below: every badge you can earn, and an example donor&apos;s set.</span>
        </div>
      ) : (
        <div className="card pad row between wrap" style={{ marginBottom: 18, gap: 8 }}>
          <span className="note">Badges of <span className="mono">{wallet.slice(0, 4)}…{wallet.slice(-4)}</span>{badges ? ` · ${owned} of ${badges.length} earned` : ""}</span>
          {!badges && !error && <span className="note">Reading the history from Stellar…</span>}
        </div>
      )}
      {error && <div className="verdict hold" style={{ marginBottom: 18 }}>{error}</div>}

      <section className="badge-stage">
        <h2 style={{ fontSize: 19, marginBottom: 12, color: "#f6e7d8" }}>{wallet ? "Your badges" : "Every badge you can earn"}</h2>
        <div className="badge-grid">{shown.map((b) => <BadgeCard key={b.key} b={b} />)}</div>
      </section>

      {!wallet && (
        <section className="badge-stage" style={{ marginTop: 22 }}>
          <div className="row between wrap" style={{ gap: 8, marginBottom: 12 }}>
            <h2 style={{ fontSize: 19, color: "#f6e7d8" }}>What earned badges look like</h2>
            <span className="chip">Example donor · illustrative numbers, not a real wallet</span>
          </div>
          <div className="badge-grid">{example.map((b) => <BadgeCard key={b.key} b={b} />)}</div>
        </section>
      )}
    </>
  );
}
