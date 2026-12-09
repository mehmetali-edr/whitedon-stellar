"use client";
// WhiteDon's verification desk: checks a charity's licence off line, then approves it by signing
// the approval record in the desk's own wallet. Until then the charity's campaigns take no donations.
import { useState } from "react";
import { expert } from "@/lib/stellar";
import { VERIFIER } from "@/lib/orgTypes";
import { approveOrg, useOrgs } from "@/lib/useOrgs";
import { useStellarWallet } from "@/lib/useStellarWallet";

const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);

export default function Verify() {
  const data = useOrgs();
  const { address, connect } = useStellarWallet();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const isDesk = address === VERIFIER;
  const all = Object.values(data?.orgs ?? {});
  const pending = all.filter((o) => o.status === "pending");
  const verified = all.filter((o) => o.status === "verified");
  const notApplied = (data?.known ?? []).filter((k) => !data?.orgs[k]);

  async function approve(name: string) {
    setBusy(name);
    setErr(null);
    try {
      await approveOrg(name);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">Trust · Verification desk</span>
          <h1 style={{ fontSize: 30 }}>Verify charities</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Only verified organizations can take donations. A charity signs its application (licence number and issuing authority) with its own wallet. The desk checks the
            licence off line and signs the approval with its own wallet. Both records are Stellar transactions anyone can check. In this testnet demo the licence numbers are made up.
          </p>
        </div>
      </div>

      <div className="c-grid">
        <div className="grid" style={{ gap: 16 }}>
          <div className="card pad grid" style={{ gap: 10 }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <h2 style={{ fontSize: 19 }}>Waiting for approval</h2>
              {!address ? (
                <button className="btn ghost sm" onClick={() => connect().catch(() => {})}>Connect the desk's wallet</button>
              ) : (
                <span className="note">{isDesk ? `Desk wallet ${short(address)} ✓` : `Connected ${short(address)} is not the desk (${short(VERIFIER)})`}</span>
              )}
            </div>
            {pending.length === 0 && <div className="note">No applications waiting.</div>}
            {pending.map((o) => (
              <div className="li" key={o.name}>
                <div style={{ minWidth: 0 }}>
                  <b>{o.name}</b>
                  <div className="note">Licence {o.licenseNo} · {o.authority} · <a className="x" href={expert("tx", o.applyTx)} target="_blank" rel="noreferrer">signed application</a></div>
                </div>
                <button className="btn sm" disabled={!isDesk || !!busy} onClick={() => approve(o.name)}>{busy === o.name ? "Waiting for the wallet…" : "Sign approval"}</button>
              </div>
            ))}
            {err && <div className="verdict hold">{err}</div>}
          </div>

          <div className="card pad grid" style={{ gap: 6 }}>
            <h2 style={{ fontSize: 19 }}>Verified</h2>
            {verified.map((o) => (
              <div className="li" key={o.name}>
                <div style={{ minWidth: 0 }}>
                  <b>{o.name}</b>
                  <div className="note">Licence {o.licenseNo} · {o.authority}</div>
                </div>
                {o.verifyTx && <a className="x note" href={expert("tx", o.verifyTx)} target="_blank" rel="noreferrer">✓ approval</a>}
              </div>
            ))}
          </div>
        </div>
        <aside className="stack" style={{ position: "sticky", top: 90 }}>
          <div className="card pad">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Not applied yet</h3>
            {notApplied.length === 0 && <div className="note">Every organization has applied.</div>}
            {notApplied.map((n) => <div className="li" key={n}><span>{n}</span><span className="note">donations closed</span></div>)}
          </div>
        </aside>
      </div>
    </>
  );
}
