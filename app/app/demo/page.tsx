"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { refreshChain } from "@/lib/useChain";
import { TxLink } from "@/components/Bits";
import { BadgeIcon } from "@/components/BadgeIcons";
import { SignerIcon } from "@/components/SignerIcons";
import Stamp, { type StampData } from "@/components/Stamp";

const STEPS = [
  { key: "campaign", title: "Afet olur", who: "Kampanya asistanı", body: "Düzenleyici tek bir cümle yazar. Asistan kampanyayı hazırlar ve üç yetkili ile yapay zekâ denetçisi bağlı olarak açar." },
  { key: "donate", title: "İnsanlar bağış yapar", who: "Bağışçılar", body: "Üç kişi bağış yapar. Her bağış, hiçbir kişinin tek başına açamadığı kilitli hesaba girer ve numaralı makbuz oluşur." },
  { key: "invoices", title: "Tedarikçiler fatura gönderir", who: "Düzenleyici", body: "Biri sıcak yemek için makul bir fatura, diğeri piyasanın çok üstünde fiyatlanmış çadır faturası." },
  { key: "audit", title: "Yapay zekâ denetler", who: "Yapay zekâ denetçisi", body: "Fiyatlar piyasa aralıklarıyla karşılaştırılır. Şüpheli fatura durdurulur: artık tüm yetkililerin onayı gerekir." },
  { key: "sign", title: "İnsanlar karar verir", who: "Yetkililer", body: "Tek bir ret çadırları durdurur. İki onay, yemek tedarikçisine aynı anda ödemeyi yapar." },
  { key: "impact", title: "Bağışçı sonucu görür", who: "Bağışçı", body: "Bağışçı parasının hangi yemeklere gittiğini, neyin durdurulduğunu görür ve devredilemez rozetini alır." },
] as const;

const SAVE_KEY = "whitedon-demo-progress";
type Result = { text: string; txs: string[]; link?: string } | { error: string };

const Gold = ({ id }: { id: string }) => (
  <defs>
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#fbe3b8" />
      <stop offset="0.5" stopColor="#eab06a" />
      <stop offset="1" stopColor="#c2743a" />
    </linearGradient>
  </defs>
);

/** Gold orb icon for each step. */
function StepIcon({ k }: { k: string }) {
  if (k === "donate") return <BadgeIcon cat={0} />;
  if (k === "invoices") return <SignerIcon i={1} size={58} />;
  if (k === "sign") return <SignerIcon i={2} size={58} />;
  if (k === "impact") return <BadgeIcon cat={5} />;
  const g = `st-${k}`;
  const f = `url(#${g})`;
  return (
    <svg viewBox="0 0 64 64" className="badge-icon" aria-hidden>
      <Gold id={g} />
      {k === "campaign" && (
        <g fill={f}>
          {/* spark + megaphone: one sentence becomes a campaign */}
          <path d="M10 28h8l22-12v32L18 36h-8a3 3 0 0 1-3-3v-2a3 3 0 0 1 3-3Z" />
          <path d="M18 38l4 14h6l-3-12Z" />
          <path d="M48 20l3-6M50 32h7M48 44l3 6" stroke={f} strokeWidth="3.2" strokeLinecap="round" />
        </g>
      )}
      {k === "audit" && (
        <g fill={f} fillRule="evenodd">
          {/* shield with an eye */}
          <path d="M32 5 9 13v15c0 14 9.8 26.4 23 31 13.2-4.6 23-17 23-31V13Z M32 23c-8 0-13 8-13 8s5 8 13 8 13-8 13-8-5-8-13-8Zm0 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
        </g>
      )}
    </svg>
  );
}

/** What each step looks like once it ran (amounts match lib/demo.ts). */
function StepVisual({ k, r }: { k: string; r: Exclude<Result, { error: string }> }) {
  if (k === "campaign") {
    const title = r.text.match(/"(.+?)"/)?.[1] ?? "Rize sel felaketi yardımı";
    return (
      <div className="dv dv-campaign">
        <span className="cine-badge urgent">● Acil</span>
        <b>📍 {title}</b>
        <span>Hedef ₺1.000.000 · 3 yetkili · yapay zekâ denetçisi bağlı</span>
        <div className="cine-bar"><i style={{ width: "4%" }} /></div>
      </div>
    );
  }
  if (k === "donate") {
    return (
      <div className="dv dv-flow">
        {["₺250.000", "₺125.000", "₺75.000"].map((a, i) => (
          <span key={a} className="dv-receipt" style={{ animationDelay: `${i * 0.25}s` }}>🧾 {a}<small>makbuz #{i + 1}</small></span>
        ))}
        <span className="dv-arrow" />
        <span className="dv-vault">🔒<b>₺450.000</b><small>kilitli hesapta</small></span>
      </div>
    );
  }
  if (k === "invoices") {
    return (
      <div className="dv dv-invoices">
        <div className="dv-inv"><b>300 × Sıcak yemek</b><span>tanesi ₺225 · ₺67.500</span></div>
        <div className="dv-inv warn"><b>40 × Aile çadırı</b><span>tanesi ₺16.000 · ₺640.000</span><em>piyasanın %45 üstünde</em></div>
      </div>
    );
  }
  if (k === "audit") {
    const held = r.text.match(/risk (\d+)\/100/)?.[1] ?? "70";
    return (
      <div className="dv dv-invoices">
        <div className="dv-inv ok"><b>Sıcak yemek</b><span className="dv-score">Risk 5/100</span><em>Makul · 3'te 2 onay</em></div>
        <div className="dv-inv bad"><b>Aile çadırı</b><span className="dv-score">Risk {held}/100</span><em>DURDURULDU · 3 onayın hepsi</em></div>
      </div>
    );
  }
  if (k === "sign") {
    return (
      <div className="dv dv-stamps">
        <span className="mini-stamp veto">REDDEDİLDİ<small>₺640.000 kilitli hesapta kaldı</small></span>
        <span className="mini-stamp paid">ÖDENDİ<small>₺67.500 yemek tedarikçisine</small></span>
      </div>
    );
  }
  return (
    <div className="dv dv-impact">
      <span className="borb small"><BadgeIcon cat={0} /></span>
      <div>
        <b>Yardım Eli rozeti verildi</b>
        <span>Devredilemez, bağışçının kendi makbuzuyla alındı</span>
        {r.link && <a className="btn gold sm" href={r.link} target="_blank" rel="noreferrer">Paranın nereye gittiğini gör ↗</a>}
      </div>
    </div>
  );
}

export default function Demo() {
  const [results, setResults] = useState<Record<string, Result>>({});
  const [running, setRunning] = useState<string | null>(null);
  const [auto, setAuto] = useState(false);
  const [stamp, setStamp] = useState<StampData>(null);
  const clearStamp = useCallback(() => setStamp(null), []);
  const stop = useRef(false);
  const [ready, setReady] = useState(false);

  // Keep progress when the presenter opens another page and comes back.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}");
      if (saved && typeof saved === "object") setResults(saved);
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) localStorage.setItem(SAVE_KEY, JSON.stringify(results));
  }, [results, ready]);

  // Keep the active step centred on the projector.
  useEffect(() => {
    if (!running) return;
    document.querySelector(".demo-step.running")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [running]);

  async function run(step: string) {
    setRunning(step);
    try {
      const r = await fetch("/api/demo", { method: "POST", body: JSON.stringify({ step }) });
      const j = await r.json();
      const res: Result = r.ok ? j : { error: j.error };
      setResults((m) => ({ ...m, [step]: res }));
      if (r.ok && step === "sign") setStamp({ kind: "veto", amount: "₺640.000", line: "40 × Aile çadırı (4 kişilik) @ ₺16.000", sig: j.txs?.[0] });
      refreshChain();
      return r.ok;
    } finally {
      setRunning(null);
    }
  }
  async function playAll() {
    setAuto(true);
    stop.current = false;
    for (const s of STEPS) {
      if (stop.current) break;
      if (results[s.key] && !("error" in results[s.key])) continue;
      const ok = await run(s.key);
      if (!ok) break;
      await new Promise((r) => setTimeout(r, s.key === "sign" ? 5000 : 3500));
    }
    setAuto(false);
  }
  async function reset() {
    stop.current = true;
    await fetch("/api/demo", { method: "POST", body: JSON.stringify({ step: "reset" }) });
    setResults({});
    localStorage.removeItem(SAVE_KEY);
    refreshChain();
  }
  const done = (k: string) => !!results[k] && !("error" in results[k]);
  const doneCount = STEPS.filter((s) => done(s.key)).length;
  const nextKey = STEPS.find((s) => !done(s.key))?.key;
  const current = STEPS.findIndex((s) => s.key === (running ?? nextKey));

  return (
    <>
      <Stamp data={stamp} onDone={clearStamp} />
      <section className="badge-stage demo-stage">
        <div className="demo-head">
          <div>
            <span className="eyebrow" style={{ color: "#f3c98a" }}>Demo modu · gerçek kayıtlarla</span>
            <h1>Bütün hikâye <em>altı</em> adımda</h1>
          </div>
          <div className="demo-controls">
            <button className="btn gold" onClick={playAll} disabled={running !== null || auto || doneCount === STEPS.length}>
              {auto ? "Oynatılıyor…" : doneCount ? "▶ Devam et" : "▶ Hepsini oynat"}
            </button>
            <button className="btn outline" onClick={reset} disabled={running !== null}>Sıfırla</button>
          </div>
        </div>
        <div className="demo-progress">
          <span className="demo-count">
            {doneCount === STEPS.length ? "Tamamlandı" : <>Adım <b>{Math.max(1, current + 1)}</b> / 6</>}
          </span>
          <div className="demo-bar"><i style={{ width: `${(doneCount / STEPS.length) * 100}%` }} /></div>
          <div className="demo-dots">
            {STEPS.map((s, i) => (
              <span key={s.key} className={done(s.key) ? "on" : i === current ? "cur" : ""} title={s.title} />
            ))}
          </div>
        </div>

        <ol className="demo-line">
          {STEPS.map((s, i) => {
            const r = results[s.key];
            const state = done(s.key) ? "done" : running === s.key ? "running" : s.key === nextKey ? "next" : "todo";
            return (
              <li key={s.key} className={`demo-step ${state}`}>
                <span className="demo-orb">
                  <StepIcon k={s.key} />
                  <span className="demo-num">{done(s.key) ? "✓" : i + 1}</span>
                </span>
                <div className="demo-body">
                  <div className="row between wrap" style={{ gap: 12 }}>
                    <div>
                      <span className="demo-who">{s.who}</span>
                      <h2>{s.title}</h2>
                    </div>
                    {!done(s.key) && (
                      <button className="btn gold sm" disabled={running !== null || auto || s.key !== nextKey} onClick={() => run(s.key)}>
                        {running === s.key ? "Kaydediliyor…" : "Adımı çalıştır →"}
                      </button>
                    )}
                  </div>
                  <p>{s.body}</p>
                  {running === s.key && <div className="demo-sending"><span /><span /><span /> Herkese açık kayda yazılıyor</div>}
                  {r && ("error" in r ? (
                    <div className="verdict hold">{r.error}</div>
                  ) : (
                    <>
                      <StepVisual k={s.key} r={r} />
                      <div className="demo-proof">
                        <span>{r.text}</span>
                        <span className="row wrap" style={{ gap: 12 }}>
                          {r.txs.map((t, k) => <TxLink key={t} sig={t} label={r.txs.length > 1 ? `Doğrula ${k + 1}` : "Doğrula"} />)}
                          {r.link && <a className="x" href={r.link} target="_blank" rel="noreferrer">Sayfayı aç ↗</a>}
                        </span>
                      </div>
                    </>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
