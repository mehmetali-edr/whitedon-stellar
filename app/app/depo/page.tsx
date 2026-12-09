"use client";
import { useState } from "react";
import { metaById } from "@/lib/catalog";
import { itemTr, type PublicShipment } from "@/lib/inkindTypes";
import { inkindAction, useInkind } from "@/lib/useInkind";
import { ShipmentCard } from "@/components/Inkind";

type Alt = { campaign: number; title: string; city: string; left: number };

export default function Depo() {
  const data = useInkind();
  const [code, setCode] = useState("");
  const [qty, setQty] = useState<number | "">("");
  const [cond, setCond] = useState<"ok" | "damaged">("ok");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [alts, setAlts] = useState<Alt[]>([]);
  const [done, setDone] = useState<string | null>(null);

  const found = data?.shipments.find((s) => s.code === code.trim().toUpperCase());
  const incoming = data?.shipments.filter((s) => s.status !== "received") ?? [];
  const recent = data?.shipments.filter((s) => s.status === "received").slice(0, 6) ?? [];
  const last = data?.shipments.find((s) => s.code === done);

  function choose(s: PublicShipment) {
    setCode(s.code);
    setQty(s.qty);
    setErr(null);
  }

  async function receive() {
    setBusy(true);
    setErr(null);
    try {
      const j = await inkindAction<{ shipment: PublicShipment; alts: Alt[] }>({ action: "receive", code, qty: Number(qty), condition: cond });
      setDone(j.shipment.code);
      setAlts(j.alts);
      setCode("");
      setQty("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function redirect(to: number) {
    if (!done) return;
    setBusy(true);
    try {
      await inkindAction({ action: "redirect", code: done, to });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Kuruluşlar · Depo</span>
          <h1 style={{ fontSize: 30 }}>Gelen koliyi kayda geçir</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>
            Kolinin üstündeki kargo kodunu gir, gelen adedi ve durumu onayla. Teslim kaydı herkese açık deftere yazılır ve bağışçıya
            anında haber gider. İhtiyacı aşan kısım denetçi tarafından işaretlenir.
          </p>
        </div>
      </div>

      <div className="c-grid">
        <div className="grid" style={{ gap: 16 }}>
          <div className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>Teslim al</h2>
            <input className="input mono" placeholder="Kargo kodu, örn. WD-7K2QP" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); const s = data?.shipments.find((x) => x.code === e.target.value.trim().toUpperCase()); if (s) setQty(s.qty); }} />
            {code && !found && <div className="note">Bu kodla bir gönderi bulunamadı.</div>}
            {found && (
              <div className="note">
                {metaById(found.campaign)?.title}: <b>{found.qty} × {itemTr(found.item)}</b> söz verilmiş{found.status === "received" ? ", zaten teslim alındı." : "."}
              </div>
            )}
            <div className="row wrap" style={{ gap: 10 }}>
              <label className="grid" style={{ gap: 4 }}>
                <span className="note">Gelen adet</span>
                <input className="input" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value === "" ? "" : Math.max(0, Math.floor(Number(e.target.value))))} />
              </label>
              <label className="grid" style={{ gap: 4 }}>
                <span className="note">Durum</span>
                <select className="input" value={cond} onChange={(e) => setCond(e.target.value as "ok" | "damaged")}>
                  <option value="ok">Sağlam</option>
                  <option value="damaged">Hasarlı</option>
                </select>
              </label>
            </div>
            <button className="btn" style={{ justifySelf: "start" }} disabled={busy || !found || found.status === "received" || qty === ""} onClick={receive}>
              {busy ? "Kaydediliyor…" : "Teslim aldım, kayda geçir"}
            </button>
            {err && <div className="verdict hold">{err}</div>}
          </div>

          {last && (
            <>
              <ShipmentCard s={last} depot />
              {(last.surplus ?? 0) > 0 && !last.redirect && (
                <div className="card pad grid" style={{ gap: 10 }}>
                  <div className="verdict hold" style={{ fontSize: 13.5 }}>
                    <b>🛡 Denetçi:</b> {last.surplus} adet {itemTr(last.item).toLocaleLowerCase("tr")} bu kampanyanın ihtiyacını aşıyor. Depoda beklemesin, ihtiyacı olan yere gitsin.
                  </div>
                  {alts.length === 0 && <div className="note">Şu an bu eşyaya ihtiyacı olan başka kampanya yok; fazla depoda bekleyecek.</div>}
                  {alts.slice(0, 3).map((a) => (
                    <div className="li" key={a.campaign}>
                      <span>{a.title.includes(a.city) ? a.title : `${a.title} (${a.city})`} · {a.left} adet bekliyor</span>
                      <button className="btn sm" disabled={busy} onClick={() => redirect(a.campaign)}>Fazlayı yönlendir</button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <aside className="stack" style={{ position: "sticky", top: 90 }}>
          <div className="card pad">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Beklenen koliler</h3>
            {incoming.length === 0 && <div className="note">Yolda koli yok.</div>}
            {incoming.map((s) => (
              <div className="li" key={s.code}>
                <div style={{ minWidth: 0 }}>
                  <b className="mono">{s.code}</b>
                  <div className="note">{s.qty} × {itemTr(s.item)} · {metaById(s.campaign)?.location.split(",")[0]} · {s.status === "shipped" ? "kargoda" : "söz verildi"}</div>
                </div>
                <button className="btn ghost sm" onClick={() => choose(s)}>Seç</button>
              </div>
            ))}
          </div>
          {recent.length > 0 && (
            <div className="card pad">
              <h3 style={{ fontSize: 16, marginBottom: 6 }}>Son teslimler</h3>
              {recent.map((s) => (
                <div className="li" key={s.code}>
                  <span className="mono">{s.code}</span>
                  <span className="note">{s.receivedQty} × {itemTr(s.item)}{s.surplus ? ` · ${s.surplus} fazla` : ""}</span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
