"use client";
// My donations: this wallet's escrow deposits and zakat receipts, all read from the chain.
import { useEffect, useState } from "react";
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { expert, ZAKAT_ID, type ZakatReceipt } from "@/lib/stellar";
import { useCampaigns } from "@/lib/useCampaigns";
import { useStellarWallet } from "@/lib/useStellarWallet";
import { progress, unix, usdFmt } from "@/lib/activity";
import { Progress, ago } from "@/components/Bits";

export default function Impact() {
  const s = useCampaigns();
  const { address, connect } = useStellarWallet();
  const [receipts, setReceipts] = useState<ZakatReceipt[]>([]);
  useEffect(() => {
    if (!address) return;
    fetch("/api/stellar/wallet?address=" + address).then((r) => r.json()).then((j) => setReceipts(j.wallet?.receipts ?? [])).catch(() => {});
  }, [address]);
  const mine = (s?.campaigns ?? []).flatMap((c) => (c.escrow?.deposits ?? []).filter((d) => d.from === address).map((d) => ({ c, d })));
  const total = mine.reduce((x, m) => x + m.d.amount, 0) + receipts.reduce((x, r) => x + r.zakat + r.sadaqah, 0);
  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Bağışlarım</span>
          <h1 style={{ fontSize: 30 }}>Verdiğin her dolar nerede?</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>Bu sayfa hiçbir şeyi WhiteDon&apos;un veritabanından okumaz: bağışların escrow kontratlarından, zekât makbuzların zekât kontratından gelir.</p>
        </div>
      </div>
      {!address ? (
        <div className="card pad row wrap"><button className="btn" onClick={() => connect().catch(() => {})}>Cüzdan bağla</button><span className="note">Bağışlarını görmek için bağış yaptığın cüzdanı bağla.</span></div>
      ) : (
        <>
          <div className="card pad stat"><b>{usdFmt(total, 2)}</b><span>toplam bağış ve zekât (test doları)</span></div>
          <div className="card pad" style={{ marginTop: 16 }}>
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Kampanya bağışların</h3>
            {mine.map(({ c, d }, i) => (
              <div key={i} className="grid" style={{ gap: 6, padding: "10px 0", borderTop: i ? "1px solid var(--line, #eee)" : "none" }}>
                <div className="row between">
                  <span><b>{usdFmt(d.amount, 2)}</b> · <Link className="x" href={`/campaign/${c.slug}`}>{metaById(c.id)?.title}</Link> <span className="note">· {d.at ? ago(unix(d.at)) : ""}</span></span>
                  {d.tx && <a className="x verify" href={expert("tx", d.tx)} target="_blank" rel="noreferrer">✓ Doğrula</a>}
                </div>
                <Progress c={progress(c)} />
                <div className="note">{c.escrow?.milestones.filter((m) => m.released).length ?? 0}/{c.plan.length} teslimat ödendi{c.closedAt ? " · kampanya kapandı, kalan para iade edildi" : ""}</div>
              </div>
            ))}
            {!mine.length && <div className="note">Bu cüzdandan kampanya bağışı yok.</div>}
          </div>
          <div className="card pad" style={{ marginTop: 16 }}>
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Zekât makbuzların</h3>
            {receipts.map((r) => (
              <div key={r.year} className="li"><span><b>{r.year}. yıl</b> · {usdFmt(r.zakat, 2)} zekât{r.sadaqah ? ` + ${usdFmt(r.sadaqah, 2)} sadaka` : ""} · {r.splits} parça</span><span className="note">{new Date(r.paid_at * 1000).toLocaleDateString("tr-TR")}</span></div>
            ))}
            {!receipts.length && <div className="note">Henüz zekât makbuzu yok. <Link className="x" href="/zakat">Zekât cüzdanı</Link></div>}
            <a className="x note" href={expert("contract", ZAKAT_ID)} target="_blank" rel="noreferrer">Zekât kontratı ✓</a>
          </div>
        </>
      )}
    </>
  );
}
