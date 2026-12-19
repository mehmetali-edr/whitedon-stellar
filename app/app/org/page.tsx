"use client";
import RoleGate from "@/components/RoleGate";
// Charity panel: verification status (apply with the charity's own wallet), and for each of the
// organization's campaigns the escrow balance and milestones (from Trustless Work), invoices with the
// auditor's flags, donations split into zakat / sadaqah, goods at the depot, and a CSV for accounting.
import { useMemo, useState } from "react";
import Link from "next/link";
import { CAMPAIGNS } from "@/lib/catalog";
import { expert } from "@/lib/stellar";
import { useCampaigns, type CampaignStellar } from "@/lib/useCampaigns";
import { useInkind } from "@/lib/useInkind";
import { applyOrg, useOrgs } from "@/lib/useOrgs";
import { useStellarWallet } from "@/lib/useStellarWallet";
import { $ } from "@/components/Escrow";
import FystackTreasury from "@/components/FystackTreasury";

const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);
const day = (iso?: string) => (iso ? iso.slice(0, 10) : "");
const kindOf = (k?: string) => (k === "zakat" ? "Zakat" : k === "sadaqah" ? "Sadaqah" : "Gift");

function milestoneState(m: NonNullable<CampaignStellar["escrow"]>["milestones"][number]) {
  return m.released ? "Paid" : m.resolved ? "Resolved" : m.disputed ? "Disputed" : m.approved ? "Approved" : m.status === "Delivered" ? "Delivered" : "Waiting";
}

function csvEscape(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function OrgPanelInner() {
  const { address, connect } = useStellarWallet();
  const orgsData = useOrgs();
  const s = useCampaigns();
  const goods = useInkind();
  const known = orgsData?.known ?? [...new Set(CAMPAIGNS.map((c) => c.org))];
  const [orgName, setOrgName] = useState<string>("");
  const name = orgName || known[0] || "";
  const rec = orgsData?.orgs[name];
  const isCharity = !!address && address === s?.roles.serviceProvider;

  const metas = CAMPAIGNS.filter((m) => m.org === name);
  const ids = new Set(metas.map((m) => m.id));
  const cs = (s?.campaigns ?? []).filter((c) => ids.has(c.id));
  const title = (id: number) => CAMPAIGNS.find((m) => m.id === id)?.title ?? `#${id}`;

  const donations = useMemo(
    () => cs.flatMap((c) => (c.escrow?.deposits ?? []).map((d) => ({ campaign: c.id, ...d }))).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")),
    [cs]
  );
  const invoices = cs.flatMap((c) => c.evidence.filter((e) => e.kind === "invoice").map((e) => ({ c, e })));
  const parcels = (goods?.shipments ?? []).filter((p) => ids.has(p.campaign));
  const sum = (f: (c: CampaignStellar) => number) => cs.reduce((a, c) => a + f(c), 0);
  const byKind = (k: string) => donations.filter((d) => kindOf(d.kind) === k).reduce((a, d) => a + d.amount, 0);

  function exportCsv() {
    const rows: unknown[][] = [["type", "date", "campaign", "who", "amount_usdc", "kind_or_status", "detail", "stellar_tx"]];
    for (const d of donations) rows.push(["donation", day(d.at), title(d.campaign), d.from, d.amount, kindOf(d.kind), "", d.tx ?? ""]);
    for (const c of cs)
      for (const m of c.escrow?.milestones ?? [])
        rows.push(["milestone", "", title(c.id), m.receiver, m.amount, milestoneState(m), m.description, ""]);
    for (const { c, e } of invoices)
      rows.push(["invoice", new Date(e.at * 1000).toISOString().slice(0, 10), title(c.id), e.line?.invoiceNo ?? "", e.line ? e.line.qty * e.line.unit : "", e.audit ? `risk ${e.audit.score}/100` : "", `${e.name} sha256:${e.sha256}`, e.anchorTx ?? ""]);
    for (const p of parcels)
      rows.push(["goods", new Date(p.createdAt).toISOString().slice(0, 10), title(p.campaign), p.code, "", p.status, `${p.receivedQty ?? p.qty} x ${p.item}${p.surplus ? `, ${p.surplus} surplus` : ""}`, p.memoTx ?? ""]);
    const blob = new Blob([rows.map((r) => r.map(csvEscape).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `whitedon-${name.toLowerCase().replace(/\W+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <div className="section-title page-hero">
        <div>
          <span className="eyebrow">For charities</span>
          <h1 style={{ fontSize: 30 }}>Charity panel</h1>
          <p className="muted" style={{ margin: "8px 0 0", maxWidth: 700 }}>
            Your verification, your campaigns' escrows and milestones, invoices with the auditor's flags, donations (zakat and sadaqah kept apart), goods at the depot,
            and a CSV for your accountant. Everything here is read from Stellar and Trustless Work; nothing is entered by hand.
          </p>
        </div>
      </div>

      <div className="card pad row between wrap" style={{ gap: 10, marginBottom: 16 }}>
        <label className="row" style={{ gap: 8 }}>
          <span className="note">Organization</span>
          <select className="input" value={name} onChange={(e) => setOrgName(e.target.value)}>
            {known.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        {!address ? (
          <button className="btn sm" onClick={() => connect().catch(() => {})}>Connect the charity's wallet</button>
        ) : (
          <span className="note">{isCharity ? `Charity wallet ${short(address)} ✓` : `Connected ${short(address)} is not this charity's wallet; you can look, not act.`}</span>
        )}
        <button className="btn ghost sm" onClick={exportCsv} disabled={!s}>Download CSV</button>
      </div>

      <div className="c-grid">
        <div className="grid" style={{ gap: 16 }}>
          <div className="card pad grid" style={{ gap: 12 }}>
            <h2 style={{ fontSize: 19 }}>Money</h2>
            <div className="kpis">
              <div><b>{$(sum((c) => c.escrow?.deposited ?? 0))}</b><span className="note">raised</span></div>
              <div><b>{$(sum((c) => c.escrow?.balance ?? 0))}</b><span className="note">waiting in escrow</span></div>
              <div><b>{$(sum((c) => c.escrow?.released ?? 0))}</b><span className="note">paid to suppliers</span></div>
              <div><b>{$(byKind("Zakat"))}</b><span className="note">of it zakat</span></div>
              <div><b>{$(byKind("Sadaqah") + byKind("Gift"))}</b><span className="note">sadaqah and gifts</span></div>
            </div>
          </div>

          <FystackTreasury canAct={isCharity} />

          <div className="card pad grid" style={{ gap: 10 }}>
            <h2 style={{ fontSize: 19 }}>Campaigns and milestones</h2>
            {!s && <div className="note">Loading…</div>}
            {cs.map((c) => (
              <div key={c.id} className="need">
                <div className="row between wrap" style={{ gap: 8 }}>
                  <b>{title(c.id)}</b>
                  <span className="note">
                    {c.contractId ? <a className="x mono" href={expert("contract", c.contractId)} target="_blank" rel="noreferrer">{short(c.contractId)}</a> : "no escrow"} · balance {$(c.escrow?.balance ?? 0)}
                    {c.closedAt ? " · closed" : ""}
                  </span>
                </div>
                <div className="org-scroll">
                  <table className="org-table">
                    <thead><tr><th>#</th><th>Milestone</th><th>Amount</th><th>Status</th></tr></thead>
                    <tbody>
                      {(c.escrow?.milestones ?? []).map((m, i) => (
                        <tr key={i}><td>{i + 1}</td><td>{m.description}</td><td>{$(m.amount)}</td><td>{milestoneState(m)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Link className="x note" href={`/campaign/${CAMPAIGNS.find((m) => m.id === c.id)!.slug}`}>Upload evidence, mark deliveries, close and refund on the campaign page →</Link>
              </div>
            ))}
          </div>

          <div className="card pad grid" style={{ gap: 10 }}>
            <h2 style={{ fontSize: 19 }}>Invoices and the auditor</h2>
            {invoices.length === 0 && <div className="note">No invoices yet.</div>}
            {invoices.length > 0 && (
              <div className="org-scroll">
                <table className="org-table">
                  <thead><tr><th>Campaign</th><th>Invoice</th><th>Total</th><th>Auditor</th><th>On chain</th></tr></thead>
                  <tbody>
                    {invoices.map(({ c, e }) => (
                      <tr key={e.id}>
                        <td>{title(c.id)} · m{e.milestone + 1}</td>
                        <td>{e.line?.invoiceNo || e.name}{e.withdrawn ? " (withdrawn)" : ""}</td>
                        <td>{e.line ? $(e.line.qty * e.line.unit) : ""}</td>
                        <td>{e.audit ? <>risk {e.audit.score}/100{e.audit.flags.filter((f) => f.status === "fail" || f.status === "warn").length ? ` · ${e.audit.flags.filter((f) => f.status === "fail" || f.status === "warn").map((f) => f.label.toLowerCase()).join(", ")}` : " · clean"}</> : ""}</td>
                        <td>{e.anchorTx && <a className="x" href={expert("tx", e.anchorTx)} target="_blank" rel="noreferrer">✓ signed</a>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card pad grid" style={{ gap: 10 }}>
            <h2 style={{ fontSize: 19 }}>Donations</h2>
            {donations.length === 0 && <div className="note">No donations yet.</div>}
            {donations.length > 0 && (
              <div className="org-scroll">
                <table className="org-table">
                  <thead><tr><th>Date</th><th>Campaign</th><th>Donor</th><th>Kind</th><th>Amount</th><th /></tr></thead>
                  <tbody>
                    {donations.slice(0, 50).map((d, i) => (
                      <tr key={i}>
                        <td>{day(d.at)}</td><td>{title(d.campaign)}</td><td className="mono">{"Donor #" + d.from.slice(1, 5)}</td><td>{kindOf(d.kind)}</td><td>{$(d.amount, 2)}</td>
                        <td>{d.tx && <Link className="x" href={`/track/${d.tx}`}>track</Link>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <aside className="stack" style={{ position: "sticky", top: 90 }}>
          <VerificationCard name={name} isCharity={isCharity} />
          <div className="card pad">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Goods at the depot</h3>
            {parcels.length === 0 && <div className="note">No parcels for these campaigns.</div>}
            {parcels.slice(0, 8).map((p) => (
              <div className="li" key={p.code}>
                <div style={{ minWidth: 0 }}>
                  <b className="mono">{p.code}</b>
                  <div className="note">{p.receivedQty ?? p.qty} × {p.item} · {p.status}{p.surplus ? ` · ${p.surplus} surplus` : ""}</div>
                </div>
              </div>
            ))}
            <Link className="x note" href="/depot">Open the depot screen →</Link>
          </div>
          {rec?.status === "verified" && <div className="note" style={{ fontSize: 12 }}>Verification desk wallet: <Link className="x" href="/verify">/verify</Link></div>}
        </aside>
      </div>
    </>
  );
}

function VerificationCard({ name, isCharity }: { name: string; isCharity: boolean }) {
  const data = useOrgs();
  const rec = data?.orgs[name];
  const [licenseNo, setLicenseNo] = useState("");
  const [authority, setAuthority] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await applyOrg({ name, licenseNo, authority });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card pad grid" style={{ gap: 10 }}>
      <h3 style={{ fontSize: 16 }}>Verification</h3>
      {rec?.status === "verified" && (
        <>
          <div className="org-badge ok" style={{ marginTop: 0 }}>✓ Verified organization</div>
          <div className="note">Licence {rec.licenseNo} · {rec.authority}</div>
          <div className="note">
            <a className="x" href={expert("tx", rec.applyTx)} target="_blank" rel="noreferrer">application signed by the charity</a> ·{" "}
            {rec.verifyTx && <a className="x" href={expert("tx", rec.verifyTx)} target="_blank" rel="noreferrer">approval signed by WhiteDon</a>}
          </div>
        </>
      )}
      {rec?.status === "pending" && (
        <>
          <div className="org-badge warn" style={{ marginTop: 0 }}>⏳ Waiting for the verification desk</div>
          <div className="note">Licence {rec.licenseNo} · {rec.authority} · <a className="x" href={expert("tx", rec.applyTx)} target="_blank" rel="noreferrer">your signed application</a></div>
          <div className="note">Donations to your campaigns open as soon as the desk signs the approval.</div>
        </>
      )}
      {!rec && (
        <>
          <div className="org-badge warn" style={{ marginTop: 0 }}>⚠ Not verified: your campaigns take no donations yet</div>
          <input className="input" placeholder="Licence / registration number" value={licenseNo} onChange={(e) => setLicenseNo(e.target.value)} />
          <input className="input" placeholder="Issued by (e.g. the charity registry)" value={authority} onChange={(e) => setAuthority(e.target.value)} />
          <button className="btn sm" disabled={busy || !isCharity || !licenseNo || !authority} onClick={submit}>{busy ? "Waiting for your wallet…" : "Sign and send the application"}</button>
          {!isCharity && <div className="note" style={{ fontSize: 12 }}>Connect the wallet that runs this organization's escrows to apply.</div>}
          {err && <div className="verdict hold">{err}</div>}
        </>
      )}
    </div>
  );
}

export default function OrgPanel() {
  return (
    <RoleGate need="charity" title="Charity panel">
      <OrgPanelInner />
    </RoleGate>
  );
}
