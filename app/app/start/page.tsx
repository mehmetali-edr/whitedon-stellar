"use client";
import RoleGate from "@/components/RoleGate";
// Campaign agent (restored from the original WhiteDon, now on Stellar): one sentence becomes a
// priced campaign draft; the verified organization signs the proposal in its own wallet.
import { useEffect, useState } from "react";
import Link from "next/link";
import { CATEGORIES, CATEGORY_PHOTO } from "@/lib/catalog";
import { signOnly, useStellarWallet } from "@/lib/useStellarWallet";
import { friendly } from "@/lib/demoFunds";
import { TxLink } from "@/components/Bits";

type Draft = {
  title: string; category: number; urgent: boolean; goalUsd: number; location: string; org: string; blurb: string;
  lines: { item: string; qty: number; unit: number }[]; mode: "gemini" | "rules"; model?: string; busy?: boolean;
};
type Proposal = Draft & { id: string; wallet: string; tx: string; at: number; status: string };

const usd = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const EXAMPLES = [
  "Flash floods hit Rize tonight, 80 families need tents, blankets and hot meals",
  "Our village school in Van needs a library for 150 kids",
  "Plant 3,000 saplings on the burned hills of Antalya this spring",
];

function StartInner() {
  const { address, connect } = useStellarWallet();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<"draft" | "open" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [opened, setOpened] = useState<Proposal | null>(null);
  const [list, setList] = useState<Proposal[]>([]);
  const loadList = () => fetch("/api/campaign-agent").then((r) => r.json()).then((j) => setList(j.proposals ?? [])).catch(() => {});
  useEffect(() => {
    loadList();
  }, []);

  async function call(body: object) {
    const r = await fetch("/api/campaign-agent", { method: "POST", body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(j.error);
    return j;
  }
  async function makeDraft(t = text) {
    setText(t);
    setBusy("draft");
    setErr(null);
    setOpened(null);
    try {
      setDraft(await call({ action: "draft", text: t }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function open() {
    if (!draft) return;
    if (!address) return connect().catch(() => {});
    setBusy("open");
    setErr(null);
    try {
      const p = await call({ action: "propose", draft, wallet: address });
      const signedXdr = await signOnly(p.xdr);
      const s = await call({ action: "submit", draft: p.draft, wallet: address, signedXdr });
      setOpened(s.proposal);
      loadList();
    } catch (e) {
      setErr(friendly(e));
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
          <span className="eyebrow">Campaign agent</span>
          <h1 style={{ fontSize: 30 }}>Start a campaign in one sentence</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Describe the need. The agent drafts the title, cause, goal and a priced budget. You check every field, then your verified
            organization signs the proposal in its own wallet. WhiteDon's review desk deploys the campaign's escrow, with an independent
            approver, a separate release signer and a resolver.
          </p>
        </div>
      </div>

      <div className="card pad grid" style={{ gap: 12 }}>
        <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Flash floods hit Rize tonight, 80 families need tents and hot meals" aria-label="Describe the campaign" />
        <div className="row wrap between">
          <div className="filter">
            {EXAMPLES.map((e) => <button key={e} onClick={() => makeDraft(e)} disabled={busy !== null}>{e.slice(0, 42)}…</button>)}
          </div>
          <button className="btn" disabled={!text.trim() || busy !== null} onClick={() => makeDraft()}>
            {busy === "draft" ? "Drafting…" : "Draft the campaign"}
          </button>
        </div>
      </div>

      {err && <div className="verdict hold" style={{ marginTop: 16 }}>{err}</div>}

      {draft && (
        <div className="c-grid">
          <div className="card pad grid" style={{ gap: 14 }}>
            <div className="row between">
              <h2 style={{ fontSize: 19 }}>Check the draft</h2>
              <span className="chip">{draft.mode === "gemini" ? `Drafted by AI (${draft.model ?? "Gemini"})` : draft.busy ? "AI is busy right now · drafted by fixed rules" : "Drafted by fixed rules (AI is off)"}</span>
            </div>
            <label className="grid" style={{ gap: 6 }}><span className="note">Title</span><input className="input" maxLength={64} value={draft.title} onChange={(e) => set({ title: e.target.value })} /></label>
            <div className="row wrap">
              <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Cause</span>
                <select className="input" value={draft.category} onChange={(e) => set({ category: Number(e.target.value) })}>
                  {CATEGORIES.map((c, i) => <option key={c.key} value={i}>{c.icon} {c.label}</option>)}
                </select>
              </label>
              <label className="grid" style={{ gap: 6, flex: 1 }}><span className="note">Location</span><input className="input" value={draft.location} onChange={(e) => set({ location: e.target.value })} /></label>
            </div>
            <label className="grid" style={{ gap: 6 }}><span className="note">Story</span><textarea className="input" rows={2} value={draft.blurb} onChange={(e) => set({ blurb: e.target.value })} /></label>
            <label className="row"><input type="checkbox" checked={draft.urgent} onChange={(e) => set({ urgent: e.target.checked })} /> Urgent (shown first)</label>
            <div>
              <span className="note">Budget lines: item, quantity, unit price in USD (the auditor will compare future invoices with these prices)</span>
              {draft.lines.map((l, i) => (
                <div className="row" key={i} style={{ marginTop: 8 }}>
                  <input className="input" style={{ flex: 3 }} value={l.item} aria-label="Item" onChange={(e) => setLine(i, { item: e.target.value })} />
                  <input className="input" style={{ flex: 1 }} type="number" value={l.qty} aria-label="Quantity" onChange={(e) => setLine(i, { qty: Math.max(1, Number(e.target.value)) })} />
                  <input className="input" style={{ flex: 1 }} type="number" step={0.5} value={l.unit} aria-label="Unit price" onChange={(e) => setLine(i, { unit: Math.max(0.01, Number(e.target.value)) })} />
                </div>
              ))}
            </div>
          </div>
          <aside className="card ccard">
            <div className="ph">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CATEGORY_PHOTO[draft.category]} alt="" />
              <div className="chips">
                {draft.urgent && <span className="chip urgent">Urgent</span>}
                <span className="chip">{CATEGORIES[draft.category].icon} {CATEGORIES[draft.category].label}</span>
              </div>
            </div>
            <div className="body">
              <h3>{draft.title}</h3>
              <div className="note">{draft.location}{draft.org ? ` · ${draft.org}` : ""}</div>
              <div className="row between"><span className="note">Goal</span><b>{usd(draft.goalUsd)}</b></div>
              <div className="note">Roles: independent approver, separate release signer, independent resolver. The invoice auditor is attached.</div>
              {opened ? (
                <div className="verdict fair">
                  Proposal signed by {opened.org} and recorded on Stellar. <TxLink sig={opened.tx} /> The review desk deploys its escrow next.
                </div>
              ) : (
                <button className="btn" disabled={busy !== null} onClick={open}>
                  {busy === "open" ? "Waiting for your wallet…" : address ? "Sign and submit the proposal" : "Connect your organization's wallet"}
                </button>
              )}
              <div className="note" style={{ fontSize: 12 }}>Only a verified organization's own wallet can sign. Not verified yet? <Link className="x" href="/verify">Apply here</Link>.</div>
            </div>
          </aside>
        </div>
      )}

      {list.length > 0 && (
        <div className="card pad" style={{ marginTop: 20 }}>
          <h2 style={{ fontSize: 17, marginBottom: 8 }}>Signed proposals</h2>
          {list.slice(0, 10).map((p) => (
            <div key={p.id} className="row between wrap" style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
              <span><b>{p.title}</b> <span className="note">· {p.org} · {CATEGORIES[p.category]?.label} · goal {usd(p.goalUsd)}</span></span>
              <span className="row" style={{ gap: 10 }}><span className="chip">Waiting for escrow</span><TxLink sig={p.tx} /></span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function Start() {
  return (
    <RoleGate need="charity" title="Start a campaign">
      <StartInner />
    </RoleGate>
  );
}
