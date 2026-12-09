"use client";
import { useCallback, useState } from "react";
import Stamp, { type StampData } from "@/components/Stamp";
import { CAMPAIGNS, SIGNER_ROLES } from "@/lib/catalog";
import { fromTl, requiredApprovals, usd, type CampaignView, type InvoiceView } from "@/lib/chain";
import { useChain, refreshChain } from "@/lib/useChain";
import { StatusChip, TxLink, ago, campaignName } from "@/components/Bits";
import AuditReport from "@/components/AuditReport";
import { SUPPLIERS, supplierByKey, validVkn } from "@/lib/suppliers";

type Toast = { ok: boolean; text: string; sig?: string } | null;

export default function Review() {
  const [stamp, setStamp] = useState<StampData>(null);
  const clearStamp = useCallback(() => setStamp(null), []);
  const { state } = useChain();
  const [toast, setToast] = useState<Toast>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);

  const pending = state?.invoices.filter((i) => i.status === "pending") ?? [];
  const done = state?.invoices.filter((i) => i.status !== "pending") ?? [];

  async function call(url: string, body: unknown, key: string) {
    setBusy(key);
    setToast(null);
    try {
      const r = await fetch(url, { method: "POST", body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "İstek başarısız oldu");
      await refreshChain();
      return j;
    } catch (e) {
      setToast({ ok: false, text: (e as Error).message });
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function runAuditor() {
    const j = await call("/api/auditor", {}, "auditor");
    if (j) setToast({ ok: true, text: j.reviewed ? `Yapay zekâ denetçisi ${j.reviewed} faturayı inceledi.` : "İncelenecek yeni fatura yok." });
  }

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Fatura denetimi</span>
          <h1 style={{ fontSize: 30 }}>Buradan geçmeyen hiçbir fatura ödenmez</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>
            Yapay zekâ denetçisi her faturayı piyasa fiyatlarıyla karşılaştırır ve gerekirse durdurur. Durdurulan bir fatura için her zamanki 3'te 2 değil,
            tüm yetkililerin onayı gerekir. Tek bir ret ödemeyi tamamen durdurur. Bu demoda üç yetkilinin rolünü sen oynayabilirsin.
          </p>
        </div>
        <button className="btn" onClick={runAuditor} disabled={busy !== null}>
          {busy === "auditor" ? "Denetçi okuyor…" : "Denetimi çalıştır"}
        </button>
      </div>

      <div className="c-grid" style={{ marginTop: 0 }}>
        <div className="grid">
          {pending.length === 0 && state && <div className="card pad note">Bekleyen fatura yok. Denetçiyi iş başında görmek için sağdan bir fatura gönder.</div>}
          {!state && <div className="card pad note">Kayıtlar okunuyor…</div>}
          {pending.map((inv) => {
            const c = state!.campaigns.find((x) => x.id === inv.campaign)!;
            return <InvoiceCard key={inv.pda} inv={inv} c={c} busy={busy} onSign={async (signer, action) => {
              const j = await call("/api/sign", { invoice: inv.pda, signer, action }, inv.pda + signer + action);
              if (j) setStamp({ kind: action === "veto" ? "veto" : j.paid ? "paid" : "approved", amount: usd(inv.amount), line: inv.description, sig: j.sig });
            }} />;
          })}

          <button className="btn ghost" onClick={() => setShowDone(!showDone)} style={{ justifySelf: "start" }}>
            Karara bağlanan faturaları {showDone ? "gizle" : "göster"} ({done.length})
          </button>
          {showDone && (
            <div className="card pad">
              {done.map((inv) => (
                <div className="li" key={inv.pda}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>{inv.description}</b>
                    <div className="note">{campaignName(inv.campaign)} · {usd(inv.amount)} · denetim riski {inv.aiScore}/100 · {ago(inv.time)}</div>
                    {inv.audited && (
                      <details className="audit-more">
                        <summary>Denetim raporu</summary>
                        <AuditReport inv={inv} compact />
                      </details>
                    )}
                  </div>
                  <StatusChip inv={inv} />
                </div>
              ))}
            </div>
          )}
        </div>
        <SubmitInvoice busy={busy} onSubmit={async (b) => {
          const j = await call("/api/invoice", b, "submit");
          if (j) setToast({ ok: !j.note?.hold, text: j.note ? `Gönderildi. Denetçi: ${j.note.verdict} (risk ${j.note.score}/100)` : "Gönderildi.", sig: j.note?.tx ?? j.sig });
        }} />
      </div>

      <Stamp data={stamp} onDone={clearStamp} />
      {toast && (
        <div className="card toast" role="status">
          {toast.text} {toast.sig && <TxLink sig={toast.sig} />}
          <button className="btn ghost sm" style={{ marginLeft: 8 }} onClick={() => setToast(null)}>Kapat</button>
        </div>
      )}
    </>
  );
}

function InvoiceCard({ inv, c, busy, onSign }: {
  inv: InvoiceView; c: CampaignView; busy: string | null;
  onSign: (signer: number, action: "approve" | "veto") => void;
}) {
  const need = requiredApprovals(c, inv);
  const sup = supplierByKey(inv.payee);
  return (
    <div className="card inv">
      <div className="row between wrap">
        <div>
          <div className="note">{campaignName(inv.campaign)} · fatura #{inv.index + 1}{inv.meta?.invoiceNo ? ` · no ${inv.meta.invoiceNo}` : ""} · {ago(inv.time)}</div>
          <h3 style={{ fontSize: 18, marginTop: 4 }}>{inv.description}</h3>
          <div className="note">
            Toplam <b style={{ color: "var(--text)" }}>{usd(inv.amount)}</b> · {sup?.name ?? inv.meta?.supplierName ?? "Kayıtsız tedarikçi"}
            {inv.meta?.vkn ? ` (VKN ${inv.meta.vkn})` : ""} · belge parmak izi <span className="mono">{inv.hash.slice(0, 10)}…</span>
          </div>
        </div>
        <StatusChip inv={inv} required={need} />
      </div>

      <AuditReport inv={inv} />
      {inv.audited && (
        <div className="note">{inv.aiHeld ? `${need} yetkilinin hepsinin onayı gerekiyor.` : `${c.signers.length} yetkiliden ${need} onay gerekiyor.`}</div>
      )}

      <div className="signers">
        {c.signers.map((s, i) => {
          const ok = inv.approvals.includes(i);
          return (
            <div className={`signer ${ok ? "done" : ""}`} key={s}>
              <div><b>{SIGNER_ROLES[i]}</b></div>
              {ok ? (
                <span className="chip ok" style={{ justifySelf: "start" }}>Onayladı</span>
              ) : (
                <div className="row">
                  <button className="btn ok sm" disabled={busy !== null} onClick={() => onSign(i, "approve")}>Onayla</button>
                  <button className="btn danger sm" disabled={busy !== null} onClick={() => onSign(i, "veto")}>Reddet</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const today = () => new Date().toISOString().slice(0, 10);
const newNo = (prefix: string) => `${prefix}-2026-${Math.floor(1000 + Math.random() * 9000)}`;

type Form = { campaign: number; qty: number; item: string; unitTl: number; supplier: number; supplierName: string; vkn: string; invoiceNo: string; date: string };

function SubmitInvoice({ busy, onSubmit }: { busy: string | null; onSubmit: (b: object) => void }) {
  const { state } = useChain();
  const [f, setF] = useState<Form>({ campaign: 1, qty: 60, item: "Hijyen kiti", unitTl: 900, supplier: 0, supplierName: "", vkn: "", invoiceNo: "KT-2026-1001", date: "" });
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const unit = fromTl(f.unitTl);
  // A number this supplier already used, for the "reused invoice number" scenario.
  const usedNo = state?.invoices.find((i) => i.meta?.vkn === SUPPLIERS[0].vkn && i.meta.invoiceNo)?.meta?.invoiceNo;

  const SCENARIOS: { label: string; hint: string; form: () => Partial<Form>; off?: boolean }[] = [
    { label: "✓ Makul fatura", hint: "Kayıtlı tedarikçi, piyasa fiyatı", form: () => ({ supplier: 0, item: "Hijyen kiti", qty: 60, unitTl: 900, invoiceNo: newNo("KT"), date: today() }) },
    { label: "Şişirilmiş fiyat", hint: "Hijyen kiti piyasanın 1,5 katı", form: () => ({ supplier: 0, item: "Hijyen kiti", qty: 60, unitTl: 1900, invoiceNo: newNo("KT"), date: today() }) },
    { label: "Sahte tedarikçi", hint: "Kayıtsız firma, geçersiz VKN", form: () => ({ supplier: -1, supplierName: "Hızlı Tedarik Ltd.", vkn: "7345210980", item: "Battaniye", qty: 80, unitTl: 700, invoiceNo: newNo("HT"), date: today() }) },
    { label: "Aynı fatura no", hint: "Daha önce ödenmeye gönderilmiş numara", form: () => ({ supplier: 0, item: "Hijyen kiti", qty: 40, unitTl: 900, invoiceNo: usedNo ?? "", date: today() }), off: !usedNo },
    { label: "Uyumsuz tedarikçi", hint: "Tekstil firması yemek faturası kesiyor", form: () => ({ supplier: 0, item: "Sıcak yemek", qty: 300, unitTl: 225, invoiceNo: newNo("KT"), date: today() }) },
  ];

  const reg = f.supplier >= 0 ? SUPPLIERS[f.supplier] : null;
  const vkn = reg ? reg.vkn : f.vkn;
  const vknOk = validVkn(vkn);
  return (
    <aside className="card pad grid" style={{ gap: 12, position: "sticky", top: 90 }}>
      <h3 style={{ fontSize: 18 }}>Tedarikçi faturası gönder</h3>
      <div className="note">Kampanya düzenleyicisi olarak gönderiyorsun. Denetçi faturayı kayda geçtiği anda 8 ayrı kontrolden geçirir.</div>
      <div className="grid" style={{ gap: 6 }}>
        <span className="note">Hazır senaryolar</span>
        <div className="scenarios">
          {SCENARIOS.map((s) => (
            <button key={s.label} title={s.off ? "Önce bir makul fatura gönder" : s.hint} disabled={s.off || busy !== null} onClick={() => set(s.form())}>{s.label}</button>
          ))}
        </div>
      </div>
      <label className="grid" style={{ gap: 6 }}>
        <span className="note">Kampanya</span>
        <select className="input" value={f.campaign} onChange={(e) => set({ campaign: Number(e.target.value) })}>
          {CAMPAIGNS.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
        </select>
      </label>
      <label className="grid" style={{ gap: 6 }}>
        <span className="note">Tedarikçi</span>
        <select className="input" value={f.supplier} onChange={(e) => set({ supplier: Number(e.target.value) })}>
          {SUPPLIERS.map((s, i) => <option key={s.key} value={i}>{s.name} (kayıtlı)</option>)}
          <option value={-1}>Kayıtsız tedarikçi…</option>
        </select>
      </label>
      {!reg && (
        <div className="row">
          <label className="grid" style={{ gap: 6, flex: 2 }}><span className="note">Firma adı</span>
            <input className="input" value={f.supplierName} onChange={(e) => set({ supplierName: e.target.value })} /></label>
          <label className="grid" style={{ gap: 6, flex: 1.4 }}><span className="note">VKN {f.vkn && (vknOk ? "✓" : "✕")}</span>
            <input className="input mono" value={f.vkn} maxLength={10} onChange={(e) => set({ vkn: e.target.value.replace(/\D/g, "") })} /></label>
        </div>
      )}
      <div className="row">
        <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Fatura no</span>
          <input className="input mono" value={f.invoiceNo} onChange={(e) => set({ invoiceNo: e.target.value })} /></label>
        <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Tarih</span>
          <input className="input" type="date" value={f.date || today()} onChange={(e) => set({ date: e.target.value })} /></label>
      </div>
      <label className="grid" style={{ gap: 6 }}><span className="note">Kalem</span>
        <input className="input" value={f.item} onChange={(e) => set({ item: e.target.value })} /></label>
      <div className="row">
        <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Adet</span>
          <input className="input" type="number" value={f.qty} min={1} onChange={(e) => set({ qty: Number(e.target.value) })} /></label>
        <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Birim fiyat (₺)</span>
          <input className="input" type="number" value={f.unitTl} min={1} step={1} onChange={(e) => set({ unitTl: Number(e.target.value) })} /></label>
      </div>
      <div className="row between"><span className="note">Toplam</span><b>{usd(f.qty * unit)}</b></div>
      <button className="btn" disabled={busy !== null} onClick={() => onSubmit({
        campaign: f.campaign, qty: f.qty, item: f.item, unit, supplier: f.supplier,
        supplierName: reg ? reg.name : f.supplierName, vkn, invoiceNo: f.invoiceNo, date: f.date || today(),
      })}>
        {busy === "submit" ? "Gönderiliyor ve denetleniyor…" : "Faturayı gönder"}
      </button>
    </aside>
  );
}
