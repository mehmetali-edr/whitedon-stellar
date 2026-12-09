"use client";
// Approvals panel: every campaign's milestones with the buttons the connected wallet's role allows.
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { useCampaigns } from "@/lib/useCampaigns";
import { useStellarWallet } from "@/lib/useStellarWallet";
import { Milestones, WalletLine, rolesOf } from "@/components/Escrow";

export default function Signers() {
  const s = useCampaigns();
  const { address } = useStellarWallet();
  const roles = rolesOf(address, s);
  return (
    <>
      <div className="testnet-banner"><b>Test ağı.</b> Gerçek para yok. Her onay, ödeme, itiraz ve hakem kararı rol sahibinin kendi cüzdanıyla imzalanır; sunucuda onaylayıcı anahtarı yoktur.</div>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Onay paneli</span>
          <h1 style={{ fontSize: 30 }}>Teslimatları onayla, ödemeyi serbest bırak, gerekirse itiraz et</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Cüzdanını bağla. Escrow kontratında hangi rolün varsa o düğmeleri görürsün: kuruluş kanıt yükler ve teslimatı bildirir,
            bağımsız onaylayıcı onaylar, ayrı bir ödeme imzacısı parayı serbest bırakır, bağımsız hakem itirazları çözer.
          </p>
        </div>
        <WalletLine />
      </div>
      {address && !roles.length && <div className="card pad note">Bu cüzdanın hiçbir escrow&apos;da rolü yok. Bağış yapmak için bir <Link className="x" href="/#campaigns">kampanya</Link> seç.</div>}
      {!s?.twReady && <div className="card pad note">Trustless Work API anahtarı henüz eklenmedi; escrow&apos;lar kurulunca düğmeler çalışacak.</div>}
      <div className="grid" style={{ gap: 18 }}>
        {(s?.campaigns ?? []).map((c) => (
          <div key={c.id} className="card pad grid" style={{ gap: 10 }}>
            <div className="row between wrap">
              <h2 style={{ fontSize: 18 }}><Link className="x" href={`/campaign/${c.slug}`}>{metaById(c.id)?.title}</Link></h2>
              {c.closedAt && <span className="chip">Kapandı</span>}
            </div>
            <Milestones c={c} />
          </div>
        ))}
      </div>
    </>
  );
}
