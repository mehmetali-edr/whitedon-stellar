"use client";
// Supplier's page for one purchase order: check what was ordered (and its hash on Stellar), then
// confirm it with the supplier's own wallet, or with the one-time code the charity gave by phone.
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { usdFmt as usd } from "@/lib/activity";
import { STATUS_TEXT } from "@/lib/orderTypes";
import { orderPost, refreshOrders, useOrders } from "@/lib/useOrders";
import { connectWallet, signOnly, useStellarWallet } from "@/lib/useStellarWallet";
import { TxLink, campaignName } from "@/components/Bits";
import { OrderSteps } from "@/components/OrderSteps";

const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);
async function sha256Hex(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

export default function SupplierOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const orders = useOrders();
  const o = orders?.find((x) => x.id === id.toUpperCase());
  const { address: me } = useStellarWallet();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hashOk, setHashOk] = useState<boolean | null>(null);

  useEffect(() => {
    if (o) sha256Hex(o.record).then((h) => setHashOk(h === o.hash));
  }, [o]);

  if (!orders) return <div className="card pad note">Loading…</div>;
  if (!o) return <div className="card pad">Order {id} not found. <Link className="x" href="/orders">All orders</Link></div>;

  async function run(kind: string, f: () => Promise<unknown>) {
    setBusy(kind);
    setErr(null);
    try {
      await f();
      await refreshOrders();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const byWallet = () =>
    run("wallet", async () => {
      const { xdr } = await orderPost<{ xdr: string }>({ action: "confirm-xdr", id: o.id });
      await orderPost({ action: "confirm-wallet", id: o.id, signedXdr: await signOnly(xdr) });
    });
  const isSupplier = me === o.supplierKey;

  return (
    <div className="grid" style={{ gap: 14, maxWidth: 680, margin: "0 auto" }}>
      <div className="card pad grid" style={{ gap: 6 }}>
        <span className="eyebrow">Purchase order · for the supplier</span>
        <h1 style={{ fontSize: 24 }}>{o.id}: {o.line.qty} × {o.line.item}</h1>
        <div className="note">{campaignName(o.campaign)} · delivery {o.milestone + 1} · to <b>{o.supplierName}</b> (VKN {o.vkn}) · account <span className="mono">{short(o.supplierKey)}</span></div>
        <div className="row wrap" style={{ gap: 14, marginTop: 6 }}>
          <div className="stat"><b>{usd(o.line.unitPrice, 2)}</b><span>per {o.line.unit}</span></div>
          <div className="stat"><b>{usd(o.total, 2)}</b><span>total</span></div>
          <div className="stat"><b>{o.date}</b><span>order date</span></div>
        </div>
      </div>

      <div className="card pad grid" style={{ gap: 10 }}>
        <div className="row between wrap"><h2 style={{ fontSize: 18 }}>{o.paid ? STATUS_TEXT.paid : STATUS_TEXT[o.status]}</h2></div>
        {o.status !== "cancelled" && <OrderSteps o={o} />}
        <div className="note">
          The charity signed this order on Stellar before buying{o.anchorTx && <>: <TxLink sig={o.anchorTx} label="order proof" /></>}.
          {hashOk === true && " The record below hashes to the same fingerprint ✓"}
          {hashOk === false && " ⚠ The record does not match its fingerprint."}
        </div>
        <details className="audit-more">
          <summary>Exact record and SHA-256</summary>
          <div className="mono note" style={{ wordBreak: "break-all", fontSize: 11 }}>{o.record}<br />sha256 {o.hash}</div>
        </details>
        {o.cancel && <div className="verdict hold">The charity cancelled this order: {o.cancel.reason}</div>}
      </div>

      {o.confirm ? (
        <div className="card pad verdict fair">
          <b>Confirmed {o.confirm.by === "wallet" ? "with the supplier's wallet" : "with the one-time code (recorded by WhiteDon, not on chain)"}.</b>{" "}
          {o.confirm.tx && <TxLink sig={o.confirm.tx} label="confirm proof" />}
          <div className="note" style={{ marginTop: 6 }}>Deliver the goods, then send the e-invoice (e-Fatura / e-Arşiv) dated on or after {o.date}. The escrow pays your account once the approver and the release signer approve the delivery.</div>
        </div>
      ) : o.status === "cancelled" ? null : (
        <div className="card pad grid" style={{ gap: 14 }}>
          <h2 style={{ fontSize: 18 }}>Confirm the order</h2>
          <div className="grid" style={{ gap: 8 }}>
            <b>With your wallet</b>
            <div className="note">Your wallet signs a no-op transaction whose memo is this order&apos;s confirmation hash. Only {o.supplierName}&apos;s account ({short(o.supplierKey)}) can confirm it.</div>
            {!me ? (
              <button className="btn" style={{ justifySelf: "start" }} onClick={() => connectWallet().catch(() => {})}>Connect the supplier&apos;s wallet</button>
            ) : (
              <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
                <button className="btn" disabled={!!busy || !isSupplier} onClick={byWallet}>{busy === "wallet" ? "Waiting for the wallet…" : "Confirm with my wallet"}</button>
                {!isSupplier && <span className="note" style={{ color: "var(--warn)" }}>Connected {short(me)} is not this supplier&apos;s account.</span>}
              </div>
            )}
          </div>
          <div className="grid" style={{ gap: 8 }}>
            <b>No wallet? Use the one-time code</b>
            <div className="note">The charity gave you a 6-digit code by phone. Five tries.</div>
            <div className="row" style={{ gap: 8 }}>
              <input className="input mono" inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} style={{ maxWidth: 160, letterSpacing: 4 }} />
              <button className="btn ghost" disabled={!!busy || code.length !== 6} onClick={() => run("code", () => orderPost({ action: "confirm-code", id: o.id, code }))}>{busy === "code" ? "Checking…" : "Confirm with code"}</button>
            </div>
          </div>
          <div className="note" style={{ borderTop: "1px solid var(--line, rgba(0,0,0,.08))", paddingTop: 10 }}>
            Just looking? The <Link className="x" href="/sandbox">role sandbox</Link> plays a supplier with its own test key.
          </div>
          {err && <div className="verdict hold">{err}</div>}
        </div>
      )}
    </div>
  );
}
