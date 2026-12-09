"use client";
// Zakat wallet on Stellar: own wallet → mock-gold balance vs nisab (Reflector price) →
// hawl ring (fast mode) → 2.5% → suggested split → niyyah → one signature → on-chain receipt.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CAMPAIGNS, CATEGORIES, zakatEligible } from "@/lib/catalog";
import {
  MADHHABS, NISAB_GOLD_G, SCFG, USDC, ZAKAT_ID, a, expert, toUnits,
  type Madhhab, type SplitIn,
} from "@/lib/stellar";
import { addDemoTrustlines, invoke, useStellarWallet } from "@/lib/useStellarWallet";
import type { GoldPrice, WalletView } from "@/lib/stellarServer";
import { useCampaigns } from "@/lib/useCampaigns";

const $ = (n: number, d = 2) => "$" + n.toLocaleString("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d });

export default function ZakatWallet() {
  const { address, connect, disconnect } = useStellarWallet();
  const cs = useCampaigns();
  // zakat goes straight into the campaign's Trustless Work escrow; org account only until it exists
  const escrowFor = (id: number) => cs?.campaigns.find((c) => c.id === id)?.contractId ?? SCFG.accounts.org;
  const [price, setPrice] = useState<GoldPrice | null>(null);
  const [w, setW] = useState<WalletView | null>(null);
  const [now, setNow] = useState(() => Date.now() / 1000);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; tx?: string } | null>(null);
  const [madhhab, setMadhhab] = useState<Madhhab>(0);
  const [outside, setOutside] = useState(0);
  const [debts, setDebts] = useState(0);
  const [niyyah, setNiyyah] = useState(false);
  const [custom, setCustom] = useState<Record<number, number> | null>(null);
  const [sadaqah, setSadaqah] = useState<{ id: number; amount: number }>({ id: 3, amount: 0 });

  const load = useCallback(async () => {
    const r = await fetch("/api/stellar/wallet?address=" + (address ?? ""), { cache: "no-store" });
    const j = await r.json();
    if (j.price) setPrice(j.price);
    setW(j.wallet ?? null);
    if (j.wallet?.hawl) setMadhhab(j.wallet.hawl.madhhab);
  }, [address]);
  useEffect(() => {
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(t);
  }, []);

  // ---- the estimate (this wallet only, plus what the user declares)
  const gram = price?.usdPerGram ?? 0;
  const goldG = w?.txau ?? 0;
  const cash = w?.usdc ?? 0;
  const net = Math.max(0, goldG * gram + cash + outside - debts);
  const nisab = NISAB_GOLD_G * gram;
  const above = nisab > 0 && net >= nisab;
  const hawl = w?.hawl?.start ? w.hawl : null;
  const total = w?.hawlSecs ?? SCFG.hawlSecs;
  const left = hawl ? Math.max(0, hawl.start + total - now) : null;
  const complete = left === 0;
  const due = complete && above ? Math.floor(net * 0.025 * 100) / 100 : 0;
  const fast = total < 86400;

  // ---- suggested split: urgent zakat-eligible campaigns get more (a rule, explained on screen)
  const eligible = useMemo(() => CAMPAIGNS.filter(zakatEligible), []);
  const suggestion = useMemo(() => {
    const weights = eligible.map((m) => (m.urgent ? 3 : 2));
    const sum = weights.reduce((x, y) => x + y, 0) || 1;
    const out: Record<number, number> = {};
    let rest = due;
    eligible.forEach((m, i) => {
      const v = i === eligible.length - 1 ? Math.round(rest * 100) / 100 : Math.floor(((due * weights[i]) / sum) * 100) / 100;
      out[m.id] = v;
      rest -= v;
    });
    return out;
  }, [due, eligible]);
  const plan = custom ?? suggestion;
  const planZakat = Math.round(Object.values(plan).reduce((x, y) => x + (y || 0), 0) * 100) / 100;
  const short = Math.round((due - planZakat) * 100) / 100;

  async function run(label: string, f: () => Promise<{ hash: string } | void>, ok: string) {
    setBusy(label);
    setMsg(null);
    try {
      const r = await f();
      setMsg({ ok: true, text: ok, tx: r ? r.hash : undefined });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const fund = () =>
    run("fund", async () => {
      const call = () => fetch("/api/stellar/faucet", { method: "POST", body: JSON.stringify({ address }) }).then((r) => r.json());
      let r = await call();
      if (r.error) throw new Error(r.error);
      if (r.step === "trust") {
        await addDemoTrustlines();
        r = await call();
        if (r.error) throw new Error(r.error);
      }
      return r.txs?.[0] ? { hash: r.txs[0] } : undefined;
    }, "Cüzdanına test XLM, 100 g sahte altın (TXAU) ve 400 test USDC yüklendi.");

  const startHawl = () =>
    run("start", () => invoke(ZAKAT_ID, "start_hawl", [a.addr(address!), a.u32(madhhab), a.i128(toUnits(net)), a.i128(toUnits(nisab))]),
      "Havl zincirde başladı.");
  const changeMadhhab = (m: Madhhab) => {
    setMadhhab(m);
    if (w?.hawl) run("madhhab", () => invoke(ZAKAT_ID, "set_madhhab", [a.addr(address!), a.u32(m)]), "Mezhep tercihin kaydedildi.");
  };
  const checkpoint = () =>
    run("check", () => invoke(ZAKAT_ID, "checkpoint", [a.addr(address!), a.i128(toUnits(net)), a.i128(toUnits(nisab))]),
      net < nisab ? "Ara kontrol kaydedildi. Mezhebine göre havl durumu güncellendi." : "Ara kontrol: varlığın nisabın üzerinde, havl sürüyor.");
  const pay = () => {
    const splits: SplitIn[] = eligible.filter((m) => (plan[m.id] ?? 0) > 0).map((m) => ({ to: escrowFor(m.id), amount: plan[m.id], kind: 0 }));
    if (sadaqah.amount > 0) splits.push({ to: escrowFor(sadaqah.id), amount: sadaqah.amount, kind: 1 });
    return run("pay", async () => {
      const r = await invoke(ZAKAT_ID, "pay_zakat", [a.addr(address!), a.addr(USDC.sac), a.splits(splits), a.bool(niyyah)]);
      // the server reads the contract's SplitPaid events for this tx and records the escrow deposits
      await fetch("/api/stellar/zakat-record", { method: "POST", body: JSON.stringify({ hash: r.hash }) }).catch(() => {});
      return r;
    },
      `Zekâtın (${$(planZakat)}) tek imzayla ${splits.length} parçaya bölündü ve makbuzu zincire yazıldı.`);
  };

  const ringPct = hawl ? Math.min(1, (total - (left ?? 0)) / total) : 0;
  const payTotal = planZakat + sadaqah.amount;

  return (
    <>
      <div className="testnet-banner">
        <b>Test ağı.</b> Gerçek para yok. WhiteDon zekât toplayan bir kurum değildir ve bu ekran fetva değildir; yalnızca bu cüzdan için bir tahmin aracıdır.
        {fast && <> <b>Hızlı mod:</b> bir kameri yıl (havl) demoda {Math.round(total)} saniye sürer.</>}
      </div>

      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Zekât cüzdanı · Stellar</span>
          <h1 style={{ fontSize: 30 }}>Altının nisaba ulaştı mı, havl doldu mu, ne kadar düşüyor?</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Altın fiyatı Reflector oracle&apos;ından canlı gelir, havl ve makbuz Soroban kontratında tutulur.
            Ödemeyi kendi cüzdanınla, niyetini onaylayarak tek imzayla yaparsın; para doğrudan kampanyaların emanet hesabına (escrow) gider.
          </p>
        </div>
      </div>

      <div className="c-grid" style={{ marginTop: 0 }}>
        <div className="grid" style={{ gap: 16 }}>
          <section className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>1. Cüzdanın</h2>
            {!address ? (
              <div className="row wrap">
                <button className="btn" onClick={() => connect().catch((e) => setMsg({ ok: false, text: e.message }))}>Cüzdan bağla (Freighter, xBull, Albedo…)</button>
                <span className="note">Anahtarın hep sende kalır, WhiteDon hiçbir imzayı senin yerine atmaz.</span>
              </div>
            ) : (
              <>
                <div className="row between wrap">
                  <a className="x mono" href={expert("account", address)} target="_blank" rel="noreferrer">{address.slice(0, 6)}…{address.slice(-6)}</a>
                  <button className="chip" onClick={disconnect}>Bağlantıyı kes</button>
                </div>
                <div className="cards" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
                  <div className="card pad stat" style={{ boxShadow: "none" }}><b>{goldG.toLocaleString("tr-TR")} g</b><span>sahte altın (TXAU) · {$(goldG * gram)}</span></div>
                  <div className="card pad stat" style={{ boxShadow: "none" }}><b>{$(cash)}</b><span>test USDC (Circle testnet)</span></div>
                  <div className="card pad stat" style={{ boxShadow: "none" }}><b>{(w?.xlm ?? 0).toFixed(0)}</b><span>test XLM (işlem ücreti)</span></div>
                </div>
                {(!w?.exists || w.txau === null || goldG === 0) && (
                  <button className="btn ghost" disabled={!!busy} onClick={fund}>{busy === "fund" ? "Yükleniyor…" : "Demo bakiyesi yükle (test XLM + 100 g sahte altın + 400 test USDC)"}</button>
                )}
                <div className="note">TXAU bir test varlığıdır: 1 TXAU = 1 gram sayılır, gerçek altınla değiştirilemez.</div>
              </>
            )}
          </section>

          <section className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>2. Nisap hesabı (yalnızca bu cüzdan için tahmin)</h2>
            <div className="note">
              Altın: {price ? <>gram {$(gram)} (ons {$(price.usdPerOz)}) · {price.source === "reflector" ? <>Reflector oracle, <a className="x" href={expert("contract", SCFG.reflector.fxOracle)} target="_blank" rel="noreferrer">kaynağı gör</a></> : "sabit demo fiyatı (oracle okunamadı)"}</> : "yükleniyor…"}
            </div>
            <label className="row between" style={{ gap: 16 }}>
              <span>Bu cüzdan dışındaki zekâta tabi varlıkların ($)</span>
              <input className="input" style={{ maxWidth: 160 }} type="number" min={0} step={100} value={outside} onChange={(e) => setOutside(Math.max(0, Number(e.target.value)))} />
            </label>
            <label className="row between" style={{ gap: 16 }}>
              <span>Vadesi gelmiş borçların ($)</span>
              <input className="input" style={{ maxWidth: 160 }} type="number" min={0} step={100} value={debts} onChange={(e) => setDebts(Math.max(0, Number(e.target.value)))} />
            </label>
            <div className="row wrap" style={{ gap: 8 }}>
              <span className="note">Mezhep:</span>
              <div className="filter">
                {MADHHABS.map((m) => (
                  <button key={m.id} className={madhhab === m.id ? "on" : ""} disabled={!!busy} onClick={() => changeMadhhab(m.id)}>{m.label}</button>
                ))}
              </div>
            </div>
            <div className="note">{MADHHABS[madhhab].rule}</div>
            <div className="cards" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b>{$(net)}</b><span>net varlık</span></div>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b>{$(nisab)}</b><span>nisap ({NISAB_GOLD_G} g altın)</span></div>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b style={{ color: above ? "var(--brand)" : "var(--muted)" }}>{above ? "Üzerinde" : "Altında"}</b><span>nisaba göre</span></div>
            </div>
          </section>

          <section className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>3. Havl (bir kameri yıl)</h2>
            <div className="row wrap" style={{ gap: 20, alignItems: "center" }}>
              <svg width="120" height="120" viewBox="0 0 120 120" aria-label="Havl ilerlemesi">
                <circle cx="60" cy="60" r="50" fill="none" stroke="var(--line, #ddd)" strokeWidth="10" />
                <circle cx="60" cy="60" r="50" fill="none" stroke="var(--brand)" strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={`${ringPct * 314.16} 314.16`} transform="rotate(-90 60 60)" style={{ transition: "stroke-dasharray .8s" }} />
                <text x="60" y="58" textAnchor="middle" fontSize="18" fontWeight="700" fill="currentColor">{hawl ? (complete ? "Doldu" : `${Math.ceil(left!)} sn`) : "—"}</text>
                <text x="60" y="78" textAnchor="middle" fontSize="11" fill="currentColor" opacity=".6">{hawl ? `${(w?.hawl?.year ?? 0) + 1}. yıl` : "başlamadı"}</text>
              </svg>
              <div className="grid" style={{ gap: 8, flex: 1, minWidth: 220 }}>
                {!hawl && <button className="btn" disabled={!address || !above || !!busy} onClick={startHawl}>{busy === "start" ? "İmza bekleniyor…" : "Havli başlat (imza)"}</button>}
                {!hawl && address && !above && <span className="note">Havl, varlığın nisaba ulaştığı gün başlar.</span>}
                {hawl && !complete && <button className="btn ghost" disabled={!!busy} onClick={checkpoint}>{busy === "check" ? "İmza bekleniyor…" : "Yıl içi ara kontrol kaydet"}</button>}
                {hawl && <span className="note">Başlangıç: {new Date(hawl.start * 1000).toLocaleString("tr-TR")} · kontrat zamanı esas alır.</span>}
              </div>
            </div>
          </section>
        </div>

        <aside className="card pad grid" style={{ gap: 14, position: "sticky", top: 90, alignSelf: "start" }}>
          <h3 style={{ fontSize: 18 }}>4. Ödenecek zekât</h3>
          <div className="card pad stat" style={{ boxShadow: "none", background: "color-mix(in srgb, var(--brand) 10%, var(--surface))" }}>
            <b style={{ color: "var(--brand)" }}>{$(due)}</b><span>net varlığın %2,5&apos;i{complete ? "" : " · havl dolunca"}</span>
          </div>

          <h3 style={{ fontSize: 18 }}>5. Dağıtım önerisi</h3>
          <div className="note">Öneri basit bir kuraldır, yapay zekâ kararı değildir: zekâta uygun kampanyalar arasında acil olanlara 3, diğerlerine 2 pay. İstediğin gibi değiştirebilirsin.</div>
          {eligible.map((m) => (
            <div key={m.id} className="row between" style={{ gap: 8 }}>
              <Link href={`/campaign/${m.slug}`} className="x" style={{ flex: 1 }}>{CATEGORIES[m.category].icon} {m.title}{m.urgent ? " · acil" : ""}</Link>
              <label className="amt" style={{ width: 120 }}>$
                <input type="number" min={0} step={1} value={plan[m.id] ?? 0} onChange={(e) => setCustom({ ...plan, [m.id]: Math.max(0, Number(e.target.value)) })} />
              </label>
            </div>
          ))}
          {Math.abs(short) >= 0.01 && due > 0 && <div className="note">Dağıtılan {$(planZakat)}, hesaplanan zekât {$(due)}. {short > 0 ? `${$(short)} eksik.` : "Fazlası da zekât olarak kaydedilir."}</div>}
          <div className="grid" style={{ gap: 6 }}>
            <span className="note">İstersen ayrıca sadaka (zekât sayılmaz, cami/kütüphane gibi yapım işleri buraya girer):</span>
            <div className="row" style={{ gap: 8 }}>
              <select className="input" value={sadaqah.id} onChange={(e) => setSadaqah({ ...sadaqah, id: Number(e.target.value) })}>
                {CAMPAIGNS.filter((m) => !zakatEligible(m)).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
              </select>
              <label className="amt" style={{ width: 110 }}>$
                <input type="number" min={0} step={1} value={sadaqah.amount} onChange={(e) => setSadaqah({ ...sadaqah, amount: Math.max(0, Number(e.target.value)) })} />
              </label>
            </div>
          </div>

          <label className="row" style={{ alignItems: "flex-start", gap: 8 }}>
            <input type="checkbox" checked={niyyah} onChange={(e) => setNiyyah(e.target.checked)} style={{ marginTop: 4 }} />
            <span>Bu ödemeyi zekât niyetiyle yapıyorum. Parayı kampanyaların emanet hesabına ulaştırması için WhiteDon&apos;u vekil kılıyorum (vekâlet).</span>
          </label>
          <button className="btn" disabled={!address || !complete || planZakat <= 0 || !niyyah || !!busy || cash < payTotal} onClick={pay}>
            {busy === "pay" ? "İmza bekleniyor…" : `Tek imzayla öde · ${$(payTotal)}`}
          </button>
          {address && cash < payTotal && planZakat > 0 && <div className="note">Test doları bakiyen bu ödeme için yetmiyor.</div>}
          {msg && (
            <div className={`verdict ${msg.ok ? "fair" : "hold"}`}>
              {msg.text} {msg.tx && <a className="x verify" href={expert("tx", msg.tx)} target="_blank" rel="noreferrer">✓ Zincirde doğrula</a>}
            </div>
          )}

          {!!w?.receipts.length && (
            <>
              <h3 style={{ fontSize: 18 }}>Zekât makbuzların</h3>
              {w.receipts.map((r) => (
                <div key={r.year} className="row between note">
                  <span><b style={{ color: "var(--text)" }}>{r.year}. yıl</b> · {$(r.zakat)} zekât{r.sadaqah ? ` + ${$(r.sadaqah)} sadaka` : ""} · {r.splits} parça</span>
                  <span>{new Date(r.paid_at * 1000).toLocaleDateString("tr-TR")}</span>
                </div>
              ))}
              <a className="x note" href={expert("contract", ZAKAT_ID)} target="_blank" rel="noreferrer">Kontratı ve tüm makbuz olaylarını gör ✓</a>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
