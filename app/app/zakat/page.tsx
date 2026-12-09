"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { CAMPAIGNS, CATEGORIES } from "@/lib/catalog";
import { fromTl, toTl, usd } from "@/lib/chain";
import { useChain } from "@/lib/useChain";
import { KIND } from "@/lib/donate";
import { useDonor } from "@/lib/useDonor";
import { TxLink } from "@/components/Bits";

// Mirrors the on-chain rule in the program: zakat only to these categories.
const ELIGIBLE = [0, 5];
const GOLD_NISAB_G = 85;
const SILVER_NISAB_G = 595;

const FIELDS = [
  { key: "cash", label: "Nakit ve banka hesapları" },
  { key: "gold", label: "Altın ve gümüş (piyasa değeri)" },
  { key: "invest", label: "Yatırımlar, hisseler" },
  { key: "business", label: "Satış için ticari mal" },
  { key: "owed", label: "Alacakların (geri ödenmesi muhtemel)" },
] as const;

export default function Zakat() {
  const { state } = useChain();
  const { give } = useDonor();

  // Inputs are in TL; the calculation and the chain use test dollars.
  const [valsTl, setVals] = useState<Record<string, number>>({ cash: 450000, gold: 75000, invest: 125000, business: 0, owed: 0 });
  const [debtsTl, setDebts] = useState(50000);
  const [basis, setBasis] = useState<"gold" | "silver">("gold");
  const [priceTl, setPricePerGram] = useState(4250);
  const vals = Object.fromEntries(Object.entries(valsTl).map(([k, v]) => [k, fromTl(v)]));
  const debts = fromTl(debtsTl);
  const pricePerGram = fromTl(priceTl);
  const [hawl, setHawl] = useState(true);
  const [split, setSplit] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);

  const assets = Object.values(vals).reduce((a, b) => a + (b || 0), 0);
  const net = Math.max(0, assets - (debts || 0));
  const nisab = (basis === "gold" ? GOLD_NISAB_G : SILVER_NISAB_G) * (pricePerGram || 0);
  const due = hawl && net >= nisab && nisab > 0 ? Math.round(net * 0.025 * 100) / 100 : 0;

  const eligible = CAMPAIGNS.filter((m) => ELIGIBLE.includes(m.category));
  const plan = useMemo(() => {
    const custom = eligible.some((m) => split[m.id] !== undefined);
    if (custom) return eligible.map((m) => ({ campaignId: m.id, amount: split[m.id] ?? 0 }));
    const half = Math.floor((due / eligible.length) * 100) / 100;
    return eligible.map((m, i) => ({ campaignId: m.id, amount: i === 0 ? Math.round((due - half * (eligible.length - 1)) * 100) / 100 : half }));
  }, [due, split, eligible]);
  const planTotal = plan.reduce((s, a) => s + a.amount, 0);

  async function pay() {
    setBusy(true);
    setResult(null);
    try {
      const sig = await give(plan, KIND.zakat);
      setResult({ ok: true, text: `${usd(planTotal)} zekâtın zekât olarak kaydedildi ve genel bağışlardan ayrı tutuluyor.`, sig });
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Zekât</span>
          <h1 style={{ fontSize: 30 }}>Zekâtını hesapla, öde, nereye gittiğini gör</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 680 }}>
            Zekât kendi etiketiyle kaydedilir ve sistem onu yalnızca zekâta uygun kampanyalara ulaştırır:
            afetzedeler ve ihtiyaç sahibi öğrenciler. Diğer kampanyalar zekâtı kabul etmez.
          </p>
        </div>
      </div>

      <div className="c-grid" style={{ marginTop: 0 }}>
        <div className="card pad grid" style={{ gap: 16 }}>
          <h2 style={{ fontSize: 19 }}>1. Bir kameri yıldır elinde tuttuğun varlıklar (₺)</h2>
          {FIELDS.map((f) => (
            <label key={f.key} className="row between" style={{ gap: 16 }}>
              <span>{f.label}</span>
              <input className="input" style={{ maxWidth: 180 }} type="number" min={0} step={1000} value={valsTl[f.key]}
                onChange={(e) => setVals({ ...valsTl, [f.key]: Math.max(0, Number(e.target.value)) })} />
            </label>
          ))}
          <label className="row between" style={{ gap: 16 }}>
            <span>Vadesi gelmiş borçlar</span>
            <input className="input" style={{ maxWidth: 180 }} type="number" min={0} step={1000} value={debtsTl} onChange={(e) => setDebts(Math.max(0, Number(e.target.value)))} />
          </label>

          <h2 style={{ fontSize: 19, marginTop: 8 }}>2. Nisap sınırı</h2>
          <div className="row wrap">
            <div className="filter">
              <button className={basis === "gold" ? "on" : ""} onClick={() => setBasis("gold")}>Altın ({GOLD_NISAB_G} g)</button>
              <button className={basis === "silver" ? "on" : ""} onClick={() => setBasis("silver")}>Gümüş ({SILVER_NISAB_G} g)</button>
            </div>
            <label className="row" style={{ marginLeft: "auto" }}>
              <span className="note">Bugünkü {basis === "gold" ? "altın" : "gümüş"} gram fiyatı (₺)</span>
              <input className="input" style={{ maxWidth: 120 }} type="number" min={0} step={1} value={priceTl} onChange={(e) => setPricePerGram(Math.max(0, Number(e.target.value)))} />
            </label>
          </div>
          <label className="row"><input type="checkbox" checked={hawl} onChange={(e) => setHawl(e.target.checked)} /> Bu varlık bir kameri yıl boyunca nisabın üzerinde kaldı (havl)</label>

          <div className="cards" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <div className="card pad stat" style={{ boxShadow: "none" }}><b>{usd(net)}</b><span>zekâta tabi net varlık</span></div>
            <div className="card pad stat" style={{ boxShadow: "none" }}><b>{usd(nisab)}</b><span>nisap ({basis === "gold" ? "altın" : "gümüş"})</span></div>
            <div className="card pad stat" style={{ boxShadow: "none", background: "color-mix(in srgb, var(--brand) 10%, var(--surface))" }}><b style={{ color: "var(--brand)" }}>{usd(due, 2)}</b><span>ödenecek zekât (%2,5)</span></div>
          </div>
          {!hawl && <div className="note">Zekât, varlık bir kameri yıl elde tutulduktan sonra farz olur.</div>}
          {hawl && net < nisab && <div className="note">Net varlığın nisabın altında, zekât düşmüyor. Yine de istediğin kampanyaya genel bağış yapabilirsin.</div>}
          <div className="verdict wait note">
            Bu hesaplayıcı basitleştirilmiş bir rehberdir, dini hüküm değildir. Mezhepler arasında farklar vardır (altın veya gümüş nisabı, ziynet eşyası, borçlar gibi). Kendi durumun için bir din âlimine danış.
          </div>
        </div>

        <aside className="card pad grid" style={{ gap: 14, position: "sticky", top: 90 }}>
          <h3 style={{ fontSize: 18 }}>3. Uygun kampanyalara öde</h3>
          {eligible.map((m) => {
            const c = state?.campaigns.find((x) => x.id === m.id);
            const a = plan.find((p) => p.campaignId === m.id)!;
            return (
              <div key={m.id} className="grid" style={{ gap: 6 }}>
                <div className="row between">
                  <Link href={`/campaign/${m.slug}`} className="x">{m.title}</Link>
                  <span className="chip">{CATEGORIES[m.category].icon}</span>
                </div>
                <div className="row">
                  <span className="note" style={{ flex: 1 }}>Şimdiye kadar {usd(c?.zakatRaised ?? 0)} zekât</span>
                  <label className="amt" style={{ width: 120 }}>₺
                    <input type="number" min={0} step={50} value={toTl(a.amount)} onChange={(e) => setSplit({ ...Object.fromEntries(plan.map((p) => [p.campaignId, p.amount])), [m.id]: fromTl(Math.max(0, Number(e.target.value))) })} />
                  </label>
                </div>
              </div>
            );
          })}
          <button className="btn" disabled={busy || planTotal <= 0} onClick={pay}>
            {busy ? "Zekâtın işleniyor…" : `${usd(planTotal)} zekât öde`}
          </button>
          {result && <div className={`verdict ${result.ok ? "fair" : "hold"}`}>{result.text} {result.sig && <TxLink sig={result.sig} label="Makbuzu doğrula" />}</div>}
          <div className="note">Cami, kütüphane, hayvan ve ağaç kampanyaları genel bağış (sadaka) kabul eder ama zekât kabul etmez. Sistem bunu otomatik uygular.</div>
        </aside>
      </div>
    </>
  );
}
