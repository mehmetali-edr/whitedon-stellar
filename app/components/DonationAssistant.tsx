"use client";
// Floating donation assistant (home, campaign and zakat pages). It suggests a split or answers a
// question; every gift is a separate escrow deposit the donor signs in their own wallet.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { metaById } from "@/lib/catalog";
import { twAct, useCampaigns } from "@/lib/useCampaigns";
import { useStellarWallet } from "@/lib/useStellarWallet";
import { TxLink } from "./Bits";
import { BadgeStrip } from "./Badges";
import { friendly } from "@/lib/demoFunds";

type Allocation = { campaignId: number; amount: number; reason: string };
type Msg =
  | { role: "user"; text: string }
  | { role: "bot"; text: string; plan?: Allocation[]; zakat?: boolean; mode?: string; model?: string; busy?: boolean; txs?: { id: number; hash: string }[]; error?: boolean };

const usd = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const STARTERS = ["$100 wherever it's needed most", "$60 for kids and the earthquake", "Who can touch my money?", "I want to pay $200 zakat"];

export default function DonationAssistant() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const state = useCampaigns();
  const { address, connect } = useStellarWallet();

  useEffect(() => {
    // braces: newer browsers return a Promise from scrollIntoView, which React would call as a cleanup
    end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs, open, busy]);
  const say = (m: Msg) => setMsgs((l) => [...l, m]);

  async function ask(text: string) {
    if (!text.trim() || busy) return;
    setInput("");
    say({ role: "user", text });
    setBusy(true);
    try {
      const r = await fetch("/api/assistant", { method: "POST", body: JSON.stringify({ text }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      say({ role: "bot", text: j.reply, plan: j.allocations?.length ? j.allocations : undefined, zakat: j.zakat, mode: j.mode, model: j.model, busy: j.busy });
    } catch (e) {
      say({ role: "bot", text: (e as Error).message || "Something went wrong.", error: true });
    } finally {
      setBusy(false);
    }
  }

  const edit = (i: number, id: number, amount: number) =>
    setMsgs((m) => m.map((x, k) => (k === i && x.role === "bot" && x.plan ? { ...x, plan: x.plan.map((a) => (a.campaignId === id ? { ...a, amount } : a)) } : x)));

  async function give(plan: Allocation[]) {
    if (!address) return connect();
    setBusy(true);
    const txs: { id: number; hash: string }[] = [];
    try {
      for (const a of plan.filter((x) => x.amount > 0)) {
        const contractId = state?.campaigns.find((c) => c.id === a.campaignId)?.contractId;
        if (!contractId) throw new Error(`${metaById(a.campaignId)?.title} has no escrow yet.`);
        const { hash } = await twAct({ action: "fund", contractId, signer: address, amount: a.amount });
        txs.push({ id: a.campaignId, hash });
      }
      const total = plan.reduce((s, a) => s + a.amount, 0);
      say({ role: "bot", text: `Thank you! ${usd(total)} went into ${txs.length} escrow${txs.length === 1 ? "" : "s"}. Nobody can spend it before a delivery is approved.`, txs });
    } catch (e) {
      const msg = friendly(e) || "The wallet did not sign.";
      say({ role: "bot", text: (txs.length ? `${txs.length} gift${txs.length === 1 ? "" : "s"} went through, then: ` : "") + msg, txs, error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className={`assist-fab ${open ? "is-open" : ""}`} onClick={() => setOpen(!open)} aria-label="Donation assistant" aria-expanded={open}>
        {open ? "×" : <><span className="pulse" /> Ask the assistant</>}
      </button>
      {open && (
        <div className="assist card" role="dialog" aria-label="Donation assistant" translate="no">
          <div className="assist-head">
            <div className="row between">
              <b>Donation assistant</b>
              <button className="assist-close" onClick={() => setOpen(false)} aria-label="Close">×</button>
            </div>
            <span className="note">It only suggests. You sign every gift in your own wallet.</span>
          </div>
          <div className="assist-body">
            <div className="bubble bot">Tell me what you care about and how much, or ask how WhiteDon keeps your gift safe.</div>
            {msgs.map((m, i) => (
              <div key={i} className={`bubble ${m.role} ${m.role === "bot" && m.error ? "err" : ""}`}>
                <div dir="auto">{m.text}</div>
                {m.role === "bot" && !m.error && !!m.txs?.length && address && <div style={{ margin: "6px 0" }}><BadgeStrip wallet={address} /></div>}
                {m.role === "bot" && m.txs?.map((t) => (
                  <div key={t.hash} className="note">{metaById(t.id)?.title}: <TxLink sig={t.hash} label="Verify on Stellar" /></div>
                ))}
                {m.role === "bot" && m.plan && (
                  <div className="plan">
                    {m.plan.map((a) => {
                      const meta = metaById(a.campaignId);
                      return (
                        <div className="plan-row" key={a.campaignId}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={meta?.photo} alt="" />
                          <div style={{ minWidth: 0 }}>
                            <Link href={`/campaign/${meta?.slug}`}><b>{meta?.title}</b></Link>
                            <div className="note">{a.reason}</div>
                          </div>
                          {!m.zakat && (
                            <label className="amt">$
                              <input type="number" min={0} step={5} value={a.amount} onChange={(e) => edit(i, a.campaignId, Math.max(0, Number(e.target.value)))} aria-label={`Amount for ${meta?.title}`} />
                            </label>
                          )}
                        </div>
                      );
                    })}
                    {m.zakat ? (
                      <Link className="btn" href="/zakat/wallet">Pay zakat in the Zakat wallet →</Link>
                    ) : (
                      <button className="btn" disabled={busy} onClick={() => give(m.plan!)}>
                        {address ? `Give ${usd(m.plan.reduce((s, a) => s + a.amount, 0))} · ${m.plan.filter((a) => a.amount > 0).length} signature${m.plan.filter((a) => a.amount > 0).length === 1 ? "" : "s"}` : "Connect wallet to give"}
                      </button>
                    )}
                    <div className="note">Test USDC on Stellar testnet. Each campaign has its own escrow, so each gift is one signature.</div>
                  </div>
                )}
                {m.role === "bot" && m.mode && (
                  <div className="note" style={{ marginTop: 4, opacity: 0.8 }}>{m.mode === "gemini" ? `Answered by AI (${m.model ?? "Gemini"})` : m.busy ? "AI is busy right now · answered by fixed rules" : "Answered by fixed rules (AI is off)"}</div>
                )}
              </div>
            ))}
            {busy && <div className="bubble bot note">Thinking…</div>}
            {msgs.length === 0 && (
              <div className="starters">
                {STARTERS.map((s) => <button key={s} onClick={() => ask(s)}>{s}</button>)}
              </div>
            )}
            <div ref={end} />
          </div>
          <form className="assist-input" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
            <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. $80 for animals and trees" maxLength={500} />
            <button className="btn" disabled={busy || !input.trim()}>Send</button>
          </form>
        </div>
      )}
    </>
  );
}
