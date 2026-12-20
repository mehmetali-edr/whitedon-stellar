"use client";
import Link from "next/link";
// Trustless Work escrow UI for one campaign: funding, milestones with evidence and the
// auditor's flags, and role buttons. Every action is signed in the user's own wallet.
import { showStamp } from "./Stamp";
import { friendly, loadDemoBalance, readiness, type Readiness } from "@/lib/demoFunds";
import { useEffect, useState } from "react";
import { expert } from "@/lib/stellar";
import { SUPPLIERS } from "@/lib/suppliers";
import { ROLE_LABEL, STATUS } from "@/lib/milestones";
import { refreshCampaigns, twAct, useCampaigns, type CampaignStellar, type CampaignsState } from "@/lib/useCampaigns";
import { signOnly, useStellarWallet } from "@/lib/useStellarWallet";
import { useOrders } from "@/lib/useOrders";
import type { Evidence } from "@/lib/evidence";
import { AuditBody, AuditMode } from "./AuditView";
import { WalletBar } from "./HeaderWallet";
import { TransactionBuilder } from "@stellar/stellar-sdk";
import { PASSPHRASE } from "@/lib/stellar";
import { sha256File } from "./VerifyFile";

/** The hex memo of an unsigned transaction (what the wallet is about to sign). */
const memoHex = (x: string) => {
  try {
    const t = TransactionBuilder.fromXDR(x, PASSPHRASE);
    const v = "memo" in t ? t.memo.value : null;
    return v && typeof v !== "string" ? [...new Uint8Array(v as Uint8Array)].map((b) => b.toString(16).padStart(2, "0")).join("") : "";
  } catch {
    return "";
  }
};

export const $ = (n: number, d = 0) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);
const ipfs = (cid: string) => `https://ipfs.io/ipfs/${cid}`;

type Msg = { ok: boolean; text: string; tx?: string } | null;
function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async (key: string, f: () => Promise<{ hash: string } | void>, ok: string) => {
    setBusy(key);
    setMsg(null);
    try {
      const r = await f();
      setMsg({ ok: true, text: ok, tx: r ? r.hash : undefined });
      const kind = /^approve/.test(key) ? "approved" : /^release/.test(key) ? "paid" : /^dispute/.test(key) ? "veto" : null;
      if (kind) showStamp({ kind, amount: "", line: ok, sig: r ? r.hash : undefined });
    } catch (e) {
      setMsg({ ok: false, text: friendly(e) });
    } finally {
      setBusy(null);
    }
  };
  return { busy, msg, run };
}

function MsgBox({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <div className={`verdict ${msg.ok ? "fair" : "hold"}`}>
      {msg.text} {msg.tx && <a className="x verify" href={expert("tx", msg.tx)} target="_blank" rel="noreferrer">✓ Verify on chain</a>} {msg.ok && msg.tx && <Link className="x" href="/impact">My donations →</Link>}
    </div>
  );
}

export function rolesOf(addr: string | null, s: CampaignsState | null) {
  if (!addr || !s) return [] as string[];
  const r = s.roles;
  const out: string[] = [];
  if (r.serviceProvider === addr) out.push("serviceProvider");
  if (r.approver === addr) out.push("approver");
  if (r.releaseSigner === addr) out.push("releaseSigner");
  if (r.disputeResolver === addr) out.push("disputeResolver");
  if (r.platformAddress === addr) out.push("platform");
  return out;
}

export function WalletLine() {
  const { address, connect, disconnect } = useStellarWallet();
  const s = useCampaigns();
  const roles = rolesOf(address, s);
  if (!address)
    return <button className="btn ghost sm" onClick={() => connect().catch(() => {})}>Connect wallet</button>;
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      <a className="chip mono" href={expert("account", address)} target="_blank" rel="noreferrer">{short(address)}</a>
      {roles.map((r) => <span key={r} className="chip brand">{ROLE_LABEL[r]}</span>)}
      <button className="chip" onClick={() => connect().catch(() => {})}>Switch</button>
      <button className="chip" onClick={disconnect}>Disconnect</button>
    </div>
  );
}

export function EscrowStats({ c }: { c: CampaignStellar }) {
  const goal = c.plan.reduce((s, m) => s + m.amount, 0);
  const e = c.escrow;
  const deposited = e?.deposited ?? 0;
  const released = e?.released ?? e?.milestones.filter((m) => m.released).reduce((s, m) => s + m.amount, 0) ?? 0;
  const pct = goal ? Math.min(100, (deposited / goal) * 100) : 0;
  return (
    <div className="grid" style={{ gap: 10 }}>
      <div className="bar"><i style={{ width: pct + "%" }} /><i className="spent" style={{ width: Math.min(100, (released / (goal || 1)) * 100) + "%" }} /></div>
      <div className="row wrap" style={{ gap: 28 }}>
        <div className="stat"><b>{$(deposited)}</b><span>deposited in escrow / {$(goal)}</span></div>
        <div className="stat"><b>{$(released)}</b><span>paid to suppliers</span></div>
        <div className="stat"><b>{$(e?.balance ?? 0)}</b><span>waiting in escrow</span></div>
        <div className="stat"><b>{e?.deposits.length ?? 0}</b><span>gifts</span></div>
      </div>
      {c.contractId ? (
        <div className="note">
          The money sits in a Trustless Work escrow contract, not in a WhiteDon account:{" "}
          <a className="x mono" href={expert("contract", c.contractId)} target="_blank" rel="noreferrer">{short(c.contractId)}</a>
          {" · "}<a className="x" href="https://viewer.trustlesswork.com" target="_blank" rel="noreferrer" title={`Choose testnet and search ${c.contractId}`}>Escrow Viewer</a>
        </div>
      ) : (
        <div className="note">This campaign's escrow is not set up yet.</div>
      )}
      {c.escrowError && <div className="note">Could not read the escrow: {c.escrowError}</div>}
      {c.closedAt && <div className="verdict wait">Campaign closed; the remaining money was refunded to donors.</div>}
    </div>
  );
}

export function DonateBox({ c, title, verified = true }: { c: CampaignStellar; title: string; verified?: boolean }) {
  const { address, connect } = useStellarWallet();
  const [amount, setAmount] = useState(50);
  const { busy, msg, run } = useAction();
  const [ready, setReady] = useState<Readiness | null>(null);
  useEffect(() => {
    if (!address) return;
    let live = true;
    readiness(address).then((r) => live && setReady(r));
    return () => {
      live = false;
    };
  }, [address, msg]);
  const needsFunds = !!address && !!ready && (!ready.exists || ready.usdc === null || ready.usdc < amount);
  const disabled = !c.contractId || !!c.closedAt || !verified;
  return (
    <div className="card pad grid" style={{ gap: 14 }}>
      <h3 style={{ fontSize: 18 }}>Donate</h3>
      <div className="amounts">
        {[10, 50, 100, 250].map((p) => <button key={p} className={amount === p ? "on" : ""} onClick={() => setAmount(p)}>${p}</button>)}
      </div>
      <label className="amt" style={{ width: "100%" }}>$
        <input type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(Math.max(1, Number(e.target.value)))} aria-label="Amount (test USDC)" />
      </label>
      {!verified ? (
        <div className="verdict hold" style={{ fontSize: 13.5 }}>This organization is not verified yet. Donations open once WhiteDon's verification desk has checked its licence and signed the approval on Stellar.</div>
      ) : !address ? (
        <WalletBar label="Connect wallet to donate" />
      ) : needsFunds ? (
        <>
          <WalletBar />
          <div className="verdict wait" style={{ fontSize: 13.5 }}>
            {!ready!.exists ? "This wallet is not on Stellar testnet yet." : ready!.usdc === null ? "Your wallet cannot hold test USDC yet." : `This wallet has ${$(ready!.usdc ?? 0)} test USDC.`} One click gets you a free demo balance (400 test USDC); your wallet asks for one signature to accept USDC.
          </div>
          <button className="btn" disabled={!!busy} onClick={() => run("funds", async () => { const h = await loadDemoBalance(address); return h ? { hash: h } : undefined; }, "Done: your wallet now holds test USDC. You can donate.")}>
            {busy === "funds" ? "Getting test USDC…" : "Get test USDC (free, testnet)"}
          </button>
        </>
      ) : (
        <>
        <WalletBar />
        <button className="btn" disabled={disabled || !!busy}
          onClick={() => run("fund", () => twAct({ action: "fund", contractId: c.contractId!, signer: address, amount }), `Thank you! ${$(amount)} is in the "${title}" escrow. It shows on My donations.`)}>
          {busy ? "Waiting for your wallet signature…" : `Donate ${$(amount)} (one signature)`}
        </button>
        {c.contractId && <div className="note" style={{ fontSize: 12 }}>Your wallet may show a contract notice: it is this campaign&apos;s Trustless Work escrow <a className="x mono" href={expert("contract", c.contractId)} target="_blank" rel="noreferrer">{short(c.contractId)}</a>, public on stellar.expert. Safe to sign on testnet.</div>}
        </>
      )}
      <MsgBox msg={msg} />
      <div className="note">🔒 Your gift waits in escrow until a delivery is proven and two people sign. Fee 0%. Testnet: no real money.</div>
      {address && ready && !needsFunds && <div className="note" style={{ fontSize: 12 }}>Wallet balance: {$(ready.usdc ?? 0)} test USDC.</div>}
    </div>
  );
}

function EvidenceItem({ e, canWithdraw }: { e: Evidence; canWithdraw?: boolean }) {
  const { address } = useStellarWallet();
  const { busy, msg, run } = useAction();
  const [why, setWhy] = useState<string | null>(null);
  const withdraw = () =>
    run("w", async () => {
      const post = (body: object) => fetch("/api/evidence/withdraw", { method: "POST", body: JSON.stringify(body) }).then((x) => x.json());
      const b = await post({ id: e.id, signer: address, reason: why });
      if (b.error) throw new Error(b.error);
      const signedXdr = await signOnly(b.xdr);
      const r = await post({ id: e.id, reason: b.reason, signedXdr });
      if (r.error) throw new Error(r.error);
      await refreshCampaigns();
      setWhy(null);
      return { hash: r.evidence.withdrawn.tx };
    }, "Withdrawn. You signed the withdrawal on Stellar; the upload stays visible with your reason.");
  return (
    <div className="grid" style={{ gap: 4, padding: "8px 0", borderTop: "1px dashed var(--line, #ddd)", opacity: e.withdrawn ? 0.6 : 1 }}>
      <div className="row between wrap note">
        <span style={{ textDecoration: e.withdrawn ? "line-through" : "none" }}><b style={{ color: "var(--text)" }}>{e.kind === "invoice" ? "📄 Invoice" : "📷 Delivery photo"}</b> · {e.name} · {(e.size / 1024).toFixed(0)} KB</span>
        <span className="row" style={{ gap: 8 }}>
          {e.cid && <a className="x" href={ipfs(e.cid)} target="_blank" rel="noreferrer">IPFS</a>}
          {e.anchorTx && <a className="x verify" href={expert("tx", e.anchorTx)} target="_blank" rel="noreferrer">✓ Hash on chain</a>}
        </span>
      </div>
      <div className="note mono" style={{ fontSize: 11, wordBreak: "break-all" }}>sha256 {e.sha256}</div>
      {e.withdrawn && (
        <div className="note">
          <span className="chip">Withdrawn by the charity</span> {e.withdrawn.reason}{" "}
          <a className="x verify" href={expert("tx", e.withdrawn.tx)} target="_blank" rel="noreferrer">✓ Signed</a>
        </div>
      )}
      {!e.withdrawn && canWithdraw && address && (why === null ? (
        <button className="x linkish note" style={{ justifySelf: "start" }} onClick={() => setWhy("")}>Withdraw this upload…</button>
      ) : (
        <div className="row wrap" style={{ gap: 6 }}>
          <input className="input" style={{ flex: 1, minWidth: 180 }} placeholder="Why? (wrong file, order cancelled…)" value={why} onChange={(x) => setWhy(x.target.value)} />
          <button className="btn ghost sm" disabled={!!busy || why.trim().length < 4} onClick={withdraw}>{busy ? "Waiting for your wallet…" : "Sign withdrawal"}</button>
          <button className="x linkish note" onClick={() => setWhy(null)}>Cancel</button>
        </div>
      ))}
      <MsgBox msg={msg} />
      {e.audit && (
        <details className="audit-more">
          <summary>Auditor: risk {e.audit.score}/100 · {e.audit.flags.filter((f) => f.status === "fail" || f.status === "warn").length} flags · <AuditMode a={e.audit} /></summary>
          <div style={{ marginTop: 6 }}><AuditBody a={e.audit} /></div>
        </details>
      )}
    </div>
  );
}

function EvidenceForm({ c, index, onDone, afterPayment = false }: { c: CampaignStellar; index: number; onDone: () => void; afterPayment?: boolean }) {
  const plan = c.plan[index];
  const [kind, setKind] = useState<"invoice" | "delivery">(afterPayment ? "delivery" : "invoice");
  const [file, setFile] = useState<File | null>(null);
  const [f, setF] = useState({ qty: 1, item: "", unit: plan.amount, supplier: plan.supplier, vkn: plan.supplier >= 0 ? SUPPLIERS[plan.supplier].vkn : "", invoiceNo: "", date: new Date().toISOString().slice(0, 10), order: "" });
  const { busy, msg, run } = useAction();
  const orders = (useOrders() ?? []).filter((o) => o.campaign === c.id && o.milestone === index && o.status !== "cancelled" && !o.invoice);
  const pickOrder = (id: string) => {
    const o = orders.find((x) => x.id === id);
    setF(o ? { ...f, order: o.id, item: o.line.item, qty: o.line.qty, unit: o.line.unitPrice, supplier: o.supplier, vkn: o.vkn } : { ...f, order: "" });
  };
  const { address } = useStellarWallet();
  const submit = () =>
    run("up", async () => {
      if (!file) throw new Error("Choose a file.");
      if (!address) throw new Error("Connect the charity's wallet first.");
      // hash the exact bytes here, in the browser, so the server cannot swap the file unseen
      const local = await sha256File(file);
      const fd = new FormData();
      fd.append("sha256", local);
      fd.append("signer", address);
      fd.append("file", file);
      fd.append("campaign", String(c.id));
      fd.append("milestone", String(index));
      fd.append("kind", kind);
      if (kind === "invoice") Object.entries(f).forEach(([k, v]) => fd.append(k, String(v)));
      const r = await fetch("/api/evidence", { method: "POST", body: fd }).then((x) => x.json());
      if (r.error) throw new Error(r.error);
      // Before signing: the record and the transaction memo must carry the hash computed in this browser.
      if (r.evidence.sha256 !== local || memoHex(r.xdr) !== local) throw new Error("The hash to sign does not match your file. Nothing was signed.");
      // The charity signs the anchor in its own wallet: a tx whose memo is the file's sha256.
      const signedXdr = await signOnly(r.xdr);
      const a = await fetch("/api/evidence/anchor", { method: "POST", body: JSON.stringify({ id: r.evidence.id, signedXdr, ticket: r.ticket }) }).then((x) => x.json());
      if (a.error) throw new Error(a.error);
      await refreshCampaigns();
      onDone();
      return { hash: a.evidence.anchorTx };
    }, "Uploaded. You signed the file's hash onto Stellar" + (kind === "invoice" ? " and the auditor checked the invoice (the AI reader can take a few seconds)." : "."));
  return (
    <div className="grid card pad" style={{ gap: 8, boxShadow: "none", background: "var(--surface-2)" }}>
      {afterPayment ? (
        <div className="note">Paid. Add a photo of the goods reaching the people they were bought for; its hash is signed onto Stellar by your wallet.</div>
      ) : (
        <div className="filter">
          <button className={kind === "invoice" ? "on" : ""} onClick={() => setKind("invoice")}>Invoice (PDF)</button>
          <button className={kind === "delivery" ? "on" : ""} onClick={() => setKind("delivery")}>Delivery photo</button>
        </div>
      )}
      <input type="file" accept={kind === "invoice" ? "application/pdf" : "image/*"} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      {kind === "invoice" && (
        <label className="grid" style={{ gap: 4 }}>
          <span className="note">Purchase order (placed and confirmed before buying) · <Link className="x" href="/orders">Orders →</Link></span>
          <select className="input" value={f.order} onChange={(e) => pickOrder(e.target.value)}>
            <option value="">No purchase order (the auditor flags it)</option>
            {orders.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.line.qty} × {o.line.item} @ ${o.line.unitPrice}{o.confirm ? "" : " (not confirmed yet)"}</option>)}
          </select>
        </label>
      )}
      {kind === "invoice" && (
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
          <input className="input" placeholder="Item" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} />
          <input className="input" type="number" placeholder="Quantity" value={f.qty} onChange={(e) => setF({ ...f, qty: Number(e.target.value) })} />
          <input className="input" type="number" placeholder="Unit price ($)" value={f.unit} onChange={(e) => setF({ ...f, unit: Number(e.target.value) })} />
          <select className="input" value={f.supplier} onChange={(e) => { const i = Number(e.target.value); setF({ ...f, supplier: i, vkn: i >= 0 ? SUPPLIERS[i].vkn : "" }); }}>
            {SUPPLIERS.map((s, i) => <option key={s.key} value={i}>{s.name}</option>)}
            <option value={-1}>Unregistered supplier</option>
          </select>
          <input className="input" placeholder="Tax no." value={f.vkn} onChange={(e) => setF({ ...f, vkn: e.target.value })} />
          <input className="input" placeholder="Invoice no." value={f.invoiceNo} onChange={(e) => setF({ ...f, invoiceNo: e.target.value })} />
          <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </div>
      )}
      <button className="btn sm" disabled={!!busy || !file} onClick={submit}>{busy ? "Uploading…" : "Upload and sign its hash"}</button>
      <MsgBox msg={msg} />
    </div>
  );
}

export function Milestones({ c }: { c: CampaignStellar }) {
  const { address } = useStellarWallet();
  const s = useCampaigns();
  const roles = rolesOf(address, s);
  const [open, setOpen] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const { busy, msg, run } = useAction();
  const rows = c.plan.map((p, i) => ({ p, m: c.escrow?.milestones[i] ?? null }));
  const can = (r: string) => roles.includes(r) && !!c.contractId;
  const evString = (i: number) => {
    const ev = c.evidence.filter((e) => e.milestone === i && !e.withdrawn);
    return ev.map((e) => `${e.kind}:sha256:${e.sha256}${e.cid ? ` ipfs:${e.cid}` : ""}${e.anchorTx ? ` stellar:${e.anchorTx}` : ""}`).join(" | ").slice(0, 900);
  };

  return (
    <div className="grid" style={{ gap: 12 }}>
      {rows.map(({ p, m }, i) => {
        const ev = c.evidence.filter((e) => e.milestone === i);
        const hasInvoice = ev.some((e) => e.kind === "invoice" && !e.withdrawn);
        const hasPhoto = ev.some((e) => e.kind === "delivery" && !e.withdrawn);
        const delivered = m?.status === STATUS.delivered;
        const approved = !!m?.approved;
        const disputed = !!m?.disputed && !m?.resolved;
        const chip = m?.released ? <span className="chip ok">Paid</span>
          : disputed ? <span className="chip bad">Disputed</span>
          : m?.resolved ? <span className="chip">Resolved by resolver</span>
          : approved ? <span className="chip ok">Approved · waiting for release signature</span>
          : delivered ? <span className="chip warn">Waiting for approval (1st signature)</span>
          : <span className="chip">Waiting for delivery</span>;
        return (
          <div key={i} className="card pad grid" style={{ gap: 8, boxShadow: "none", border: "1px solid var(--line, #e5e5e5)" }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <div><b>{i + 1}. {p.description}</b><div className="note">{$(p.amount)} · receiver <a className="x mono" href={expert("account", p.receiver)} target="_blank" rel="noreferrer">{p.supplier >= 0 ? SUPPLIERS[p.supplier].name : short(p.receiver)}</a></div></div>
              {chip}
            </div>
            {(disputed || m?.resolved) && <div className="note">Dispute reason: {m!.disputeReason || "not given"}</div>}
            {ev.map((e) => <EvidenceItem key={e.id} e={e} canWithdraw={roles.includes("serviceProvider") && !approved && !m?.released && !m?.disputed && !m?.resolved} />)}
            {!ev.length && <div className="note">No invoice or delivery photo yet.</div>}

            {address && (
              <div className="row wrap" style={{ gap: 8 }}>
                {roles.includes("serviceProvider") && (
                  <button className="btn ghost sm" onClick={() => setOpen(open === i ? null : i)}>{m?.released ? "Add a delivery photo" : "Upload invoice / photo"}</button>
                )}
                {can("serviceProvider") && !delivered && !m?.released && (
                  <button className="btn sm" disabled={!!busy || !hasInvoice || !hasPhoto}
                    title={!hasInvoice || !hasPhoto ? "Upload the invoice and a delivery photo first" : ""}
                    onClick={() => run("deliver" + i, () => twAct({ action: "deliver", contractId: c.contractId!, signer: address, index: i, evidence: evString(i) }), "Delivery and evidence written to the escrow. The approver can review it now.")}>
                    Mark as delivered
                  </button>
                )}
                {can("approver") && delivered && !approved && !disputed && !m?.released && (
                  <button className="btn sm" disabled={!!busy} onClick={() => run("approve" + i, () => twAct({ action: "approve", contractId: c.contractId!, signer: address, index: i }), "Your approval was signed with your own wallet and is on chain.")}>Approve (sign)</button>
                )}
                {can("releaseSigner") && approved && !disputed && !m?.released && (
                  <button className="btn sm" disabled={!!busy} onClick={() => run("release" + i, () => twAct({ action: "release", contractId: c.contractId!, signer: address, index: i }), `${$(p.amount)} paid to the supplier.`)}>Release payment</button>
                )}
                {can("approver") && delivered && !disputed && !m?.released && (
                  <span className="row" style={{ gap: 6 }}>
                    <input className="input" style={{ maxWidth: 220 }} placeholder="Reason for dispute" value={reason} onChange={(e) => setReason(e.target.value)} />
                    <button className="btn ghost sm" disabled={!!busy || reason.trim().length < 5} onClick={() => run("dispute" + i, () => twAct({ action: "dispute", contractId: c.contractId!, signer: address, index: i, reason: reason.trim() }), "Dispute opened. The money is locked until the resolver decides.")}>Dispute</button>
                  </span>
                )}
                {can("disputeResolver") && disputed && !m?.resolved && (
                  <>
                    <button className="btn sm" disabled={!!busy} onClick={() => run("res" + i, () => twAct({ action: "resolve", contractId: c.contractId!, signer: address, index: i, distributions: [{ address: p.receiver, amount: p.amount }] }), "Resolver decision: paid to the supplier.")}>Resolver: pay supplier</button>
                    <button className="btn ghost sm" disabled={!!busy} onClick={() => run("res" + i, () => twAct({ action: "resolve", contractId: c.contractId!, signer: address, index: i, distributions: refundSplit(c, p.amount) }), "Resolver decision: this milestone's money was refunded to donors.")}>Resolver: refund donors</button>
                  </>
                )}
              </div>
            )}
            {open === i && <EvidenceForm c={c} index={i} afterPayment={!!m?.released} onDone={() => setOpen(null)} />}
          </div>
        );
      })}
      <MsgBox msg={msg} />
    </div>
  );
}

/** Pro-rata refund of `amount` to the escrow's depositors. */
export function refundSplit(c: CampaignStellar, amount: number) {
  const deps = new Map<string, number>();
  for (const d of c.escrow?.deposits ?? []) deps.set(d.from, (deps.get(d.from) ?? 0) + d.amount);
  const total = [...deps.values()].reduce((x, y) => x + y, 0);
  if (!total) return [];
  const out = [...deps.entries()].map(([address, v]) => ({ address, amount: Math.floor((amount * v) / total * 1e7) / 1e7 }));
  const diff = Math.round((amount - out.reduce((s, o) => s + o.amount, 0)) * 1e7) / 1e7;
  if (out.length && diff > 0) out[0].amount = Math.round((out[0].amount + diff) * 1e7) / 1e7;
  return out.filter((o) => o.amount > 0);
}

export function CloseCampaign({ c }: { c: CampaignStellar }) {
  const { address } = useStellarWallet();
  const s = useCampaigns();
  const { busy, msg, run } = useAction();
  if (!address || !c.contractId || !rolesOf(address, s).includes("disputeResolver") || c.closedAt) return null;
  const left = c.escrow?.balance ?? 0;
  return (
    <div className="card pad grid" style={{ gap: 8 }}>
      <h3 style={{ fontSize: 16 }}>Close campaign</h3>
      <div className="note">As the independent resolver you can refund the {$(left, 2)} left in escrow to donors, in proportion to what each gave.</div>
      <button className="btn ghost sm" disabled={!!busy || left <= 0}
        onClick={() => run("close", () => twAct({ action: "withdraw", contractId: c.contractId!, signer: address, distributions: refundSplit(c, left) }, { closeCampaign: c.id }), "The remaining money was refunded to donors and the campaign is closed.")}>
        Close and refund (sign)
      </button>
      <MsgBox msg={msg} />
    </div>
  );
}
