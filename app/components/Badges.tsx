"use client";
// Badge cards and a compact strip, both read from the wallet's own history on Stellar.
import Link from "next/link";
import { useEffect, useState } from "react";
import { badgesFor, type BadgeView, type Gift, type GoodsReceipt } from "@/lib/badges";
import { expert } from "@/lib/stellar";
import { BadgeIcon, BadgeWatermark } from "./BadgeIcons";

const usd = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function useBadges(wallet: string | null | undefined) {
  const [data, setData] = useState<{ wallet: string; badges: BadgeView[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!wallet) return;
    let live = true;
    fetch("/api/badges?wallet=" + encodeURIComponent(wallet))
      .then((r) => r.json())
      .then((j: { gifts?: Gift[]; goods?: GoodsReceipt[]; error?: string }) => {
        if (!live) return;
        if (j.error) setError(j.error);
        else setData({ wallet, badges: badgesFor(j.gifts ?? [], j.goods ?? []) });
      })
      .catch(() => live && setError("Could not read Stellar right now."));
    return () => {
      live = false;
    };
  }, [wallet]);
  return { badges: data && data.wallet === wallet ? data.badges : null, error };
}

export function BadgeCard({ b }: { b: BadgeView }) {
  const amount = b.unit === "usd" ? usd(b.total) : `${b.total} items`;
  return (
    <div className={`bcard ${b.owned ? "owned" : "locked"}`} style={{ ["--tint" as string]: b.tint }}>
      <BadgeWatermark cat={b.icon} />
      <div className="borb">
        <BadgeIcon cat={b.icon} />
        {b.level && <span className="blevel">{b.level}</span>}
      </div>
      <h3>{b.name}</h3>
      <div className="bsub">{b.sub}</div>
      {b.owned ? (
        <>
          <div className="bprog"><i style={{ width: b.progress * 100 + "%" }} /></div>
          <div className="bnote">
            {amount}{b.next ? ` · ${usd(b.next.left)} to ${b.next.name}` : b.unit === "usd" ? " · top level" : ""}
            {b.proof && <> · <a className="x" href={expert("tx", b.proof)} target="_blank" rel="noreferrer">verify</a></>}
          </div>
        </>
      ) : (
        <>
          <span className="btag">{b.tag}</span>
          <div className="bnote">{b.hint}</div>
        </>
      )}
    </div>
  );
}

/** Small row of owned badges (impact page, assistant). */
export function BadgeStrip({ wallet }: { wallet: string }) {
  const { badges } = useBadges(wallet);
  if (!badges) return null;
  const owned = badges.filter((b) => b.owned);
  return (
    <div className="badge-strip row wrap" style={{ gap: 8, alignItems: "center" }}>
      {owned.map((b) => (
        <Link key={b.key} href="/badges" className="chip" title={`${b.name} · ${b.level}`} style={{ gap: 6 }}>
          <span style={{ display: "inline-grid", width: 22, height: 22, borderRadius: 99, placeItems: "center", background: b.tint }}><BadgeIcon cat={b.icon} /></span>
          {b.name} <span className="note">{b.level}</span>
        </Link>
      ))}
      {!owned.length && <span className="note">No badges yet. Your first gift unlocks one.</span>}
      <Link className="x" href="/badges">All badges →</Link>
    </div>
  );
}
