"use client";
import { use, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { CATEGORIES, SIGNER_ROLES, metaBySlug } from "@/lib/catalog";
import { donorTag, fromTl, requiredApprovals, usd } from "@/lib/chain";
import { useChain } from "@/lib/useChain";
import { useDonor } from "@/lib/useDonor";
import { AddrLink, StatusChip, Progress, TxLink, ago } from "@/components/Bits";
import AuditReport from "@/components/AuditReport";
import { InkindSection } from "@/components/Inkind";

const PRESETS = [250, 500, 1000, 2500];

export default function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const meta = metaBySlug(id);
  const { state } = useChain();
  if (!meta) return <div className="card pad">Kampanya bulunamadı. <Link className="x" href="/">Ana sayfaya dön</Link></div>;
  const c = state?.campaigns.find((x) => x.id === meta.id);
  const invoices = state?.invoices.filter((i) => i.campaign === meta.id) ?? [];
  const donations = state?.donations.filter((d) => d.campaign === meta.id) ?? [];
  const view = c ?? { raised: 0, goal: meta.goalUsd, spent: 0 };

  return (
    <>
      <section className="c-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={meta.photo} alt="" />
        <div className="grid" style={{ gap: 12 }}>
          <div className="row wrap">
            {meta.urgent && <span className="chip urgent">Acil</span>}
            <span className="chip">{CATEGORIES[meta.category].icon} {CATEGORIES[meta.category].label}</span>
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
            <Progress c={view} />
            <div className="row wrap" style={{ gap: 28 }}>
              <div className="stat"><b>{usd(view.raised)}</b><span>toplandı</span></div>
              <div className="stat"><b>{usd(view.spent)}</b><span>tedarikçilere ödendi</span></div>
              <div className="stat"><b>{usd(view.raised - view.spent)}</b><span>kilitli hesapta bekliyor</span></div>
              <div className="stat"><b>{donations.length}</b><span>bağış</span></div>
            </div>
          </div>

          <InkindSection campaign={meta.id} />

          <div className="card pad">
            <div className="row between" style={{ marginBottom: 6 }}>
              <h2 style={{ fontSize: 19 }}>Para nereye harcandı?</h2>
              <Link href="/review" className="btn ghost sm">Faturaları incele</Link>
            </div>
            <p className="note" style={{ marginTop: 0 }}>Her ödeme bir faturaya bağlı: yapay zekâ denetim puanı, kimlerin onayladığı ve ödemenin kendisi herkese açık.</p>
            {invoices.length === 0 && <div className="note">Henüz fatura yok. Paranın tamamı kilitli hesapta bekliyor.</div>}
            {invoices.map((inv) => (
              <div className="li" key={inv.pda} style={{ alignItems: "start" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{inv.description}</b>
                  <div className="note">
                    {usd(inv.amount)}
                    {inv.audited && <> · denetim riski {inv.aiScore}/100</>} · {ago(inv.time)} · <AddrLink addr={inv.pda}>doğrula</AddrLink>
                  </div>
                  {inv.audited && (
                    <details className="audit-more">
                      <summary>Denetim raporu: neden {inv.aiHeld ? "durduruldu" : "geçti"}?</summary>
                      <AuditReport inv={inv} compact />
                    </details>
                  )}
                </div>
                <StatusChip inv={inv} required={c ? requiredApprovals(c, inv) : undefined} />
              </div>
            ))}
          </div>

          {c && (
            <div className="card pad grid" style={{ gap: 10 }}>
              <h2 style={{ fontSize: 19 }}>Parayı kim harcayabilir?</h2>
              <div className="note">
                Tek bir kişi parayı hareket ettiremez. Her ödeme için {c.signers.length} yetkiliden {c.threshold} tanesinin onayı gerekir. Denetim bir faturayı durdurursa {c.signers.length} yetkilinin hepsi onaylamalıdır. Herhangi bir yetkili ödemeyi reddedebilir.
              </div>
              {c.signers.map((s, i) => (
                <div className="row between" key={s}>
                  <span>{SIGNER_ROLES[i] ?? `Yetkili ${i + 1}`}</span>
                  <AddrLink addr={s}>doğrula</AddrLink>
                </div>
              ))}
              <div className="row between"><span>Yapay zekâ denetçisi (durdurabilir, ödeme yapamaz)</span><AddrLink addr={c.auditor}>doğrula</AddrLink></div>
              <div className="row between"><span>Kilitli bağış hesabı</span><AddrLink addr={c.vault}>doğrula</AddrLink></div>
            </div>
          )}
        </div>

        <aside className="stack" style={{ position: "sticky", top: 90 }}>
          <DonateBox campaignId={meta.id} title={meta.title} />
          <div className="card pad">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Son bağışlar</h3>
            {donations.slice(0, 6).map((d) => (
              <div className="li" key={d.pda}>
                <span>{donorTag(d.donor)} <span className="note">· {ago(d.time)}</span></span>
                <b>{usd(d.amount)}</b>
              </div>
            ))}
            {donations.length === 0 && <div className="note">İlk bağışı sen yap.</div>}
          </div>
        </aside>
      </div>
    </>
  );
}

function DonateBox({ campaignId, title }: { campaignId: number; title: string }) {
  const { give, wallet } = useDonor();
  const { disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const [amount, setAmount] = useState(500);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);

  async function donate() {
    setBusy(true);
    setResult(null);
    try {
      const sig = await give([{ campaignId, amount: fromTl(amount) }]);
      setResult({ ok: true, text: `Teşekkürler! ${usd(fromTl(amount))} bağışın ${title} için kilitli hesaba ulaştı. Makbuzun Bağışlarım sayfasında.`, sig });
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card pad grid" style={{ gap: 14 }}>
      <h3 style={{ fontSize: 18 }}>Bağış yap</h3>
      <div className="amounts">
        {PRESETS.map((p) => (
          <button key={p} className={amount === p ? "on" : ""} onClick={() => setAmount(p)}>₺{p.toLocaleString("tr-TR")}</button>
        ))}
      </div>
      <label className="amt" style={{ width: "100%" }}>₺
        <input type="number" min={10} step={10} value={amount} onChange={(e) => setAmount(Math.max(10, Number(e.target.value)))} aria-label="Tutar (TL)" />
      </label>
      <button className="btn" onClick={donate} disabled={busy}>
        {busy ? "Bağışın işleniyor…" : `₺${amount.toLocaleString("tr-TR")} bağışla`}
      </button>
      {result && (
        <div className={`verdict ${result.ok ? "fair" : "hold"}`}>
          {result.text} {result.sig && <TxLink sig={result.sig} label="Makbuzu doğrula" />}
        </div>
      )}
      <div className="note">
        🔒 Bağışın, fatura denetlenip yetkililer onaylayana kadar kilitli hesapta bekler. Demo sürümü: gerçek ödeme alınmaz.
      </div>
      <div className="note" style={{ fontSize: 12 }}>
        {wallet ? (
          <>Kendi kripto cüzdanınla bağış yapıyorsun. <button className="x linklike" onClick={() => disconnect()}>Cüzdansız devam et</button></>
        ) : (
          <>Kripto cüzdanın varsa <button className="x linklike" onClick={() => setVisible(true)}>onunla da bağış yapabilirsin</button>.</>
        )}
      </div>
    </div>
  );
}
