"use client";
// "Try it in 60 seconds": the golden path as a checklist that ticks itself as you go (it reads your
// wallet and the escrows), plus a no-wallet tour of real testnet transactions for a quick look.
import { useEffect, useState } from "react";
import Link from "next/link";
import { expert, ZAKAT_ID } from "@/lib/stellar";
import { useCampaigns } from "@/lib/useCampaigns";
import { useStellarWallet } from "@/lib/useStellarWallet";

type W = { usdc: number; txau: number; hawl: { start: number } | null; secondsLeft: number; receipts: unknown[] } | null;

export default function Try() {
  const { address, connect } = useStellarWallet();
  const s = useCampaigns();
  const [w, setW] = useState<W>(null);
  useEffect(() => {
    if (!address) return;
    const load = () => fetch("/api/stellar/wallet?address=" + address, { cache: "no-store" }).then((r) => r.json()).then((j) => setW(j.wallet ?? null)).catch(() => {});
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [address]);

  const deposits = (s?.campaigns ?? []).flatMap((c) => c.escrow?.deposits ?? []).filter((d) => d.tx);
  const mine = deposits.filter((d) => d.from === address && d.kind === "zakat").sort((a, b) => Date.parse(b.at ?? "") - Date.parse(a.at ?? ""))[0];
  const anyTx = [...deposits].sort((a, b) => Date.parse(b.at ?? "") - Date.parse(a.at ?? ""))[0]?.tx;
  const funded = !!w && w.usdc > 0 && w.txau > 0;
  const hawl = !!w?.hawl?.start || !!w?.receipts.length;
  const paid = !!w?.receipts.length;

  const steps: { done: boolean; title: string; body: React.ReactNode; action?: React.ReactNode }[] = [
    { done: !!address, title: "Connect a Stellar wallet", body: "Freighter, xBull, Albedo or another wallet, on testnet. Nothing real is spent.",
      action: !address && <button className="btn sm" onClick={() => connect().catch(() => {})}>Connect wallet</button> },
    { done: funded, title: "Get a demo balance", body: "One click gives test XLM, 100 g of mock gold and 400 test USDC.",
      action: <Link className="btn ghost sm" href="/zakat/wallet">Open the zakat wallet → “Load demo balance”</Link> },
    { done: hawl, title: "Start your hawl", body: <>Pick your madhhab and start the year with one signature. Demo fast mode: the year lasts 2 minutes.{w?.hawl?.start && !paid ? <b> {w.secondsLeft > 0 ? `${w.secondsLeft}s left.` : "Complete: zakat is due."}</b> : null}</>,
      action: <Link className="btn ghost sm" href="/zakat/wallet">Start the hawl →</Link> },
    { done: paid, title: "Pay zakat with your niyyah", body: "Confirm the intention and pay: one signature splits it into the campaigns' escrows.",
      action: <Link className="btn ghost sm" href="/zakat/wallet">Pay zakat →</Link> },
    { done: paid && !!mine, title: "Track where it goes", body: "Your payment on one timeline: escrow, invoice and auditor, the two signatures, the supplier.",
      action: mine?.tx ? <Link className="btn ghost sm" href={`/track/${mine.tx}`}>Track my zakat →</Link> : <span className="note">Appears after you pay.</span> },
    { done: false, title: "Get your receipt and see the impact", body: "Download a PDF receipt with a QR code, and see every number on the platform with its proof.",
      action: <Link className="btn ghost sm" href="/impact">Impact & receipt →</Link> },
  ];
  const doneCount = steps.filter((x) => x.done).length;

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Try it</span>
          <h1 style={{ fontSize: 30 }}>The whole story in about 60 seconds</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Zakat → escrow → an audited invoice → proof on Stellar. Each step ticks itself when it happens on chain. Stellar testnet: no real money.
          </p>
        </div>
      </div>
      <div className="grid" style={{ gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
        <div className="card pad grid" style={{ gap: 4 }}>
          <div className="row between"><h2 style={{ fontSize: 18 }}>With a wallet</h2><span className="chip">{doneCount}/{steps.length - 1} done</span></div>
          <ol className="try-steps">
            {steps.map((st, i) => (
              <li key={i} className={st.done ? "done" : ""}>
                <span className="try-dot" aria-hidden>{st.done ? "✓" : i + 1}</span>
                <div className="grid" style={{ gap: 6 }}>
                  <b>{st.title}{st.done ? <span className="sr-only"> (done)</span> : null}</b>
                  <span className="note">{st.body}</span>
                  {!st.done && st.action}
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="card pad grid" style={{ gap: 10 }}>
          <h2 style={{ fontSize: 18 }}>No wallet? Look at real runs</h2>
          <div className="note">Everything below happened on Stellar testnet and can be checked on stellar.expert.</div>
          <ul className="try-links">
            {anyTx && <li><Link className="x" href={`/track/${anyTx}`}>A real donation, step by step →</Link></li>}
            <li><Link className="x" href="/review">Invoices with the auditor&apos;s flags and reasons →</Link></li>
            <li><Link className="x" href="/signers">The two signatures that release a payment →</Link></li>
            <li><Link className="x" href="/impact">Every number with its proof →</Link></li>
            <li><Link className="x" href="/verify">How a charity gets verified →</Link></li>
            <li><a className="x" href={expert("contract", ZAKAT_ID)} target="_blank" rel="noreferrer">The zakat contract on stellar.expert ↗</a></li>
          </ul>
        </div>
      </div>
    </>
  );
}
