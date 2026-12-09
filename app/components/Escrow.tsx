"use client";
// Trustless Work escrow UI for one campaign: funding, milestones with evidence and the
// auditor's flags, and role buttons. Every action is signed in the user's own wallet.
import { useState } from "react";
import { expert } from "@/lib/stellar";
import { SUPPLIERS } from "@/lib/suppliers";
import { ROLE_TR, STATUS } from "@/lib/milestones";
import { refreshCampaigns, twAct, useCampaigns, type CampaignStellar, type CampaignsState } from "@/lib/useCampaigns";
import { useStellarWallet } from "@/lib/useStellarWallet";
import type { Evidence } from "@/lib/evidence";

export const $ = (n: number, d = 0) => "$" + n.toLocaleString("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d });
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
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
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
      {msg.text} {msg.tx && <a className="x verify" href={expert("tx", msg.tx)} target="_blank" rel="noreferrer">✓ Zincirde doğrula</a>}
    </div>
  );
}

export function rolesOf(addr: string | null, s: CampaignsState | null) {
  if (!addr || !s) return [] as string[];
  const r = s.roles;
  const out: string[] = [];
  if (r.serviceProviders.includes(addr)) out.push("serviceProvider");
  if (r.approvers.includes(addr)) out.push("approver");
  if (r.releaseSigners.includes(addr)) out.push("releaseSigner");
  if (r.disputeResolvers.includes(addr)) out.push("disputeResolver");
  if (r.observers.includes(addr)) out.push("observer");
  return out;
}

export function WalletLine() {
  const { address, connect, disconnect } = useStellarWallet();
  const s = useCampaigns();
  const roles = rolesOf(address, s);
  if (!address)
    return <button className="btn ghost sm" onClick={() => connect().catch(() => {})}>Cüzdan bağla</button>;
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      <a className="chip mono" href={expert("account", address)} target="_blank" rel="noreferrer">{short(address)}</a>
      {roles.map((r) => <span key={r} className="chip brand">{ROLE_TR[r]}</span>)}
      <button className="chip" onClick={disconnect}>Çıkış</button>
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
        <div className="stat"><b>{$(deposited)}</b><span>emanete yatırıldı / {$(goal)}</span></div>
        <div className="stat"><b>{$(released)}</b><span>tedarikçilere ödendi</span></div>
        <div className="stat"><b>{$(e?.balance ?? 0)}</b><span>escrow&apos;da bekliyor</span></div>
        <div className="stat"><b>{e?.deposits.length ?? 0}</b><span>bağış</span></div>
      </div>
      {c.contractId ? (
        <div className="note">
          Para bir Trustless Work escrow kontratında duruyor, WhiteDon&apos;un hesabında değil:{" "}
          <a className="x mono" href={expert("contract", c.contractId)} target="_blank" rel="noreferrer">{short(c.contractId)}</a>
          {" · "}<a className="x" href="https://viewer.trustlesswork.com" target="_blank" rel="noreferrer" title={`Testnet'i seç ve ${c.contractId} ara`}>Escrow Viewer</a>
        </div>
      ) : (
        <div className="note">Bu kampanyanın escrow&apos;u henüz kurulmadı (Trustless Work API anahtarı bekleniyor).</div>
      )}
      {c.escrowError && <div className="note">Escrow okunamadı: {c.escrowError}</div>}
      {c.closedAt && <div className="verdict wait">Kampanya kapandı; kalan para bağışçılara iade edildi.</div>}
    </div>
  );
}

export function DonateBox({ c, title }: { c: CampaignStellar; title: string }) {
  const { address, connect } = useStellarWallet();
  const [amount, setAmount] = useState(50);
  const { busy, msg, run } = useAction();
  const disabled = !c.contractId || !!c.closedAt;
  return (
    <div className="card pad grid" style={{ gap: 14 }}>
      <h3 style={{ fontSize: 18 }}>Bağış yap</h3>
      <div className="amounts">
        {[10, 50, 100, 250].map((p) => <button key={p} className={amount === p ? "on" : ""} onClick={() => setAmount(p)}>${p}</button>)}
      </div>
      <label className="amt" style={{ width: "100%" }}>$
        <input type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(Math.max(1, Number(e.target.value)))} aria-label="Tutar (test doları)" />
      </label>
      {!address ? (
        <button className="btn" onClick={() => connect().catch(() => {})}>Cüzdan bağla ve bağışla</button>
      ) : (
        <button className="btn" disabled={disabled || !!busy}
          onClick={() => run("fund", () => twAct({ action: "fund", contractId: c.contractId!, signer: address, amount }), `Teşekkürler! ${$(amount)} doğrudan "${title}" escrow'una yatırıldı. Teslimat onaylanmadan kimse harcayamaz.`)}>
          {busy ? "Cüzdanda imza bekleniyor…" : `${$(amount)} bağışla (tek imza)`}
        </button>
      )}
      <MsgBox msg={msg} />
      <div className="note">🔒 Bağışın escrow&apos;da bekler. Her teslimat için fatura ve teslim fotoğrafı yüklenir, iki bağımsız onaylayıcı kendi cüzdanıyla onaylar, sonra tedarikçiye ödenir. Platform ücreti %0. Test ağı: gerçek para yok.</div>
      {address && <div className="note" style={{ fontSize: 12 }}>Test doların yoksa <a className="x" href="/zakat">Zekât cüzdanı</a> sayfasından demo bakiyesi yükleyebilirsin.</div>}
    </div>
  );
}

function EvidenceItem({ e }: { e: Evidence }) {
  return (
    <div className="grid" style={{ gap: 4, padding: "8px 0", borderTop: "1px dashed var(--line, #ddd)" }}>
      <div className="row between wrap note">
        <span><b style={{ color: "var(--text)" }}>{e.kind === "invoice" ? "📄 Fatura" : "📷 Teslim fotoğrafı"}</b> · {e.name} · {(e.size / 1024).toFixed(0)} KB</span>
        <span className="row" style={{ gap: 8 }}>
          {e.cid && <a className="x" href={ipfs(e.cid)} target="_blank" rel="noreferrer">IPFS</a>}
          {e.anchorTx && <a className="x verify" href={expert("tx", e.anchorTx)} target="_blank" rel="noreferrer">✓ Hash zincirde</a>}
        </span>
      </div>
      <div className="note mono" style={{ fontSize: 11, wordBreak: "break-all" }}>sha256 {e.sha256}</div>
      {e.audit && (
        <details className="audit-more">
          <summary>Yapay zekâ denetçisi: risk {e.audit.score}/100 · {e.audit.flags.filter((f) => f.status === "fail" || f.status === "warn").length} işaret</summary>
          <div className="note" style={{ margin: "6px 0" }}>{e.audit.verdict}</div>
          {e.audit.flags.map((f) => (
            <div key={f.id} className="row note" style={{ gap: 8, alignItems: "start" }}>
              <span>{f.status === "ok" ? "✅" : f.status === "warn" ? "⚠️" : f.status === "fail" ? "⛔" : "•"}</span>
              <span><b style={{ color: "var(--text)" }}>{f.label}:</b> {f.detail}</span>
            </div>
          ))}
          <div className="note" style={{ marginTop: 6, fontSize: 12 }}>Denetçi kurallarla çalışır ve yalnızca işaretler; parayı durduramaz ya da onaylayamaz. Kararı onaylayıcılar verir.</div>
        </details>
      )}
    </div>
  );
}

function EvidenceForm({ c, index, onDone }: { c: CampaignStellar; index: number; onDone: () => void }) {
  const plan = c.plan[index];
  const [kind, setKind] = useState<"invoice" | "delivery">("invoice");
  const [file, setFile] = useState<File | null>(null);
  const [f, setF] = useState({ qty: 1, item: "", unit: plan.amount, supplier: plan.supplier, vkn: plan.supplier >= 0 ? SUPPLIERS[plan.supplier].vkn : "", invoiceNo: "", date: new Date().toISOString().slice(0, 10) });
  const { busy, msg, run } = useAction();
  const submit = () =>
    run("up", async () => {
      if (!file) throw new Error("Dosya seç.");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("campaign", String(c.id));
      fd.append("milestone", String(index));
      fd.append("kind", kind);
      if (kind === "invoice") Object.entries(f).forEach(([k, v]) => fd.append(k, String(v)));
      const r = await fetch("/api/evidence", { method: "POST", body: fd }).then((x) => x.json());
      if (r.error) throw new Error(r.error);
      await refreshCampaigns();
      onDone();
      return r.evidence.anchorTx ? { hash: r.evidence.anchorTx } : undefined;
    }, "Yüklendi. Dosyanın hash'i Stellar'a yazıldı" + (kind === "invoice" ? ", denetçi faturayı inceledi." : "."));
  return (
    <div className="grid card pad" style={{ gap: 8, boxShadow: "none", background: "var(--surface-2)" }}>
      <div className="filter">
        <button className={kind === "invoice" ? "on" : ""} onClick={() => setKind("invoice")}>Fatura (PDF)</button>
        <button className={kind === "delivery" ? "on" : ""} onClick={() => setKind("delivery")}>Teslim fotoğrafı</button>
      </div>
      <input type="file" accept={kind === "invoice" ? "application/pdf" : "image/*"} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      {kind === "invoice" && (
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
          <input className="input" placeholder="Kalem" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} />
          <input className="input" type="number" placeholder="Adet" value={f.qty} onChange={(e) => setF({ ...f, qty: Number(e.target.value) })} />
          <input className="input" type="number" placeholder="Birim fiyat ($)" value={f.unit} onChange={(e) => setF({ ...f, unit: Number(e.target.value) })} />
          <select className="input" value={f.supplier} onChange={(e) => { const i = Number(e.target.value); setF({ ...f, supplier: i, vkn: i >= 0 ? SUPPLIERS[i].vkn : "" }); }}>
            {SUPPLIERS.map((s, i) => <option key={s.key} value={i}>{s.name}</option>)}
            <option value={-1}>Kayıtsız tedarikçi</option>
          </select>
          <input className="input" placeholder="Vergi no" value={f.vkn} onChange={(e) => setF({ ...f, vkn: e.target.value })} />
          <input className="input" placeholder="Fatura no" value={f.invoiceNo} onChange={(e) => setF({ ...f, invoiceNo: e.target.value })} />
          <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </div>
      )}
      <button className="btn sm" disabled={!!busy || !file} onClick={submit}>{busy ? "Yükleniyor…" : "Yükle ve hash'ini zincire yaz"}</button>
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
    const ev = c.evidence.filter((e) => e.milestone === i);
    return ev.map((e) => `${e.kind}:sha256:${e.sha256}${e.cid ? ` ipfs:${e.cid}` : ""}${e.anchorTx ? ` stellar:${e.anchorTx}` : ""}`).join(" | ").slice(0, 900);
  };

  return (
    <div className="grid" style={{ gap: 12 }}>
      {rows.map(({ p, m }, i) => {
        const ev = c.evidence.filter((e) => e.milestone === i);
        const hasInvoice = ev.some((e) => e.kind === "invoice");
        const hasPhoto = ev.some((e) => e.kind === "delivery");
        const delivered = m?.status === STATUS.delivered;
        const approvedByMe = !!address && !!m?.approvals.by.includes(address);
        const approved = !!m && m.approvals.count >= m.approvals.target;
        const disputed = !!m?.dispute?.open;
        const chip = m?.released ? <span className="chip ok">Ödendi</span>
          : disputed ? <span className="chip bad">İtirazda</span>
          : m?.dispute?.resolved ? <span className="chip">Hakem çözdü</span>
          : approved ? <span className="chip ok">Onaylandı · ödeme bekliyor</span>
          : delivered ? <span className="chip warn">Onay bekliyor · {m!.approvals.count}/{m!.approvals.target}</span>
          : <span className="chip">Teslimat bekleniyor</span>;
        return (
          <div key={i} className="card pad grid" style={{ gap: 8, boxShadow: "none", border: "1px solid var(--line, #e5e5e5)" }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <div><b>{i + 1}. {p.description}</b><div className="note">{$(p.amount)} · alıcı <a className="x mono" href={expert("account", p.receiver)} target="_blank" rel="noreferrer">{p.supplier >= 0 ? SUPPLIERS[p.supplier].name : short(p.receiver)}</a></div></div>
              {chip}
            </div>
            {disputed && <div className="note">İtiraz gerekçesi: {m!.dispute!.reason}</div>}
            {ev.map((e) => <EvidenceItem key={e.id} e={e} />)}
            {!ev.length && <div className="note">Henüz fatura ya da teslim fotoğrafı yok.</div>}

            {address && (
              <div className="row wrap" style={{ gap: 8 }}>
                {roles.includes("serviceProvider") && !m?.released && (
                  <button className="btn ghost sm" onClick={() => setOpen(open === i ? null : i)}>Fatura / fotoğraf yükle</button>
                )}
                {can("serviceProvider") && !delivered && !m?.released && (
                  <button className="btn sm" disabled={!!busy || !hasInvoice || !hasPhoto}
                    title={!hasInvoice || !hasPhoto ? "Önce fatura ve teslim fotoğrafı yükle" : ""}
                    onClick={() => run("deliver" + i, () => twAct({ action: "deliver", contractId: c.contractId!, signer: address, index: i, evidence: evString(i) }), "Teslimat ve kanıtlar escrow'a yazıldı. Onaylayıcılar şimdi bakabilir.")}>
                    Teslim edildi olarak işaretle
                  </button>
                )}
                {can("approver") && delivered && !approvedByMe && !disputed && !m?.released && (
                  <button className="btn sm" disabled={!!busy} onClick={() => run("approve" + i, () => twAct({ action: "approve", contractId: c.contractId!, signer: address, index: i }), "Onayın kendi cüzdanınla zincire yazıldı.")}>Onayla (imza)</button>
                )}
                {can("releaseSigner") && approved && !disputed && !m?.released && (
                  <button className="btn sm" disabled={!!busy} onClick={() => run("release" + i, () => twAct({ action: "release", contractId: c.contractId!, signer: address, index: i }), `${$(p.amount)} tedarikçiye ödendi.`)}>Ödemeyi serbest bırak</button>
                )}
                {can("approver") && delivered && !disputed && !m?.released && (
                  <span className="row" style={{ gap: 6 }}>
                    <input className="input" style={{ maxWidth: 220 }} placeholder="İtiraz gerekçesi" value={reason} onChange={(e) => setReason(e.target.value)} />
                    <button className="btn ghost sm" disabled={!!busy || reason.trim().length < 5} onClick={() => run("dispute" + i, () => twAct({ action: "dispute", contractId: c.contractId!, signer: address, index: i, reason: reason.trim() }), "İtiraz açıldı. Para hakem karar verene kadar kilitli.")}>İtiraz et</button>
                  </span>
                )}
                {can("disputeResolver") && disputed && (
                  <>
                    <button className="btn sm" disabled={!!busy} onClick={() => run("res" + i, () => twAct({ action: "resolve", contractId: c.contractId!, signer: address, index: i, distributions: [{ address: p.receiver, amount: p.amount }] }), "Hakem kararı: tedarikçiye ödendi.")}>Hakem: tedarikçiye öde</button>
                    <button className="btn ghost sm" disabled={!!busy} onClick={() => run("res" + i, () => twAct({ action: "resolve", contractId: c.contractId!, signer: address, index: i, distributions: refundSplit(c, p.amount) }), "Hakem kararı: bu aşamanın parası bağışçılara iade edildi.")}>Hakem: bağışçılara iade et</button>
                  </>
                )}
              </div>
            )}
            {open === i && <EvidenceForm c={c} index={i} onDone={() => setOpen(null)} />}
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
      <h3 style={{ fontSize: 16 }}>Kampanyayı kapat</h3>
      <div className="note">Bağımsız hakem olarak escrow&apos;da kalan {$(left, 2)} tutarı bağışçılara, yatırdıkları oranda iade edebilirsin.</div>
      <button className="btn ghost sm" disabled={!!busy || left <= 0}
        onClick={() => run("close", () => twAct({ action: "withdraw", contractId: c.contractId!, signer: address, distributions: refundSplit(c, left) }, { closeCampaign: c.id }), "Kalan para bağışçılara iade edildi, kampanya kapandı.")}>
        Kapat ve iade et (imza)
      </button>
      <MsgBox msg={msg} />
    </div>
  );
}
