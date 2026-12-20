"use client";
// Impact: public totals with their Stellar proofs for everyone, then this wallet's own donations.
import { useEffect, useState } from "react";
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { expert, MADHHABS, ZAKAT_ID, type ZakatReceipt } from "@/lib/stellar";
import { downloadReceipt } from "@/lib/receiptPdf";
import { localGifts, useCampaigns } from "@/lib/useCampaigns";
import { useInkind } from "@/lib/useInkind";
import { ShipmentCard } from "@/components/Inkind";
import { useStellarWallet } from "@/lib/useStellarWallet";
import { BadgeStrip } from "@/components/Badges";
import { progress, unix, usdFmt } from "@/lib/activity";
import { Progress, ago } from "@/components/Bits";
import { PublicImpact } from "@/components/PublicImpact";

export default function Impact() {
  const s = useCampaigns();
  const { address, connect } = useStellarWallet();
  const [receipts, setReceipts] = useState<ZakatReceipt[]>([]);
  const [madhhab, setMadhhab] = useState<string | undefined>();
  useEffect(() => {
    if (!address) return;
    fetch("/api/stellar/wallet?address=" + address).then((r) => r.json()).then((j) => { setReceipts(j.wallet?.receipts ?? []); const m = j.wallet?.hawl?.madhhab; setMadhhab(typeof m === "number" ? MADHHABS[m]?.label : undefined); }).catch(() => {});
  }, [address]);
  const goods = useInkind();
  const myGoods = address ? (goods?.shipments ?? []).filter((x) => x.mine) : [];
  const fromChain = (s?.campaigns ?? []).flatMap((c) => (c.escrow?.deposits ?? []).filter((d) => d.from === address).map((d) => ({ c, d })));
  const seen = new Set(fromChain.map((m) => m.d.tx));
  // gifts made from this browser show at once; the chain-backed list catches up within seconds
  const pending = localGifts(address).filter((g) => !seen.has(g.tx)).flatMap((g) => {
    const c = (s?.campaigns ?? []).find((x) => x.contractId === g.contractId);
    return c ? [{ c, d: { from: g.from, amount: g.amount, tx: g.tx, at: g.at, kind: undefined as "zakat" | "sadaqah" | undefined } }] : [];
  });
  const mine = [...pending, ...fromChain].sort((x, y) => Date.parse(y.d.at ?? "") - Date.parse(x.d.at ?? ""));
  const total = mine.reduce((x, m) => x + m.d.amount, 0) + receipts.reduce((x, r) => x + r.zakat + r.sadaqah, 0);
  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Impact</span>
          <h1 style={{ fontSize: 30 }}>Where is every dollar?</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>Everything given through WhiteDon, what is still held in escrow, what was paid to suppliers and what was settled after a dispute. Each number links to Stellar.</p>
        </div>
      </div>
      <PublicImpact />
      <div className="section-title" style={{ marginTop: 8 }}>
        <div>
          <span className="eyebrow">My donations</span>
          <h2 style={{ fontSize: 22 }}>Your gifts and zakat receipts</h2>
          <p className="muted" style={{ margin: "6px 0 0", maxWidth: 680 }}>Your zakat receipts are read from the zakat contract and each campaign's progress from its escrow.</p>
        </div>
      </div>
      {!address ? (
        <div className="card pad row wrap"><button className="btn" onClick={() => connect().catch(() => {})}>Connect wallet</button><span className="note">Connect the wallet you gave from to see your donations.</span></div>
      ) : (
        <>
          <div className="card pad stat"><b>{usdFmt(total, 2)}</b><span>total donations and zakat (test USDC)</span></div>
          <div className="card pad" style={{ marginTop: 16 }}><h3 style={{ fontSize: 16, marginBottom: 8 }}>Your badges</h3><BadgeStrip wallet={address} /></div>
          <div className="card pad" style={{ marginTop: 16 }}>
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Your campaign gifts</h3>
            {mine.map(({ c, d }, i) => (
              <div key={i} className="grid" style={{ gap: 6, padding: "10px 0", borderTop: i ? "1px solid var(--line, #eee)" : "none" }}>
                <div className="row between">
                  <span><b>{usdFmt(d.amount, 2)}</b> · <Link className="x" href={`/campaign/${c.slug}`}>{metaById(c.id)?.title}</Link> <span className="note">· {d.at ? ago(unix(d.at)) : ""}</span></span>
                  {d.tx && <span className="row" style={{ gap: 10 }}><Link className="x" href={`/track/${d.tx}`}>Track where it went →</Link><button className="x linkish" onClick={() => downloadReceipt({ kind: d.kind ?? "donation", amount: d.amount, donor: address, campaign: metaById(c.id)?.title, madhhab: d.kind === "zakat" ? madhhab : undefined, tx: d.tx, at: unix(d.at) || Math.floor(Date.now() / 1000) })}>Receipt (PDF)</button><a className="x verify" href={expert("tx", d.tx)} target="_blank" rel="noreferrer">✓ Verify</a></span>}
                </div>
                <Progress c={progress(c)} />
                <div className="note">{c.escrow?.milestones.filter((m) => m.released).length ?? 0}/{c.plan.length} deliveries paid{c.closedAt ? " · campaign closed, the rest was refunded" : ""}</div>
              </div>
            ))}
            {!mine.length && <div className="note">No campaign gifts from this wallet yet. <Link className="x" href="/#campaigns">Pick a campaign →</Link></div>}
          </div>
          <div className="card pad grid" style={{ marginTop: 16, gap: 10 }}>
            <h3 style={{ fontSize: 16 }}>Your goods</h3>
            {myGoods.map((x) => <ShipmentCard key={x.code} s={x} />)}
            {!myGoods.length && <div className="note">No goods pledged from this wallet. <Link className="x" href="/goods">Give goods →</Link></div>}
          </div>
          <div className="card pad" style={{ marginTop: 16 }}>
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Your zakat receipts</h3>
            {receipts.map((r) => (
              <div key={r.year} className="li"><span><b>Year {r.year}</b> · {usdFmt(r.zakat, 2)} zakat{r.sadaqah ? ` + ${usdFmt(r.sadaqah, 2)} sadaqah` : ""} · {r.splits} parts</span><span className="row" style={{ gap: 10 }}><span className="note">{new Date(r.paid_at * 1000).toLocaleDateString("en-US")}</span><button className="x linkish" onClick={() => downloadReceipt({ kind: "zakat", amount: r.zakat + r.sadaqah, donor: address, year: { year: r.year, zakat: r.zakat, sadaqah: r.sadaqah, splits: r.splits }, madhhab, contract: ZAKAT_ID, at: r.paid_at })}>Receipt (PDF)</button></span></div>
            ))}
            {!receipts.length && <div className="note">No zakat receipts yet. <Link className="x" href="/zakat/wallet">Zakat wallet</Link></div>}
            <a className="x note" href={expert("contract", ZAKAT_ID)} target="_blank" rel="noreferrer">Zakat contract ✓</a>
          </div>
        </>
      )}
    </>
  );
}
