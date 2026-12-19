"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CAMPAIGNS, CATEGORIES, CINE_PHOTO } from "@/lib/catalog";
import { useCampaigns } from "@/lib/useCampaigns";
import { activity, campaignName, progress, totals as sum, usdFmt as usd } from "@/lib/activity";
import { expert } from "@/lib/stellar";
import { CampaignCard, ago } from "@/components/Bits";
import { ActivityFeed, CountUp, LiveTicker, money } from "@/components/Motion";
import WalletCard from "@/components/WalletCard";
import { useChainActivity } from "@/lib/useChainActivity";

export default function Home() {
  const state = useCampaigns();
  const error = null as string | null;
  const [cat, setCat] = useState<number | null>(null);
  const byId = useMemo(() => new Map(state?.campaigns.map((c) => [c.id, c]) ?? []), [state]);
  const totals = useMemo(() => sum(state), [state]);
  const urgent = [...CAMPAIGNS].reverse().find((m) => m.urgent)!;
  const list = CAMPAIGNS.filter((m) => cat === null || m.category === cat).sort((a, b) => Number(b.urgent) - Number(a.urgent));
  const lead = CAMPAIGNS.find((m) => m.id === 1) ?? urgent;
  const featured = [lead, ...CAMPAIGNS.filter((m) => m.id !== lead.id).sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.id - a.id).slice(0, 2)];
  const audits = (state?.campaigns ?? []).flatMap((c) => c.evidence.filter((e) => e.audit).map((e) => ({ e, c }))).sort((a, b) => b.e.at - a.e.at);
  const lastAudit = audits[0];
  const chain = useChainActivity();
  const recent = activity(state, 40, chain).filter((a) => a.k === "in" || a.k === "zakat").slice(0, 6);

  return (
    <div className="home-wrap">
      <div className="home-main">
      <section className="cine">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={CINE_PHOTO} alt="" className="cine-bg kenburns" />
        <Link href="/review" className="cine-auditor">
          <span className="cine-shield" aria-hidden>
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m9 12 2 2 4-4" /></svg>
          </span>
          <span>
            <b>Invoice auditor is on <span className="pulse" /></b>
            <span className="cine-sub">{lastAudit ? `Last check: risk ${lastAudit.e.audit!.score}/100 · ${lastAudit.e.audit!.flags.some((f) => f.status === "warn" || f.status === "fail") ? "flagged for the approver" : "no issues"}` : "Every invoice is checked before money moves"}</span>
          </span>
          <svg className="cine-spark" viewBox="0 0 60 22" aria-hidden><polyline points="0,16 8,14 14,17 20,9 26,13 32,6 38,12 44,4 50,10 60,8" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
        </Link>
        <div className="cine-copy">
          <span className="cine-eyebrow">Together, in the open</span>
          <h1>Give once. <em>See where it went.</em></h1>
          <p>
            Your gift waits in a Trustless Work escrow contract on Stellar; nobody, WhiteDon included, can touch it alone.
            A supplier is paid only after the invoice and a delivery photo are uploaded, an independent approver approves, and a separate release signer releases the payment.
          </p>
          <div className="row wrap" style={{ gap: 14 }}>
            <Link href={`/campaign/${urgent.slug}`} className="btn gold"><span aria-hidden>♥</span> Donate now →</Link>
            <Link href="/try" className="btn outline"><span aria-hidden>▶</span> Try it in 60 seconds</Link>
            <a href="#trace" className="btn outline">How it works</a>
          </div>
          <div className="cine-stats">
            <span><b>{state ? <CountUp value={totals.raised} format={money} /> : "—"}</b> raised</span>
            <span><b>{state ? <CountUp value={totals.spent} format={money} /> : "—"}</b> paid to suppliers</span>
            <span><b>{state ? <CountUp value={totals.donors} format={(n) => String(Math.round(n))} /> : "—"}</b> donors</span>
            <span><b>{state ? <CountUp value={totals.flagged} format={(n) => String(Math.round(n))} /> : "—"}</b> invoices flagged</span>
          </div>
        </div>
        <div className="cine-featured">
          <div className="row between wrap" style={{ marginBottom: 14 }}>
            <h2 className="cine-h2">Featured <em>campaigns</em></h2>
            <a href="#campaigns" className="btn outline sm">All campaigns →</a>
          </div>
          <div className="cine-cards">
            {featured.map((m) => {
              const c = byId.get(m.id);
              const { raised, goal: g } = progress(c);
              const goal = g || m.goalUsd;
              const status = raised >= goal ? "funded" : m.urgent ? "urgent" : "ongoing";
              const donors = new Set(c?.escrow?.deposits.map((d) => d.from)).size;
              return (
                <Link key={m.id} href={`/campaign/${m.slug}`} className="cine-card">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.photo} alt="" loading="lazy" decoding="async" />
                  <span className={`cine-badge ${status}`}>{status === "urgent" ? "● Urgent" : status === "funded" ? "Funded" : "● Ongoing"}</span>
                  <div className="cine-card-body">
                    <b>📍 {m.title}</b>
                    <span className="cine-card-blurb">{m.blurb}</span>
                    <div className={`cine-bar ${status}`}><i style={{ width: Math.min(100, (raised / goal) * 100) + "%" }} /></div>
                    <div className="row between">
                      <span translate="no"><b>{usd(raised)}</b> / {usd(goal)}</span>
                      <span className="cine-donors">👥 {donors} donors</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
      <section className="start-strip" aria-label="Get started">
        <div>
          <b>New here? See it work in 60 seconds</b>
          <span className="note">Everything runs on Stellar testnet; no real money. Three ways in, no setup:</span>
        </div>
        <div className="row wrap" style={{ gap: 10 }}>
          <Link href="/try" className="btn sm">1 · Try it in 60 seconds</Link>
          <Link href="/sandbox" className="btn ghost sm">2 · Play every role (sandbox)</Link>
          <Link href="/ledger" className="btn ghost sm">3 · Open ledger &amp; contracts</Link>
        </div>
      </section>

      <div className="home-pair" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <WalletCard />
        <Link href="/zakat/wallet" className="card pad grid agent-card" style={{ gap: 10 }}>
          <b>🌙 Zakat wallet</b>
          <div style={{ fontSize: 14 }}>Has your gold reached nisab, is your hawl complete? The price comes live from the Reflector oracle, and you split your zakat into campaign escrows with one signature after confirming your niyyah.</div>
          <span className="chip" style={{ justifySelf: "start" }}>Soroban contract · testnet</span>
        </Link>
        <Link href="/review" className="card pad grid agent-card" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 10 }}>
            <span className="pulse" />
            <b>The auditor flags, people decide</b>
          </div>
          {lastAudit ? (
            <>
              <div className="note">Latest invoice · {campaignName(lastAudit.c.id)}</div>
              <div style={{ fontSize: 14 }}>{lastAudit.e.audit!.verdict}</div>
              <span className={`chip ${lastAudit.e.audit!.score >= 40 ? "bad" : "ok"}`} style={{ justifySelf: "start" }}>Risk {lastAudit.e.audit!.score}/100</span>
            </>
          ) : (
            <div className="note">Each invoice is checked against market prices, the supplier register, the tax number, reused invoice numbers and the milestone amount. The auditor cannot stop money; it shows its reasons to the approver.</div>
          )}
        </Link>
      </div>

      <LiveTicker />

      {error && !state && <div className="card pad" style={{ marginTop: 20 }}>The records cannot be reached right now. Try again in a moment.</div>}

      <div className="section-title" id="campaigns">
        <div>
          <span className="eyebrow">All causes</span>
          <h2>All <em>campaigns</em></h2>
        </div>
        <div className="filter">
          <button className={cat === null ? "on" : ""} onClick={() => setCat(null)}>All</button>
          {CATEGORIES.map((c, i) => (
            <button key={c.key} className={cat === i ? "on" : ""} onClick={() => setCat(i)}>
              {c.icon} {c.label}
            </button>
          ))}
        </div>
      </div>
      <div className="cards">
        {list.map((m) => <CampaignCard key={m.id} meta={m} p={progress(byId.get(m.id))} />)}
      </div>

      <section className="trace" id="trace" style={{ marginTop: 40 }}>
        <div>
          <span className="eyebrow" style={{ color: "#cdbdff" }}>Follow the money</span>
          <h2 style={{ fontSize: 28, marginTop: 8 }}>Where does your gift go?</h2>
          <p>Every gift is a transaction on chain. Every payment is tied to a delivery, its invoice, its delivery photo and the two people who signed for it.</p>
          <div className="flow">
            <div><i>1</i> You give from your own wallet; the money goes straight into the campaign's escrow contract.</div>
            <div><i>2</i> After delivering, the charity uploads the invoice and a photo; the files' hashes are written to Stellar.</div>
            <div><i>3</i> The auditor checks the invoice with clear rules and flags anything suspicious, with reasons.</div>
            <div><i>4</i> The approver approves and a separate release signer pays the supplier; if there is a dispute, an independent resolver decides.</div>
          </div>
        </div>
        <TraceMap />
      </section>

      <div className="section-title">
        <div>
          <span className="eyebrow">Live</span>
          <h2>Latest <em>gifts</em></h2>
        </div>
        <Link href="/ledger" className="btn ghost sm">Open ledger</Link>
      </div>
      <div className="card pad">
        {recent.map((d) => (
          <div className="li" key={d.id}>
            <div>
              <b>{d.title}</b> · {d.sub}
              <div className="note">{d.who} · {ago(d.t)}</div>
            </div>
            {d.tx && <a className="x verify" href={expert("tx", d.tx)} target="_blank" rel="noreferrer">✓ Verify</a>}
          </div>
        ))}
        {state && !recent.length && <div className="note">No gifts yet. Be the first.</div>}
        {!state && <div className="note">Loading records…</div>}
      </div>
      </div>
      <ActivityFeed />
    </div>
  );
}

function TraceMap() {
  // Abstract dot-grid map with campaign pins and flows into a central vault.
  const dots = [];
  for (let y = 0; y < 14; y++)
    for (let x = 0; x < 34; x++) {
      const inside = Math.abs((x - 17) / 17) ** 2 + Math.abs((y - 7) / 6.2) ** 2 < 1.05 && !(x < 4 && y < 5);
      if (inside) dots.push(<circle key={`${x}-${y}`} cx={20 + x * 16} cy={20 + y * 16} r={1.8} fill="rgba(255,255,255,.22)" />);
    }
  const vault = { x: 290, y: 130 };
  return (
    <svg viewBox="0 0 580 270" role="img" aria-label="Gifts flowing between campaigns and escrow contracts">
      {dots}
      {CAMPAIGNS.map((m) => {
        const x = 20 + (m.pin.x / 100) * 540;
        const y = 20 + (m.pin.y / 100) * 220;
        return (
          <g key={m.id}>
            <path d={`M${vault.x},${vault.y} Q${(x + vault.x) / 2},${Math.min(y, vault.y) - 40} ${x},${y}`} fill="none" stroke="rgba(243,201,138,.55)" strokeWidth={1.5} strokeDasharray="4 5">
              <animate attributeName="stroke-dashoffset" from="18" to="0" dur="1.6s" repeatCount="indefinite" />
            </path>
            <circle cx={x} cy={y} r={m.urgent ? 9 : 6} fill={m.urgent ? "#ff5d73" : "#f3c98a"} />
            <circle cx={x} cy={y} r={m.urgent ? 16 : 11} fill="none" stroke={m.urgent ? "#ff5d73" : "#f3c98a"} opacity={0.4} />
            <text x={x + 12} y={y + 4} fill="#efeaff" fontSize="11" fontWeight={600}>{m.location.split(",")[0]}</text>
          </g>
        );
      })}
      <rect x={vault.x - 34} y={vault.y - 16} width={68} height={32} rx={10} fill="#fff" />
      <text x={vault.x} y={vault.y + 5} textAnchor="middle" fontSize="12" fontWeight={800} fill="#5a2a10">Escrow</text>
    </svg>
  );
}
