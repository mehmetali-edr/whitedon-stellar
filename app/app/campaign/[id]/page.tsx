"use client";
import { use } from "react";
import Link from "next/link";
import { CATEGORIES, metaBySlug } from "@/lib/catalog";
import { expert } from "@/lib/stellar";
import { useCampaigns } from "@/lib/useCampaigns";
import { CloseCampaign, DonateBox, EscrowStats, Milestones, WalletLine, $ } from "@/components/Escrow";

const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);

export default function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const meta = metaBySlug(id);
  const s = useCampaigns();
  if (!meta) return <div className="card pad">Kampanya bulunamadı. <Link className="x" href="/">Ana sayfaya dön</Link></div>;
  const c = s?.campaigns.find((x) => x.id === meta.id);

  return (
    <>
      <div className="testnet-banner"><b>Test ağı.</b> Gerçek para yok, tutarlar Circle testnet USDC (değersiz test parası). Platform ücreti %0.</div>
      <section className="c-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={meta.photo} alt="" />
        <div className="grid" style={{ gap: 12 }}>
          <div className="row wrap">
            {meta.urgent && <span className="chip urgent">Acil</span>}
            <span className="chip">{CATEGORIES[meta.category].icon} {CATEGORIES[meta.category].label}</span>
            <span className="chip">{c?.zakatEligible ? "Zekât kabul eder" : "Sadaka (zekât kabul etmez)"}</span>
            <span className="chip">{meta.location}</span>
          </div>
          <h1>{meta.title}</h1>
          <div style={{ color: "#ddd3ff" }}>Düzenleyen: {meta.org}</div>
        </div>
      </section>

      <div className="c-grid">
        <div className="grid">
          <div className="card pad grid" style={{ gap: 16 }}>
            <p style={{ margin: 0, fontSize: 16 }}>{meta.blurb}</p>
            {c ? <EscrowStats c={c} /> : <div className="note">Yükleniyor…</div>}
          </div>

          <div className="card pad grid" style={{ gap: 12 }}>
            <div className="row between wrap">
              <h2 style={{ fontSize: 19 }}>Para nereye gidiyor? Aşama aşama</h2>
              <WalletLine />
            </div>
            <p className="note" style={{ margin: 0 }}>
              Her aşama bir tedarikçi teslimatı. Kuruluş faturayı (PDF) ve teslim fotoğrafını yükler; dosyaların hash&apos;i Stellar&apos;a yazılır.
              Yapay zekâ denetçisi faturayı kurallarla inceler ve gerekçeli işaretler koyar. Ödeme ancak bağımsız onaylayıcı onaylar ve ayrı bir ödeme imzacısı serbest bırakırsa çıkar (iki farklı kişi, kendi cüzdanlarıyla).
              Sorun varsa itiraz açılır ve bağımsız hakem karar verir.
            </p>
            {c && <Milestones c={c} />}
          </div>

          {s && (
            <div className="card pad grid" style={{ gap: 8 }}>
              <h2 style={{ fontSize: 19 }}>Kim ne yapabilir?</h2>
              <div className="row between"><span>Kuruluş (teslimatı ve kanıtı bildirir)</span><a className="x mono" href={expert("account", s.roles.serviceProvider)} target="_blank" rel="noreferrer">{short(s.roles.serviceProvider)}</a></div>
              <div className="row between"><span>Bağımsız onaylayıcı (teslimatı onaylar ya da itiraz eder)</span><a className="x mono" href={expert("account", s.roles.approver)} target="_blank" rel="noreferrer">{short(s.roles.approver)}</a></div>
              <div className="row between"><span>Ödeme imzacısı (onaydan sonra parayı serbest bırakır)</span><a className="x mono" href={expert("account", s.roles.releaseSigner)} target="_blank" rel="noreferrer">{short(s.roles.releaseSigner)}</a></div>
              <div className="row between"><span>Bağımsız hakem (itirazı çözer, kapanışta iade eder)</span><a className="x mono" href={expert("account", s.roles.disputeResolver)} target="_blank" rel="noreferrer">{short(s.roles.disputeResolver)}</a></div>
              <div className="row between"><span>Yapay zekâ denetçisi (yalnızca işaretler; para hareket ettiremez)</span><span className="note">rolü yok</span></div>
              <div className="note">Her ödeme iki farklı kişinin imzasını ister: önce onaylayıcı, sonra ödeme imzacısı. Roller escrow kontratında yazılı; WhiteDon kimsenin yerine imza atmaz.</div>
            </div>
          )}
        </div>

        <aside className="stack" style={{ position: "sticky", top: 90 }}>
          {c && <DonateBox c={c} title={meta.title} />}
          {c && <CloseCampaign c={c} />}
          <div className="card pad">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Son bağışlar</h3>
            {(c?.escrow?.deposits ?? []).slice(-6).reverse().map((d, i) => (
              <div className="li" key={i}>
                <span>Bağışçı #{d.from.slice(1, 5)} {d.tx && <a className="x note" href={expert("tx", d.tx)} target="_blank" rel="noreferrer">✓</a>}</span>
                <b>{$(d.amount)}</b>
              </div>
            ))}
            {!c?.escrow?.deposits.length && <div className="note">İlk bağışı sen yap.</div>}
          </div>
        </aside>
      </div>
    </>
  );
}
