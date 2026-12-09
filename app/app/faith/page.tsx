"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CAMPAIGNS, CATEGORIES, SUNSET_PHOTO } from "@/lib/catalog";
import { fromTl, toTl, usd } from "@/lib/chain";
import { useChain } from "@/lib/useChain";
import { useDonor } from "@/lib/useDonor";
import { TRADITIONS, type Tradition } from "@/lib/faith";
import { useLang } from "@/lib/lang";
import { TxLink } from "@/components/Bits";
import { FaithEmblem, FaithSymbol } from "@/components/FaithIcons";

import ZakatPage from "../zakat/page";

const SAVE = "whitedon-faith";

export default function Faith() {
  const lang = useLang();
  const [key, setKey] = useState<string>("islam");
  useEffect(() => {
    const s = localStorage.getItem(SAVE);
    if (s && TRADITIONS.some((t) => t.key === s)) setKey(s);
  }, []);
  const pick = (k: string) => {
    setKey(k);
    localStorage.setItem(SAVE, k);
  };
  const t = TRADITIONS.find((x) => x.key === key)!;

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Zekât ve inançla bağış</span>
          <h1 style={{ fontSize: 30 }}>İnancının gerektirdiği gibi ver, nereye gittiğini gör</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Geleneğini seç. Her bağış kendi türüyle etiketlenir; sen ve çevren paranın tam olarak nereye gittiğini görebilirsiniz.
            Bunlar genel rehberdir, dini hüküm değildir.
          </p>
        </div>
      </div>

      <section className="faith-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SUNSET_PHOTO} alt="" className="sunset-photo" />
        <div className="faith-picker" role="tablist" aria-label="Tradition">
          {TRADITIONS.map((x) => (
            <button key={x.key} role="tab" aria-selected={x.key === key} className={`faith-tab ${x.key === key ? "on" : ""}`} onClick={() => pick(x.key)}>
              <FaithSymbol k={x.key} />
              <span>
                <b>{x.faith[lang]}</b>
                <span className="faith-sub">{x.practice[lang]}{x.rate ? ` · ${Math.round(x.rate * 1000) / 10}%` : lang === "tr" ? " · gönüllü" : " · voluntary"}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="faith-about" key={t.key}>
          <span className="faith-ring">
            <svg viewBox="0 0 120 120" className="faith-ring-frame" aria-hidden>
              <defs>
                <linearGradient id="ringGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbe3b8" /><stop offset="1" stopColor="#c2743a" /></linearGradient>
              </defs>
              <circle cx="60" cy="60" r="52" fill="none" stroke="url(#ringGold)" strokeWidth="1.6" />
              <circle cx="60" cy="60" r="45" fill="none" stroke="url(#ringGold)" strokeWidth="0.8" strokeDasharray="2 5" />
              {[0, 90, 180, 270].map((d) => (
                <path key={d} d="M60 3l4 5-4 5-4-5Z" fill="url(#ringGold)" transform={`rotate(${d} 60 60)`} />
              ))}
            </svg>
            <FaithEmblem k={t.key} className="faith-emblem" />
          </span>
          <span className="faith-divider" aria-hidden />
          <div className="faith-text">
            <h2>{t.faith[lang]} <span>· {t.practice[lang]}</span></h2>
            <p>{t.about[lang]}</p>
          </div>
          <FaithEmblem k={t.key} className="faith-skyline" gold={false} />
        </div>
      </section>

      {t.key === "islam" ? (
        <div className="faith-embed">
          <ZakatPage />
        </div>
      ) : (
        <FaithGiving t={t} />
      )}
    </>
  );
}

function FaithGiving({ t }: { t: Tradition }) {
  const lang = useLang();
  const { state } = useChain();
  const { give: giveGift } = useDonor();
  const [incomeTl, setIncome] = useState(50000);
  const [freeTl, setFree] = useState(1000);
  const income = fromTl(incomeTl);
  const free = fromTl(freeTl);
  const [split, setSplit] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);

  const total = t.rate ? Math.round(income * t.rate * 100) / 100 : free;
  const picks = useMemo(() => {
    const first = t.suggested.map((c) => CAMPAIGNS.find((m) => m.category === c)).filter(Boolean) as typeof CAMPAIGNS;
    return first.slice(0, 3);
  }, [t]);
  const plan = useMemo(() => {
    if (picks.some((m) => split[m.id] !== undefined)) return picks.map((m) => ({ campaignId: m.id, amount: split[m.id] ?? 0 }));
    const each = Math.floor((total / picks.length) * 100) / 100;
    return picks.map((m, i) => ({ campaignId: m.id, amount: i === 0 ? Math.round((total - each * (picks.length - 1)) * 100) / 100 : each }));
  }, [picks, split, total]);
  const planTotal = Math.round(plan.reduce((s, a) => s + a.amount, 0) * 100) / 100;

  async function give() {
    setBusy(true);
    setResult(null);
    try {
      const sig = await giveGift(plan, t.kind);
      setResult({ ok: true, text: `${usd(planTotal)} ${t.practice.tr} olarak verildi. Kendi türüyle etiketlendi, Bağışlarım sayfasından takip edebilirsin.`, sig });
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="c-grid" style={{ marginTop: 20 }}>
      <div className="card pad grid" style={{ gap: 16 }}>
        {t.rate ? (
          <>
            <h2 style={{ fontSize: 19 }}>1. {lang === "tr" ? "Aylık gelirin" : "Your monthly income"}</h2>
            <label className="row between" style={{ gap: 16 }}>
              <span>{lang === "tr" ? "Gelir (₺)" : "Income (₺)"}</span>
              <input className="input" style={{ maxWidth: 200 }} type="number" min={0} step={1000} value={incomeTl} onChange={(e) => setIncome(Math.max(0, Number(e.target.value)))} />
            </label>
            <div className="cards" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b>{usd(income)}</b><span>{lang === "tr" ? "aylık gelir" : "monthly income"}</span></div>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b>{Math.round(t.rate * 1000) / 10}%</b><span>{t.practice[lang]}</span></div>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b style={{ color: "var(--brand)" }}>{usd(total, 2)}</b><span>{lang === "tr" ? "bu ay verilecek" : "to give this month"}</span></div>
            </div>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: 19 }}>1. {lang === "tr" ? "Gönlünden geçen miktar" : "Give what feels right"}</h2>
            <div className="amounts">
              {[250, 500, 1000, 2500].map((a) => (
                <button key={a} className={freeTl === a ? "on" : ""} onClick={() => { setFree(a); setSplit({}); }}>₺{a.toLocaleString("tr-TR")}</button>
              ))}
            </div>
            <input className="input" type="number" min={10} step={10} value={freeTl} onChange={(e) => { setFree(Math.max(10, Number(e.target.value))); setSplit({}); }} />
          </>
        )}
        <div className="verdict wait note">
          {lang === "tr"
            ? "Bu sayfa genel bir rehberdir, dini hüküm değildir. Kendi geleneğinizin önderlerine danışın."
            : "This page is a general guide, not a religious ruling. Please follow the guidance of your own tradition."}
        </div>
      </div>

      <aside className="card pad grid" style={{ gap: 14, position: "sticky", top: 90 }}>
        <h3 style={{ fontSize: 18 }}>2. {lang === "tr" ? "Kampanyalara dağıt" : "Choose where it goes"}</h3>
        {picks.map((m) => {
          const a = plan.find((p) => p.campaignId === m.id)!;
          const c = state?.campaigns.find((x) => x.id === m.id);
          return (
            <div key={m.id} className="grid" style={{ gap: 6 }}>
              <div className="row between">
                <Link href={`/campaign/${m.slug}`} className="x">{m.title}</Link>
                <span className="chip">{CATEGORIES[m.category].icon}</span>
              </div>
              <div className="row">
                <span className="note" style={{ flex: 1 }}>{usd(c?.raised ?? 0)} / {usd(m.goalUsd)}</span>
                <label className="amt" style={{ width: 120 }}>₺
                  <input type="number" min={0} step={50} value={toTl(a.amount)} onChange={(e) => setSplit({ ...Object.fromEntries(plan.map((p) => [p.campaignId, p.amount])), [m.id]: fromTl(Math.max(0, Number(e.target.value))) })} />
                </label>
              </div>
            </div>
          );
        })}
        <button className="btn" disabled={busy || planTotal <= 0} onClick={give}>
          {busy ? "Bağışın işleniyor…" : `${usd(planTotal)} ver · ${t.practice[lang]}`}
        </button>
        {result && <div className={`verdict ${result.ok ? "fair" : "hold"}`}>{result.text} {result.sig && <TxLink sig={result.sig} label="Makbuzu doğrula" />}</div>}
        <div className="note">Bağışın bu türle etiketlenir. Tek tıkla, kayıt olmadan. Demo: gerçek ödeme alınmaz.</div>
      </aside>
    </div>
  );
}
