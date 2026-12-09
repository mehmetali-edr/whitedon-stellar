"use client";
import { KIND_LABEL } from "@/lib/faith";
import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { SIGNER_ROLES, metaById } from "@/lib/catalog";
import { usd, type ChainState } from "@/lib/chain";
import { useChain } from "@/lib/useChain";
import { useDonor } from "@/lib/useDonor";
import { AddrLink, ReceiptLink, ago } from "@/components/Bits";

const readWallet = () => new URLSearchParams(window.location.search).get("wallet") ?? "";

/** Splits each gift pro rata over the invoices its campaign has paid. */
function impactFor(state: ChainState, donors: string[]) {
  return state.donations
    .filter((d) => donors.includes(d.donor))
    .map((d) => {
      const c = state.campaigns.find((x) => x.id === d.campaign)!;
      const share = c && c.raised > 0 ? d.amount / c.raised : 0;
      const invs = state.invoices.filter((i) => i.campaign === d.campaign);
      const paid = invs.filter((i) => i.status === "paid").map((i) => ({ inv: i, part: i.amount * share }));
      const used = paid.reduce((s, p) => s + p.part, 0);
      // A vetoed invoice can be larger than the vault; never "protect" more than the gift still holds.
      let room = Math.max(0, d.amount - used);
      const blocked = invs
        .filter((i) => i.status === "vetoed")
        .map((i) => {
          const part = Math.min(i.amount * share, room);
          room -= part;
          return { inv: i, part };
        })
        .filter((b) => b.part > 0);
      return { d, c, share, paid, blocked, used, waiting: Math.max(0, d.amount - used) };
    });
}

export default function Impact() {
  const { state } = useChain();
  const { mine } = useDonor();
  const param = useSyncExternalStore(() => () => {}, readWallet, () => "");
  const donors = useMemo(() => (param ? [param] : mine), [param, mine.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (state && donors.length ? impactFor(state, donors) : []), [state, donors]);
  const total = rows.reduce((s, r) => s + r.d.amount, 0);
  const used = rows.reduce((s, r) => s + r.used, 0);
  const blocked = rows.reduce((s, r) => s + r.blocked.reduce((a, b) => a + b.part, 0), 0);

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Bağışlarım</span>
          <h1 style={{ fontSize: 30 }}>Paran nereye gitti?</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>
            Her bağışın, kampanyanın ödediği faturalara toplanan paradaki payın oranında dağıtılır. Her ödemeyi kimin onayladığını ve denetimin neyi durdurduğunu görebilirsin.
          </p>
        </div>
      </div>

      {state && rows.length === 0 && (
        <div className="card pad">Bu cihazdan henüz bağış yapılmadı. <Link className="x" href="/#campaigns">Bir kampanya seç</Link></div>
      )}
      {!state && <div className="card pad note">Bağışların yükleniyor…</div>}

      {rows.length > 0 && (
        <div className="cards" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
          <div className="card pad stat"><b>{usd(total)}</b><span>toplam {rows.length} bağış</span></div>
          <div className="card pad stat"><b style={{ color: "var(--ok)" }}>{usd(used)}</b><span>denetlenmiş faturalara harcandı</span></div>
          <div className="card pad stat"><b>{usd(total - used)}</b><span>kilitli hesapta güvende bekliyor</span></div>
          <div className="card pad stat"><b style={{ color: "var(--bad)" }}>{usd(blocked)}</b><span>reddedilen faturalardan korundu</span></div>
        </div>
      )}

      <div className="grid" style={{ marginTop: 20 }}>
        {rows.map(({ d, c, share, paid, blocked: bl, waiting }) => {
          const meta = metaById(d.campaign);
          return (
            <div className="card pad grid" key={d.pda} style={{ gap: 12 }}>
              <div className="row between wrap">
                <div className="row">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {meta && <img src={meta.photo} alt="" style={{ width: 52, height: 52, borderRadius: 14, objectFit: "cover" }} />}
                  <div>
                    <b>{usd(d.amount)} · {meta?.title ?? c?.title}</b>
                    <div className="note">{ago(d.time)} · <ReceiptLink pda={d.pda} n={d.index + 1} /> · kampanyanın %{(share * 100).toFixed(2).replace(".", ",")}'i</div>
                  </div>
                </div>
                {d.kindId > 0 ? <span className="chip brand">{KIND_LABEL[d.kindId]?.tr ?? "İnanç bağışı"}</span> : <span className="chip">Bağış</span>}
              </div>
              {paid.map(({ inv, part }) => (
                <div className="li" key={inv.pda}>
                  <div>
                    <b>{usd(part)}</b> → {inv.description}
                    <div className="note">
                      Denetim riski {inv.aiScore}/100 · onaylayanlar: {inv.approvals.map((i) => SIGNER_ROLES[i] ?? `yetkili ${i + 1}`).join(", ")} · <AddrLink addr={inv.pda}>doğrula</AddrLink>
                    </div>
                  </div>
                  <span className="chip ok">Ödendi</span>
                </div>
              ))}
              {bl.map(({ inv, part }) => (
                <div className="li" key={inv.pda}>
                  <div>
                    <b>{usd(part)}</b> korundu · {inv.description}
                    <div className="note">Yapay zekâ denetçisi durdurdu (risk {inv.aiScore}/100) ve yetkililer reddetti. Bu para kilitli hesapta kaldı.</div>
                  </div>
                  <span className="chip bad">Durduruldu</span>
                </div>
              ))}
              <div className="note">Bu bağışın {usd(waiting)} kısmı, denetlenecek bir sonraki faturayı kilitli hesapta bekliyor.</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
