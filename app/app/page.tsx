"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CAMPAIGNS, CATEGORIES, CINE_PHOTO } from "@/lib/catalog";
import { useCampaigns } from "@/lib/useCampaigns";
import { activity, campaignName, progress, totals as sum, usdFmt as usd } from "@/lib/activity";
import { expert } from "@/lib/stellar";
import { CampaignCard, ago } from "@/components/Bits";
import { ActivityFeed, CountUp, LiveTicker, money } from "@/components/Motion";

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
  const recent = activity(state, 40).filter((a) => a.k === "in").slice(0, 6);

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
            <b>Yapay zekâ denetçisi aktif <span className="pulse" /></b>
            <span className="cine-sub">{lastAudit ? `Son kontrol: risk ${lastAudit.e.audit!.score}/100 · ${lastAudit.e.audit!.flags.some((f) => f.status === "warn" || f.status === "fail") ? "işaretlendi, onaylayıcılara gitti" : "sorun yok"}` : "Para çıkmadan önce her fatura kontrol edilir"}</span>
          </span>
          <svg className="cine-spark" viewBox="0 0 60 22" aria-hidden><polyline points="0,16 8,14 14,17 20,9 26,13 32,6 38,12 44,4 50,10 60,8" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
        </Link>
        <div className="cine-copy">
          <span className="cine-eyebrow">Birlikte, şeffafça</span>
          <h1>Bağışını yap. Yerine <em>ulaştığını gör.</em></h1>
          <p>
            Bağışın Stellar üzerindeki bir Trustless Work escrow kontratında bekler; WhiteDon dahil kimse tek başına dokunamaz.
            Tedarikçiye ödeme, fatura ve teslim fotoğrafı yüklenip bağımsız onaylayıcı onaylayıp ayrı bir ödeme imzacısı serbest bıraktıktan sonra yapılır.
          </p>
          <div className="row wrap" style={{ gap: 14 }}>
            <Link href={`/campaign/${urgent.slug}`} className="btn gold"><span aria-hidden>♥</span> Hemen bağış yap →</Link>
            <a href="#trace" className="btn outline"><span aria-hidden>▶</span> Nasıl çalışır?</a>
          </div>
          <div className="cine-stats">
            <span><b>{state ? <CountUp value={totals.raised} format={money} /> : "—"}</b> toplandı</span>
            <span><b>{state ? <CountUp value={totals.spent} format={money} /> : "—"}</b> tedarikçilere ödendi</span>
            <span><b>{state ? <CountUp value={totals.donors} format={(n) => String(Math.round(n))} /> : "—"}</b> bağışçı</span>
            <span><b>{state ? <CountUp value={totals.flagged} format={(n) => String(Math.round(n))} /> : "—"}</b> fatura işaretlendi</span>
          </div>
        </div>
        <div className="cine-featured">
          <div className="row between wrap" style={{ marginBottom: 14 }}>
            <h2 className="cine-h2">Öne çıkan <em>kampanyalar</em></h2>
            <a href="#campaigns" className="btn outline sm">Tüm kampanyalar →</a>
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
                  <img src={m.photo} alt="" />
                  <span className={`cine-badge ${status}`}>{status === "urgent" ? "● Acil" : status === "funded" ? "Tamamlandı" : "● Devam ediyor"}</span>
                  <div className="cine-card-body">
                    <b>📍 {m.title}</b>
                    <span className="cine-card-blurb">{m.blurb}</span>
                    <div className={`cine-bar ${status}`}><i style={{ width: Math.min(100, (raised / goal) * 100) + "%" }} /></div>
                    <div className="row between">
                      <span translate="no"><b>{usd(raised)}</b> / {usd(goal)}</span>
                      <span className="cine-donors">👥 {donors} bağışçı</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <div className="home-pair">
        <Link href="/zakat" className="card pad grid agent-card" style={{ gap: 10 }}>
          <b>🌙 Zekât cüzdanı</b>
          <div style={{ fontSize: 14 }}>Altının nisaba ulaştı mı, havl doldu mu? Fiyat Reflector oracle&apos;ından canlı gelir; zekâtını niyetini onaylayarak tek imzayla kampanya escrow&apos;larına bölersin.</div>
          <span className="chip" style={{ justifySelf: "start" }}>Soroban kontratı · test ağı</span>
        </Link>
        <Link href="/review" className="card pad grid agent-card" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 10 }}>
            <span className="pulse" />
            <b>Yapay zekâ denetçisi işaretler, insanlar karar verir</b>
          </div>
          {lastAudit ? (
            <>
              <div className="note">Son fatura · {campaignName(lastAudit.c.id)}</div>
              <div style={{ fontSize: 14 }}>{lastAudit.e.audit!.verdict}</div>
              <span className={`chip ${lastAudit.e.audit!.score >= 40 ? "bad" : "ok"}`} style={{ justifySelf: "start" }}>Risk {lastAudit.e.audit!.score}/100</span>
            </>
          ) : (
            <div className="note">Her fatura piyasa fiyatı, tedarikçi kaydı, vergi numarası, fatura numarası tekrarı ve aşama tutarıyla karşılaştırılır. Denetçi parayı durduramaz; gerekçesini onaylayıcılara gösterir.</div>
          )}
        </Link>
      </div>

      <LiveTicker />

      {error && !state && <div className="card pad" style={{ marginTop: 20 }}>Kayıtlara şu an ulaşılamıyor. Birazdan tekrar dene.</div>}

      <div className="section-title" id="campaigns">
        <div>
          <span className="eyebrow">Tüm alanlar</span>
          <h2>Tüm <em>kampanyalar</em></h2>
        </div>
        <div className="filter">
          <button className={cat === null ? "on" : ""} onClick={() => setCat(null)}>Tümü</button>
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
          <span className="eyebrow" style={{ color: "#cdbdff" }}>Paranın izini sür</span>
          <h2 style={{ fontSize: 28, marginTop: 8 }}>Bağışın nereye gidiyor?</h2>
          <p>Her bağış zincirde bir işlemdir. Her ödeme bir teslimata, faturasına, teslim fotoğrafına ve onu onaylayan iki kişiye bağlıdır.</p>
          <div className="flow">
            <div><i>1</i> Kendi cüzdanınla bağışlarsın; para doğrudan kampanyanın escrow kontratına gider.</div>
            <div><i>2</i> Kuruluş teslimatı yapınca faturayı ve fotoğrafı yükler; dosyaların hash&apos;i Stellar&apos;a yazılır.</div>
            <div><i>3</i> Yapay zekâ denetçisi faturayı kurallarla inceler ve şüpheli noktaları gerekçesiyle işaretler.</div>
            <div><i>4</i> İki bağımsız onaylayıcı onaylarsa tedarikçiye ödenir; itiraz olursa bağımsız hakem karar verir.</div>
          </div>
        </div>
        <TraceMap />
      </section>

      <div className="section-title">
        <div>
          <span className="eyebrow">Canlı</span>
          <h2>Son <em>bağışlar</em></h2>
        </div>
        <Link href="/ledger" className="btn ghost sm">Açık kayıt</Link>
      </div>
      <div className="card pad">
        {recent.map((d) => (
          <div className="li" key={d.id}>
            <div>
              <b>{d.title}</b> · {d.sub}
              <div className="note">{d.who} · {ago(d.t)}</div>
            </div>
            {d.tx && <a className="x verify" href={expert("tx", d.tx)} target="_blank" rel="noreferrer">✓ Doğrula</a>}
          </div>
        ))}
        {state && !recent.length && <div className="note">Henüz bağış yok. İlk bağışı sen yap.</div>}
        {!state && <div className="note">Kayıtlar yükleniyor…</div>}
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
    <svg viewBox="0 0 580 270" role="img" aria-label="Kampanyalar ve escrow kontratlarından akan bağışlar">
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
