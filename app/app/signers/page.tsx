"use client";
import { useCallback, useState } from "react";
import Stamp, { type StampData } from "@/components/Stamp";
import { SIGNER_ROLES } from "@/lib/catalog";
import { CHAIN, requiredApprovals, short, usd } from "@/lib/chain";
import { useChain, refreshChain } from "@/lib/useChain";
import { AddrLink, StatusChip, TxLink, ago, campaignName } from "@/components/Bits";
import { MultisigFlow, SIGNER_THEME, SignerIcon } from "@/components/SignerIcons";

const ROLE_NOTES = [
  "Sahada kampanya ekibiyle çalışır. Malların teslim edildiğini doğrular.",
  "Faturaları, fiyatları ve tedarikçi bilgilerini kayıtlarla karşılaştırır.",
  "Kampanyanın hizmet ettiği toplumu temsil eder.",
];

export default function Signers() {
  const [stamp, setStamp] = useState<StampData>(null);
  const clearStamp = useCallback(() => setStamp(null), []);
  const { state } = useChain();
  const [who, setWho] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const key = CHAIN.signers[who] ?? "";

  const invs = state?.invoices ?? [];
  const queue = invs.filter((i) => i.status === "pending" && !i.approvals.includes(who));
  const history = invs.filter((i) => i.approvals.includes(who) || i.vetoedBy === key);
  const vetoes = invs.filter((i) => i.vetoedBy === key).length;

  async function act(invoice: string, action: "approve" | "veto") {
    setBusy(invoice + action);
    setMsg(null);
    try {
      const r = await fetch("/api/sign", { method: "POST", body: JSON.stringify({ invoice, signer: who, action }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setMsg({ ok: true, text: action === "veto" ? "Reddedildi. Para kilitli hesapta kalıyor." : j.paid ? "Onaylandı. Bu son imzaydı, tedarikçiye ödeme yapıldı." : "Onayın kaydedildi.", sig: j.sig });
      const inv = invs.find((i) => i.pda === invoice);
      if (inv) setStamp({ kind: action === "veto" ? "veto" : j.paid ? "paid" : "approved", amount: usd(inv.amount), line: inv.description, sig: j.sig });
      await refreshChain();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Stamp data={stamp} onDone={clearStamp} />
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Onay paneli</span>
          <h1 style={{ fontSize: 30 }}>Kilitli hesabın yetkililerinden biri olarak onayla</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>
            Her kampanyanın kilitli hesabında üç bağımsız yetkili vardır. Bu demoda her rolü sen deneyebilirsin.
          </p>
        </div>
      </div>

      <section className="badge-stage signer-stage">
        <MultisigFlow />
        <div className="signer-grid">
          {SIGNER_ROLES.map((r, i) => (
            <button key={r} className={`bcard signer-card ${who === i ? "on" : ""}`} style={{ ["--tint" as string]: SIGNER_THEME[i].tint }} onClick={() => setWho(i)}>
              <div className="borb small"><SignerIcon i={i} /></div>
              <h3>{r}</h3>
              <span className="btag">{SIGNER_THEME[i].tag}</span>
              <span className="bnote">{ROLE_NOTES[i]}</span>
              {who === i && <span className="blevel">Bu rolle</span>}
            </button>
          ))}
        </div>
      </section>

      <div className="c-grid" style={{ marginTop: 0 }}>
        <div className="grid">
          <div className="card pad">
            <div className="row between" style={{ marginBottom: 6 }}>
              <h2 style={{ fontSize: 19 }}>Onayını bekleyenler</h2>
              <span className="chip warn">{queue.length}</span>
            </div>
            {queue.length === 0 && <div className="note">Bekleyen bir şey yok.</div>}
            {queue.map((inv) => {
              const c = state!.campaigns.find((x) => x.id === inv.campaign)!;
              const need = requiredApprovals(c, inv);
              return (
                <div className="li" key={inv.pda}>
                  <div>
                    <b>{inv.description}</b> · {usd(inv.amount)}
                    <div className="note">
                      {campaignName(inv.campaign)} · {inv.audited ? `denetim riski ${inv.aiScore}/100${inv.aiHeld ? " · DURDURULDU, tüm yetkililer onaylamalı" : ""}` : "henüz denetlenmedi"} · {inv.approvals.length}/{need} onay · {ago(inv.time)}
                    </div>
                    {inv.note && <div className="note" style={{ color: inv.aiHeld ? "var(--bad)" : "var(--ok)" }}>{inv.note.verdict}</div>}
                  </div>
                  <div className="row">
                    <button className="btn ok sm" disabled={busy !== null} onClick={() => act(inv.pda, "approve")}>Onayla</button>
                    <button className="btn danger sm" disabled={busy !== null} onClick={() => act(inv.pda, "veto")}>Reddet</button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="card pad">
            <h2 style={{ fontSize: 19, marginBottom: 6 }}>Kararların</h2>
            {history.length === 0 && <div className="note">Henüz karar yok.</div>}
            {history.map((inv) => (
              <div className="li" key={inv.pda}>
                <div>
                  <b>{inv.description}</b>
                  <div className="note">{campaignName(inv.campaign)} · {usd(inv.amount)} · {inv.vetoedBy === key ? "reddettin" : "onayladın"}</div>
                </div>
                <StatusChip inv={inv} />
              </div>
            ))}
          </div>
        </div>
        <aside className="card pad grid" style={{ gap: 12, position: "sticky", top: 90 }}>
          <h3 style={{ fontSize: 18 }}>{SIGNER_ROLES[who]}</h3>
          <div className="row between"><span className="note">Kimlik</span>{key && <AddrLink addr={key}>doğrula</AddrLink>}</div>
          <div className="row between"><span className="note">Verilen onay</span><b>{history.length - vetoes}</b></div>
          <div className="row between"><span className="note">Ret</span><b>{vetoes}</b></div>
          <div className="note">Sistemin değiştirilemez kuralları: ödeme için 3 yetkiliden 2'sinin onayı gerekir, yapay zekâ denetçisi bir faturayı durdurursa 3'ünün de onayı gerekir ve tek bir ret ödemeyi bitirir.</div>
          {msg && <div className={`verdict ${msg.ok ? "fair" : "hold"}`}>{msg.text} {msg.sig && <TxLink sig={msg.sig} />}</div>}
        </aside>
      </div>
    </>
  );
}
