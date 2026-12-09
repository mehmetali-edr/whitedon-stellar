"use client";
import { useState, useSyncExternalStore } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useDonor } from "@/lib/useDonor";
import { PublicKey, Transaction, Keypair } from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { BADGES, CATEGORIES, LEVELS, levelFor, metaById } from "@/lib/catalog";
import { badgePda, campaignPda, getProgram, usd } from "@/lib/chain";
import { confirmTx } from "@/lib/chain";
import { useChain, refreshChain } from "@/lib/useChain";
import { programError } from "@/lib/errors";
import { AddrLink, TxLink } from "@/components/Bits";
import { BADGE_THEME, BadgeIcon, BadgeWatermark } from "@/components/BadgeIcons";
import { InkindBadge } from "@/components/Inkind";

const readWallet = () => new URLSearchParams(window.location.search).get("wallet") ?? "";

export default function Badges() {
  const { state } = useChain();
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const { donor, claimBadge } = useDonor();
  const param = useSyncExternalStore(() => () => {}, readWallet, () => "");
  const wallet = param || donor || "";
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);

  const mine = (state?.donations ?? []).filter((d) => d.donor === wallet);
  const owned = new Map((state?.badges ?? []).filter((b) => b.owner === wallet).map((b) => [b.category, b]));

  async function claim(category: number) {
    const receipt = mine.find((d) => metaById(d.campaign)?.category === category);
    if (!receipt) return;
    setBusy(category);
    setMsg(null);
    try {
      if (!publicKey) {
        const sig = await claimBadge(category, receipt.campaign, receipt.pda);
        setMsg({ ok: true, text: `${BADGES[category].name} rozeti senin. Satılamaz, devredilemez.`, sig });
        return;
      }
      const ro = { publicKey: Keypair.generate().publicKey, signTransaction: async <T,>(t: T) => t, signAllTransactions: async <T,>(t: T[]) => t };
      const program = getProgram(new AnchorProvider(connection, ro, {}));
      const ix = await program.methods
        .claimBadge(category)
        .accounts({ donor: publicKey, campaign: campaignPda(receipt.campaign), donation: new PublicKey(receipt.pda), badge: badgePda(publicKey, category) })
        .instruction();
      const sig = await sendTransaction(new Transaction().add(ix), connection);
      await confirmTx(connection, sig);
      setMsg({ ok: true, text: `${BADGES[category].name} rozeti senin. Satılamaz, devredilemez.`, sig });
      refreshChain();
    } catch (e) {
      setMsg({ ok: false, text: programError(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Rozetler</span>
          <h1 style={{ fontSize: 30 }}>İyilikle büyüyen rozetler</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>
            Bir alana bağış yap, makbuzunu kanıt göstererek o alanın rozetini al. Rozetler sana bağlıdır:
            satın alınamaz, satılamaz, devredilemez. Bağış yaptıkça {LEVELS.map((l) => l.name).join(", ")} seviyelerine yükselir.
          </p>
        </div>
      </div>

      <InkindBadge />

      <section className="badge-stage">
        <div className="badge-grid">
          {CATEGORIES.map((cat, i) => {
            const total = mine.filter((d) => metaById(d.campaign)?.category === i).reduce((s, d) => s + d.amount, 0);
            const badge = owned.get(i);
            const level = levelFor(total);
            const next = LEVELS[LEVELS.indexOf(level) + 1];
            const progress = next ? Math.min(1, total / next.min) : 1;
            const can = total > 0 && !badge;
            const theme = BADGE_THEME[i];
            return (
              <div key={cat.key} className={`bcard ${badge ? "owned" : total > 0 ? "ready" : "locked"}`} style={{ ["--tint" as string]: theme.tint }}>
                <BadgeWatermark cat={i} />
                <div className="borb">
                  <BadgeIcon cat={i} />
                  {badge && <span className="blevel">{level.name}</span>}
                </div>
                <h3>{BADGES[i].name}</h3>
                <div className="bsub">{theme.sub}</div>
                {badge ? (
                  <>
                    <div className="bprog"><i style={{ width: progress * 100 + "%" }} /></div>
                    <div className="bnote">
                      {usd(total)} bağış{next ? ` · ${next.name} için ${usd(next.min - total)} kaldı` : " · en üst seviye"} · <AddrLink addr={badge.pda}>doğrula</AddrLink>
                    </div>
                  </>
                ) : can ? (
                  <button className="btn gold bclaim" disabled={busy !== null || (param !== "" && param !== donor)} onClick={() => claim(i)}>
                    {busy === i ? "Hazırlanıyor…" : "Rozeti al →"}
                  </button>
                ) : (
                  <span className="btag">{cat.icon} {theme.tag}</span>
                )}
                {!badge && !can && <div className="bnote">Açmak için {cat.label.toLocaleLowerCase("tr")} alanındaki bir kampanyaya bağış yap.</div>}
                {can && <div className="bnote">{usd(total)} bağış yaptın. Makbuzunla rozetini al.</div>}
              </div>
            );
          })}
        </div>
        <svg className="badge-heart" viewBox="0 0 600 260" aria-hidden>
          <path d="M0 230 C 160 200 300 190 430 200 S 560 170 600 120" />
          <path d="M470 205 C 420 160 400 120 430 100 C 455 84 472 100 478 116 C 486 98 506 84 528 98 C 556 118 532 160 470 205 Z" />
        </svg>
      </section>
      {msg && <div className={`verdict ${msg.ok ? "fair" : "hold"}`} style={{ marginTop: 20 }}>{msg.text} {msg.sig && <TxLink sig={msg.sig} />}</div>}
    </>
  );
}

