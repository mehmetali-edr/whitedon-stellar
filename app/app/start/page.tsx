"use client";
import { useState } from "react";
import Link from "next/link";
import { CATEGORIES, CATEGORY_PHOTO, type CampaignMeta } from "@/lib/catalog";
import { fromTl, toTl, usd } from "@/lib/chain";
import { refreshChain } from "@/lib/useChain";
import { TxLink } from "@/components/Bits";
import { useLang } from "@/lib/lang";

type Draft = {
  title: string; category: number; urgent: boolean; goalUsd: number; location: string; org: string; blurb: string;
  lines: { item: string; qty: number; unit: number }[]; mode: "claude" | "gemini" | "rules";
};

const EXAMPLES = {
  en: [
    "Flash floods hit Rize tonight, 80 families need tents, blankets and hot meals",
    "Our village school in Van needs a library for 150 kids",
    "Plant 3,000 saplings on the burned hills of Antalya this spring",
  ],
  tr: [
    "Rize'de bu gece sel oldu, 80 aileye çadır, battaniye ve sıcak yemek lazım",
    "Van'daki köy okulumuza 150 çocuk için kütüphane gerekiyor",
    "Antalya'da yanan tepelere bu bahar 3.000 fidan dikelim",
  ],
};

export default function Start() {
  const lang = useLang();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<"draft" | "open" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [opened, setOpened] = useState<{ meta: CampaignMeta; sig: string } | null>(null);

  async function call(body: object) {
    const r = await fetch("/api/campaign-agent", { method: "POST", body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j;
  }
  async function makeDraft(t = text) {
    setText(t);
    setBusy("draft");
    setErr(null);
    setOpened(null);
    try {
      setDraft(await call({ action: "draft", text: t, lang }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function open() {
    if (!draft) return;
    setBusy("open");
    setErr(null);
    try {
      const j = await call({ action: "open", draft });
      setOpened(j);
      await refreshChain();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const set = (patch: Partial<Draft>) => draft && setDraft({ ...draft, ...patch });
  const setLine = (i: number, patch: Partial<Draft["lines"][number]>) => {
    if (!draft) return;
    const lines = draft.lines.map((l, k) => (k === i ? { ...l, ...patch } : l));
    setDraft({ ...draft, lines, goalUsd: Math.ceil(lines.reduce((s, l) => s + l.qty * l.unit, 0) / 100) * 100 });
  };

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Kampanya asistanı</span>
          <h1 style={{ fontSize: 30 }}>Tek cümleyle kampanya başlat</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>
            İhtiyacı anlat. Asistan başlığı, alanı, hedefi ve fiyatlı bir bütçeyi hazırlar. Her alanı sen kontrol edersin, sonra kampanya üç yetkili ve yapay zekâ denetçisiyle birlikte açılır.
          </p>
        </div>
      </div>

      <div className="card pad grid" style={{ gap: 12 }}>
        <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={lang === "tr" ? "ör. Rize'de bu gece sel oldu, 80 aileye çadır ve sıcak yemek lazım" : "e.g. Flash floods hit Rize tonight, 80 families need tents and hot meals"} />
        <div className="row wrap between">
          <div className="filter">
            {EXAMPLES[lang].map((e) => <button key={e} onClick={() => makeDraft(e)} disabled={busy !== null}>{e.slice(0, 42)}…</button>)}
          </div>
          <button className="btn" disabled={!text.trim() || busy !== null} onClick={() => makeDraft()}>
            {busy === "draft" ? "Hazırlanıyor…" : "Taslak hazırla"}
          </button>
        </div>
      </div>

      {err && <div className="verdict hold" style={{ marginTop: 16 }}>{err}</div>}

      {draft && (
        <div className="c-grid">
          <div className="card pad grid" style={{ gap: 14 }}>
            <div className="row between"><h2 style={{ fontSize: 19 }}>Taslağı kontrol et</h2></div>
            <label className="grid" style={{ gap: 6 }}><span className="note">Başlık</span><input className="input" maxLength={64} value={draft.title} onChange={(e) => set({ title: e.target.value })} /></label>
            <div className="row wrap">
              <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Alan</span>
                <select className="input" value={draft.category} onChange={(e) => set({ category: Number(e.target.value) })}>
                  {CATEGORIES.map((c, i) => <option key={c.key} value={i}>{c.icon} {c.label}</option>)}
                </select>
              </label>
              <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Konum</span><input className="input" value={draft.location} onChange={(e) => set({ location: e.target.value })} /></label>
            </div>
            <label className="grid" style={{ gap: 6 }}><span className="note">Düzenleyen</span><input className="input" value={draft.org} onChange={(e) => set({ org: e.target.value })} /></label>
            <label className="grid" style={{ gap: 6 }}><span className="note">Hikâye</span><textarea className="input" rows={2} value={draft.blurb} onChange={(e) => set({ blurb: e.target.value })} /></label>
            <label className="row"><input type="checkbox" checked={draft.urgent} onChange={(e) => set({ urgent: e.target.checked })} /> Acil (en üstte gösterilir)</label>
            <div>
              <span className="note">Bütçe kalemleri: kalem, adet, birim fiyat ₺ (denetçi gelecek faturaları bu fiyatlarla karşılaştırır)</span>
              {draft.lines.map((l, i) => (
                <div className="row" key={i} style={{ marginTop: 8 }}>
                  <input className="input" style={{ flex: 3 }} value={l.item} onChange={(e) => setLine(i, { item: e.target.value })} />
                  <input className="input" style={{ flex: 1 }} type="number" value={l.qty} onChange={(e) => setLine(i, { qty: Math.max(1, Number(e.target.value)) })} />
                  <input className="input" style={{ flex: 1 }} type="number" step={1} value={toTl(l.unit)} onChange={(e) => setLine(i, { unit: fromTl(Math.max(1, Number(e.target.value))) })} />
                </div>
              ))}
            </div>
          </div>
          <aside className="card ccard" style={{ position: "sticky", top: 90 }}>
            <div className="ph">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CATEGORY_PHOTO[draft.category]} alt="" />
              <div className="chips">
                {draft.urgent && <span className="chip urgent">Acil</span>}
                <span className="chip">{CATEGORIES[draft.category].icon} {CATEGORIES[draft.category].label}</span>
              </div>
            </div>
            <div className="body">
              <h3>{draft.title}</h3>
              <div className="note">{draft.location} · {draft.org}</div>
              <div className="row between"><span className="note">Hedef</span><b>{usd(draft.goalUsd)}</b></div>
              <div className="note">Yetkililer: saha koordinatörü, bağımsız mali müşavir, mahalle temsilcisi (3'te 2 onay). Yapay zekâ denetçisi bağlı.</div>
              {opened ? (
                <div className="verdict fair">
                  Kampanya #{opened.meta.id} yayında. <TxLink sig={opened.sig} />{" "}
                  <Link className="x" href={`/campaign/${opened.meta.slug}`}>Sayfayı aç</Link>
                </div>
              ) : (
                <button className="btn" disabled={busy !== null} onClick={open}>{busy === "open" ? "Kampanya açılıyor…" : "Kampanyayı aç"}</button>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
