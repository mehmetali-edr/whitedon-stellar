"use client";
// Zakat: the mosque scene, the calculator (no wallet needed) and the campaigns zakat can go to.
// Paying happens in the zakat wallet (/zakat/wallet).
import Link from "next/link";
import { useEffect } from "react";
import ZakatScene from "@/components/ZakatScene";
import ZakatCalculator from "@/components/ZakatCalculator";
import { CAMPAIGNS, zakatEligible } from "@/lib/catalog";

export default function Zakat() {
  // old links pointed at /zakat#wallet or #assets: the wallet has its own page now
  useEffect(() => {
    const go = () => {
      const h = window.location.hash;
      if (h === "#wallet" || h === "#assets") window.location.replace("/zakat/wallet" + window.location.search + (h === "#assets" ? "#assets" : ""));
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  const eligible = CAMPAIGNS.filter((m) => zakatEligible(m));

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Zakat</span>
          <h1 style={{ fontSize: 30 }}>Work out your zakat, then pay it from your own wallet</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            The calculator needs no wallet. When you are ready, the zakat wallet tracks the hawl on Stellar and splits your payment
            across the campaigns below, which serve recipients eligible for zakat.
          </p>
        </div>
        <Link className="btn" href="/zakat/wallet">Open the zakat wallet →</Link>
      </div>
      <ZakatScene />

      <div id="calculator" className="section-title" style={{ marginTop: 22, scrollMarginTop: 90 }}>
        <div>
          <span className="eyebrow">Zakat calculator</span>
          <h2 style={{ fontSize: 24 }}>What do you own, and how much zakat is due?</h2>
        </div>
      </div>
      <ZakatCalculator />

      <div className="section-title" style={{ marginTop: 28 }}>
        <div>
          <span className="eyebrow">Where zakat can go</span>
          <h2 style={{ fontSize: 24 }}>Campaigns eligible for zakat</h2>
          <p className="muted" style={{ margin: "6px 0 0" }}>The zakat contract on Stellar accepts zakat only for these campaigns. Other campaigns can receive sadaqah.</p>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
        {eligible.map((m) => (
          <Link key={m.id} href={`/campaign/${m.slug}`} className="card" style={{ overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.photo} alt="" style={{ width: "100%", height: 140, objectFit: "cover", display: "block" }} />
            <div className="pad grid" style={{ gap: 6 }}>
              <b>{m.title}{m.urgent && <span className="chip bad" style={{ marginLeft: 8 }}>Urgent</span>}</b>
              <span className="note">{m.location} · {m.org}</span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
