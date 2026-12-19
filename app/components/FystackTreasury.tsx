"use client";
// Charity treasury card (charity panel): a Fystack MPC wallet with an approval policy.
import { useCallback, useEffect, useState } from "react";
import { expert } from "@/lib/stellar";

type Bal = { assetId: string; symbol: string; balance: string; onHold?: string; available?: string };
type Payout = { id: string; status: string; amount: string; asset: string; to: string; approvals?: { status: string }[]; tx?: string; at: number; threshold?: number };
type Status = {
  configured: boolean; env: string; network: string; dashboard: string;
  treasury?: { walletId: string; name: string } | null; address?: string | null;
  balances?: Bal[]; payouts?: Payout[]; error?: string;
};

const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-4);
const STATUS: Record<string, string> = {
  PENDING_APPROVAL: "waiting for approvals", QUEUED: "queued", FUNDING_GAS: "funding fees", PROCESSING: "sending",
  EXECUTED: "sent", SUCCESS: "paid", FAILED: "failed", CANCELLED: "cancelled",
};

export default function FystackTreasury({ canAct }: { canAct: boolean }) {
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({ assetId: "", amount: "", to: "" });

  const load = useCallback(() => {
    fetch("/api/fystack", { cache: "no-store" }).then((r) => r.json()).then(setS).catch(() => setS(null));
  }, []);
  useEffect(load, [load]);

  async function post(body: object, ok: string) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/fystack", { method: "POST", body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error ?? "Request failed");
      setMsg({ ok: true, text: ok }); load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally { setBusy(false); }
  }

  const asset = s?.balances?.find((b) => b.assetId === form.assetId);

  return (
    <div className="card pad grid" style={{ gap: 12 }}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <h2 style={{ fontSize: 19 }}>Charity treasury</h2>
        <span className="chip">Secured by Fystack MPC</span>
      </div>
      <p className="note" style={{ margin: 0 }}>
        The charity&apos;s own operating funds (general gifts, reserves) sit in a Fystack MPC wallet: the key is split between parties
        and never exists in one place, and a payout above the auto-approval limit waits for the charity&apos;s approval group in Fystack.
        Campaign money is never here: it stays in each campaign&apos;s Trustless Work escrow until a release pays the supplier.
      </p>

      {!s && <div className="note">Reading the treasury…</div>}
      {s && !s.configured && (
        <div className="verdict hold">
          Not configured yet. This server has no Fystack API key, so no treasury is shown. The charity connects its Fystack workspace
          ({s.env}, network {s.network}) by setting FYSTACK_API_KEY, FYSTACK_API_SECRET and FYSTACK_WORKSPACE_ID on the server.
        </div>
      )}
      {s?.configured && !s.treasury && (
        <div className="row wrap" style={{ gap: 10, alignItems: "center" }}>
          <span className="note">Fystack is connected ({s.env}). No treasury wallet yet.</span>
          {canAct && <button className="btn sm" disabled={busy} onClick={() => post({ action: "create" }, "Treasury wallet created in Fystack.")}>Create the MPC treasury wallet</button>}
        </div>
      )}
      {s?.treasury && (
        <>
          <div className="grid" style={{ gap: 4 }}>
            <span className="note">{s.treasury.name} · Fystack {s.env} · wallet <span className="mono">{short(s.treasury.walletId)}</span></span>
            <span className="note">
              Stellar address:{" "}
              {s.address ? <a className="x mono" href={expert("account", s.address)} target="_blank" rel="noreferrer">{short(s.address)}</a> : "not returned by Fystack yet (Stellar support there is new)"}
            </span>
          </div>
          {s.error && <div className="verdict hold">{s.error}</div>}
          {s.balances && (
            <div className="kpis">
              {s.balances.length ? s.balances.map((b) => (
                <div key={b.assetId || b.symbol}><b>{Number(b.balance).toLocaleString("en-US", { maximumFractionDigits: 2 })} {b.symbol}</b><span className="note">{b.onHold && Number(b.onHold) > 0 ? `${b.onHold} on hold for payouts` : "available"}</span></div>
              )) : <span className="note">No balance on {s.network} yet.</span>}
            </div>
          )}
          <div className="note">
            Approval policy: set by the charity in Fystack (<a className="x" href={s.dashboard} target="_blank" rel="noreferrer">dashboard</a>):
            an approval group with its threshold, and an auto-approval limit in dollars. WhiteDon cannot change it or approve for anyone.
          </div>
          {canAct && !!s.balances?.length && (
            <div className="row wrap" style={{ gap: 8, alignItems: "end" }}>
              <select className="input" value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })}>
                <option value="">Asset…</option>
                {s.balances.map((b) => <option key={b.assetId} value={b.assetId}>{b.symbol}</option>)}
              </select>
              <input className="input" style={{ width: 110 }} placeholder="Amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              <input className="input mono" style={{ flex: 1, minWidth: 220 }} placeholder="Pay to (G…)" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value.trim() })} />
              <button className="btn sm" disabled={busy || !form.assetId} onClick={() => post({ action: "payout", ...form, asset: asset?.symbol }, "Payout requested. Above the limit it waits for the approval group in Fystack.")}>Request payout</button>
            </div>
          )}
          {!!s.payouts?.length && (
            <div className="grid" style={{ gap: 4 }}>
              {s.payouts.map((p) => (
                <div key={p.id + p.at} className="row between note">
                  <span>{p.amount} {p.asset} → <span className="mono">{short(p.to)}</span></span>
                  <span>
                    {STATUS[p.status] ?? p.status}
                    {p.approvals?.length ? ` · ${p.approvals.filter((a) => a.status === "APPROVED").length}/${p.approvals.length} approvals` : p.status === "PENDING_APPROVAL" && p.threshold ? ` · needs ${p.threshold} approval${p.threshold > 1 ? "s" : ""} in Fystack` : ""}
                    {p.tx && <> · <a className="x" href={expert("tx", p.tx)} target="_blank" rel="noreferrer">tx</a></>}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {msg && <div className={msg.ok ? "verdict ok" : "verdict hold"}>{msg.text}</div>}
    </div>
  );
}
