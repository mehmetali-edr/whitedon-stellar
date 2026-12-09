"use client";
import { useState } from "react";
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { itemTr, remaining } from "@/lib/inkindTypes";
import { useInkind } from "@/lib/useInkind";
import { PledgeBox, ShipmentCard } from "@/components/Inkind";

export default function Esya() {
  const data = useInkind();
  const [pick, setPick] = useState<{ campaign: number; item: string } | null>(null);
  const mine = data?.shipments.filter((s) => s.mine) ?? [];
  const open = (data?.needs ?? [])
    .filter((n) => metaById(n.campaign))
    .map((n) => ({ ...n, left: remaining(data!, n.campaign, n.item) }))
    .filter((n) => n.left > 0)
    .sort((a, b) => b.left / b.target - a.left / a.target);

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Eşya bağışı</span>
          <h1 style={{ fontSize: 30 }}>Battaniyen de bağıştır</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>
            Kampanyaların neye ihtiyacı olduğunu gör, gönder, kolin depoya ulaşınca haber al. Denetçi fazla gönderileri önceden uyarır,
            gelen fazlayı da ihtiyacı olan başka bir kampanyaya yönlendirir.
          </p>
        </div>
      </div>

      <div className="c-grid">
        <div className="grid" style={{ gap: 16 }}>
          <h2 style={{ fontSize: 19 }}>Gönderilerim</h2>
          {!data && <div className="note">Yükleniyor…</div>}
          {data && mine.length === 0 && <div className="card pad note">Henüz eşya göndermedin. Sağdaki listeden bir ihtiyaç seç.</div>}
          {mine.map((s) => <ShipmentCard key={s.code} s={s} />)}
        </div>

        <aside className="stack" style={{ position: "sticky", top: 90 }}>
          {pick ? (
            <div className="card pad grid" style={{ gap: 10 }}>
              <div className="row between">
                <h3 style={{ fontSize: 17 }}>{metaById(pick.campaign)?.title}</h3>
                <button className="btn ghost sm" onClick={() => setPick(null)}>Geri</button>
              </div>
              <PledgeBox key={pick.campaign + pick.item} campaign={pick.campaign} item={pick.item} />
            </div>
          ) : (
            <div className="card pad">
              <h3 style={{ fontSize: 17, marginBottom: 6 }}>Şu an ihtiyaç var</h3>
              {open.map((n) => (
                <div className="li" key={n.campaign + n.item}>
                  <div style={{ minWidth: 0 }}>
                    <b>{itemTr(n.item)}</b>
                    <div className="note"><Link className="x" href={`/campaign/${metaById(n.campaign)!.slug}`}>{metaById(n.campaign)!.title}</Link> · {n.left} adet</div>
                  </div>
                  <button className="btn ghost sm" onClick={() => setPick({ campaign: n.campaign, item: n.item })}>Gönder</button>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
