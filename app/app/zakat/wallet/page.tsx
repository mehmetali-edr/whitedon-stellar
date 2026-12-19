"use client";
// Zakat wallet on Stellar: own wallet → mock-gold balance vs nisab (Reflector price) →
// hawl ring (fast mode) → 2.5% → suggested split → niyyah → one signature → on-chain receipt.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CAMPAIGNS, CATEGORIES, zakatEligible } from "@/lib/catalog";
import { useOrgs } from "@/lib/useOrgs";
import {
  MADHHABS, NISAB_GOLD_G, SILVER_NISAB_G, SCFG, USDC, ZAKAT_ID, a, expert, toUnits,
  type Madhhab, type SplitIn,
} from "@/lib/stellar";
import { addDemoTrustlines, invoke, useStellarWallet } from "@/lib/useStellarWallet";
import type { GoldPrice, WalletView } from "@/lib/stellarServer";
import { useCampaigns } from "@/lib/useCampaigns";

const $ = (n: number, d = 2) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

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
  // Demo wealth: labelled test numbers on the silver nisab so anyone can try the whole cycle.
  const [demo, setDemo] = useState(false);
  const [silverGram, setSilverGram] = useState(0);
  useEffect(() => {
    const m = Number(localStorage.getItem("whitedon-madhhab"));
    if (m === 0 || m === 1 || m === 2) setMadhhab(m as Madhhab);
  }, []);
  const [outside, setOutside] = useState(0);
  const [debts, setDebts] = useState(0);
  const [niyyah, setNiyyah] = useState(false);
  const [custom, setCustom] = useState<Record<number, number> | null>(null);
  const [sadaqah, setSadaqah] = useState<{ id: number; amount: number }>({ id: 3, amount: 0 });

  // "My assets": the list kept in this browser by the zakat calculator on /zakat
  const [mine, setMine] = useState<{ outside: number; debts: number; at: string; lines: [string, number][] } | null>(null);
  useEffect(() => {
    fetch("/api/stellar/metals").then((r) => r.json()).then((p) => {
      if (p?.silver?.usdPerGram > 0) setSilverGram(p.silver.usdPerGram);
      try {
        const s = JSON.parse(localStorage.getItem("whitedon-my-assets") ?? "null");
        if (!s?.v) return;
        const v = s.v, g = p.gold.usdPerGram, sv = p.silver.usdPerGram;
        if (sv > 0) setSilverGram(sv);
        const lines: [string, number][] = [["Gold", v.goldG * g], ["Silver", v.silverG * sv], ["Cash and bank", v.cash], ["Investments and crypto", v.invest], ["Business stock", v.business], ["Money owed to you", v.owed]];
        const kept = lines.filter((l) => l[1] > 0);
        setMine({ outside: Math.round(kept.reduce((t, l) => t + l[1], 0)), debts: Math.round(v.debts || 0), at: s.at ?? "", lines: kept });
      } catch {}
    }).catch(() => {});
  }, []);
  // totals handed over from the zakat calculator (/zakat)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const o = Number(q.get("outside")), d = Number(q.get("debts"));
    if (o > 0) setOutside(o);
    if (d > 0) setDebts(d);
  }, []);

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
  const silverNisab = SILVER_NISAB_G * silverGram;
  const nisab = demo && silverNisab > 0 ? silverNisab : NISAB_GOLD_G * gram;
  const above = nisab > 0 && net >= nisab;
  const hawl = w?.hawl?.start ? w.hawl : null;
  const total = w?.hawlSecs ?? SCFG.hawlSecs;
  const left = hawl ? Math.max(0, hawl.start + total - now) : null;
  const complete = left === 0;
  const due = complete && above ? Math.floor(net * 0.025 * 100) / 100 : 0;
  const fast = total < 86400;

  // ---- suggested split: urgent zakat-eligible campaigns get more (a rule, explained on screen)
  const orgs = useOrgs();
  // only campaigns of verified organizations can receive zakat or sadaqah
  const verifiedOrg = useMemo(() => (m: (typeof CAMPAIGNS)[number]) => orgs?.orgs[m.org]?.status === "verified", [orgs]);
  const eligible = useMemo(() => CAMPAIGNS.filter((m) => zakatEligible(m) && verifiedOrg(m)), [verifiedOrg]);
  const sadaqahOptions = useMemo(() => CAMPAIGNS.filter((m) => !zakatEligible(m) && verifiedOrg(m)), [verifiedOrg]);
  useEffect(() => {
    if (sadaqahOptions.length && !sadaqahOptions.some((m) => m.id === sadaqah.id)) setSadaqah((s) => ({ ...s, id: sadaqahOptions[0].id }));
  }, [sadaqahOptions, sadaqah.id]);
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
    }, "Your wallet received test XLM, 100 g of mock gold (TXAU) and 400 test USDC.");

  const startHawl = () =>
    run("start", () => invoke(ZAKAT_ID, "start_hawl", [a.addr(address!), a.u32(madhhab), a.i128(toUnits(net)), a.i128(toUnits(nisab))]),
      "Your hawl started on chain.");
  const changeMadhhab = (m: Madhhab) => {
    if (busy || m === madhhab) return;
    setMadhhab(m);
    localStorage.setItem("whitedon-madhhab", String(m));
    if (w?.hawl) run("madhhab", () => invoke(ZAKAT_ID, "set_madhhab", [a.addr(address!), a.u32(m)]), "Your madhhab choice was saved.");
  };
  const checkpoint = () =>
    run("check", () => invoke(ZAKAT_ID, "checkpoint", [a.addr(address!), a.i128(toUnits(net)), a.i128(toUnits(nisab))]),
      net < nisab ? "Checkpoint saved. The hawl was updated under your madhhab's rule." : "Checkpoint: your wealth is above nisab and the hawl continues.");
  const pay = () => {
    const splits: SplitIn[] = eligible.filter((m) => (plan[m.id] ?? 0) > 0).map((m) => ({ to: escrowFor(m.id), amount: plan[m.id], kind: 0 }));
    if (sadaqah.amount > 0) splits.push({ to: escrowFor(sadaqah.id), amount: sadaqah.amount, kind: 1 });
    return run("pay", async () => {
      const r = await invoke(ZAKAT_ID, "pay_zakat", [a.addr(address!), a.addr(USDC.sac), a.splits(splits), a.bool(niyyah)]);
      // the server reads the contract's SplitPaid events for this tx and records the escrow deposits
      await fetch("/api/stellar/zakat-record", { method: "POST", body: JSON.stringify({ hash: r.hash }) }).catch(() => {});
      return r;
    },
      `Your zakat (${$(planZakat)}) was split into ${splits.length} parts with one signature, and the receipt is on chain.`);
  };

  const useDemoWealth = () => {
    // Silver nisab keeps the demo zakat small (about $25 of test USDC).
    setDebts(0);
    setOutside(Math.max(0, Math.ceil(silverNisab * 1.25 - Math.max(0, goldG * gram + cash))));
    setDemo(true);
    setMsg(null);
  };
  const leaveDemo = () => {
    setDemo(false);
    setOutside(0);
  };
  const ringPct = hawl ? Math.min(1, (total - (left ?? 0)) / total) : 0;
  const payTotal = planZakat + sadaqah.amount;

  return (
    <>
      <div className="testnet-banner">
        <b>Testnet.</b> No real money. WhiteDon is not a zakat collector and this screen is not a fatwa; it is an estimate for this wallet only.
        {fast && <> <b>Fast mode:</b> in this demo one lunar year (hawl) lasts {Math.round(total)} seconds.</>}
      </div>

      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Zakat wallet · Stellar</span>
          <h1 style={{ fontSize: 30 }}>Has your gold reached nisab, is the hawl complete, and how much is due?</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            The gold price comes live from the Reflector oracle; the hawl and your receipts are kept in a Soroban contract.
            You pay from your own wallet with one signature after confirming your niyyah; the money goes straight into the campaigns' escrows.
          </p>
        </div>
      </div>
      <div id="wallet" />
      <div className="c-grid" style={{ marginTop: 0 }}>
        <div className="grid" style={{ gap: 16 }}>
          <section className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>1. Your wallet</h2>
            {!address ? (
              <div className="row wrap">
                <button className="btn" onClick={() => connect().catch((e) => setMsg({ ok: false, text: e.message }))}>Connect wallet (Freighter, xBull, Albedo…)</button>
                <span className="note">Your keys stay with you. WhiteDon never signs on your behalf.</span>
              </div>
            ) : (
              <>
                <div className="row between wrap">
                  <a className="x mono" href={expert("account", address)} target="_blank" rel="noreferrer">{address.slice(0, 6)}…{address.slice(-6)}</a>
                  <span className="row" style={{ gap: 6 }}><button className="chip" onClick={() => connect().catch(() => {})}>Switch</button><button className="chip" onClick={disconnect}>Disconnect</button></span>
                </div>
                <div className="cards" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
                  <div className="card pad stat" style={{ boxShadow: "none" }}><b>{goldG.toLocaleString("en-US")} g</b><span>mock gold (TXAU) · {$(goldG * gram)}</span></div>
                  <div className="card pad stat" style={{ boxShadow: "none" }}><b>{$(cash)}</b><span>test USDC (Circle testnet)</span></div>
                  <div className="card pad stat" style={{ boxShadow: "none" }}><b>{(w?.xlm ?? 0).toFixed(0)}</b><span>test XLM (network fees)</span></div>
                </div>
                {(!w?.exists || w.txau === null || goldG === 0) && (
                  <button className="btn ghost" disabled={!!busy} onClick={fund}>{busy === "fund" ? "Loading…" : "Load demo balance (test XLM + 100 g mock gold + 400 test USDC)"}</button>
                )}
                <div className="note">TXAU is a test asset: 1 TXAU counts as 1 gram and cannot be redeemed for real gold.</div>
              </>
            )}
          </section>

          <section className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>2. Nisab check (an estimate for this wallet only)</h2>
            <div className="note">
              Gold: {price ? <>{$(gram)} per gram ({$(price.usdPerOz)} per ounce) · {price.source === "reflector" ? <>Reflector oracle, <a className="x" href={expert("contract", SCFG.reflector.fxOracle)} target="_blank" rel="noreferrer">see the source</a></> : "fixed demo price (oracle unavailable)"}</> : "loading…"}
            </div>
            <label className="row between" style={{ gap: 16 }}>
              <span>Zakatable assets outside this wallet ($)</span>
              <input className="input" style={{ maxWidth: 160 }} type="number" min={0} step={100} value={outside} onChange={(e) => setOutside(Math.max(0, Number(e.target.value)))} />
            </label>
            <label className="row between" style={{ gap: 16 }}>
              <span>Debts that are due ($)</span>
              <input className="input" style={{ maxWidth: 160 }} type="number" min={0} step={100} value={debts} onChange={(e) => setDebts(Math.max(0, Number(e.target.value)))} />
            </label>
            <div id="assets" className="card pad grid" style={{ gap: 8, boxShadow: "none", scrollMarginTop: 90 }}>
              <div className="row between"><b>My assets</b><Link className="x note" href="/zakat#calculator">{mine ? "Edit the list" : "Make a list"} →</Link></div>
              {mine ? (
                <>
                  {mine.lines.map(([k, val]) => <div key={k} className="row between note"><span>{k}</span><span>{$(val)}</span></div>)}
                  {mine.debts > 0 && <div className="row between note"><span>Debts due now</span><span>−{$(mine.debts)}</span></div>}
                  <div className="row between" style={{ gap: 8 }}>
                    <span className="note">Saved in this browser · {mine.at}</span>
                    <button className="btn ghost sm" onClick={() => { setOutside(mine.outside); setDebts(mine.debts); }}>Use my assets</button>
                  </div>
                </>
              ) : (
                <span className="note">No list yet. The calculator keeps your cash, gold and silver, investments and debts in this browser.</span>
              )}
            </div>
            <span className="note">Madhhab (pick one):</span>
            <div className="madhhab-rules" role="radiogroup" aria-label="Madhhab">
              {MADHHABS.map((m) => (
                <div key={m.id} className={madhhab === m.id ? "on" : ""} role="radio" aria-checked={madhhab === m.id} tabIndex={0} style={{ cursor: busy ? "wait" : "pointer" }}
                  onClick={() => changeMadhhab(m.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); changeMadhhab(m.id); } }}>
                  <b>{m.label}{madhhab === m.id ? " ✓ your choice" : ""}</b>
                  <span>{m.rule}</span>
                </div>
              ))}
              <div className="note" style={{ fontSize: 12 }}>{hawl ? "Your choice is stored on chain with your hawl; changing it now asks your wallet to sign the change." : "Saved in this browser and written into your hawl on chain when you start it."} The contract applies its rule at every checkpoint. Ask your own scholar which applies to you; WhiteDon gives no fatwa.</div>
            </div>
            <div className="cards" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b>{$(net)}</b><span>net wealth</span></div>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b>{$(nisab)}</b><span>nisab ({demo && silverNisab > 0 ? `${SILVER_NISAB_G} g of silver` : `${NISAB_GOLD_G} g of gold`})</span></div>
              <div className="card pad stat" style={{ boxShadow: "none" }}><b style={{ color: above ? "var(--brand)" : "var(--muted)" }}>{above ? "Above" : "Below"}</b><span>nisab</span></div>
            </div>
            {demo && (
              <div className="verdict fair row between wrap" style={{ gap: 8 }}>
                <span><b>Demo wealth</b>: {$(outside)} of declared test assets on the silver nisab. Not real money; it only lets you try hawl → zakat due → pay → receipt.</span>
                <button className="btn ghost sm" onClick={leaveDemo}>Use my real numbers</button>
              </div>
            )}
          </section>

          <section className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>3. Hawl (one lunar year)</h2>
            <div className="row wrap" style={{ gap: 20, alignItems: "center" }}>
              <svg width="120" height="120" viewBox="0 0 120 120" aria-label="Hawl progress">
                <circle cx="60" cy="60" r="50" fill="none" stroke="var(--line, #ddd)" strokeWidth="10" />
                <circle cx="60" cy="60" r="50" fill="none" stroke="var(--brand)" strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={`${ringPct * 314.16} 314.16`} transform="rotate(-90 60 60)" style={{ transition: "stroke-dasharray .8s" }} />
                <text x="60" y="58" textAnchor="middle" fontSize="18" fontWeight="700" fill="currentColor">{hawl ? (complete ? "Done" : `${Math.ceil(left!)} s`) : "—"}</text>
                <text x="60" y="78" textAnchor="middle" fontSize="11" fill="currentColor" opacity=".6">{hawl ? `year ${(w?.hawl?.year ?? 0) + 1}` : "not started"}</text>
              </svg>
              <div className="grid" style={{ gap: 8, flex: 1, minWidth: 220 }}>
                {!hawl && <button className="btn" disabled={!address || !above || !!busy} onClick={startHawl}>{busy === "start" ? "Waiting for signature…" : "Start hawl (sign)"}</button>}
                {!hawl && address && !above && nisab > 0 && (
                  <div className="grid" style={{ gap: 8 }}>
                    <div className="verdict hold">Below nisab: your net wealth here is {$(net)} and the nisab is {$(nisab)}, so no hawl starts and no zakat is due yet. Sadaqah is always welcome.</div>
                    <div className="row wrap" style={{ gap: 8 }}>
                      {mine ? <button className="btn ghost sm" onClick={() => { setDemo(false); setOutside(mine.outside); setDebts(mine.debts); }}>Use my assets (calculator)</button> : <Link className="btn ghost sm" href="/zakat#calculator">Use my assets (calculator) →</Link>}
                      {silverNisab > 0 && <button className="btn sm" onClick={useDemoWealth}>Try with demo wealth</button>}
                    </div>
                    <div className="note">The calculator brings your declared assets (gold, cash, savings…) here. Demo wealth fills in labelled test numbers on the silver nisab (about $25 of zakat).</div>
                  </div>
                )}
                {!hawl && !address && <span className="note">Connect your wallet to start a hawl.</span>}
                {hawl && !complete && <button className="btn ghost" disabled={!!busy} onClick={checkpoint}>{busy === "check" ? "Waiting for signature…" : "Save a mid-year checkpoint"}</button>}
                {hawl && <span className="note">Started: {new Date(hawl.start * 1000).toLocaleString("en-US")} · the contract's clock is what counts.</span>}
                {hawl && !complete && fast && <span className="note">⏩ Demo contract: its year is {Math.round(total)} seconds (fast mode), so there is nothing to fast-forward; zakat is due when the ring completes.</span>}
              </div>
            </div>
          </section>
        </div>

        <aside className="card pad grid" style={{ gap: 14, position: "sticky", top: 90, alignSelf: "start" }}>
          <h3 style={{ fontSize: 18 }}>4. Zakat due</h3>
          <div className="card pad stat" style={{ boxShadow: "none", background: "color-mix(in srgb, var(--brand) 10%, var(--surface))" }}>
            <b style={{ color: "var(--brand)" }}>{$(due)}</b><span>2.5% of net wealth{complete ? "" : " · once the hawl is complete"}</span>
          </div>

          <h3 style={{ fontSize: 18 }}>5. Suggested split</h3>
          <div className="note">The suggestion is a simple rule, not an AI decision: among zakat-eligible campaigns, urgent ones get 3 shares and others 2. Change it as you like.</div>
          {eligible.map((m) => (
            <div key={m.id} className="row between" style={{ gap: 8 }}>
              <Link href={`/campaign/${m.slug}`} className="x" style={{ flex: 1 }}>{CATEGORIES[m.category].icon} {m.title}{m.urgent ? " · urgent" : ""}</Link>
              <label className="amt" style={{ width: 120 }}>$
                <input type="number" min={0} step={1} value={plan[m.id] ?? 0} onChange={(e) => setCustom({ ...plan, [m.id]: Math.max(0, Number(e.target.value)) })} />
              </label>
            </div>
          ))}
          {Math.abs(short) >= 0.01 && due > 0 && <div className="note">Split {$(planZakat)}, zakat due {$(due)}. {short > 0 ? `${$(short)} short.` : "The extra is also recorded as zakat."}</div>}
          <div className="grid" style={{ gap: 6 }}>
            <span className="note">Optional sadaqah (not counted as zakat; building projects such as a mosque or library go here):</span>
            <div className="row" style={{ gap: 8 }}>
              <select className="input" aria-label="Campaign for your sadaqah" value={sadaqah.id} onChange={(e) => setSadaqah({ ...sadaqah, id: Number(e.target.value) })}>
                {sadaqahOptions.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
              </select>
              <label className="amt" style={{ width: 110 }}>$
                <input type="number" min={0} step={1} value={sadaqah.amount} onChange={(e) => setSadaqah({ ...sadaqah, amount: Math.max(0, Number(e.target.value)) })} />
              </label>
            </div>
          </div>

          <div className={`niyyah ${niyyah ? "on" : ""}`}>
            <b>6. Niyyah (intention)</b>
            <label className="row" style={{ alignItems: "flex-start", gap: 8 }}>
              <input type="checkbox" checked={niyyah} onChange={(e) => setNiyyah(e.target.checked)} style={{ marginTop: 4 }} />
              <span>I make this payment with the intention (niyyah) of zakat. I appoint WhiteDon as my agent (wakalah) to deliver it to the campaigns' escrows.</span>
            </label>
            <span className="note" style={{ fontSize: 12 }}>The contract refuses the payment unless this is confirmed (<span className="mono">niyyah_confirmed</span>), and the receipt records it.</span>
          </div>
          <button className="btn" disabled={!address || !complete || planZakat <= 0 || !niyyah || !!busy || cash < payTotal} onClick={pay}>
            {busy === "pay" ? "Waiting for signature…" : `Pay with one signature · ${$(payTotal)}`}
          </button>
          {address && cash < payTotal && planZakat > 0 && (
            <div className="row between wrap" style={{ gap: 8 }}>
              <span className="note">Your wallet holds {$(cash)} test USDC, {$(payTotal - cash)} short of this payment.</span>
              <button className="btn ghost sm" disabled={!!busy} onClick={fund}>{busy === "fund" ? "Sending…" : "Get test USDC"}</button>
            </div>
          )}
          {msg && (
            <div className={`verdict ${msg.ok ? "fair" : "hold"}`}>
              {msg.text} {msg.tx && <a className="x verify" href={expert("tx", msg.tx)} target="_blank" rel="noreferrer">✓ Verify on chain</a>} {msg.tx && <a className="x" href={`/track/${msg.tx}`}>Track where it goes →</a>}
            </div>
          )}

          {!!w?.receipts.length && (
            <>
              <h3 style={{ fontSize: 18 }}>Your zakat receipts</h3>
              {w.receipts.map((r) => (
                <div key={r.year} className="row between note">
                  <span><b style={{ color: "var(--text)" }}>Year {r.year}</b> · {$(r.zakat)} zakat{r.sadaqah ? ` + ${$(r.sadaqah)} sadaqah` : ""} · {r.splits} parts</span>
                  <span>{new Date(r.paid_at * 1000).toLocaleDateString("en-US")}</span>
                </div>
              ))}
              <a className="x note" href={expert("contract", ZAKAT_ID)} target="_blank" rel="noreferrer">See the contract and all receipt events ✓</a>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
