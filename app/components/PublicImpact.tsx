"use client";
// Public impact numbers for everyone (no wallet needed). Every figure comes with its proof:
// escrow balances and paid milestones are read from the Trustless Work escrows on Stellar, gifts and
// rulings link to their transactions, and goods link to the charity-signed receipt transactions.
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { expert } from "@/lib/stellar";
import { useCampaigns } from "@/lib/useCampaigns";
import { useInkind } from "@/lib/useInkind";
import { usdFmt } from "@/lib/activity";

type Tx = { tx: string; label: string };

function Proofs({ txs, max = 4 }: { txs: Tx[]; max?: number }) {
  if (!txs.length) return <span className="note">—</span>;
  return (
    <span className="row wrap" style={{ gap: 8 }}>
      {txs.slice(0, max).map((t) => (
        <a key={t.tx + t.label} className="x verify" href={expert("tx", t.tx)} target="_blank" rel="noreferrer" title={t.tx}>✓ {t.label}</a>
      ))}
      {txs.length > max && <span className="note">+{txs.length - max} more</span>}
    </span>
  );
}

export function PublicImpact() {
  const s = useCampaigns();
  const ink = useInkind();
  const rows = (s?.campaigns ?? []).map((c) => {
    const e = c.escrow;
    const deps = e?.deposits ?? [];
    const sum = (k?: string) => deps.filter((d) => (k ? d.kind === k : !d.kind)).reduce((a, d) => a + d.amount, 0);
    const ev = e?.events ?? [];
    const settled = (e?.milestones ?? []).filter((m) => m.resolved && !m.released);
    return {
      c,
      title: metaById(c.id)?.title ?? `Campaign #${c.id}`,
      given: deps.reduce((a, d) => a + d.amount, 0),
      zakat: sum("zakat"),
      sadaqah: sum("sadaqah"),
      direct: sum(),
      gifts: deps.filter((d) => d.tx).map((d) => ({ tx: d.tx!, label: usdFmt(d.amount, 2) })),
      held: e?.balance ?? 0,
      paid: (e?.milestones ?? []).filter((m) => m.released).reduce((a, m) => a + m.amount, 0),
      releases: ev.filter((x) => x.kind === "release" && x.tx).map((x) => ({ tx: x.tx!, label: "payment" })),
      settled: settled.reduce((a, m) => a + m.amount, 0),
      rulings: ev.filter((x) => x.kind === "resolve" && x.tx).map((x) => ({ tx: x.tx!, label: "ruling" })),
    };
  });
  const t = rows.reduce((a, r) => ({ given: a.given + r.given, zakat: a.zakat + r.zakat, sadaqah: a.sadaqah + r.sadaqah, direct: a.direct + r.direct, held: a.held + r.held, paid: a.paid + r.paid, settled: a.settled + r.settled }),
    { given: 0, zakat: 0, sadaqah: 0, direct: 0, held: 0, paid: 0, settled: 0 });
  const received = (ink?.shipments ?? []).filter((x) => x.status === "received");
  const units = received.reduce((a, x) => a + (x.receivedQty ?? x.qty), 0);
  const goodsTx = received.filter((x) => x.memoTx).map((x) => ({ tx: x.memoTx!, label: `${x.receivedQty ?? x.qty} × ${x.item}` }));

  return (
    <div className="grid" style={{ gap: 14, marginBottom: 22 }}>
      <div className="kpis">
        <div className="card pad stat"><b>{usdFmt(t.given, 2)}</b><span>given (recorded gifts)</span></div>
        <div className="card pad stat"><b>{usdFmt(t.zakat, 2)}</b><span>zakat · {usdFmt(t.sadaqah, 2)} sadaqah · {usdFmt(t.direct, 2)} direct</span></div>
        <div className="card pad stat"><b>{usdFmt(t.held, 2)}</b><span>held in escrow now (read from chain)</span></div>
        <div className="card pad stat"><b>{usdFmt(t.paid, 2)}</b><span>paid to suppliers after two signatures</span></div>
        <div className="card pad stat"><b>{usdFmt(t.settled, 2)}</b><span>settled by the resolver after a dispute</span></div>
        <div className="card pad stat"><b>{units.toLocaleString("en-US")}</b><span>goods received at the depot ({received.length} parcels)</span></div>
      </div>
      <div className="card pad">
        <h3 style={{ fontSize: 16, marginBottom: 8 }}>Every number, with its proof</h3>
        <div className="org-scroll">
          <table className="org-table">
            <thead><tr><th>Campaign</th><th>Given</th><th>Gift transactions</th><th>In escrow</th><th>Paid</th><th>Payments</th><th>Settled</th><th>Rulings</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.c.id}>
                  <td><Link className="x" href={`/campaign/${r.c.slug}`}>{r.title}</Link></td>
                  <td>{usdFmt(r.given, 2)}</td>
                  <td><Proofs txs={r.gifts} max={3} /></td>
                  <td>{r.c.contractId ? <a className="x verify" href={expert("contract", r.c.contractId)} target="_blank" rel="noreferrer">✓ {usdFmt(r.held, 2)}</a> : usdFmt(r.held, 2)}</td>
                  <td>{usdFmt(r.paid, 2)}</td>
                  <td><Proofs txs={r.releases} /></td>
                  <td>{usdFmt(r.settled, 2)}</td>
                  <td><Proofs txs={r.rulings} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!!goodsTx.length && <div className="row wrap note" style={{ gap: 8, marginTop: 10 }}><b style={{ color: "var(--text)" }}>Goods receipts signed by the charity:</b> <Proofs txs={goodsTx} max={6} /></div>}
        <div className="note" style={{ fontSize: 12, marginTop: 10 }}>
          Escrow balances and paid milestones are read live from the Trustless Work escrows. "Given" counts the gifts this app recorded; a
          payment sent to an escrow some other way shows in its balance but not here. Testnet USDC, no real money.
        </div>
      </div>
    </div>
  );
}
