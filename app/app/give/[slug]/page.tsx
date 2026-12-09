"use client";
// Phone page behind the campaign QR: amount + the donor's own wallet address → a SEP-7
// `web+stellar:tx` request that opens their wallet with the escrow payment ready to sign.
// The wallet sends the signed transaction back to our callback; this page shows when it lands.
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { metaBySlug } from "@/lib/catalog";
import { expert } from "@/lib/stellar";
import { useVerified } from "@/components/OrgBadge";

type Made = { id: string; uri: string; xdr: string };

export default function Give({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const meta = metaBySlug(slug);
  const verified = useVerified(meta?.org);
  const [amount, setAmount] = useState(25);
  const [donor, setDonor] = useState("");
  const [made, setMade] = useState<Made | null>(null);
  const [status, setStatus] = useState<{ status: string; tx?: string; error?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("whitedon-phone-address");
    if (saved) setDonor(saved);
  }, []);
  useEffect(() => {
    if (!made || status?.status === "done") return;
    const id = setInterval(async () => {
      const r = await fetch("/api/sep7?id=" + made.id, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (r && !r.error) setStatus(r);
    }, 3000);
    return () => clearInterval(id);
  }, [made, status?.status]);

  if (!meta) return <div className="card pad">Campaign not found. <Link className="x" href="/">Home</Link></div>;

  async function create() {
    setBusy(true);
    setErr(null);
    try {
      localStorage.setItem("whitedon-phone-address", donor.trim());
      const r = await fetch("/api/sep7", { method: "POST", body: JSON.stringify({ campaign: meta!.id, donor: donor.trim(), amount }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setMade(j);
      setStatus({ status: "waiting" });
      location.href = j.uri; // opens the wallet registered for web+stellar: links
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid" style={{ gap: 14, maxWidth: 560, margin: "0 auto" }}>
      <div className="card pad grid" style={{ gap: 6 }}>
        <span className="eyebrow">Give from your phone</span>
        <h1 style={{ fontSize: 24 }}>{meta.title}</h1>
        <div className="note">Run by {meta.org} · testnet, no real money</div>
      </div>
      {verified === false ? (
        <div className="card pad verdict hold">This organization is not verified yet, so it can&apos;t take donations.</div>
      ) : status?.status === "done" ? (
        <div className="card pad grid" style={{ gap: 8 }}>
          <b style={{ fontSize: 18 }}>Thank you! ${amount} is in the escrow.</b>
          <div className="note">Nobody can spend it until a delivery is approved by two different people.</div>
          {status.tx && (
            <div className="row" style={{ gap: 12 }}>
              <a className="x" href={expert("tx", status.tx)} target="_blank" rel="noreferrer">✓ On Stellar</a>
              <Link className="x" href={`/track/${status.tx}`}>Track where it goes →</Link>
            </div>
          )}
        </div>
      ) : (
        <div className="card pad grid" style={{ gap: 12 }}>
          <div className="grid" style={{ gap: 6 }}>
            <span className="note">Amount (testnet USDC)</span>
            <div className="amounts">
              {[10, 25, 50, 100].map((p) => <button key={p} className={amount === p ? "on" : ""} onClick={() => setAmount(p)}>${p}</button>)}
            </div>
          </div>
          <label className="grid" style={{ gap: 6 }}>
            <span className="note">Your wallet&apos;s public address (G…). It is only used to build the transaction; your wallet signs it.</span>
            <input className="input mono" placeholder="G…" value={donor} onChange={(e) => setDonor(e.target.value)} />
          </label>
          <button className="btn" disabled={busy || !/^G[A-Z2-7]{55}$/.test(donor.trim())} onClick={create}>{busy ? "Preparing…" : `Open my wallet to give $${amount}`}</button>
          {err && <div className="verdict hold">{err}</div>}
          {made && (
            <div className="grid" style={{ gap: 8 }}>
              <div className="note">{status?.status === "failed" ? `The payment failed: ${status.error}` : "Waiting for your wallet… Sign there, then come back here."}</div>
              <a className="btn ghost sm" style={{ justifySelf: "start" }} href={made.uri}>Open the wallet again</a>
              <details className="audit-more">
                <summary>No wallet opened?</summary>
                <div className="note" style={{ fontSize: 12 }}>
                  Your wallet app needs to handle <span className="mono">web+stellar:</span> links (SEP-7). If it doesn&apos;t, copy the transaction, then sign and submit it in your wallet or in Stellar Lab. It pays the same escrow, but this page and the campaign&apos;s gift list won&apos;t see it.
                </div>
                <button className="btn ghost sm" onClick={() => navigator.clipboard?.writeText(made.xdr).then(() => setCopied(true))}>{copied ? "Copied ✓" : "Copy transaction (XDR)"}</button>
              </details>
            </div>
          )}
          <div className="note" style={{ fontSize: 12 }}>The request expires in a few minutes. Your wallet needs testnet USDC (a trustline to Circle&apos;s testnet issuer).</div>
        </div>
      )}
    </div>
  );
}
