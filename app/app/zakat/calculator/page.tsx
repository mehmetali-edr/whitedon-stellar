"use client";
// Zakat calculator and "My assets": works without a wallet. The asset list comes from the original
// WhiteDon calculator (cash, gold and silver, investments, business stock, money owed, debts); the
// list is kept only in this browser. If a wallet is connected, its gold and USDC on Stellar are added.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStellarWallet } from "@/lib/useStellarWallet";

type Price = { usdPerGram: number; source: "reflector" | "fallback"; at: number };
type Assets = { goldG: number; silverG: number; cash: number; invest: number; business: number; owed: number; debts: number };
const EMPTY: Assets = { goldG: 0, silverG: 0, cash: 0, invest: 0, business: 0, owed: 0, debts: 0 };
const KEY = "whitedon-my-assets";
const GOLD_NISAB_G = 85;
const SILVER_NISAB_G = 595;
const $ = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const FIELDS: { key: keyof Assets; label: string; unit: "g" | "$" }[] = [
  { key: "goldG", label: "Gold (jewellery, coins, bars)", unit: "g" },
  { key: "silverG", label: "Silver", unit: "g" },
  { key: "cash", label: "Cash and bank balances", unit: "$" },
  { key: "invest", label: "Investments, shares, crypto", unit: "$" },
  { key: "business", label: "Business stock for sale", unit: "$" },
  { key: "owed", label: "Money owed to you (likely to be repaid)", unit: "$" },
];

export default function ZakatCalculator() {
  const { address } = useStellarWallet();
  const [v, setV] = useState<Assets>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [basis, setBasis] = useState<"gold" | "silver">("gold");
  const [prices, setPrices] = useState<{ gold: Price; silver: Price } | null>(null);
  const [onChain, setOnChain] = useState<{ txau: number; usdc: number } | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [silverEdit, setSilverEdit] = useState<number | null>(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (s?.v) {
        setV({ ...EMPTY, ...s.v });
        setSavedAt(s.at ?? null);
        if (s.basis === "silver") setBasis("silver");
      }
    } catch {}
    setLoaded(true);
    fetch("/api/stellar/metals").then((r) => r.json()).then(setPrices).catch(() => {});
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const at = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
    localStorage.setItem(KEY, JSON.stringify({ v, basis, at }));
    setSavedAt(at);
  }, [v, basis, loaded]);
  useEffect(() => {
    if (!address) return setOnChain(null);
    fetch("/api/stellar/wallet?address=" + address, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setOnChain(j.wallet?.exists ? { txau: j.wallet.txau ?? 0, usdc: j.wallet.usdc ?? 0 } : null))
      .catch(() => {});
  }, [address]);

  const g = prices?.gold.usdPerGram ?? 0;
  const s = silverEdit ?? Math.round((prices?.silver.usdPerGram ?? 0) * 100) / 100;
  const rows = [
    { label: "Gold", value: v.goldG * g, note: `${v.goldG} g × ${$(g)}` },
    { label: "Silver", value: v.silverG * s, note: `${v.silverG} g × ${$(s)}` },
    { label: "Cash and bank", value: v.cash },
    { label: "Investments and crypto", value: v.invest },
    { label: "Business stock", value: v.business },
    { label: "Money owed to you", value: v.owed },
    ...(onChain ? [{ label: "Stellar wallet: gold (TXAU)", value: onChain.txau * g, note: `${onChain.txau} g` }, { label: "Stellar wallet: USDC", value: onChain.usdc }] : []),
  ];
  const assets = rows.reduce((t, r) => t + r.value, 0);
  const net = Math.max(0, assets - v.debts);
  const nisab = basis === "gold" ? GOLD_NISAB_G * g : SILVER_NISAB_G * s;
  const above = nisab > 0 && net >= nisab;
  const due = above ? Math.floor(net * 0.025 * 100) / 100 : 0;
  // the wallet already counts its own gold and USDC, so hand over only what lies outside it
  const outside = Math.max(0, Math.round(assets - (onChain ? onChain.txau * g + onChain.usdc : 0)));
  const src = (p?: Price) => (p?.source === "reflector" ? "Reflector oracle on Stellar" : "fixed demo price (oracle unreachable)");

  return (
    <>
      <div className="testnet-banner">
        <b>An estimate, not a fatwa.</b> Rules differ between schools (gold or silver nisab, jewellery, debts). Ask a qualified scholar about your situation.
      </div>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Zakat calculator · My assets</span>
          <h1 style={{ fontSize: 30 }}>What do you own, is it above nisab, and how much zakat is due?</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            No wallet needed. Your list is saved only in this browser, so you can come back and update it.
            When you are ready, the zakat wallet tracks the hawl on Stellar and pays from your own wallet.
          </p>
        </div>
      </div>

      <div className="c-grid" style={{ marginTop: 0 }}>
        <section id="assets" className="card pad grid" style={{ gap: 14, scrollMarginTop: 90 }}>
          <div className="row between">
            <h2 style={{ fontSize: 19 }}>1. My assets</h2>
            {savedAt && <span className="note">Saved in this browser · {savedAt}</span>}
          </div>
          {FIELDS.map((f) => (
            <label key={f.key} className="row between" style={{ gap: 16 }}>
              <span>{f.label} ({f.unit === "g" ? "grams" : "$"})</span>
              <input className="input" style={{ maxWidth: 160 }} type="number" min={0} step={f.unit === "g" ? 1 : 100} value={v[f.key]}
                onChange={(e) => setV({ ...v, [f.key]: Math.max(0, Number(e.target.value)) })} />
            </label>
          ))}
          <label className="row between" style={{ gap: 16 }}>
            <span>Debts that are due now ($)</span>
            <input className="input" style={{ maxWidth: 160 }} type="number" min={0} step={100} value={v.debts} onChange={(e) => setV({ ...v, debts: Math.max(0, Number(e.target.value)) })} />
          </label>
          {onChain ? (
            <div className="note">Your connected Stellar wallet is included: {onChain.txau} g gold (TXAU) and {$(onChain.usdc)} USDC.</div>
          ) : (
            <div className="note">Connect a wallet (top right) to add its gold and USDC on Stellar automatically.</div>
          )}
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn ghost sm" onClick={() => setV(EMPTY)}>Clear my list</button>
          </div>

          <h2 style={{ fontSize: 19, marginTop: 6 }}>2. Nisab</h2>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className={"btn sm " + (basis === "gold" ? "" : "ghost")} onClick={() => setBasis("gold")}>Gold ({GOLD_NISAB_G} g)</button>
            <button className={"btn sm " + (basis === "silver" ? "" : "ghost")} onClick={() => setBasis("silver")}>Silver ({SILVER_NISAB_G} g)</button>
          </div>
          <div className="note">
            Gold: {$(g)} per gram · {src(prices?.gold)}.
            Many Hanafi scholars use the silver nisab (lower, so more people pay); many others use gold.
          </div>
          <label className="row between" style={{ gap: 16 }}>
            <span className="note">
              Silver price per gram ($) · {prices?.silver.source === "reflector" ? "Reflector oracle on Stellar" : "Reflector has no silver feed on testnet, so enter today's price"}
            </span>
            <input className="input" style={{ maxWidth: 120 }} type="number" min={0} step={0.01} value={s} onChange={(e) => setSilverEdit(Math.max(0, Number(e.target.value)))} />
          </label>
        </section>

        <aside className="grid" style={{ gap: 16, alignContent: "start" }}>
          <section className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>3. Result</h2>
            <div className="grid" style={{ gap: 10 }}>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b>{$(net)}</b><span>net wealth</span></div>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b>{$(nisab)}</b><span>nisab ({basis})</span></div>
            </div>
            <div className="card pad" style={{ boxShadow: "none", background: "var(--soft, #fff7ec)" }}>
              <div style={{ fontSize: 30, fontWeight: 800, color: above ? "var(--brand)" : "var(--muted)" }}>{$(due)}</div>
              <div className="note">{above ? "Zakat due: 2.5% of net wealth, once a lunar year (hawl) has passed above nisab." : "Below nisab, so no zakat is due. You can still give sadaqah to any campaign."}</div>
            </div>
            <table className="table" style={{ fontSize: 13 }}>
              <tbody>
                {rows.filter((r) => r.value > 0).map((r) => (
                  <tr key={r.label}><td>{r.label}{r.note && <span className="muted"> · {r.note}</span>}</td><td style={{ textAlign: "right" }}>{$(r.value)}</td></tr>
                ))}
                {v.debts > 0 && <tr><td>Debts due now</td><td style={{ textAlign: "right" }}>−{$(v.debts)}</td></tr>}
                <tr><td><b>Net wealth</b></td><td style={{ textAlign: "right" }}><b>{$(net)}</b></td></tr>
              </tbody>
            </table>
            <Link className="btn" href={`/zakat?outside=${outside}&debts=${Math.round(v.debts)}#wallet`}>Pay with the zakat wallet →</Link>
            <div className="note">Your totals are carried into the zakat wallet, which checks the hawl on Stellar and splits the payment across eligible campaigns.</div>
          </section>
        </aside>
      </div>
    </>
  );
}
