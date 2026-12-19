"use client";
// Charity: place purchase orders BEFORE buying. Each order belongs to one escrow milestone (whose
// receiver is the supplier). The charity's wallet signs the order's hash onto Stellar; the supplier
// confirms it; the invoice must then match it; the delivery photo comes before approval; and the
// Trustless Work release pays the supplier's account directly.
import RoleGate from "@/components/RoleGate";
import { useState } from "react";
import Link from "next/link";
import { CAMPAIGNS } from "@/lib/catalog";
import { PLANS } from "@/lib/milestones";
import { usdFmt as usd } from "@/lib/activity";
import { SUPPLIERS } from "@/lib/suppliers";
import { ITEMS } from "@/lib/inkindTypes";
import { STATUS_TEXT, unitOf } from "@/lib/orderTypes";
import { OrderSteps } from "@/components/OrderSteps";
import { orderPost, useOrders, type OrderView } from "@/lib/useOrders";
import { signOnly } from "@/lib/useStellarWallet";
import { TxLink, ago, campaignName } from "@/components/Bits";
import PriceCompare from "@/components/PriceCompare";
import { QUOTE_THRESHOLD, MIN_QUOTES, quoteChecks } from "@/lib/priceRules";
import { sha256File } from "@/components/VerifyFile";
import { useSession } from "@/lib/useSession";

export default function OrdersPage() {
  return (
    <RoleGate need="charity-or-supplier" title="Purchase orders">
      <Orders />
    </RoleGate>
  );
}

function Orders() {
  const orders = useOrders();
  const [made, setMade] = useState<{ order: OrderView; code: string } | null>(null);
  const [filter, setFilter] = useState<number>(0);
  const session = useSession();
  const isCharity = session.roles.charity.length > 0;
  const list = (orders ?? []).filter((o) => (!filter || o.campaign === filter) && (isCharity || o.supplierKey === session.address));

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Charities · Purchase orders</span>
          <h1 style={{ fontSize: 30 }}>Order first, then buy</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 720 }}>
            An old receipt can&apos;t pass here. The charity&apos;s wallet signs the order&apos;s hash onto Stellar, with the date, before anything is bought. The supplier confirms it with its
            own wallet or a one-time code. Only an invoice that matches the order goes through without a flag: same supplier, same item, no more units, no higher price, dated on or after
            the order. Signers see the delivery photo before they approve, and the Trustless Work escrow pays the supplier&apos;s account directly.
          </p>
        </div>
      </div>

      <div className="c-grid" style={{ marginTop: 0 }}>
        <div className="grid" style={{ gap: 14, alignContent: "start" }}>
          {made && <NewOrderCard made={made} onClose={() => setMade(null)} />}
          <div className="row between wrap" style={{ gap: 8 }}>
            <h2 style={{ fontSize: 19 }}>Orders</h2>
            <select className="input" style={{ width: "auto" }} value={filter} onChange={(e) => setFilter(Number(e.target.value))}>
              <option value={0}>All campaigns</option>
              {CAMPAIGNS.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          {!orders && <div className="card pad note">Loading…</div>}
          {orders && list.length === 0 && <div className="card pad note">No orders yet. Place one on the right.</div>}
          {list.map((o) => <OrderCard key={o.id} o={o} />)}
        </div>
        {isCharity ? <NewOrder onMade={setMade} /> : <aside className="card pad note" style={{ alignContent: "start" }}>Signed in as a supplier: these are the orders placed with you. Open one to confirm it with your wallet.</aside>}
      </div>
    </>
  );
}

function NewOrderCard({ made, onClose }: { made: { order: OrderView; code: string }; onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const link = typeof location !== "undefined" ? `${location.origin}/supplier/${made.order.id}` : `/supplier/${made.order.id}`;
  const copy = (k: string, t: string) => navigator.clipboard?.writeText(t).then(() => setCopied(k));
  return (
    <div className="card pad grid verdict fair" style={{ gap: 10 }}>
      <b style={{ fontSize: 17 }}>Order {made.order.id} is on Stellar. Send it to {made.order.supplierName}.</b>
      <div className="note">The supplier opens the link and confirms with its own wallet. No wallet? Give them the one-time code by phone; it is shown only now.</div>
      <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
        <span className="mono chip">{link}</span>
        <button className="btn ghost sm" onClick={() => copy("link", link)}>{copied === "link" ? "Copied ✓" : "Copy link"}</button>
      </div>
      <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
        <span className="note">One-time code</span>
        <b className="mono" style={{ fontSize: 22, letterSpacing: 4 }}>{made.code}</b>
        <button className="btn ghost sm" onClick={() => copy("code", made.code)}>{copied === "code" ? "Copied ✓" : "Copy code"}</button>
      </div>
      <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={onClose}>Done</button>
    </div>
  );
}

function OrderCard({ o }: { o: OrderView }) {
  const canCancel = useSession().roles.charity.includes(o.campaign);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  async function cancel() {
    setBusy(true);
    setErr(null);
    try {
      const { xdr } = await orderPost<{ xdr: string }>({ action: "cancel-xdr", id: o.id, reason });
      await orderPost({ action: "cancel", id: o.id, reason, signedXdr: await signOnly(xdr) });
      setCancelling(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const status = o.paid ? STATUS_TEXT.paid : STATUS_TEXT[o.status];
  return (
    <div className={`card pad grid ${o.status === "cancelled" ? "muted" : ""}`} style={{ gap: 10 }}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div>
          <div className="note">{campaignName(o.campaign)} · delivery {o.milestone + 1} · {o.supplierName} · placed {ago(Math.floor(o.createdAt / 1000))}</div>
          <b style={{ fontSize: 17 }}>{o.line.qty} × {o.line.item} @ {usd(o.line.unitPrice, 2)} / {o.line.unit}</b>
          <div className="note">Total <b>{usd(o.total, 2)}</b> · order date {o.date}</div>
        </div>
        <div className="grid" style={{ justifyItems: "end", gap: 4 }}>
          <span className="ship-code mono">{o.id}</span>
          <span className={`chip ${o.paid ? "ok" : o.status === "cancelled" ? "bad" : "warn"}`}>{status}</span>
        </div>
      </div>
      {o.status !== "cancelled" && <OrderSteps o={o} />}
      <div className="row wrap note" style={{ gap: 12 }}>
        {o.anchorTx && <span>Order hash: <TxLink sig={o.anchorTx} label="signed by the charity" /></span>}
        {o.confirm && <span>Supplier confirmed {o.confirm.by === "wallet" ? "with its wallet" : "with the one-time code (recorded by WhiteDon)"}{o.confirm.tx && <>: <TxLink sig={o.confirm.tx} label="confirm proof" /></>}</span>}
        <Link className="x" href={`/supplier/${o.id}`}>Supplier page →</Link>
      </div>
      {o.price && o.price.level !== "unknown" && (
        <div className="note" style={{ color: o.price.level === "hold" ? "var(--bad)" : o.price.level === "flag" ? "var(--warn)" : undefined }}>
          💹 At order time: {o.price.reason}
        </div>
      )}
      {o.quotes?.length ? (
        <div className="note">
          {o.quotes.length} quote(s): {[...o.quotes].sort((a, b) => a.amount - b.amount).map((q) => `${q.supplierName.split(" ")[0]} ${usd(q.amount)}`).join(" · ")}
          {o.quoteReason && <> · <b>Why not the lowest:</b> {o.quoteReason}</>}
        </div>
      ) : null}
      {o.invoiceView && (
        <div className="note">
          Invoice {o.invoiceView.name} · auditor risk {o.invoiceView.score ?? "–"}/100
          {o.delivery.length ? <> · 📷 delivery photo {o.delivery[0].tx && <TxLink sig={o.delivery[0].tx} label="hash on Stellar" />}</> : " · no delivery photo yet"}
          {o.escrow && <> · escrow: {o.escrow.released ? "released to the supplier" : o.escrow.approved ? "approved, waiting for the release signer" : o.escrow.disputed ? "disputed" : "waiting for the approver"}</>}
        </div>
      )}
      {o.cancel && <div className="note">Cancelled: {o.cancel.reason} · <TxLink sig={o.cancel.tx} label="cancel proof" /></div>}
      {!o.invoice && o.status !== "cancelled" && canCancel && (
        cancelling ? (
          <div className="row wrap" style={{ gap: 8 }}>
            <input className="input" style={{ flex: 1 }} placeholder="Why cancel? (signed on Stellar)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <button className="btn danger sm" disabled={busy || reason.trim().length < 5} onClick={cancel}>{busy ? "Signing…" : "Cancel order"}</button>
            <button className="btn ghost sm" onClick={() => setCancelling(false)}>Keep</button>
          </div>
        ) : (
          <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => setCancelling(true)}>Cancel…</button>
        )
      )}
      {err && <div className="verdict hold">{err}</div>}
    </div>
  );
}

const orderable = CAMPAIGNS.flatMap((c) => (PLANS[c.id] ?? []).map((p, i) => ({ c, p, i })).filter((x) => x.p.supplier >= 0));

function NewOrder({ onMade }: { onMade: (m: { order: OrderView; code: string }) => void }) {
  const [pick, setPick] = useState(orderable.length ? `${orderable[0].c.id}:${orderable[0].i}` : "");
  const [campaign, milestone] = pick.split(":").map(Number);
  const plan = PLANS[campaign]?.[milestone];
  const supplier = plan?.supplier ?? 0;
  const [item, setItem] = useState(ITEMS[2].name);
  const [qty, setQty] = useState(10);
  const [unitPrice, setUnitPrice] = useState(150);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<{ supplier: number; amount: number | ""; name?: string; sha256?: string }[]>([]);
  const [reason, setReason] = useState("");
  const unit = unitOf(item);
  const total = Math.round(qty * unitPrice * 100) / 100;
  const needQuotes = total > QUOTE_THRESHOLD;
  const qIn = quotes.map((q) => ({ ...q, amount: Number(q.amount) || 0 }));
  const qc = quoteChecks(total, supplier, qIn, reason);
  const setQ = (i: number, p: Partial<(typeof quotes)[number]>) => setQuotes(quotes.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const addQuote = () =>
    setQuotes([...quotes, { supplier: quotes.length === 0 ? supplier : (supplier + quotes.length) % SUPPLIERS.length, amount: quotes.length === 0 ? total : "" }]);
  const over = plan ? total > plan.amount : false;

  async function place() {
    setBusy("Checking the order…");
    setErr(null);
    try {
      const p = await orderPost<{ id: string; xdr: string }>({ action: "prepare", campaign, milestone, line: { item, unit, qty, unitPrice }, quotes: quotes.length ? qIn : undefined, quoteReason: reason });
      setBusy("Sign the order's hash in your wallet…");
      const signedXdr = await signOnly(p.xdr);
      setBusy("Putting it on Stellar…");
      onMade(await orderPost<{ order: OrderView; code: string }>({ action: "place", id: p.id, signedXdr }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <aside className="card pad grid" style={{ gap: 12, position: "sticky", top: 90, alignContent: "start" }}>
      <h3 style={{ fontSize: 18 }}>New purchase order</h3>
      <div className="note">Signed in as the charity. Your wallet signs the order&apos;s hash onto Stellar with today&apos;s date.</div>
      <label className="grid" style={{ gap: 6 }}><span className="note">Delivery (escrow milestone)</span>
        <select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
          {orderable.map(({ c, p, i }) => <option key={`${c.id}:${i}`} value={`${c.id}:${i}`}>{c.title} · {i + 1}. {p.description.split(",")[0]} ({usd(p.amount)})</option>)}
        </select></label>
      {plan && <div className="note">Supplier (paid directly by the escrow): <b>{SUPPLIERS[supplier]?.name}</b> · VKN {SUPPLIERS[supplier]?.vkn}</div>}
      <label className="grid" style={{ gap: 6 }}><span className="note">Item</span>
        <select className="input" value={item} onChange={(e) => setItem(e.target.value)}>
          {ITEMS.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
        </select></label>
      <div className="row">
        <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Qty ({unit})</span>
          <input className="input" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value))))} /></label>
        <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Unit price ($)</span>
          <input className="input" type="number" min={0.01} step={0.01} value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} /></label>
      </div>
      <div className="row between"><span className="note">Total</span><b style={{ color: over ? "var(--bad)" : undefined }}>{usd(total, 2)}{plan ? ` of ${usd(plan.amount)}` : ""}</b></div>
      {over && <div className="note" style={{ color: "var(--bad)" }}>More than this delivery&apos;s escrow milestone.</div>}
      <PriceCompare item={item} unit={unit} unitPrice={unitPrice} campaign={campaign} compact />
      {(needQuotes || quotes.length > 0) && (
        <div className="grid" style={{ gap: 8 }}>
          <b style={{ fontSize: 14 }}>
            Supplier quotes {needQuotes ? `(required above $${QUOTE_THRESHOLD.toLocaleString("en-US")}: at least ${MIN_QUOTES})` : "(optional)"}
          </b>
          {quotes.map((q, i) => (
            <div key={i} className="quote-row">
              <select className="input" value={q.supplier} onChange={(e) => setQ(i, { supplier: Number(e.target.value) })}>
                {SUPPLIERS.map((s, k) => <option key={s.key} value={k}>{s.name}</option>)}
              </select>
              <input className="input" type="number" min={0} step={0.01} placeholder="Quote total $" value={q.amount} onChange={(e) => setQ(i, { amount: e.target.value === "" ? "" : Number(e.target.value) })} />
              <label className="btn ghost sm" style={{ cursor: "pointer" }} title={q.sha256}>
                {q.sha256 ? `✓ ${q.name?.slice(0, 14)}` : "Quote file"}
                <input type="file" accept="application/pdf,image/*" style={{ display: "none" }} onChange={async (e) => { const f = e.target.files?.[0]; if (f) setQ(i, { name: f.name, sha256: await sha256File(f) }); }} />
              </label>
              <button className="chip" aria-label="Remove quote" onClick={() => setQuotes(quotes.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          {quotes.length < 3 && <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={addQuote}>＋ Add a quote</button>}
          {quotes.some((q) => q.supplier === supplier) && !qc.chosenIsLowest && (
            <label className="grid" style={{ gap: 4 }}>
              <span className="note">The chosen supplier is not the lowest quote. Why? (the signers see this)</span>
              <textarea className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The lowest bidder can deliver only in 3 weeks; families need tents this week." />
            </label>
          )}
          {qc.needed && qc.errors.length > 0 && <div className="note" style={{ color: "var(--warn)" }}>{qc.errors.join(" ")}</div>}
          <div className="note" style={{ fontSize: 12 }}>Only the files&apos; SHA-256 fingerprints are kept; they are part of the order record whose hash goes on Stellar.</div>
        </div>
      )}
      {!needQuotes && quotes.length === 0 && <button className="chip" style={{ justifySelf: "start" }} onClick={addQuote}>＋ Add supplier quotes</button>}
      <button className="btn" disabled={!!busy || over || (needQuotes && !qc.ok)} onClick={place}>{busy ?? "Place the order"}</button>
      {err && <div className="verdict hold">{err}</div>}
      <Link className="note x" href="/review">Then upload the supplier&apos;s invoice against it on the campaign page →</Link>
    </aside>
  );
}
